// ── Mode « MJ IA » ───────────────────────────────────────────────────────────
// Volontairement indépendant du reste : ni coffre, ni index de notes, ni Hub
// Mobile (player_server). Les parties IA ont leur dossier, leur port et leur
// page joueur, pour ne jamais se mélanger aux campagnes menées par un humain.

use axum::{
    extract::ws::{Message, WebSocket, WebSocketUpgrade},
    response::{Html, IntoResponse},
    routing::get,
    Router,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, net::SocketAddr, path::{Path, PathBuf}, sync::OnceLock};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, oneshot, Mutex};
use tokio::time::{timeout, Duration};

use super::moteur::{self, MessageIa};
use super::player_server::{generate_qr_svg, local_ip};

const IA_PORT: u16 = 7440;
const PAGE_JOUEUR: &str = include_str!("joueur_ia.html");

// ── Parties sur disque ───────────────────────────────────────────────────────

/// Seuls [a-z0-9-] sont admis : impossible de sortir du dossier des parties IA.
fn id_valide(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

fn fichier_partie(dossier: &Path, id: &str) -> Result<PathBuf, String> {
    if !id_valide(id) { return Err("Identifiant de partie invalide".into()); }
    Ok(dossier.join(format!("{id}.json")))
}

fn dossier_parties(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("parties-ia");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn ecrire_partie(dossier: &Path, id: &str, contenu: &str) -> Result<(), String> {
    let cible = fichier_partie(dossier, id)?;
    let tmp = cible.with_extension("json.tmp");
    std::fs::write(&tmp, contenu).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &cible).map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct PartieResume { id: String, titre: String, maj: String }

#[tauri::command]
pub fn ia_list_parties(app: AppHandle) -> Result<Vec<PartieResume>, String> {
    let mut parties = vec![];
    for entree in std::fs::read_dir(dossier_parties(&app)?).map_err(|e| e.to_string())?.flatten() {
        let chemin = entree.path();
        if chemin.extension().and_then(|e| e.to_str()) != Some("json") { continue; }
        let Some(id) = chemin.file_stem().and_then(|s| s.to_str()) else { continue };
        let Ok(brut) = std::fs::read_to_string(&chemin) else { continue };
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&brut) else { continue };
        let champ = |c: &str| v.get(c).and_then(|x| x.as_str()).unwrap_or("").to_string();
        parties.push(PartieResume { id: id.to_string(), titre: champ("titre"), maj: champ("maj") });
    }
    parties.sort_by(|a, b| b.maj.cmp(&a.maj));
    Ok(parties)
}

#[tauri::command]
pub fn ia_load_partie(app: AppHandle, id: String) -> Result<String, String> {
    std::fs::read_to_string(fichier_partie(&dossier_parties(&app)?, &id)?).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn ia_save_partie(app: AppHandle, id: String, contenu: String) -> Result<(), String> {
    ecrire_partie(&dossier_parties(&app)?, &id, &contenu)
}

// ── Modèle local ─────────────────────────────────────────────────────────────

/// Conversation complète avec réponse contrainte par un schéma JSON.
/// Contrairement à ask_ollama, aucun repli silencieux sur un autre modèle.
#[tauri::command]
pub async fn ia_ask(app: AppHandle, model: String, messages: Vec<MessageIa>, schema: serde_json::Value) -> Result<String, String> {
    if let Some(m) = moteur::modeles(&app).iter().find(|m| m.nom == model) {
        match moteur::repondre(&app, m, &messages, Some(&schema)).await {
            Ok(r) => return Ok(r),
            Err(moteur::Echec::Reponse(e)) => return Err(e),
            Err(moteur::Echec::Demarrage(e)) => {
                log::warn!("Moteur embarqué : {e}");
                if super::ai::find_ollama_binary(Some(&app)).is_none() { return Err(e); }
            }
        }
    }
    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| e.to_string())?;
    let host = super::ai::ensure_ollama_running(Some(&app), &client).await?;
    let corps = serde_json::json!({
        "model": model, "messages": messages, "stream": false, "think": false, "format": schema,
        "options": { "num_ctx": 16384, "temperature": 0.8 }
    });
    let rep: serde_json::Value = client.post(format!("{host}/api/chat")).json(&corps).send().await
        .map_err(|e| format!("Connexion à Ollama impossible : {e}"))?
        .json().await.map_err(|e| format!("Réponse d'Ollama illisible : {e}"))?;
    if let Some(err) = rep.get("error").and_then(|e| e.as_str()) {
        return Err(format!("Ollama : {err}"));
    }
    rep.pointer("/message/content").and_then(|c| c.as_str()).map(String::from)
        .ok_or_else(|| "Réponse vide du modèle".into())
}

#[tauri::command]
pub fn ia_vision_dispo(app: AppHandle) -> bool { moteur::vision_dispo(&app) }

#[tauri::command]
pub async fn ia_voir(app: AppHandle, images: Vec<String>, texte: String, schema: serde_json::Value) -> Result<String, String> {
    moteur::voir(&app, &images, &texte, &schema).await
}

// ── Serveur des téléphones ───────────────────────────────────────────────────

#[derive(Serialize, Deserialize)]
struct Enveloppe { event: String, #[serde(default)] data: serde_json::Value }

struct Client { conn: String, tx: mpsc::UnboundedSender<String> }

#[derive(Default)]
struct Serveur {
    /// Clé : nom en minuscules.
    clients: Mutex<HashMap<String, Client>>,
    /// Nom → jeton du téléphone : empêche de prendre le personnage d'un autre.
    jetons: Mutex<HashMap<String, String>>,
    arret: Mutex<Option<oneshot::Sender<()>>>,
    /// Image du lieu actuel (JPEG), servie aux téléphones.
    carte: Mutex<Vec<u8>>,
    /// Vers l'écran du MJ. Une fonction, pas un AppHandle : les tests restent sans interface graphique.
    vers_ecran: Mutex<Option<Box<dyn Fn(serde_json::Value) + Send + Sync>>>,
}

static SERVEUR: OnceLock<Serveur> = OnceLock::new();
fn serveur() -> &'static Serveur { SERVEUR.get_or_init(Serveur::default) }

async fn vers_mj(joueur: &str, event: &str, data: serde_json::Value) {
    if let Some(envoyer) = serveur().vers_ecran.lock().await.as_ref() {
        envoyer(serde_json::json!({ "joueur": joueur, "event": event, "data": data }));
    }
}

fn routeur() -> Router {
    Router::new()
        .route("/", get(|| async { Html(PAGE_JOUEUR) }))
        .route("/carte", get(|| async {
            ([("content-type", "image/jpeg"), ("cache-control", "max-age=86400")], serveur().carte.lock().await.clone())
        }))
        .route("/ws", get(|ws: WebSocketUpgrade| async { ws.on_upgrade(gerer_ws).into_response() }))
}

#[tauri::command]
pub async fn ia_set_carte(image: Vec<u8>) -> Result<(), String> {
    *serveur().carte.lock().await = image;
    Ok(())
}

/// Images de cartes d'un dossier choisi par l'utilisateur, en chemins relatifs.
#[tauri::command]
pub fn ia_list_cartes(dossier: String) -> Result<Vec<String>, String> {
    let base = Path::new(&dossier);
    if !base.is_dir() { return Err("dossier introuvable".into()); }
    Ok(walkdir::WalkDir::new(base).max_depth(6).sort_by_file_name().into_iter().flatten()
        .filter(|e| e.file_type().is_file())
        .filter(|e| e.path().extension().and_then(|x| x.to_str())
            .is_some_and(|x| ["jpg", "jpeg", "png", "webp"].contains(&x.to_lowercase().as_str())))
        // Au-delà de 40 Mo, l'image est trop lente à ouvrir en cours de partie.
        .filter(|e| e.metadata().is_ok_and(|m| m.len() < 40_000_000))
        .filter_map(|e| Some(e.path().strip_prefix(base).ok()?.to_str()?.replace('\\', "/")))
        .take(5000).collect())
}

#[derive(Serialize)]
pub struct IaServerInfo { url: String, qr_svg: String }

#[tauri::command]
pub async fn ia_server_start(app: AppHandle) -> Result<IaServerInfo, String> {
    ia_server_stop().await?;
    *serveur().vers_ecran.lock().await = Some(Box::new(move |v| { let _ = app.emit_to("main", "ia-joueur", v); }));
    let router = routeur();
    let addr = SocketAddr::from(([0, 0, 0, 0], IA_PORT));
    // Le port met un instant à se libérer après un arrêt.
    let mut essais = 0;
    let listener = loop {
        match tokio::net::TcpListener::bind(addr).await {
            Ok(l) => break l,
            Err(e) if essais >= 10 => return Err(format!("Port {IA_PORT} indisponible : {e}")),
            Err(_) => { essais += 1; tokio::time::sleep(Duration::from_millis(100)).await; }
        }
    };
    let (tx, rx) = oneshot::channel::<()>();
    *serveur().arret.lock().await = Some(tx);
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(listener, router).with_graceful_shutdown(async { let _ = rx.await; }).await;
    });
    let url = format!("http://{}:{}", local_ip().unwrap_or_else(|| "127.0.0.1".into()), IA_PORT);
    Ok(IaServerInfo { qr_svg: generate_qr_svg(&url), url })
}

#[tauri::command]
pub async fn ia_server_stop() -> Result<(), String> {
    if let Some(tx) = serveur().arret.lock().await.take() { let _ = tx.send(()); }
    // Supprimer les émetteurs ferme les connexions ouvertes.
    serveur().clients.lock().await.clear();
    serveur().jetons.lock().await.clear();
    Ok(())
}

/// Envoie à un joueur, ou à tous si `joueur` est absent.
#[tauri::command]
pub async fn ia_send(joueur: Option<String>, event: String, data: serde_json::Value) -> Result<(), String> {
    let msg = serde_json::to_string(&Enveloppe { event, data }).map_err(|e| e.to_string())?;
    for (nom, c) in serveur().clients.lock().await.iter() {
        if joueur.as_ref().map_or(true, |j| &j.to_lowercase() == nom) { let _ = c.tx.send(msg.clone()); }
    }
    Ok(())
}

async fn refuser(mut socket: WebSocket, raison: &str) {
    let msg = serde_json::json!({ "event": "refus", "data": { "message": raison } }).to_string();
    let _ = socket.send(Message::Text(msg)).await;
}

async fn gerer_ws(mut socket: WebSocket) {
    let Ok(Some(Ok(Message::Text(brut)))) = timeout(Duration::from_secs(20), socket.recv()).await else { return };
    let Ok(env) = serde_json::from_str::<Enveloppe>(&brut) else { return };
    if env.event != "join" { return; }
    let texte = |c: &str| env.data.get(c).and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let nom: String = texte("nom").chars().filter(|c| !c.is_control()).take(32).collect();
    let jeton = texte("jeton");
    if nom.is_empty() || jeton.is_empty() { return refuser(socket, "Choisis un nom.").await; }
    let cle = nom.to_lowercase();
    let pris = {
        let mut jetons = serveur().jetons.lock().await;
        jetons.entry(cle.clone()).or_insert_with(|| jeton.clone()) != &jeton
    };
    if pris { return refuser(socket, "Ce nom est déjà utilisé par un autre téléphone.").await; }

    let conn = uuid::Uuid::new_v4().to_string();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    serveur().clients.lock().await.insert(cle.clone(), Client { conn: conn.clone(), tx });
    vers_mj(&nom, "join", serde_json::Value::Null).await;

    loop {
        tokio::select! {
            sortant = rx.recv() => match sortant {
                Some(t) => if socket.send(Message::Text(t)).await.is_err() { break },
                None => break, // serveur arrêté ou reconnexion du même joueur
            },
            entrant = socket.recv() => match entrant {
                Some(Ok(Message::Text(t))) => if let Ok(e) = serde_json::from_str::<Enveloppe>(&t) {
                    if matches!(e.event.as_str(), "fiche" | "action" | "jet" | "trancher" | "destin" | "combat" | "table" | "question") { vers_mj(&nom, &e.event, e.data).await; }
                },
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                _ => {}
            }
        }
    }
    let parti = {
        let mut clients = serveur().clients.lock().await;
        let actuel = clients.get(&cle).map_or(false, |c| c.conn == conn);
        if actuel { clients.remove(&cle); }
        actuel
    };
    if parti { vers_mj(&nom, "leave", serde_json::Value::Null).await; }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn une_partie_ne_sort_jamais_de_son_dossier() {
        for id in ["", "../campagne", "a/b", "a\\b", "C:", "..", "A"] {
            assert!(fichier_partie(Path::new("x"), id).is_err(), "devrait refuser {id}");
        }
        assert!(fichier_partie(Path::new("x"), "crypte-12").is_ok());
    }

    #[test]
    fn deux_parties_restent_separees() {
        let dir = std::env::temp_dir().join(format!("grimoire-ia-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        ecrire_partie(&dir, "a", "1").unwrap();
        ecrire_partie(&dir, "b", "2").unwrap();
        ecrire_partie(&dir, "a", "3").unwrap();
        assert_eq!(std::fs::read_to_string(dir.join("a.json")).unwrap(), "3");
        assert_eq!(std::fs::read_to_string(dir.join("b.json")).unwrap(), "2");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[tokio::test]
    async fn les_telephones_sont_identifies_cibles_et_deconnectes() {
        use futures_util::{SinkExt, StreamExt};
        use tokio_tungstenite::{connect_async, tungstenite::Message as M};
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("ws://{}/ws", l.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(l, routeur()).await });
        let rejoindre = |nom: &'static str, jeton: &'static str| {
            let url = url.clone();
            async move {
                let (mut ws, _) = connect_async(url).await.unwrap();
                let msg = serde_json::json!({ "event": "join", "data": { "nom": nom, "jeton": jeton } }).to_string();
                ws.send(M::Text(msg.into())).await.unwrap();
                ws
            }
        };
        let mut ana = rejoindre("Ana", "1").await;
        let mut bo = rejoindre("Bo", "2").await;
        while serveur().clients.lock().await.len() < 2 { tokio::time::sleep(Duration::from_millis(10)).await; }

        let mut intrus = rejoindre("ANA", "3").await;
        assert!(intrus.next().await.unwrap().unwrap().to_string().contains("refus"));

        ia_send(Some("ana".into()), "prive".into(), serde_json::json!("secret")).await.unwrap();
        ia_send(None, "etat".into(), serde_json::json!("tous")).await.unwrap();
        assert!(ana.next().await.unwrap().unwrap().to_string().contains("secret"));
        assert!(bo.next().await.unwrap().unwrap().to_string().contains("tous"));

        ia_server_stop().await.unwrap();
        let _ = ana.next().await; // "tous"
        let fin = timeout(Duration::from_secs(3), bo.next()).await.expect("connexion restée ouverte");
        assert!(!matches!(fin, Some(Ok(M::Text(_)))));
    }
}
