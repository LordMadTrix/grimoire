<script lang="ts">
  // Application racine du mode MJ IA. Elle n'importe aucun store des campagnes
  // humaines (coffre, VTT, Hub Mobile, mémoire des PNJ) : ne pas en ajouter.
  import { onMount, tick, untrack } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '$lib/tauriEvent';
  import { isTauri, checkOllamaStatus, readFileBinary, saveBinaryFileToDisk, transcribeAudio, transcribeStatus } from '$lib/api';
  import { tempDir, join } from '@tauri-apps/api/path';
  import { enregistrer, nettoyerTranscription, type Enregistrement } from '$lib/ia/micro';
  import { synthesizeNeuralSpeech } from '$lib/services/edgeTts';
  import { switchMode } from '$lib/mode';
  import { open } from '@tauri-apps/plugin-dialog';
  import { choisirCarte, consigneVue, lireVue, plansPourMj, SCHEMA_VUE, utilisables, type Plan, type Vue } from '$lib/ia/cartes';
  import { lieuPrepare, prepaVide, tirerEvenement } from '$lib/ia/prepa';
  import { reaction, retenir, souvenirsDe, type Souvenirs } from '$lib/ia/humain';
  import OllamaOnboardingModal from './components/OllamaOnboardingModal.svelte';
  import CarteCombat from './components/CarteCombat.svelte';
  import { couper, FORCES, lireFiche, type Force, type Regles } from '$lib/ia/regles';
  import {
    MAX_SCENARIO, SANS_TITRE, nouvellePartie, migrer, ouvrirTour, lireAttaque, lireDanger, lireDepart, lireJets, compterSilences, lireTour, appliquerTour, lancerJet, trancherJet,
    utiliserDestin, reposer, tourPret, voixDe,
    annoncer, finirSeance, ouverture, reprendreSeance, SEUIL_CALME, tourDeTable, type Caractere, type Partie, type Segment, type TourIa,
  } from '$lib/ia/engine';
  import {
    CARACTERES, demanderArbitrage, demanderControle, demanderPrepa, demanderRecit, demanderResume,
    appliquerResume, demanderFin, demanderReponse, lireControle, type Demande,
  } from '$lib/ia/prompts';
  import { agir, apresRecit, assurerLieu, deplacer, joueurActif, lancerCombat, majLieu, poserImage, replacer, vueCarte } from '$lib/ia/combat';

  const natif = isTauri();
  let parties = $state<{ id: string; titre: string; maj: string }[]>([]);
  let modeles = $state<string[]>([]);
  let partie = $state<Partie | null>(null);
  let serveur = $state<{ url: string; qr_svg: string } | null>(null);
  let presents = $state<string[]>([]);
  let erreur = $state('');
  let occupe = $state(false);
  let installation = $state(false);
  let etape = $state('');
  /** Ce que le MJ dit à voix haute pendant qu'il réfléchit. */
  let pensee = $state('');
  let minuteurPensee: ReturnType<typeof setTimeout> | null = null;

  // ── Micro de table ─────────────────────────────────────────────────────────
  let microPret = $state(false);
  let micro = $state<{ qui: string; mode: 'action' | 'parler' | 'table' | 'question' }>({ qui: '', mode: 'action' });
  let enCours: Enregistrement | null = null;
  let ecoute = $state<'' | 'enregistre' | 'transcrit'>('');
  let entendu = $state('');

  async function commencerMicro() {
    if (!partie || ecoute) return;
    try {
      enCours = await enregistrer();
      ecoute = 'enregistre';
    } catch (e) { erreur = `Micro inaccessible : ${e}`; }
  }

  async function finirMicro() {
    if (!enCours || !partie) return;
    const rec = enCours;
    enCours = null;
    ecoute = 'transcrit';
    try {
      const son = await rec.arreter();
      if (son.size < 16000) { entendu = 'Trop court : maintiens le bouton pendant que tu parles.'; return; }
      const chemin = await join(await tempDir(), `grimoire-micro-${Date.now()}.wav`);
      const octets = new Uint8Array(await son.arrayBuffer());
      let b = '';
      for (let i = 0; i < octets.length; i += 0x8000) b += String.fromCharCode(...octets.subarray(i, i + 0x8000));
      await saveBinaryFileToDisk(chemin, btoa(b));
      const noms = [...Object.keys(partie.fiches), ...(partie.prepa?.pnj.map(n => n.nom) ?? []), ...(partie.prepa?.lieux.map(l => l.nom) ?? [])];
      const texte = nettoyerTranscription(await transcribeAudio(chemin, 'fr', `Partie de jeu de rôle. ${noms.join(', ')}.`));
      if (!texte) { entendu = "Je n'ai rien entendu."; return; }
      const qui = micro.qui || Object.keys(partie.fiches)[0];
      entendu = `${qui} : « ${texte} »`;
      if (!qui) return;
      // Même chemin qu'un téléphone : le MJ ne fait pas la différence.
      const event = micro.mode === 'parler' ? 'action' : micro.mode;
      recevoir({ joueur: qui, event, data: { texte, parole: micro.mode === 'parler' } });
    } catch (e) {
      entendu = '';
      erreur = `Transcription impossible : ${e}`;
    } finally { ecoute = ''; }
  }

  const CLE_SOUVENIRS = 'ia_souvenirs_joueurs';
  const carnet = (): Souvenirs => { try { return JSON.parse(localStorage.getItem(CLE_SOUVENIRS) ?? '{}'); } catch { return {}; } };
  function rappelerJoueurs() {
    if (partie) partie.souvenirs = souvenirsDe(carnet(), Object.keys(partie.fiches));
  }

  /** Comme un vrai MJ : une réaction tout de suite, une autre si ça traîne. */
  function reflechir(actif: boolean) {
    if (minuteurPensee) { clearTimeout(minuteurPensee); minuteurPensee = null; }
    if (!actif || !partie) { pensee = ''; return; }
    const dire = (moment: 'debut' | 'attente') => {
      if (!partie || !occupe) return;
      pensee = reaction(partie.caractere, moment, pensee);
      for (const nom of presents) envoyerEtat(nom);
      if (voix) parler([{ qui: 'MJ', genre: 'neutre', texte: pensee }]);
    };
    dire('debut');
    minuteurPensee = setTimeout(() => dire('attente'), 12000);
  }
  let dossierCartes = $state(localStorage.getItem('ia_dossier_cartes') ?? '');
  let cartes = $state<string[]>([]);
  let image = $state('');
  let imageVersion = $state(0);
  let vision = $state(false);
  let pause = $state(false);
  let relire = $state(true);
  let voix = $state(false);
  let controle = $state(true);
  let brouillon = $state<TourIa | null>(null);
  let precedent = $state<string | null>(null);
  let questions = $state<{ joueur: string; texte: string }[]>([]);
  let form = $state({ titre: '', univers: '', scenario: '', fichier: '', modele: '', regles: 'simple' as Regles, caractere: 'sarcastique' as Caractere });
  let zoneJournal = $state<HTMLElement | null>(null);
  let audio: HTMLAudioElement | null = null;
  let lecture = 0;
  let ecriture: Promise<unknown> = Promise.resolve();

  const statut = $derived(
    occupe ? etape || 'Le MJ réfléchit…'
    : brouillon ? 'Une réponse attend ta relecture.'
    : pause ? 'Partie en pause.'
    : partie?.jets.some(j => j.choix) ? 'Un joueur hésite à utiliser sa Chance.'
    : partie?.jets.some(j => !j.resultat) ? `Jets attendus : ${partie.jets.filter(j => !j.resultat).map(j => j.joueur).join(', ')}.`
    : partie?.seanceFinie ? 'Séance terminée.'
    : partie?.interpelle ? `Le MJ attend ${partie.interpelle}.`
    : partie && joueurActif(partie) ? `Combat : à ${joueurActif(partie)} de jouer.`
    : 'À vous de jouer.');
  const vue = $derived(partie ? vueCarte(partie) : null);

  onMount(() => {
    if (!natif) return;
    let fini = false;
    let stop = () => {};
    listen<any>('ia-joueur', (e) => recevoir(e.payload)).then(f => { if (fini) f(); else stop = f; });
    rafraichir();
    listerCartes();
    invoke<boolean>('ia_vision_dispo').then(v => vision = v).catch(() => {});
    transcribeStatus().then(s => microPret = s.binary_exists && s.model_exists).catch(() => {});
    return () => { fini = true; stop(); };
  });

  // ── Vraies cartes ──────────────────────────────────────────────────────────

  async function listerCartes() {
    if (!dossierCartes) return;
    try { cartes = utilisables(await invoke<string[]>('ia_list_cartes', { dossier: dossierCartes })); }
    catch (e) { cartes = []; erreur = `Cartes illisibles : ${e}`; }
  }

  async function choisirDossier() {
    const d = await open({ directory: true, title: 'Dossier de tes cartes' });
    if (typeof d !== 'string') return;
    dossierCartes = d;
    localStorage.setItem('ia_dossier_cartes', d);
    await listerCartes();
    await afficherImage(partie?.lieu?.image ?? '');
  }

  /** Met l'image au format de la grille (3:2), puis la donne au PC et aux téléphones. */
  async function cadrer(chemin: string): Promise<HTMLCanvasElement> {
    const brut = await createImageBitmap(new Blob([await readFileBinary(`${dossierCartes}/${chemin}`)]));
    const c = document.createElement('canvas');
    c.width = 1500; c.height = 1000;
    const g = c.getContext('2d')!;
    const tourne = brut.height > brut.width * 1.15;
    if (tourne) { g.translate(1500, 0); g.rotate(Math.PI / 2); }
    const [l, h] = tourne ? [1000, 1500] : [1500, 1000];
    const z = Math.max(l / brut.width, h / brut.height);
    g.drawImage(brut, (l - brut.width * z) / 2, (h - brut.height * z) / 2, brut.width * z, brut.height * z);
    brut.close();
    return c;
  }

  /** Cartes déjà regardées, gardées d'une partie à l'autre. */
  const CLE_VUES = 'ia_vues_cartes';
  function vuesConnues(): Record<string, Vue> {
    try { return JSON.parse(localStorage.getItem(CLE_VUES) ?? '{}'); } catch { return {}; }
  }

  /** Le MJ regarde le plan : d'abord en entier, puis ses six parties. */
  async function regarder(plan: Plan): Promise<Vue | undefined> {
    const connue = vuesConnues()[plan.chemin];
    if (connue) return connue;
    const c = await cadrer(plan.chemin);
    const morceau = (x: number, y: number, l: number, h: number, sortieL: number, sortieH: number) => {
      const m = document.createElement('canvas');
      m.width = sortieL; m.height = sortieH;
      m.getContext('2d')!.drawImage(c, x, y, l, h, 0, 0, sortieL, sortieH);
      return m.toDataURL('image/jpeg', 0.85);
    };
    const images = [morceau(0, 0, 1500, 1000, 900, 600)];
    for (let k = 0; k < 6; k++) images.push(morceau((k % 3) * 500, Math.floor(k / 3) * 500, 500, 500, 448, 448));
    const vue = lireVue(await invoke<string>('ia_voir', { images, texte: consigneVue(plan.nom), schema: SCHEMA_VUE }));
    if (vue) localStorage.setItem(CLE_VUES, JSON.stringify({ ...vuesConnues(), [plan.chemin]: vue }));
    return vue;
  }

  /** Sans modèle de vision, ou s'il échoue, le MJ choisit d'après les noms. */
  async function plansDuMj(): Promise<Plan[]> {
    if (!vision) return plansPourMj(cartes);
    const plans = plansPourMj(cartes, 10, true);
    for (const [i, plan] of plans.entries()) {
      etape = `Le MJ étale ses cartes (${i + 1}/${plans.length})…`;
      for (const nom of presents) envoyerEtat(nom);
      try { plan.vue = await regarder(plan); } catch (e) { console.warn('Carte non vue', plan.chemin, e); }
    }
    return plans.some(x => x.vue) ? plans : plansPourMj(cartes);
  }

  let demandeImage = 0;
  async function afficherImage(chemin: string) {
    const moi = ++demandeImage;
    let blob: Blob | null = null;
    if (chemin && dossierCartes) {
      try {
        const c = await cadrer(chemin);
        blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
      } catch (e) { erreur = `Carte illisible : ${chemin} (${e})`; }
    }
    if (moi !== demandeImage) return; // une autre carte a été demandée entre-temps
    const donnees = blob ? [...new Uint8Array(await blob.arrayBuffer())] : [];
    await invoke('ia_set_carte', { image: donnees }).catch(() => {});
    if (moi !== demandeImage) return;
    if (image) URL.revokeObjectURL(image);
    image = blob ? URL.createObjectURL(blob) : '';
    imageVersion = blob ? Date.now() : 0;
    for (const nom of presents) envoyerEtat(nom);
  }

  function changerCarte(chemin: string) {
    if (!partie) return;
    poserImage(partie, chemin);
    const prevu = lieuPrepare(partie, partie.lieu?.nom ?? '');
    if (prevu) { prevu.image = chemin || undefined; prevu.vue = vuesConnues()[chemin]; }
    publier();
  }

  // Suit la carte du lieu actuel : changement de lieu, choix manuel, annulation, ouverture.
  const imageVoulue = $derived(partie?.lieu?.image ?? '');
  $effect(() => {
    const voulue = imageVoulue;
    untrack(() => { if (natif) afficherImage(voulue); });
  });

  async function rafraichir() {
    try {
      parties = await invoke('ia_list_parties');
      modeles = (await checkOllamaStatus()).models;
    } catch (e) { erreur = String(e); }
  }

  /** Enregistre (dans l'ordre) puis met à jour l'écran et les téléphones. */
  function publier() {
    if (!partie) return;
    partie.maj = new Date().toISOString();
    assurerLieu(partie);
    const { id } = partie;
    const contenu = JSON.stringify(partie, null, 2);
    ecriture = ecriture.then(() => invoke('ia_save_partie', { id, contenu }))
      .catch(e => { erreur = `Enregistrement impossible : ${e}`; });
    for (const nom of presents) envoyerEtat(nom);
    tick().then(() => zoneJournal?.scrollTo({ top: zoneJournal.scrollHeight }));
  }

  function envoyerEtat(nom: string) {
    if (!partie) return;
    const p = partie;
    invoke('ia_send', { joueur: nom, event: 'etat', data: {
      id: p.id, titre: p.titre, fiche: p.fiches[nom] ?? null, journal: p.journal.slice(-40),
      regles: p.regles,
      jet: p.jets.find(j => j.joueur === nom && (!j.resultat || j.choix)) ?? null,
      carte: vueCarte(p, nom),
      image: imageVersion,
      interpelle: p.interpelle === nom,
      statut: occupe && pensee ? `MJ : « ${pensee} »` : p.actions.some(a => a.joueur === nom) && !occupe ? `Action reçue. ${statut}` : statut,
    } }).catch(() => {});
  }

  async function entrer(p: Partie) {
    erreur = '';
    try {
      presents = []; brouillon = null; precedent = null; pause = false; questions = [];
      partie = p;
      rappelerJoueurs();
      serveur = await invoke('ia_server_start');
      publier();
    } catch (e) { partie = null; erreur = String(e); }
  }

  async function ouvrir(id: string) {
    try { await entrer(migrer(JSON.parse(await invoke<string>('ia_load_partie', { id })))); }
    catch (e) { erreur = String(e); }
  }

  async function quitter() {
    taire();
    await invoke('ia_server_stop').catch(() => {});
    await ecriture;
    partie = null; serveur = null; presents = [];
    await rafraichir();
  }

  async function versHumain() {
    if (partie) await quitter();
    switchMode('humain');
  }

  async function lireScenario(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    form.scenario = ''; form.fichier = ''; erreur = '';
    if (!f) return;
    const contenu = await f.text();
    if (contenu.length > MAX_SCENARIO) {
      erreur = `Scénario trop long : ${contenu.length} caractères, maximum ${MAX_SCENARIO}.`;
      return;
    }
    form.scenario = contenu; form.fichier = f.name;
  }

  function creer(e: SubmitEvent) {
    e.preventDefault();
    entrer(nouvellePartie(form.titre.trim(), form.univers.trim(), form.scenario, form.modele, form.regles, form.caractere));
  }

  function recevoir({ joueur, event, data }: { joueur: string; event: string; data: any }) {
    if (!partie) return;
    // Même personnage quelle que soit la casse saisie sur le téléphone.
    const nom = Object.keys(partie.fiches).find(n => n.toLowerCase() === joueur.toLowerCase()) ?? joueur;
    if (event === 'join') {
      if (!presents.includes(nom)) presents.push(nom);
      envoyerEtat(nom);
      return;
    }
    if (event === 'leave') { presents = presents.filter(n => n !== nom); return; }
    if (event === 'fiche') {
      partie.fiches[nom] = lireFiche(data, partie.fiches[nom]);
      rappelerJoueurs();
    } else if (!partie.fiches[nom]) {
      return;
    } else if (event === 'action') {
      const texte = couper(String(data?.texte ?? '').trim(), 1000);
      if (!texte || partie.combat) return; // en combat, les actions passent par les ordres
      partie.actions.push({ joueur: nom, texte, parole: data?.parole === true });
    } else if (event === 'table') {
      const texte = couper(String(data?.texte ?? '').trim(), 600);
      if (!texte) return;
      partie.journal.push({ auteur: nom, type: 'table', texte });
      publier();
      return; // les joueurs discutent : le MJ écoute
    } else if (event === 'question') {
      const texte = couper(String(data?.texte ?? '').trim(), 300);
      if (!texte || questions.length >= 5) return;
      questions.push({ joueur: nom, texte });
      enchainer();
      return;
    } else if (event === 'jet') {
      if (!lancerJet(partie, nom)) return;
    } else if (event === 'trancher') {
      if (!trancherJet(partie, nom, data?.relancer === true)) return;
    } else if (event === 'destin') {
      if (occupe || brouillon || !utiliserDestin(partie, nom)) return;
      replacer(partie, nom);
    } else if (event === 'combat') {
      if (occupe || brouillon) return;
      if (!partie.combat) {
        if (data?.type !== 'bouger' || !deplacer(partie, nom, data.x, data.y)) return;
        publier();
        return; // se déplacer ne fait pas jouer le MJ
      }
      if (pause || !agir(partie, nom, data ?? {})) return;
    } else return;
    publier();
    if (event !== 'fiche' && event !== 'destin') enchainer();
  }

  function enchainer() {
    if (!partie || pause || occupe || brouillon) return;
    if (questions.length) repondre();
    else if (tourPret(partie, presents)) jouerTour();
  }

  /** Question rapide : une réponse tout de suite, sans jouer de tour. */
  async function repondre() {
    const q = questions.shift();
    if (!partie || !q) return;
    partie.journal.push({ auteur: q.joueur, type: 'question', texte: q.texte });
    occupe = true;
    publier();
    let texte = '';
    try {
      texte = couper(JSON.parse(await demanderIa(demanderReponse(partie, q.joueur, q.texte))).reponse, 600);
      if (texte && controle) {
        const essai: TourIa = {
          segments: [{ qui: 'Narrateur', genre: 'neutre', texte }], degats: [], soins: [], prives: [], memoire: [],
          rencontre: { ennemis: [], decor: [] }, lieu: '', typeLieu: '', presents: [], interpelle: '', finCombat: false,
        };
        if (lireControle(await demanderIa(demanderControle(partie, essai))).includes('secret')) texte = 'Ton personnage n\'en sait rien pour l\'instant.';
      }
    } catch (e) { erreur = `Question sans réponse : ${e}`; }
    if (texte) partie.journal.push({ auteur: 'MJ', type: 'reponse', texte });
    occupe = false;
    if (texte && voix) parler([{ qui: 'MJ', genre: 'neutre', texte }]);
    publier();
    enchainer();
  }

  function terminerSeance() {
    if (!partie || occupe || brouillon || partie.combat || ouverture(partie)) return;
    const avant = JSON.stringify(partie);
    ouvrirTour(partie);
    precedent = avant;
    travailler(async () => {
      if (!partie) return;
      const nouveaux = finirSeance(partie, await demanderIa(demanderFin(partie)));
      localStorage.setItem(CLE_SOUVENIRS, JSON.stringify(retenir(carnet(), nouveaux)));
      rappelerJoueurs();
      if (voix) parler(partie.journal.findLast(l => l.type === 'mj')?.segments ?? []);
    });
  }

  let rencontre = $state({ nom: 'Bandit', force: 'moyen' as Force, nombre: 2, distance: false });

  /** Combat lancé depuis le PC, sans attendre l'IA. */
  function declencherCombat(e: SubmitEvent) {
    e.preventDefault();
    if (!partie || partie.combat || occupe || brouillon) return;
    const avant = JSON.stringify(partie);
    ouvrirTour(partie);
    if (!lancerCombat(partie, { ennemis: [{ ...rencontre, nom: rencontre.nom.trim() || 'Ennemi' }], decor: [] }, undefined, true)) {
      partie = JSON.parse(avant);
      erreur = 'Il faut au moins un personnage debout pour lancer un combat.';
      return;
    }
    precedent = avant;
    partie.attaque = false;
    publier();
    enchainer();
  }

  /** Un joueur absent ne doit pas bloquer la table. */
  function passerJoueur() {
    const nom = partie && joueurActif(partie);
    if (!partie || !nom || !agir(partie, nom, { type: 'passer' })) return;
    publier();
    enchainer();
  }

  const demanderIa = (d: Demande) =>
    invoke<string>('ia_ask', { model: partie!.modele, messages: d.messages, schema: d.schema });

  /** Le MJ prépare seul toute l'aventure. Posée d'un bloc : une panne ne laisse rien à moitié. */
  async function preparer() {
    if (!partie) return;
    const b = prepaVide();
    try {
      // Avant l'écriture : un seul changement de modèle, et des lieux bâtis sur ce qu'il a vu.
      const liste = demanderPrepa(partie, b, await plansDuMj());
      for (const [i, e] of liste.entries()) {
        etape = `Le MJ prépare l'aventure (${i + 1}/${liste.length}) : ${e.nom}…`;
        for (const nom of presents) envoyerEtat(nom);
        e.lire(await demanderIa(e.demande()));
      }
    } finally { etape = ''; }
    partie.prepa = b;
    if (partie.titre === SANS_TITRE) partie.titre = b.titre;
    publier();
  }

  /** Carte et décor du lieu annoncé : ceux de la préparation, toujours les mêmes quand on y revient. */
  function installerLieu(tour: TourIa) {
    if (!partie) return;
    const prevu = lieuPrepare(partie, tour.lieu);
    const prises = new Set(partie.prepa?.lieux.map(l => l.image));
    const libres = cartes.filter(c => !prises.has(c));
    const img = prevu?.image || choisirCarte(libres, prevu?.type ?? tour.typeLieu) || choisirCarte(cartes, prevu?.type ?? tour.typeLieu);
    if (prevu) { prevu.visite = true; if (img) prevu.image = img; }
    majLieu(partie, tour.lieu, prevu?.decor.length ? prevu.decor : tour.rencontre.decor, tour.presents, undefined, img);
  }

  /** Jets d'abord, récit ensuite : l'IA ne peut pas raconter l'issue avant les dés. */
  async function jouerTour() {
    if (!partie || occupe || brouillon) return;
    const avant = JSON.stringify(partie);
    if (partie.seanceFinie) {
      const segments = reprendreSeance(partie);
      precedent = avant;
      if (voix) parler(segments);
      publier();
      return;
    }
    tourDeTable(partie);
    compterSilences(partie, presents);
    const actions = ouvrirTour(partie);
    precedent = avant;
    await travailler(async () => {
      if (!partie) return;
      if (!partie.prepa) await preparer();
      const resume = demanderResume(partie);
      if (resume) {
        // Sans résumé, la partie continue : seul l'historique ancien est moins précis.
        try { appliquerResume(partie, await demanderIa(resume), resume.jusque); } catch (e) { console.warn('Résumé impossible', e); }
      }
      if (actions.length) {
        const avis = await demanderIa(demanderArbitrage(partie, actions));
        const jets = lireJets(avis, partie);
        partie.attaque ||= lireAttaque(avis, partie);
        partie.depart ||= lireDepart(avis, partie);
        partie.confirmer = lireDanger(avis, partie);
        if (jets.length) { partie.jets = jets; return; }
      }
      await raconter();
    });
  }

  const refaire = () => travailler(raconter);

  async function travailler(tache: () => Promise<void>) {
    erreur = '';
    occupe = true;
    brouillon = null;
    reflechir(true);
    publier();
    try {
      await tache();
      occupe = false;
      reflechir(false);
      publier();
    } catch (e) {
      occupe = false;
      reflechir(false);
      annuler();
      pause = true;
      erreur = `${e} Le tour a été annulé et la partie mise en pause.`;
      return;
    }
    if (brouillon && !relire) valider(brouillon);
  }

  async function raconter() {
    if (!partie) return;
    if (!partie.combat && !partie.attaque && partie.calme >= SEUIL_CALME) partie.evenement ||= tirerEvenement(partie);
    let tour = lireTour(await demanderIa(demanderRecit(partie)), partie);
    if (controle && !partie.combat) { // en combat, le récit suit les dés : on garde le rythme
      const reproche = lireControle(await demanderIa(demanderControle(partie, tour)));
      if (reproche) tour = lireTour(await demanderIa(demanderRecit(partie, reproche)), partie);
    }
    brouillon = tour;
  }

  function valider(tour: TourIa) {
    if (!partie) return;
    brouillon = null;
    appliquerTour(partie, tour);
    if (partie.combat) apresRecit(partie, tour.finCombat);
    else {
      installerLieu(tour);
      lancerCombat(partie, tour.rencontre);
    }
    for (const { joueur, message } of tour.prives) invoke('ia_send', { joueur, event: 'prive', data: { message } }).catch(() => {});
    if (voix) parler(tour.segments);
    publier();
    if (partie.combat || questions.length) enchainer();
  }

  /** Revient avant le dernier tour sans perdre ce que les joueurs ont envoyé depuis. */
  function annuler() {
    if (!partie || !precedent || occupe) return;
    const p: Partie = JSON.parse(precedent);
    p.actions.push(...partie.actions);
    p.fiches = { ...partie.fiches, ...p.fiches };
    partie = p; precedent = null; brouillon = null;
    taire();
    publier();
  }

  function taire() {
    lecture++;
    audio?.pause();
  }

  /** Lit chaque segment avec la voix de celui qui parle. */
  async function parler(segments: Segment[]) {
    if (!partie) return;
    taire();
    const moi = lecture;
    const p = partie;
    // Toutes les voix sont préparées d'un coup : pas de blanc entre deux répliques.
    const liste = annoncer(segments);
    const sons = liste.map(s => synthesizeNeuralSpeech(s.texte, voixDe(p, s)));
    sons.forEach(s => s.catch(() => {}));
    try {
      for (const son of sons) {
        const url = await son;
        if (moi !== lecture) { URL.revokeObjectURL(url); return; }
        const a = audio = new Audio(url);
        await new Promise<void>((fini, rate) => {
          a.onended = a.onpause = () => fini();
          a.onerror = () => rate(new Error('lecture audio impossible'));
          a.play().catch(rate);
        });
        URL.revokeObjectURL(url);
        if (moi !== lecture) return;
      }
    } catch (e) { erreur = `Voix indisponible : ${e}`; }
  }
</script>

{#snippet segment(s: Segment)}
  <p class={s.qui === 'MJ' ? 'remarque' : s.qui === 'Narrateur' ? 'mj' : 'pnj'}>{#if s.qui !== 'Narrateur'}<strong>{s.qui}{s.qui === 'MJ' ? '' : ' dit :'}</strong>{' '}{/if}{s.qui === 'Narrateur' || s.qui === 'MJ' ? s.texte : `« ${s.texte} »`}</p>
{/snippet}

<!-- Ctrl+J ouvrirait le panneau de téléchargements de WebView2 -->
<svelte:window onkeydown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') e.preventDefault(); }} />

{#if installation}<OllamaOnboardingModal onClose={() => { installation = false; rafraichir(); }} />{/if}

<div class="ia">
  <header>
    <div><strong>Grimoire · MJ IA</strong>{#if partie}<span>{partie.titre}</span>{/if}</div>
    <div>
      {#if partie}<button onclick={quitter} disabled={occupe}>Changer de partie</button>{/if}
      <button onclick={versHumain} disabled={occupe}>Passer au MJ humain</button>
    </div>
  </header>
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}

  {#if !partie}
    <main class="accueil">
      <section>
        <h1>Parties du MJ IA</h1>
        <p class="doux">Ces parties sont séparées de tes campagnes : ni notes, ni personnages, ni téléphones en commun.</p>
        {#if !natif}<p>Le MJ IA a besoin de l'application de bureau Grimoire.</p>{/if}
        {#each parties as p (p.id)}
          <button class="partie" onclick={() => ouvrir(p.id)}>{p.titre}<small>{new Date(p.maj).toLocaleString('fr-FR')}</small></button>
        {:else}
          <p class="doux">Aucune partie pour l'instant.</p>
        {/each}
      </section>
      <form onsubmit={creer}>
        <h2>Nouvelle partie</h2>
        <p class="doux">Laisse tout vide si tu veux : le MJ choisit l'univers, l'histoire, les lieux, les PNJ et les combats, en secret, avant la première scène.</p>
        <label>Titre (facultatif) <input bind:value={form.titre} maxlength="80" placeholder="Le MJ en trouvera un" /></label>
        <label>Tes envies (facultatif) <textarea bind:value={form.univers} rows="3" maxlength="1500" placeholder="Enquête sombre dans une cité portuaire"></textarea></label>
        <label>Scénario secret (.md ou .txt, facultatif) <input type="file" accept=".md,.txt" onchange={lireScenario} /></label>
        <p class="doux">{form.fichier ? `${form.fichier} est chargé. Son contenu ne sera pas affiché.` : "Sans scénario, le MJ écrit le sien."}</p>
        <label>Règles
          <select bind:value={form.regles}>
            <option value="simple">Simples : d100 sous la compétence</option>
            <option value="warhammer">Warhammer, 2e édition simplifiée</option>
          </select>
        </label>
        <label>Caractère du MJ
          <select bind:value={form.caractere}>
            {#each Object.entries(CARACTERES) as [id, c]}<option value={id}>{c.nom}</option>{/each}
          </select>
        </label>
        <label>Modèle d'IA
          <select bind:value={form.modele} required>
            <option value="">{modeles.length ? 'Choisir un modèle' : 'Aucun modèle trouvé'}</option>
            {#each modeles as m}<option value={m}>{m}</option>{/each}
          </select>
          <small>Les petits modèles (moins de 8 milliards de paramètres) mènent mal une partie.</small>
        </label>
        <p class="doux">{cartes.length ? `Le MJ choisira ses plans parmi tes ${cartes.length} cartes${vision ? ', après les avoir regardées' : ', d\'après leurs noms'}.` : 'Donne tes cartes au MJ avant de commencer : il bâtira ses lieux dessus.'}</p>
        <button type="button" onclick={choisirDossier} disabled={!natif}>{cartes.length ? 'Changer de dossier de cartes' : 'Choisir le dossier de cartes'}</button>
        <button class="or" disabled={!natif || !form.modele}>Créer la partie</button>
        {#if natif}<button type="button" onclick={() => installation = true}>Installer un modèle</button>{/if}
      </form>
    </main>
  {:else}
    <main class="table">
      <section class="recit">
        {#if vue}<CarteCombat {vue} {image} />{/if}
        {#if !cartes.length}
          <p class="cartes">Grille simple. <button onclick={choisirDossier}>Utiliser mes vraies cartes</button></p>
        {:else if !partie.lieu?.image}
          <p class="cartes">
            <label>Pas d'image pour ce lieu :
              <select value="" onchange={(e) => changerCarte(e.currentTarget.value)} disabled={occupe}>
                <option value="">Choisir une carte</option>
                {#each cartes as c}<option value={c}>{c.slice(c.lastIndexOf('/') + 1)}</option>{/each}
              </select>
            </label>
          </p>
        {/if}
        <div class="journal" bind:this={zoneJournal}>
          {#each partie.journal as l}
            {#if l.segments}
              {#each l.segments as s}{@render segment(s)}{/each}
            {:else}
              <p class={l.type}>{['joueur', 'table', 'question'].includes(l.type) ? `${l.auteur}${l.type === 'table' ? ' (à la table)' : ''} : ${l.texte}` : l.texte}</p>
            {/if}
          {:else}
            <p class="doux">Quand tout le monde a rejoint la table, lance la première scène.</p>
          {/each}
          {#if brouillon}
            <div class="brouillon">
              <strong>À relire avant envoi</strong>
              {#each brouillon.segments as s}{@render segment(s)}{/each}
              <small>{brouillon.rencontre.ennemis.length ? 'Un combat va commencer. ' : ''}{brouillon.degats.length} blessure(s), {brouillon.soins.length} soin(s), {brouillon.prives.length} message(s) privé(s)</small>
              <div class="ligne">
                <button class="or" onclick={() => brouillon && valider(brouillon)}>Publier</button>
                <button onclick={refaire}>Refaire</button>
              </div>
            </div>
          {/if}
        </div>
        {#if microPret}
          <div class="ligne micro">
            <label>Qui parle
              <select bind:value={micro.qui}>
                {#each Object.keys(partie.fiches) as n}<option value={n}>{n}</option>{/each}
              </select>
            </label>
            <label>Pour
              <select bind:value={micro.mode}>
                <option value="action">agir</option><option value="parler">parler en personnage</option>
                <option value="table">discuter entre joueurs</option><option value="question">poser une question</option>
              </select>
            </label>
            <button class="parole" class:actif={ecoute === 'enregistre'} disabled={!Object.keys(partie.fiches).length || ecoute === 'transcrit'}
              onpointerdown={commencerMicro} onpointerup={finirMicro} onpointerleave={finirMicro}>
              {ecoute === 'enregistre' ? 'Je t’écoute… relâche pour envoyer' : ecoute === 'transcrit' ? 'Je transcris…' : 'Maintenir pour parler'}
            </button>
            {#if entendu}<span class="doux">{entendu}</span>{/if}
          </div>
        {/if}
        <div class="ligne commandes">
          <span aria-live="polite">{statut}</span>
          {#if joueurActif(partie)}<button onclick={passerJoueur} disabled={occupe || !!brouillon}>Passer {joueurActif(partie)}</button>{/if}
          <button class="or" onclick={jouerTour} disabled={occupe || !!brouillon || !!joueurActif(partie)}>{partie.seanceFinie ? `Commencer la séance ${partie.seance + 1}` : ouverture(partie) ? 'Lancer la première scène' : 'Au tour du MJ'}</button>
          <button onclick={annuler} disabled={occupe || !precedent}>Annuler le tour</button>
          <button onclick={terminerSeance} disabled={occupe || !!brouillon || !!partie.combat || partie.seanceFinie || ouverture(partie)}>Terminer la séance</button>
          <button onclick={() => { pause = !pause; publier(); enchainer(); }}>{pause ? 'Reprendre' : 'Pause'}</button>
        </div>
      </section>
      <aside>
        {#if serveur}
          <h2>Rejoindre la table</h2>
          <div class="qr">{@html serveur.qr_svg}</div>
          <code>{serveur.url}</code>
          <p class="doux">À ouvrir dans le navigateur du téléphone, pas dans le Compagnon.</p>
        {/if}
        <h2>Personnages</h2>
        {#each Object.entries(partie.fiches) as [nom, f] (nom)}
          <p><strong>{nom}</strong> · PV {f.pv}/{f.pvMax}{partie.regles === 'warhammer' ? `, Chance ${f.chance}, Destin ${f.destin}` : ''}<br /><small>{presents.includes(nom) ? 'connecté' : 'absent'}{partie.actions.some(a => a.joueur === nom) ? ', a agi' : ''}</small></p>
        {:else}<p class="doux">Personne pour l'instant.</p>{/each}
        <button onclick={() => { if (partie) { reposer(partie); publier(); } }} disabled={occupe || !!brouillon || !!partie.combat}>Repos jusqu'au lendemain</button>
        {#if !partie.combat}
          <form onsubmit={declencherCombat}>
            <h2>Lancer un combat</h2>
            <label>Ennemi <input bind:value={rencontre.nom} maxlength="30" /></label>
            <label>Force
              <select bind:value={rencontre.force}>{#each FORCES as f}<option value={f}>{f}</option>{/each}</select>
            </label>
            <label>Nombre <input type="number" min="1" max="6" required bind:value={rencontre.nombre} /></label>
            <label class="case"><input type="checkbox" bind:checked={rencontre.distance} /> Attaque à distance</label>
            <button disabled={occupe || !!brouillon}>Lancer le combat</button>
          </form>
        {/if}
        <h2>Carte</h2>
        {#if cartes.length}
          <label>Image du lieu
            <select value={partie.lieu?.image ?? ''} onchange={(e) => changerCarte(e.currentTarget.value)} disabled={occupe}>
              <option value="">Grille simple</option>
              {#each cartes as c}<option value={c}>{c.slice(c.lastIndexOf('/') + 1)}</option>{/each}
            </select>
          </label>
        {:else}
          <p class="doux">Choisis le dossier de tes cartes : Grimoire prendra une image adaptée à chaque lieu.</p>
        {/if}
        <button onclick={choisirDossier}>{cartes.length ? `Changer de dossier (${cartes.length} cartes)` : 'Choisir le dossier de cartes'}</button>
        <h2>Réglages</h2>
        <label>Modèle d'IA
          <select bind:value={partie.modele} onchange={publier} disabled={occupe}>
            {#if !modeles.includes(partie.modele)}<option value={partie.modele}>{partie.modele}</option>{/if}
            {#each modeles as m}<option value={m}>{m}</option>{/each}
          </select>
        </label>
        <label>Caractère du MJ
          <select bind:value={partie.caractere} onchange={publier}>
            {#each Object.entries(CARACTERES) as [id, c]}<option value={id}>{c.nom}</option>{/each}
          </select>
        </label>
        <label class="case"><input type="checkbox" bind:checked={controle} /> Vérifier les secrets (plus lent)</label>
        <label class="case"><input type="checkbox" bind:checked={relire} /> Relire avant envoi</label>
        <label class="case"><input type="checkbox" bind:checked={voix} /> Lire à voix haute</label>
        <p class="doux">La voix envoie la narration au service en ligne de Microsoft. Le reste tourne sur ce PC.</p>
      </aside>
    </main>
  {/if}
</div>

<style>
  .ia { height: 100vh; display: flex; flex-direction: column; background: var(--bg-primary); }
  header { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 20px; background: var(--bg-secondary); border-bottom: 1px solid var(--border); }
  header strong { color: var(--accent); margin-right: 14px; }
  h1 { font-size: 24px; margin: 0 0 8px; } h2 { font-size: 16px; margin: 18px 0 8px; }
  button, input, textarea, select { padding: 8px 12px; border-radius: 6px; font-size: 14px; }
  input:not([type='checkbox']), textarea, select { width: 100%; box-sizing: border-box; }
  button:disabled { opacity: 0.5; cursor: default; }
  .or { background: var(--accent); color: var(--bg-primary); font-weight: 700; }
  .or:hover { background: var(--accent-hover); }
  .doux, small { color: #94a3b8; font-size: 13px; }
  .erreur { margin: 0; padding: 10px 20px; background: #451a1a; color: #fecaca; }
  .accueil { flex: 1; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 40px; padding: 32px; max-width: 1000px; width: 100%; box-sizing: border-box; margin: 0 auto; align-content: start; }
  form { display: grid; gap: 12px; } form h2, form p { margin: 0; }
  label { display: grid; gap: 4px; font-size: 14px; }
  .case { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
  .partie { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; margin-top: 8px; padding: 12px; text-align: left; }
  .table { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 280px; }
  .recit { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
  .journal { flex: 1; overflow-y: auto; padding: 28px max(28px, calc(50% - 360px)); font-size: 18px; line-height: 1.65; }
  .journal p { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 16px; }
  .journal .joueur { color: var(--accent-secondary); }
  .journal .table, .journal .question { color: #94a3b8; font-size: 15px; }
  .journal .reponse { color: #a5b4fc; font-size: 16px; }
  .journal .remarque { color: #a5b4fc; font-style: italic; }
  .journal .systeme { color: #94a3b8; font-size: 15px; }
  .brouillon { border: 1px solid var(--accent); border-radius: 8px; padding: 16px; }
  .ligne { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; }
  .cartes { margin: 0; padding: 8px 20px; text-align: center; background: var(--bg-secondary); border-bottom: 1px solid var(--border); font-size: 14px; }
  .cartes label { display: inline-flex; align-items: center; gap: 8px; }
  .cartes select { width: 260px; }
  .commandes { margin: 0; padding: 12px 20px; border-top: 1px solid var(--border); background: var(--bg-secondary); }
  .commandes span { flex: 1; min-width: 180px; }
  .micro { margin: 0; padding: 8px 20px; border-top: 1px solid var(--border); background: var(--bg-secondary); }
  .micro label { display: flex; align-items: center; gap: 6px; }
  .micro select { width: auto; }
  .micro span { flex: 1; min-width: 160px; }
  .parole { touch-action: none; user-select: none; }
  .parole.actif { background: #b91c1c; color: #fff; }
  aside { overflow-y: auto; padding: 4px 18px 18px; border-left: 1px solid var(--border); background: var(--bg-secondary); }
  .qr { background: #fff; padding: 10px; width: 160px; border-radius: 6px; margin-bottom: 8px; }
  .qr :global(svg) { width: 100%; height: auto; display: block; }
</style>
