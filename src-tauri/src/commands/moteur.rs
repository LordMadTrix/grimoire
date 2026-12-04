// ── Moteur IA embarqué (llama.cpp) ───────────────────────────────────────────
// Grimoire lance son propre llama-server, sur un port libre, protégé par une clé,
// et l'arrête avec lui. Ollama n'est plus qu'un repli (voir ai.rs).

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Mutex;
use tokio::time::{sleep, Duration, Instant};

#[derive(Serialize, Deserialize, Clone)]
pub struct MessageIa { pub role: String, pub content: String }

#[derive(Clone, Debug, PartialEq)]
pub struct Modele { pub nom: String, pub chemin: PathBuf }

pub enum Echec {
    /// Le moteur n'a pas pu charger ce modèle : Ollama peut prendre le relais.
    Demarrage(String),
    Reponse(String),
}

struct Actif { enfant: tokio::process::Child, modele: PathBuf, url: String, cle: String }

static ACTIF: OnceLock<Mutex<Option<Actif>>> = OnceLock::new();

// ── Fichiers ─────────────────────────────────────────────────────────────────

/// Exécutable embarqué, ou None si cette version de Grimoire n'en a pas.
pub fn binaire(app: &AppHandle) -> Option<PathBuf> {
    let nom = if cfg!(windows) { "llama-server.exe" } else { "llama-server" };
    let p = app.path().resource_dir().ok()?.join("llama").join(nom);
    // Windows renvoie parfois un chemin « \\?\ » que llama.cpp gère mal.
    let p = p.to_str().and_then(|s| s.strip_prefix(r"\\?\")).map(PathBuf::from).unwrap_or(p);
    p.is_file().then_some(p)
}

fn dossier_modeles(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("modeles-ia");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn modeles_gguf(dossier: &Path) -> Vec<Modele> {
    let mut v: Vec<Modele> = std::fs::read_dir(dossier).into_iter().flatten().flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|e| e.eq_ignore_ascii_case("gguf")))
        .filter_map(|p| Some(Modele { nom: p.file_stem()?.to_str()?.to_string(), chemin: p }))
        .collect();
    v.sort_by(|a, b| a.nom.cmp(&b.nom));
    v
}

/// Modèles déjà téléchargés par Ollama, lus sur le disque sans lancer Ollama.
fn modeles_ollama(racine: &Path) -> Vec<Modele> {
    let manifestes = racine.join("manifests");
    let mut v = vec![];
    for e in walkdir::WalkDir::new(&manifestes).sort_by_file_name().into_iter().flatten().filter(|e| e.file_type().is_file()) {
        let Ok(rel) = e.path().strip_prefix(&manifestes) else { continue };
        let parties: Vec<&str> = rel.iter().filter_map(|s| s.to_str()).collect();
        let nom = match parties.as_slice() {
            ["registry.ollama.ai", "library", m, tag] => format!("{m}:{tag}"),
            ["registry.ollama.ai", ns, m, tag] => format!("{ns}/{m}:{tag}"),
            [hote, ns, m, tag] => format!("{hote}/{ns}/{m}:{tag}"),
            _ => continue,
        };
        if nom.contains("embed") { continue; } // ne sait pas écrire
        let Some(json) = std::fs::read_to_string(e.path()).ok().and_then(|c| serde_json::from_str::<serde_json::Value>(&c).ok()) else { continue };
        let empreinte = json["layers"].as_array().into_iter().flatten()
            .find(|l| l["mediaType"] == "application/vnd.ollama.image.model")
            .and_then(|l| l["digest"].as_str());
        if let Some(d) = empreinte {
            let chemin = racine.join("blobs").join(d.replace(':', "-"));
            if chemin.is_file() { v.push(Modele { nom, chemin }); }
        }
    }
    v
}

pub fn modeles(app: &AppHandle) -> Vec<Modele> {
    if binaire(app).is_none() { return vec![]; }
    let mut v = dossier_modeles(app).map(|d| modeles_gguf(&d)).unwrap_or_default();
    let ollama = std::env::var_os("OLLAMA_MODELS").map(PathBuf::from)
        .or_else(|| app.path().home_dir().ok().map(|h| h.join(".ollama").join("models")));
    if let Some(d) = ollama { v.extend(modeles_ollama(&d)); }
    v
}

// ── Processus ────────────────────────────────────────────────────────────────

/// Rattache le moteur à Grimoire : Windows le ferme avec lui, même après un plantage.
#[cfg(windows)]
fn lier_a_grimoire(enfant: &tokio::process::Child) {
    use windows_sys::Win32::System::JobObjects::*;
    static JOB: OnceLock<usize> = OnceLock::new();
    // Le handle du job reste ouvert exprès jusqu'à la fin de Grimoire.
    let job = *JOB.get_or_init(|| unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info as *const _ as *const _,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32);
        job as usize
    });
    if let Some(h) = enfant.raw_handle() {
        if unsafe { AssignProcessToJobObject(job as _, h as _) } == 0 {
            log::warn!("Moteur IA non rattaché à Grimoire");
        }
    }
}
#[cfg(not(windows))]
fn lier_a_grimoire(_: &tokio::process::Child) {}

/// Les sockets de tokio sont héritables sous Windows : un programme lancé par Grimoire en
/// reçoit une copie et garde les ports (7438, 7440) occupés après l'arrêt du serveur.
/// À appeler juste avant de lancer un programme qui reste ouvert. Seuls les sockets sont
/// touchés, pas les entrées/sorties d'un autre lancement en cours.
#[cfg(windows)]
pub(crate) fn proteger_sockets() {
    use windows_sys::Win32::Foundation::{GetHandleInformation, SetHandleInformation, HANDLE, HANDLE_FLAG_INHERIT};
    use windows_sys::Win32::Networking::WinSock::{getsockopt, SOCKET, SOL_SOCKET, SO_TYPE};
    for h in (4..0x10000usize).step_by(4) {
        unsafe {
            let mut drapeaux = 0u32;
            if GetHandleInformation(h as HANDLE, &mut drapeaux) == 0 || drapeaux & HANDLE_FLAG_INHERIT == 0 { continue; }
            let (mut genre, mut taille) = (0i32, 4i32);
            if getsockopt(h as SOCKET, SOL_SOCKET, SO_TYPE, &mut genre as *mut i32 as *mut u8, &mut taille) == 0 {
                SetHandleInformation(h as HANDLE, HANDLE_FLAG_INHERIT, 0);
            }
        }
    }
}
#[cfg(not(windows))]
pub(crate) fn proteger_sockets() {}

async fn demarrer(bin: &Path, modele: &Path, mmproj: Option<&Path>, journal: &Path) -> Result<Actif, String> {
    let port = std::net::TcpListener::bind("127.0.0.1:0").and_then(|l| l.local_addr()).map_err(|e| e.to_string())?.port();
    let cle = uuid::Uuid::new_v4().to_string();
    let sortie = std::fs::File::create(journal).map_err(|e| e.to_string())?;
    let mut cmd = tokio::process::Command::new(bin);
    cmd.arg("-m").arg(modele)
        .args(["--host", "127.0.0.1", "--port", &port.to_string(), "-c", "16384", "-np", "1",
               "--jinja", "--reasoning", "off", "--no-ui", "--sleep-idle-seconds", "600"])
        .env("LLAMA_API_KEY", &cle)
        .stdin(std::process::Stdio::null())
        .stdout(sortie.try_clone().map_err(|e| e.to_string())?)
        .stderr(sortie)
        .kill_on_drop(true);
    if let Some(v) = mmproj { cmd.arg("--mmproj").arg(v); }
    if let Some(d) = bin.parent() { cmd.current_dir(d); }
    #[cfg(windows)]
    cmd.creation_flags(0x08000000); // pas de fenêtre console
    proteger_sockets();
    let mut enfant = cmd.spawn().map_err(|e| format!("Lancement du moteur impossible : {e}"))?;
    lier_a_grimoire(&enfant);

    let url = format!("http://127.0.0.1:{port}");
    let client = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(2)).build().map_err(|e| e.to_string())?;
    let limite = Instant::now() + Duration::from_secs(180);
    loop {
        if let Ok(Some(code)) = enfant.try_wait() {
            return Err(format!("Le moteur n'a pas pu charger ce modèle ({code}). Détails : {}", journal.display()));
        }
        if client.get(format!("{url}/health")).send().await.is_ok_and(|r| r.status().is_success()) { break; }
        if Instant::now() > limite { return Err("Le modèle met trop de temps à se charger.".into()); }
        sleep(Duration::from_millis(250)).await;
    }
    Ok(Actif { enfant, modele: modele.to_path_buf(), url, cle })
}

/// Une réponse à la fois : le verrou est tenu pendant toute la génération, pour
/// qu'un changement de modèle n'interrompe pas une réponse en cours.
async fn generer(bin: &Path, modele: &Path, mmproj: Option<&Path>, journal: &Path, messages: serde_json::Value, temperature: f32, schema: Option<&serde_json::Value>) -> Result<String, Echec> {
    let mut actif = ACTIF.get_or_init(Default::default).lock().await;
    let pret = actif.as_mut().is_some_and(|a| a.modele == modele && matches!(a.enfant.try_wait(), Ok(None)));
    if !pret {
        if let Some(mut ancien) = actif.take() { let _ = ancien.enfant.kill().await; }
        *actif = Some(demarrer(bin, modele, mmproj, journal).await.map_err(Echec::Demarrage)?);
    }
    let Some(a) = actif.as_ref() else { return Err(Echec::Demarrage("Moteur absent".into())) };

    let mut corps = serde_json::json!({ "messages": messages, "temperature": temperature, "max_tokens": 8192 });
    if let Some(s) = schema {
        corps["response_format"] = serde_json::json!({ "type": "json_schema", "json_schema": { "name": "reponse", "schema": s } });
    }
    let erreur = |e: reqwest::Error| Echec::Reponse(format!("Moteur IA : {e}"));
    let client = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(300)).build().map_err(erreur)?;
    let rep: serde_json::Value = client.post(format!("{}/v1/chat/completions", a.url)).bearer_auth(&a.cle)
        .json(&corps).send().await.map_err(erreur)?.json().await.map_err(erreur)?;
    if let Some(m) = rep.pointer("/error/message").and_then(|m| m.as_str()) {
        return Err(Echec::Reponse(format!("Moteur IA : {m}")));
    }
    // Un texte coupé ne doit jamais passer pour complet : il pourrait remplacer une note.
    if rep.pointer("/choices/0/finish_reason").and_then(|r| r.as_str()) == Some("length") {
        return Err(Echec::Reponse("La réponse est trop longue et a été coupée. Sélectionnez un passage plus court.".into()));
    }
    rep.pointer("/choices/0/message/content").and_then(|c| c.as_str()).map(String::from)
        .ok_or_else(|| Echec::Reponse("Réponse vide du modèle.".into()))
}

pub async fn repondre(app: &AppHandle, modele: &Modele, messages: &[MessageIa], schema: Option<&serde_json::Value>) -> Result<String, Echec> {
    let bin = binaire(app).ok_or_else(|| Echec::Demarrage("Moteur absent".into()))?;
    let journal = dossier_modeles(app).map_err(Echec::Demarrage)?.join("moteur.log");
    generer(&bin, &modele.chemin, None, &journal, serde_json::json!(messages), 0.8, schema).await
}

/// Modèle de vision (poids, projecteur), rangé à part : il ne doit pas être proposé comme MJ.
fn modele_vision(app: &AppHandle) -> Option<(PathBuf, PathBuf)> {
    let d = dossier_modeles(app).ok()?.join("vision");
    let (poids, projecteur) = (d.join("Qwen3VL-4B-Instruct-Q4_K_M.gguf"), d.join("mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf"));
    (binaire(app).is_some() && poids.is_file() && projecteur.is_file()).then_some((poids, projecteur))
}

pub fn vision_dispo(app: &AppHandle) -> bool { modele_vision(app).is_some() }

/// Décrit des images (URL « data: »). Température basse : il doit regarder, pas inventer.
pub async fn voir(app: &AppHandle, images: &[String], texte: &str, schema: &serde_json::Value) -> Result<String, String> {
    let (poids, projecteur) = modele_vision(app).ok_or("Modèle de vision absent")?;
    let bin = binaire(app).ok_or("Moteur absent")?;
    if images.iter().any(|i| !i.starts_with("data:image/")) { return Err("Image invalide".into()); }
    let mut contenu: Vec<serde_json::Value> = images.iter()
        .map(|u| serde_json::json!({ "type": "image_url", "image_url": { "url": u } })).collect();
    contenu.push(serde_json::json!({ "type": "text", "text": texte }));
    let journal = dossier_modeles(app)?.join("vision.log");
    generer(&bin, &poids, Some(&projecteur), &journal, serde_json::json!([{ "role": "user", "content": contenu }]), 0.1, Some(schema)).await
        .map_err(|e| match e { Echec::Demarrage(m) | Echec::Reponse(m) => m })
}

// ── Téléchargement des modèles ───────────────────────────────────────────────

/// (identifiant = nom du fichier, dépôt et révision Hugging Face, SHA-256). Licence Apache 2.0.
const CATALOGUE: &[(&str, &str, &str)] = &[
    ("Qwen3-4B-Instruct-2507-Q4_K_M", "unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9",
     "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597"),
    ("Qwen3-8B-Q4_K_M", "Qwen/Qwen3-8B-GGUF/resolve/7c41481f57cb95916b40956ab2f0b139b296d974",
     "d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785"),
    ("Qwen3-14B-Q4_K_M", "Qwen/Qwen3-14B-GGUF/resolve/530227a7d994db8eca5ab5ced2fb692b614357fd",
     "500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0"),
];

pub fn au_catalogue(id: &str) -> bool { CATALOGUE.iter().any(|(n, _, _)| *n == id) }

/// Même événement de progression que le téléchargement Ollama.
pub async fn telecharger(app: &AppHandle, id: &str) -> Result<(), String> {
    use futures_util::StreamExt;
    use sha2::{Digest, Sha256};
    use tokio::io::AsyncWriteExt;
    let (nom, depot, attendu) = CATALOGUE.iter().find(|(n, _, _)| *n == id).ok_or("Modèle inconnu")?;
    let cible = dossier_modeles(app)?.join(format!("{nom}.gguf"));
    if cible.is_file() { return Ok(()); }
    let partiel = cible.with_extension("part");
    let client = reqwest::Client::builder().connect_timeout(Duration::from_secs(20)).read_timeout(Duration::from_secs(60))
        .build().map_err(|e| e.to_string())?;
    let rep = client.get(format!("https://huggingface.co/{depot}/{nom}.gguf")).send().await
        .and_then(|r| r.error_for_status()).map_err(|e| format!("Téléchargement impossible : {e}"))?;
    let total = rep.content_length().unwrap_or(0);

    let recu = async {
        let mut fichier = tokio::fs::File::create(&partiel).await.map_err(|e| e.to_string())?;
        let (mut somme, mut fait, mut signale) = (Sha256::new(), 0u64, Instant::now());
        let mut flux = rep.bytes_stream();
        while let Some(m) = flux.next().await {
            let m = m.map_err(|e| format!("Téléchargement interrompu : {e}"))?;
            fichier.write_all(&m).await.map_err(|e| format!("Écriture impossible : {e}"))?;
            somme.update(&m);
            fait += m.len() as u64;
            if signale.elapsed() > Duration::from_millis(300) {
                signale = Instant::now();
                let _ = app.emit("ollama-pull-progress", serde_json::json!({ "total": total, "completed": fait }));
            }
        }
        fichier.flush().await.map_err(|e| e.to_string())?;
        if hex::encode(somme.finalize()) != *attendu { return Err("Fichier corrompu : empreinte incorrecte.".to_string()); }
        Ok(())
    }.await;
    if let Err(e) = recu {
        let _ = std::fs::remove_file(&partiel);
        return Err(e);
    }
    std::fs::rename(&partiel, &cible).map_err(|e| e.to_string())?;
    let _ = app.emit("ollama-pull-progress", serde_json::json!({ "status": "success" }));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn les_modeles_ollama_sont_lus_sur_le_disque() {
        let d = std::env::temp_dir().join(format!("grimoire-m-{}", uuid::Uuid::new_v4()));
        let ecrire = |rel: &str, c: &str| { let p = d.join(rel); std::fs::create_dir_all(p.parent().unwrap()).unwrap(); std::fs::write(p, c).unwrap(); };
        let manifeste = |h: &str| format!(r#"{{"layers":[{{"mediaType":"application/vnd.ollama.image.model","digest":"sha256:{h}"}}]}}"#);
        ecrire("manifests/registry.ollama.ai/library/qwen3/4b", &manifeste("aa"));
        ecrire("manifests/registry.ollama.ai/bob/truc/latest", &manifeste("aa"));
        ecrire("manifests/registry.ollama.ai/library/absent/1b", &manifeste("bb"));
        ecrire("manifests/registry.ollama.ai/library/qwen3-embedding/1b", &manifeste("aa"));
        ecrire("blobs/sha256-aa", "x");
        let noms: Vec<_> = modeles_ollama(&d).into_iter().map(|m| m.nom).collect();
        assert_eq!(noms, ["bob/truc:latest", "qwen3:4b"]);
        assert!(modeles_ollama(&d.join("rien")).is_empty());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn un_programme_lance_ne_garde_pas_les_ports() {
        let essai = |proteger: bool| async move {
            let l = tokio::net::TcpListener::bind("0.0.0.0:0").await.unwrap();
            let adresse = l.local_addr().unwrap();
            if proteger { proteger_sockets(); }
            let mut enfant = std::process::Command::new("ping").args(["-n", "20", "127.0.0.1"])
                .stdout(std::process::Stdio::null()).spawn().unwrap();
            drop(l);
            sleep(Duration::from_millis(200)).await;
            let libre = tokio::net::TcpListener::bind(adresse).await.is_ok();
            let _ = enfant.kill();
            let _ = enfant.wait();
            libre
        };
        assert!(!essai(false).await, "le défaut n'existe plus : proteger_sockets est peut-être inutile");
        assert!(essai(true).await, "port encore occupé");
    }

    /// Essai réel : GRIMOIRE_TEST_GGUF=<modèle> cargo test --lib moteur -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn essai_reel() {
        let modele = PathBuf::from(std::env::var("GRIMOIRE_TEST_GGUF").expect("GRIMOIRE_TEST_GGUF"));
        let bin = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/llama/llama-server.exe");
        let journal = std::env::temp_dir().join("grimoire-moteur-test.log");
        let q = |t: &str| vec![MessageIa { role: "user".into(), content: t.into() }];
        let schema = serde_json::json!({ "type": "object", "properties": { "ville": { "type": "string" } }, "required": ["ville"] });
        for _ in 0..2 {
            let t = Instant::now();
            let r = match generer(&bin, &modele, None, &journal, serde_json::json!(q("Capitale de la France ?")), 0.8, Some(&schema)).await {
                Ok(r) => r,
                Err(Echec::Demarrage(e)) | Err(Echec::Reponse(e)) => panic!("{e}"),
            };
            println!("{:?} {r}", t.elapsed());
            let v: serde_json::Value = serde_json::from_str(&r).unwrap();
            assert!(v["ville"].as_str().unwrap().contains("Paris"));
        }
        let a = ACTIF.get().unwrap().lock().await;
        let sans_cle = reqwest::Client::new().post(format!("{}/v1/chat/completions", a.as_ref().unwrap().url)).body("{}").send().await.unwrap();
        assert_eq!(sans_cle.status(), 401);
        println!("pid {:?}", a.as_ref().unwrap().enfant.id());
    }
}
