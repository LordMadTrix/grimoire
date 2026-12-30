use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Query, State,
    },
    response::{Html, IntoResponse},
    routing::{get, post},
    Router,
};
use tower_http::cors::CorsLayer;
use axum::http::{header, HeaderValue, Method};
use walkdir::WalkDir;
use serde::{Deserialize, Serialize};
use std::{collections::{HashMap, HashSet}, net::SocketAddr, sync::OnceLock};
use tauri::{AppHandle, Emitter};
use tokio::sync::{broadcast, Mutex};
use tokio::time::{timeout, Duration};
#[path = "live_map.rs"]
mod live_map;
use live_map::LiveMap;

// ── Shared state ──────────────────────────────────────────────────────────────

pub struct ServerInner {
    pub broadcast_tx: broadcast::Sender<String>,
    live_map: LiveMap,
    pub players: Mutex<HashMap<String, PlayerInfo>>,
    pub shutdown_tx: Mutex<Option<tokio::sync::oneshot::Sender<()>>>,
    pub port: Mutex<Option<u16>>,
    pub app_handle: Mutex<Option<AppHandle>>,
    pub current_vault_path: Mutex<Option<String>>,
    /// Config du système de jeu (races, carrières…) lue depuis le vault
    pub game_config: Mutex<Option<serde_json::Value>>,
    /// Personnages sauvegardés par nom de joueur (persistance entre reconnexions)
    pub saved_characters: Mutex<HashMap<String, SavedCharacter>>,
    /// Joueurs déjà venus dans la campagne ouverte : la fiche de leur téléphone en provient.
    pub seen_players: Mutex<HashSet<String>>,
    /// Canal d'envoi dédié à chaque connexion WS active, indexé par player_id — permet
    /// à send_to_player() de cibler un seul joueur au lieu de diffuser à tous (broadcast_tx).
    pub unicast_tx: Mutex<HashMap<String, tokio::sync::mpsc::UnboundedSender<String>>>,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct SavedCharacter {
    pub data: serde_json::Value,
    pub path: Option<String>,
    pub password: Option<String>,
}

const JOIN_HANDSHAKE_TIMEOUT_SECS: u64 = 20;

fn normalize_player_name(raw: &str) -> String {
    let cleaned = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(32)
        .collect::<String>();
    if cleaned.is_empty() {
        "Joueur".to_string()
    } else {
        cleaned
    }
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct PlayerAccountSummary {
    pub name: String,
    pub has_password: bool,
    pub password: Option<String>,
    pub character: serde_json::Value,
    pub character_path: Option<String>,
    pub is_online: bool,
    pub player_id: Option<String>,
    pub conditions: Vec<String>,
}

/// À la connexion, le téléphone envoie d'office sa dernière fiche, qui peut venir d'une autre
/// campagne. Si la campagne a déjà la sienne, elle est prioritaire. Exception : une simple
/// coupure réseau pendant la partie, où la fiche du téléphone est la plus récente.
fn ignore_phone_sheet(saved: Option<&SavedCharacter>, already_seen: bool) -> bool {
    !already_seen && saved.is_some_and(|s| !s.data.is_null())
}

fn read_accounts(vault_path: &str) -> HashMap<String, SavedCharacter> {
    let file = std::path::Path::new(vault_path).join(".grimoire").join("player_accounts.json");
    let content = match std::fs::read_to_string(&file) {
        Ok(c) => c,
        Err(_) => return HashMap::new(),
    };
    match serde_json::from_str(&content) {
        Ok(map) => map,
        Err(e) => {
            // Ne pas avaler l'erreur en silence : des comptes "perdus" sans
            // explication sont introuvables a diagnostiquer.
            eprintln!("[player_server] {} illisible, comptes ignores : {e}", file.display());
            HashMap::new()
        }
    }
}

/// Hachage d'un mot de passe joueur (SHA-256 sale par le nom normalise du
/// compte). Le sel derive du nom garde une propriete utile : le meme mot de
/// passe donne le meme hache d'une campagne a l'autre, ce que la comparaison
/// de replace_campaign suppose. Format stocke : "sha256$<sel>$<hache>".
fn hash_player_password(name: &str, password: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut salt_hasher = Sha256::new();
    salt_hasher.update(b"grimoire-player$");
    salt_hasher.update(name.trim().to_lowercase().as_bytes());
    let salt = hex::encode(salt_hasher.finalize());
    let mut hasher = Sha256::new();
    hasher.update(salt.as_bytes());
    hasher.update(b"$");
    hasher.update(password.trim().as_bytes());
    format!("sha256${salt}${}", hex::encode(hasher.finalize()))
}

fn is_hashed_password(stored: &str) -> bool {
    stored.trim_start().starts_with("sha256$")
}

/// Verification d'un mot de passe : format hache actuel, ou ancien format en
/// clair (comptes crees avant le hachage) — l'appelant migre alors le compte.
fn player_password_matches(name: &str, stored: &str, provided: &str) -> bool {
    let stored = stored.trim();
    if is_hashed_password(stored) {
        hash_player_password(name, provided) == stored
    } else {
        stored == provided.trim()
    }
}

/// Segment de chemin interne au coffre : aucune route HTTP MJ ni ecriture WS
/// ne doit lire ou ecrire sous .grimoire/ (comptes, historique, config).
fn path_has_internal_segment(rel: &std::path::Path) -> bool {
    rel.components().any(|c| {
        let s = c.as_os_str().to_string_lossy();
        s == ".grimoire" || s == ".grimoire_backups"
    })
}

// Ordre des verrous : current_vault_path, puis saved_characters, puis players.
// Le chemin reste verrouillé pendant la lecture/écriture : un changement de campagne
// simultané ne peut pas envoyer les fiches de l'une dans le fichier de l'autre.
async fn load_saved_characters_from_disk(state: &std::sync::Arc<ServerInner>) {
    let vault = state.current_vault_path.lock().await;
    if let Some(vp) = vault.as_deref() {
        let mut chars = state.saved_characters.lock().await;
        for (k, v) in read_accounts(vp) {
            chars.entry(k).or_insert(v);
        }
    }
}

/// Remplace les fiches en mémoire. Retourne les fiches à envoyer et les joueurs à déconnecter.
fn replace_campaign(
    chars: &mut HashMap<String, SavedCharacter>,
    players: &mut HashMap<String, PlayerInfo>,
    new: HashMap<String, SavedCharacter>,
) -> (Vec<(String, serde_json::Value)>, Vec<String>) {
    let old = std::mem::replace(chars, new);
    let (mut restore, mut refuse) = (vec![], vec![]);
    for p in players.values_mut() {
        p.character = serde_json::Value::Null;
        p.character_path = None;
        p.conditions.clear();
        p.active_turn = false;
        p.pending_xp = None;
        let name = p.name.trim().to_lowercase();
        let Some((key, saved)) = chars.iter().find(|(k, _)| k.trim().to_lowercase() == name) else { continue };
        // Le mot de passe de la nouvelle campagne doit avoir été prouvé dans l'ancienne.
        let pwd = saved.password.as_deref().map(str::trim).filter(|s| !s.is_empty());
        let proven = old.get(&p.name).and_then(|o| o.password.as_deref()).map(str::trim);
        if *key != p.name || (pwd.is_some() && pwd != proven) {
            refuse.push(p.id.clone());
        } else if !saved.data.is_null() {
            p.character = saved.data.clone();
            p.character_path = saved.path.clone();
            restore.push((p.id.clone(), saved.data.clone()));
        }
    }
    (restore, refuse)
}

/// Change de campagne : les fiches de l'ancienne sont oubliées (elles restent sur son disque).
/// Les téléphones connectés reçoivent leur fiche de la nouvelle campagne. On ne les
/// déconnecte pas, car à la reconnexion ils renverraient la fiche de l'ancienne.
async fn switch_campaign(state: &std::sync::Arc<ServerInner>, vault_path: String) {
    let (restore, refuse) = {
        let mut vault = state.current_vault_path.lock().await;
        // Même campagne, ou première ouverture : simple chargement plus bas.
        let changes = if vault.as_ref().is_some_and(|old| *old != vault_path) {
            state.live_map.reset();
            let mut chars = state.saved_characters.lock().await;
            let mut players = state.players.lock().await;
            let changes = replace_campaign(&mut chars, &mut players, read_accounts(&vault_path));
            // Seuls ceux qui reçoivent leur nouvelle fiche ont un téléphone à jour.
            *state.seen_players.lock().await = changes.0.iter()
                .filter_map(|(id, _)| players.get(id)).map(|p| p.name.clone()).collect();
            changes
        } else {
            Default::default()
        };
        *vault = Some(vault_path);
        changes
    };
    load_saved_characters_from_disk(state).await;
    for (id, data) in restore {
        if let Ok(msg) = serde_json::to_string(&WsEnvelope { event: "restore_character".into(), data }) {
            send_to_player(state, &id, msg).await;
        }
    }
    // Retirer l'émetteur ferme la connexion : le joueur devra s'identifier à nouveau.
    for id in refuse { state.unicast_tx.lock().await.remove(&id); }
    broadcast_group_state(state).await;
}

async fn save_characters_to_disk(state: &std::sync::Arc<ServerInner>) {
    let vault = state.current_vault_path.lock().await;
    if let Some(vp) = vault.as_deref() {
        let grimoire_dir = std::path::Path::new(vp).join(".grimoire");
        let _ = std::fs::create_dir_all(&grimoire_dir);
        let file_path = grimoire_dir.join("player_accounts.json");
        let chars = state.saved_characters.lock().await.clone();
        if let Ok(json) = serde_json::to_string_pretty(&chars) {
            // Ecriture atomique (temporaire + renommage) : une interruption ne
            // doit pas laisser un player_accounts.json tronque, et l'erreur
            // doit etre visible au lieu d'etre avalee.
            let tmp_path = grimoire_dir.join("player_accounts.json.tmp");
            match std::fs::write(&tmp_path, &json)
                .and_then(|_| std::fs::rename(&tmp_path, &file_path))
            {
                Ok(()) => {}
                Err(e) => {
                    let _ = std::fs::remove_file(&tmp_path);
                    eprintln!("[player_server] sauvegarde des comptes impossible ({}) : {e}", file_path.display());
                }
            }
        }
    }
}

static SERVER: OnceLock<std::sync::Arc<ServerInner>> = OnceLock::new();

fn get_server() -> &'static std::sync::Arc<ServerInner> {
    SERVER.get_or_init(new_server)
}

fn new_server() -> std::sync::Arc<ServerInner> {
        let (tx, _) = broadcast::channel(256);
        std::sync::Arc::new(ServerInner {
            broadcast_tx: tx,
            live_map: LiveMap::new(),
            players: Mutex::new(HashMap::new()),
            shutdown_tx: Mutex::new(None),
            port: Mutex::new(None),
            app_handle: Mutex::new(None),
            current_vault_path: Mutex::new(None),
            game_config: Mutex::new(None),
            saved_characters: Mutex::new(HashMap::new()),
            seen_players: Mutex::new(HashSet::new()),
            unicast_tx: Mutex::new(HashMap::new()),
        })
}

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct PlayerInfo {
    pub id: String,
    pub name: String,
    pub character: serde_json::Value,
    pub character_path: Option<String>,
    pub conditions: Vec<String>,
    pub active_turn: bool,
    pub pending_xp: Option<u32>,
}

#[derive(Serialize, Deserialize)]
struct WsEnvelope {
    event: String,
    data: serde_json::Value,
}

#[derive(Serialize)]
pub struct ServerInfo {
    pub ip: String,
    pub port: u16,
    pub url: String,
    pub qr_svg: String,
    pub mj_url: String,
    pub mj_qr_svg: String,
    /// Lien et QR Code de téléchargement de la dernière appli Android Compagnon
    pub apk_url: String,
    pub apk_qr_svg: String,
}

// ── Annonce mDNS de la table (découverte instantanée par l'APK) ─────────────
// L'appli Android cherche le service « _grimoire._tcp » sur le Wi-Fi : elle
// trouve la table en moins d'une seconde, sans balayer les adresses IP.
const MDNS_SERVICE_TYPE: &str = "_grimoire._tcp.local.";
static MDNS_DAEMON: std::sync::Mutex<Option<mdns_sd::ServiceDaemon>> = std::sync::Mutex::new(None);

fn mdns_announce(ip: &str, port: u16) {
    mdns_stop();
    let daemon = match mdns_sd::ServiceDaemon::new() {
        Ok(d) => d,
        Err(e) => {
            eprintln!("[mDNS] démarrage impossible : {e}");
            return;
        }
    };
    let pc = pc_display_name();
    let host_label: String = pc
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
        .collect();
    let host_name = format!("{}-grimoire.local.", host_label.trim_matches('-'));
    let mut props = std::collections::HashMap::new();
    props.insert("version".to_string(), env!("CARGO_PKG_VERSION").to_string());
    props.insert("pc".to_string(), pc.clone());
    match mdns_sd::ServiceInfo::new(MDNS_SERVICE_TYPE, &pc, &host_name, ip, port, props) {
        Ok(info) => match daemon.register(info) {
            Ok(()) => {
                if let Ok(mut slot) = MDNS_DAEMON.lock() {
                    *slot = Some(daemon);
                }
            }
            Err(e) => {
                // ServiceDaemon exige un shutdown explicite, sinon ses
                // threads et sockets multicast fuient a chaque demarrage.
                let _ = daemon.shutdown();
                eprintln!("[mDNS] annonce impossible : {e}");
            }
        },
        Err(e) => {
            let _ = daemon.shutdown();
            eprintln!("[mDNS] service invalide : {e}");
        }
    }
}

fn mdns_stop() {
    if let Ok(mut slot) = MDNS_DAEMON.lock() {
        if let Some(daemon) = slot.take() {
            let _ = daemon.shutdown();
        }
    }
}

/// Lien stable vers le dernier APK publié (copie « Grimoire_Compagnon.apk »
/// ajoutée à chaque release par la CI).
const LATEST_APK_URL: &str =
    "https://github.com/LordMadTrix/grimoire/releases/latest/download/Grimoire_Compagnon.apk";

// ── Commands ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn start_player_server(
    app: AppHandle,
    port: Option<u16>,
) -> Result<ServerInfo, String> {
    let srv = get_server();

    // Stop previous instance — scoped block so the MutexGuard is dropped
    // before the sleep and before re-locking shutdown_tx later.
    let had_previous = {
        let mut shutdown = srv.shutdown_tx.lock().await;
        srv.live_map.reset();
        if let Some(tx) = shutdown.take() { let _ = tx.send(()); true } else { false }
    };
    if had_previous {
        // Fermer les canaux des sessions WS de l'instance precedente :
        // leurs taches se terminent (le recepteur unicast se ferme).
        srv.unicast_tx.lock().await.clear();
        srv.players.lock().await.clear();
    }
    if had_previous {
        tokio::time::sleep(tokio::time::Duration::from_millis(150)).await;
    }

    // Store app handle for event emission
    *srv.app_handle.lock().await = Some(app);

    let bind_port = port.unwrap_or(7438);
    let addr = SocketAddr::from(([0, 0, 0, 0], bind_port));

    let app_state = std::sync::Arc::clone(srv);
    let router = Router::new()
        .route("/", get(serve_player_app))
        .route("/manifest.webmanifest", get(serve_manifest))
        .route("/sw.js", get(serve_sw))
        .route("/portrait-tokens.json", get(super::player_portraits::serve_catalog))
        .route("/icon.svg", get(serve_icon))
        .route("/icon-192.png", get(serve_icon_192))
        .route("/icon-512.png", get(serve_icon_512))
        .route("/mj", get(serve_carnet_mj))
        .route("/carnet", get(serve_carnet_mj))
        .route("/api/status", get(handle_status))
        .route("/api/mj/ping", get(handle_status))
        .route("/api/mj/notes", post(handle_mj_note_post))
        .route("/api/mj/vault_notes", get(handle_mj_vault_notes))
        .route("/api/mj/read_note", get(handle_mj_read_note))
        .route("/api/characters", get(handle_public_characters))
        .route("/ws", get(ws_handler))
        .layer(hub_cors())
        .with_state(app_state);

    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .map_err(|e| format!("Impossible de démarrer le serveur sur :{bind_port} — {e}"))?;

    let actual_port = listener.local_addr().map(|a| a.port()).unwrap_or(bind_port);
    *srv.port.lock().await = Some(actual_port);

    let (tx, rx) = tokio::sync::oneshot::channel::<()>();
    *srv.shutdown_tx.lock().await = Some(tx); // safe — previous guard was dropped above

    tauri::async_runtime::spawn(async move {
        axum::serve(listener, router)
            .with_graceful_shutdown(async { let _ = rx.await; })
            .await
            .ok();
    });

    // Get local IP
    let ip = local_ip().unwrap_or_else(|| "127.0.0.1".to_string());
    let url = format!("http://{}:{}", ip, actual_port);
    let qr_svg = generate_qr_svg(&url);
    let mj_url = format!("{}/mj", url);
    let mj_qr_svg = generate_qr_svg(&mj_url);

    let apk_url = LATEST_APK_URL.to_string();
    let apk_qr_svg = generate_qr_svg(&apk_url);
    mdns_announce(&ip, actual_port);
    Ok(ServerInfo { ip, port: actual_port, url, qr_svg, mj_url, mj_qr_svg, apk_url, apk_qr_svg })
}

#[tauri::command]
pub async fn stop_player_server() -> Result<(), String> {
    let srv = get_server();
    let mut shutdown = srv.shutdown_tx.lock().await;
    srv.live_map.reset();
    if let Some(tx) = shutdown.take() {
        let _ = tx.send(());
    }
    // Vider unicast_tx ferme les canaux des sessions WS actives : leurs
    // taches sortent de leur boucle au lieu de survivre au serveur arrete.
    srv.unicast_tx.lock().await.clear();
    srv.players.lock().await.clear();
    *srv.port.lock().await = None;
    mdns_stop();
    Ok(())
}

#[tauri::command]
pub async fn broadcast_to_players(event: String, data: serde_json::Value) -> Result<(), String> {
    let srv = get_server();
    let msg = serde_json::to_string(&WsEnvelope { event, data })
        .map_err(|e| e.to_string())?;
    let _ = srv.broadcast_tx.send(msg);
    Ok(())
}

#[tauri::command]
pub async fn get_player_connections() -> Result<Vec<PlayerInfo>, String> {
    let players = get_server().players.lock().await;
    Ok(players.values().cloned().collect())
}

/// Pousse la config du système de jeu vers le serveur mobile
#[tauri::command]
pub async fn set_game_config(config: serde_json::Value) -> Result<(), String> {
    *get_server().game_config.lock().await = Some(config);
    Ok(())
}

/// Pousse le chemin du coffre actif vers le serveur mobile pour le carnet MJ
#[tauri::command]
pub async fn set_server_vault_path(vault_path: String) -> Result<(), String> {
    let srv = get_server();
    switch_campaign(srv, vault_path).await;
    Ok(())
}

/// Applique des dégâts à un joueur (réduit bless). Valeur négative = soin.
#[tauri::command]
pub async fn apply_damage_to_player(player_id: String, damage: i32) -> Result<(), String> {
    let srv = get_server();
    let (msg, p_name, char_data, actual_pid) = {
        let mut players = srv.players.lock().await;
        // Recherche par ID socket direct OU par nom de joueur (insensible à la casse)
        let p = if players.contains_key(&player_id) {
            players.get_mut(&player_id).unwrap()
        } else if let Some((_, found)) = players.iter_mut().find(|(_, pl)| pl.name.eq_ignore_ascii_case(&player_id)) {
            found
        } else {
            return Err("Joueur introuvable".to_string());
        };

        let target_sock_id = p.id.clone();
        let cur = p.character.get("bless")
            .or_else(|| p.character.get("hp"))
            .and_then(|v| v.as_i64())
            .unwrap_or(10);
        let max_val = p.character.get("maxhp")
            .or_else(|| p.character.get("profil").and_then(|pr| pr.get("act")).and_then(|a| a.get("b")))
            .and_then(|v| v.as_i64())
            .unwrap_or(20);
        let new_val = (cur - i64::from(damage)).clamp(0, max_val.max(9999));
        if let Some(obj) = p.character.as_object_mut() {
            obj.insert("bless".into(), serde_json::json!(new_val));
            obj.insert("hp".into(), serde_json::json!(new_val));
            if !obj.contains_key("maxhp") {
                obj.insert("maxhp".into(), serde_json::json!(max_val));
            }
        }
        let m = serde_json::to_string(&WsEnvelope {
            event: "damage_applied".into(),
            data: serde_json::json!({
                "target_id": target_sock_id,
                "damage": damage,
                "bless": new_val,
                "hp": new_val,
                "maxhp": max_val
            }),
        }).unwrap_or_default();
        (m, p.name.clone(), p.character.clone(), target_sock_id)
    };
    {
        let mut chars = srv.saved_characters.lock().await;
        if let Some(sc) = chars.get_mut(&p_name) {
            sc.data = char_data.clone();
        }
    }
    save_characters_to_disk(srv).await;
    send_to_player(srv, &actual_pid, msg).await;
    broadcast_group_state(srv).await;

    // Notifier immédiatement le GM pour synchroniser le dock et la table VTT
    emit_to_gm(srv, "player_character_update", serde_json::json!({
        "id": actual_pid,
        "name": p_name,
        "character": char_data,
        "path": serde_json::Value::Null
    })).await;

    Ok(())
}

/// Définit directement les PV Max d'un joueur et synchronise l'événement WebSocket.
#[tauri::command]
pub async fn set_player_max_hp(player_id: String, max_hp: i32) -> Result<(), String> {
    let srv = get_server();
    let safe_max = max_hp.max(1);
    let (msg, p_name, char_data, actual_pid) = {
        let mut players = srv.players.lock().await;
        let p = if players.contains_key(&player_id) {
            players.get_mut(&player_id).unwrap()
        } else if let Some((_, found)) = players.iter_mut().find(|(_, pl)| pl.name.eq_ignore_ascii_case(&player_id)) {
            found
        } else {
            return Err("Joueur introuvable".to_string());
        };

        let target_sock_id = p.id.clone();
        let cur = p.character.get("bless")
            .or_else(|| p.character.get("hp"))
            .and_then(|v| v.as_i64())
            .unwrap_or(10);
        let adjusted_hp = cur.min(i64::from(safe_max));

        if let Some(obj) = p.character.as_object_mut() {
            obj.insert("maxhp".into(), serde_json::json!(safe_max));
            obj.insert("hp".into(), serde_json::json!(adjusted_hp));
            obj.insert("bless".into(), serde_json::json!(adjusted_hp));
            if let Some(profil) = obj.get_mut("profil").and_then(|pr| pr.as_object_mut()) {
                if let Some(act) = profil.get_mut("act").and_then(|a| a.as_object_mut()) {
                    act.insert("b".into(), serde_json::json!(safe_max));
                }
            }
        }
        let m = serde_json::to_string(&WsEnvelope {
            event: "damage_applied".into(),
            data: serde_json::json!({
                "target_id": target_sock_id,
                "damage": 0,
                "bless": adjusted_hp,
                "hp": adjusted_hp,
                "maxhp": safe_max
            }),
        }).unwrap_or_default();
        (m, p.name.clone(), p.character.clone(), target_sock_id)
    };
    {
        let mut chars = srv.saved_characters.lock().await;
        if let Some(sc) = chars.get_mut(&p_name) {
            sc.data = char_data.clone();
        }
    }
    save_characters_to_disk(srv).await;
    send_to_player(srv, &actual_pid, msg).await;
    broadcast_group_state(srv).await;

    emit_to_gm(srv, "player_character_update", serde_json::json!({
        "id": actual_pid,
        "name": p_name,
        "character": char_data,
        "path": serde_json::Value::Null
    })).await;

    Ok(())
}

/// Définit directement les PV actuels d'un joueur
#[tauri::command]
pub async fn set_player_hp(player_id: String, hp: i32) -> Result<(), String> {
    let srv = get_server();
    let (msg, p_name, char_data, actual_pid) = {
        let mut players = srv.players.lock().await;
        let p = if players.contains_key(&player_id) {
            players.get_mut(&player_id).unwrap()
        } else if let Some((_, found)) = players.iter_mut().find(|(_, pl)| pl.name.eq_ignore_ascii_case(&player_id)) {
            found
        } else {
            return Err("Joueur introuvable".to_string());
        };

        let target_sock_id = p.id.clone();
        let max_val = p.character.get("maxhp")
            .or_else(|| p.character.get("profil").and_then(|pr| pr.get("act")).and_then(|a| a.get("b")))
            .and_then(|v| v.as_i64())
            .unwrap_or(20);
        let new_val = (i64::from(hp)).clamp(0, max_val.max(9999));
        if let Some(obj) = p.character.as_object_mut() {
            obj.insert("bless".into(), serde_json::json!(new_val));
            obj.insert("hp".into(), serde_json::json!(new_val));
            if !obj.contains_key("maxhp") {
                obj.insert("maxhp".into(), serde_json::json!(max_val));
            }
        }
        let m = serde_json::to_string(&WsEnvelope {
            event: "damage_applied".into(),
            data: serde_json::json!({
                "target_id": target_sock_id,
                "damage": 0,
                "bless": new_val,
                "hp": new_val,
                "maxhp": max_val
            }),
        }).unwrap_or_default();
        (m, p.name.clone(), p.character.clone(), target_sock_id)
    };
    {
        let mut chars = srv.saved_characters.lock().await;
        if let Some(sc) = chars.get_mut(&p_name) {
            sc.data = char_data.clone();
        }
    }
    save_characters_to_disk(srv).await;
    send_to_player(srv, &actual_pid, msg).await;
    broadcast_group_state(srv).await;

    emit_to_gm(srv, "player_character_update", serde_json::json!({
        "id": actual_pid,
        "name": p_name,
        "character": char_data,
        "path": serde_json::Value::Null
    })).await;

    Ok(())
}

/// Ajoute une condition à un joueur
#[tauri::command]
pub async fn apply_condition_to_player(player_id: String, condition: String) -> Result<(), String> {
    let srv = get_server();
    let msg = {
        let mut players = srv.players.lock().await;
        let p = players.get_mut(&player_id).ok_or("Joueur introuvable")?;
        if !p.conditions.contains(&condition) {
            p.conditions.push(condition.clone());
        }
        serde_json::to_string(&WsEnvelope {
            event: "condition_added".into(),
            data: serde_json::json!({ "target_id": player_id, "condition": condition, "conditions": p.conditions }),
        }).unwrap_or_default()
    };
    send_to_player(srv, &player_id, msg).await;
    broadcast_group_state(srv).await;
    Ok(())
}

/// Retire une condition d'un joueur
#[tauri::command]
pub async fn remove_condition_from_player(player_id: String, condition: String) -> Result<(), String> {
    let srv = get_server();
    let msg = {
        let mut players = srv.players.lock().await;
        let p = players.get_mut(&player_id).ok_or("Joueur introuvable")?;
        p.conditions.retain(|c| c != &condition);
        serde_json::to_string(&WsEnvelope {
            event: "condition_removed".into(),
            data: serde_json::json!({ "target_id": player_id, "condition": condition, "conditions": p.conditions }),
        }).unwrap_or_default()
    };
    send_to_player(srv, &player_id, msg).await;
    broadcast_group_state(srv).await;
    Ok(())
}

/// Définit le joueur dont c'est le tour (None = personne)
#[tauri::command]
pub async fn set_active_turn(player_id: Option<String>) -> Result<(), String> {
    let srv = get_server();
    {
        let mut players = srv.players.lock().await;
        for p in players.values_mut() {
            p.active_turn = Some(p.id.clone()) == player_id;
        }
    }
    if let Some(ref pid) = player_id {
        let msg = serde_json::to_string(&WsEnvelope {
            event: "your_turn".into(),
            data: serde_json::json!({ "target_id": pid, "active": true }),
        }).unwrap_or_default();
        send_to_player(srv, pid, msg).await;
        // Prevenir les AUTRES joueurs, un par un : un broadcast "active:
        // false" atteindrait aussi le joueur actif et eteindrait aussitot
        // sa banniere (le client coupe l'affichage des reception).
        let others: Vec<String> = srv.players.lock().await
            .keys().filter(|id| *id != pid).cloned().collect();
        for oid in others {
            let off = serde_json::to_string(&WsEnvelope {
                event: "your_turn".into(),
                data: serde_json::json!({ "target_id": oid, "active": false }),
            }).unwrap_or_default();
            send_to_player(srv, &oid, off).await;
        }
    } else if let Ok(msg) = serde_json::to_string(&WsEnvelope {
        event: "your_turn".into(),
        data: serde_json::json!({ "target_id": null, "active": false }),
    }) {
        let _ = srv.broadcast_tx.send(msg);
    }
    broadcast_group_state(srv).await;
    Ok(())
}

/// Approuve et attribue des XP à un joueur
#[tauri::command]
pub async fn approve_xp_request(player_id: String, amount: u32) -> Result<(), String> {
    let srv = get_server();
    let (msg, p_name, char_data) = {
        let mut players = srv.players.lock().await;
        let p = players.get_mut(&player_id).ok_or("Joueur introuvable")?;
        p.pending_xp = None;
        let cur_xp = p.character.get("xp").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        let new_xp = cur_xp.saturating_add(amount);
        if let Some(obj) = p.character.as_object_mut() {
            obj.insert("xp".into(), serde_json::json!(new_xp));
        }
        let m = serde_json::to_string(&WsEnvelope {
            event: "xp_approved".into(),
            data: serde_json::json!({ "target_id": player_id, "amount": amount, "total_xp": new_xp }),
        }).unwrap_or_default();
        (m, p.name.clone(), p.character.clone())
    };
    {
        let mut chars = srv.saved_characters.lock().await;
        if let Some(sc) = chars.get_mut(&p_name) {
            sc.data = char_data;
        }
    }
    save_characters_to_disk(srv).await;
    send_to_player(srv, &player_id, msg).await;
    broadcast_group_state(srv).await;
    Ok(())
}

#[tauri::command]
pub async fn assign_character(player_id: String, path: String, character: serde_json::Value) -> Result<(), String> {
    let srv = get_server();

    // Extract the player name BEFORE locking saved_characters to avoid holding
    // two Mutex guards simultaneously (deadlock risk with tokio::sync::Mutex).
    let player_name = {
        let mut players = srv.players.lock().await;
        let p = players.get_mut(&player_id).ok_or("Joueur introuvable")?;
        p.character = character.clone();
        p.character_path = Some(path.clone());
        p.name.clone()
        // players lock is dropped here
    };

    // Now safe to lock saved_characters separately
    {
        let existing_pwd = srv.saved_characters.lock().await
            .get(&player_name).and_then(|s| s.password.clone());
        srv.saved_characters.lock().await.insert(player_name, SavedCharacter {
            data: character.clone(),
            path: Some(path.clone()),
            password: existing_pwd, // preserve existing password if any
        });
    }
    save_characters_to_disk(srv).await;

    // Push to player
    let msg = serde_json::to_string(&WsEnvelope {
        event: "push_character".into(),
        data: character,
    }).map_err(|e| e.to_string())?;
    
    send_to_player(srv, &player_id, msg).await;
    broadcast_group_state(srv).await;
    
    Ok(())
}

#[tauri::command]
pub async fn push_map_snapshot(img_data: String) -> Result<(), String> {
    let srv = get_server();
    let running = srv.shutdown_tx.lock().await;
    if running.is_none() { return Err("Le Hub Mobile n'est pas démarré.".into()); }
    srv.live_map.manual(img_data)
}

#[tauri::command]
pub async fn start_live_map(vault_path: String) -> Result<String, String> {
    let srv = get_server();
    let running = srv.shutdown_tx.lock().await;
    if running.is_none() { return Err("Démarrez le Hub Mobile.".into()); }
    let vault = srv.current_vault_path.lock().await;
    if vault.as_deref() != Some(vault_path.as_str()) || vault_path.is_empty() {
        return Err("La campagne mobile n'est pas encore prête.".into());
    }
    Ok(srv.live_map.start())
}

#[tauri::command]
pub async fn update_live_map(lease: String, mode: String, map_key: Option<String>, img_data: Option<String>) -> Result<(), String> {
    get_server().live_map.update(&lease, &mode, map_key, img_data)
}

#[tauri::command]
pub async fn pause_live_map(lease: String) -> Result<(), String> {
    get_server().live_map.pause(&lease)
}

#[tauri::command]
pub async fn request_roll(player_id: Option<String>, stat: String, modifier: i32) -> Result<(), String> {
    let srv = get_server();
    let target_sock_id = if let Some(ref pid) = player_id {
        let players = srv.players.lock().await;
        if players.contains_key(pid) {
            Some(pid.clone())
        } else if let Some(p) = players.values().find(|p| p.name.eq_ignore_ascii_case(pid)) {
            Some(p.id.clone())
        } else {
            Some(pid.clone())
        }
    } else {
        None
    };

    let msg = serde_json::to_string(&WsEnvelope {
        event: "request_roll".into(),
        data: serde_json::json!({
            "target_id": target_sock_id.as_deref().or(player_id.as_deref()),
            "stat": stat,
            "modifier": modifier,
        }),
    }).unwrap_or_default();

    if let Some(ref sock_id) = target_sock_id {
        send_to_player(srv, sock_id, msg).await;
    } else {
        let _ = srv.broadcast_tx.send(msg);
    }
    Ok(())
}

#[tauri::command]
pub async fn get_server_status() -> Result<Option<ServerInfo>, String> {
    let srv = get_server();
    let port = *srv.port.lock().await;
    if let Some(p) = port {
        let ip = local_ip().unwrap_or_else(|| "127.0.0.1".to_string());
        let url = format!("http://{}:{}", ip, p);
        let qr_svg = generate_qr_svg(&url);
        let mj_url = format!("{}/mj", url);
        let mj_qr_svg = generate_qr_svg(&mj_url);
        let apk_url = LATEST_APK_URL.to_string();
        let apk_qr_svg = generate_qr_svg(&apk_url);
        Ok(Some(ServerInfo { ip, port: p, url, qr_svg, mj_url, mj_qr_svg, apk_url, apk_qr_svg }))
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub async fn send_private_message(player_id: String, message: String) -> Result<(), String> {
    let srv = get_server();
    // Plusieurs écrans MJ passent le nom du joueur au lieu de son identifiant de
    // connexion : on accepte les deux, le nom étant comparé sans tenir compte de la casse.
    let cibles: Vec<String> = {
        let players = srv.players.lock().await;
        if players.contains_key(&player_id) {
            vec![player_id.clone()]
        } else {
            let nom = player_id.trim().to_lowercase();
            players.values()
                .filter(|p| p.name.trim().to_lowercase() == nom)
                .map(|p| p.id.clone())
                .collect()
        }
    };
    for id in cibles {
        let msg = serde_json::to_string(&WsEnvelope {
            event: "private_message".into(),
            data: serde_json::json!({ "from": "MJ", "message": message, "target_id": id }),
        }).map_err(|e| e.to_string())?;
        send_to_player(srv, &id, msg).await;
    }
    Ok(())
}

#[tauri::command]
pub async fn start_poll(question: String, options: Vec<String>) -> Result<(), String> {
    let srv = get_server();
    let msg = serde_json::to_string(&WsEnvelope {
        event: "poll_start".into(),
        data: serde_json::json!({ "question": question, "options": options }),
    }).map_err(|e| e.to_string())?;
    let _ = srv.broadcast_tx.send(msg);
    Ok(())
}

#[tauri::command]
pub async fn end_poll() -> Result<(), String> {
    let srv = get_server();
    let msg = serde_json::to_string(&WsEnvelope {
        event: "poll_end".into(),
        data: serde_json::json!({}),
    }).map_err(|e| e.to_string())?;
    let _ = srv.broadcast_tx.send(msg);
    Ok(())
}

/// Liste tous les comptes joueurs enregistrés (en ligne et hors-ligne) avec statut du mot de passe
#[tauri::command]
pub async fn get_saved_player_accounts() -> Result<Vec<PlayerAccountSummary>, String> {
    let srv = get_server();
    load_saved_characters_from_disk(srv).await;

    // Même ordre de verrous que switch_campaign
    let chars = srv.saved_characters.lock().await;
    let players = srv.players.lock().await;

    let mut result = Vec::new();

    for (name, sc) in chars.iter() {
        let online_entry = players.values().find(|p| &p.name == name);
        result.push(PlayerAccountSummary {
            name: name.clone(),
            has_password: sc.password.as_ref().map(|p| !p.trim().is_empty()).unwrap_or(false),
            password: sc.password.clone(),
            character: if let Some(p) = online_entry {
                if !p.character.is_null() { p.character.clone() } else { sc.data.clone() }
            } else {
                sc.data.clone()
            },
            character_path: sc.path.clone(),
            is_online: online_entry.is_some(),
            player_id: online_entry.map(|p| p.id.clone()),
            conditions: online_entry.map(|p| p.conditions.clone()).unwrap_or_default(),
        });
    }

    // Ajouter également les joueurs actuellement connectés qui ne seraient pas encore dans saved_characters
    for p in players.values() {
        if !chars.contains_key(&p.name) {
            result.push(PlayerAccountSummary {
                name: p.name.clone(),
                has_password: false,
                password: None,
                character: p.character.clone(),
                character_path: p.character_path.clone(),
                is_online: true,
                player_id: Some(p.id.clone()),
                conditions: p.conditions.clone(),
            });
        }
    }

    result.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(result)
}

/// Permet au MJ de modifier un compte joueur (nom, mot de passe) et sa fiche de personnage
#[tauri::command]
pub async fn save_player_account(
    account_name: String,
    new_name: Option<String>,
    new_password: Option<String>,
    character: serde_json::Value,
    character_path: Option<String>,
) -> Result<(), String> {
    let srv = get_server();
    let final_name = new_name.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| account_name.clone());

    // Mettre à jour dans saved_characters
    {
        let mut chars = srv.saved_characters.lock().await;
        let mut existing_pwd = chars.get(&account_name).and_then(|s| s.password.clone());
        if let Some(ref p) = new_password {
            if p.trim().is_empty() {
                existing_pwd = None; // suppression mot de passe
            } else if is_hashed_password(p) {
                // Deja sous forme hachee (renvoye tel quel par l'UI) : le garder.
                existing_pwd = Some(p.trim().to_string());
            } else {
                // Ne jamais stocker un mot de passe en clair.
                existing_pwd = Some(hash_player_password(&final_name, p));
            }
        }
        if final_name != account_name {
            chars.remove(&account_name);
        }
        chars.insert(final_name.clone(), SavedCharacter {
            data: character.clone(),
            path: character_path.clone(),
            password: existing_pwd,
        });
    }

    // Sauvegarder sur disque dans .grimoire/player_accounts.json
    save_characters_to_disk(srv).await;

    // Si le joueur est actuellement connecté, mettre à jour son objet en mémoire et pousser la nouvelle fiche
    let online_id = {
        let mut players = srv.players.lock().await;
        let mut found = None;
        for p in players.values_mut() {
            if p.name == account_name || p.name == final_name {
                p.name = final_name.clone();
                p.character = character.clone();
                p.character_path = character_path.clone();
                found = Some(p.id.clone());
                break;
            }
        }
        found
    };

    if let Some(pid) = online_id {
        let msg = serde_json::to_string(&WsEnvelope {
            event: "push_character".into(),
            data: character.clone(),
        }).map_err(|e| e.to_string())?;
        send_to_player(srv, &pid, msg).await;
        broadcast_group_state(srv).await;
    }

    emit_to_gm(srv, "player_accounts_updated", serde_json::json!({ "name": final_name })).await;

    Ok(())
}

/// Supprime définitivement un compte joueur du coffre
#[tauri::command]
pub async fn delete_player_account(account_name: String) -> Result<(), String> {
    let srv = get_server();
    {
        let mut chars = srv.saved_characters.lock().await;
        chars.remove(&account_name);
    }
    save_characters_to_disk(srv).await;

    // Déconnecter le joueur si en ligne : TOUTES ses sessions. Retirer
    // l'emetteur unicast ferme reellement le canal (la tache WS se termine) ;
    // sans cela, un client qui ignore le message recreait le compte a sa
    // prochaine mise a jour de fiche.
    let to_disconnect: Vec<String> = {
        let players = srv.players.lock().await;
        players.values().filter(|p| p.name == account_name).map(|p| p.id.clone()).collect()
    };

    for pid in &to_disconnect {
        let msg = serde_json::to_string(&WsEnvelope {
            event: "auth_error".into(),
            data: serde_json::json!({ "message": "Votre compte a été supprimé par le Maître du Jeu." }),
        }).unwrap_or_default();
        send_to_player(srv, pid, msg).await;
    }
    if !to_disconnect.is_empty() {
        {
            let mut unicast = srv.unicast_tx.lock().await;
            for pid in &to_disconnect {
                unicast.remove(pid);
            }
        }
        {
            let mut players = srv.players.lock().await;
            for pid in &to_disconnect {
                players.remove(pid);
            }
        }
    }

    emit_to_gm(srv, "player_accounts_updated", serde_json::json!({ "deleted": account_name })).await;

    Ok(())
}

// ── HTTP handlers ─────────────────────────────────────────────────────────────

/// CORS restreint du hub mobile. Seules les origines de confiance (dev Vite
/// local, carnet MJ hébergé sur GitHub Pages) peuvent lire les réponses en
/// cross-origin. Les pages servies par le hub lui-même (mobile, carnet) sont
/// même-origine et n'ont pas besoin de CORS. Sans cette liste blanche, n'importe
/// quel site web ouvert sur le PC du MJ pouvait lire le vault
/// (notes, comptes joueurs) via http://localhost:7438 avec `permissive`.
fn hub_cors() -> CorsLayer {
    use tower_http::cors::AllowOrigin;
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(|origin: &HeaderValue, _| {
            origin.to_str().map(is_trusted_origin).unwrap_or(false)
        }))
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([header::CONTENT_TYPE])
}

/// Vérifie une origine en comparant l'HÔTE exact (et non un préfixe de chaîne :
/// `http://localhost.pirate.com` ou `http://10.pirate.com` doivent être refusés).
/// Acceptés : localhost / 127.0.0.1 (dev Vite, APK Capacitor en `http://localhost`),
/// IPv4 privées du LAN, schémas natifs Capacitor/Ionic, carnet MJ sur GitHub Pages.
fn is_trusted_origin(origin: &str) -> bool {
    if origin == "https://lordmadtrix.github.io" {
        return true;
    }
    let Some((scheme, rest)) = origin.split_once("://") else {
        return false;
    };
    // Une origine n'a ni chemin ni identifiants : on isole l'hôte (port retiré).
    if rest.contains('/') || rest.contains('@') {
        return false;
    }
    let host = match rest.rsplit_once(':') {
        Some((h, port)) if !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()) => h,
        Some(_) => return false,
        None => rest,
    };
    match scheme {
        "capacitor" | "ionic" => host == "localhost",
        "http" | "https" => {
            if host == "localhost" {
                return true;
            }
            match host.parse::<std::net::Ipv4Addr>() {
                Ok(ip) => ip.is_loopback() || (scheme == "http" && ip.is_private()),
                Err(_) => false,
            }
        }
        _ => false,
    }
}

#[cfg(test)]
mod cors_tests {
    use super::is_trusted_origin;

    #[test]
    fn accepte_les_origines_de_confiance() {
        for o in [
            "http://localhost",
            "http://localhost:5173",
            "https://localhost",
            "http://127.0.0.1:1420",
            "capacitor://localhost",
            "ionic://localhost",
            "http://192.168.0.155:7438",
            "http://10.0.0.12",
            "http://172.20.1.5:7438",
            "https://lordmadtrix.github.io",
        ] {
            assert!(is_trusted_origin(o), "devrait accepter {o}");
        }
    }

    #[test]
    fn refuse_les_domaines_deguises() {
        for o in [
            "http://localhost.pirate.com",
            "http://127.0.0.1.nip.io",
            "http://10.pirate.com",
            "http://192.168.pirate.com",
            "http://172.217.0.1",
            "https://lordmadtrix.github.io.pirate.com",
            "capacitor://pirate.com",
            "http://localhost:80@pirate.com",
            "null",
        ] {
            assert!(!is_trusted_origin(o), "devrait refuser {o}");
        }
    }
}

/// Défense en profondeur : le chemin résolu (symlinks compris) doit rester
/// dans le vault. `sanitize_relative_path` bloque déjà `..` et les racines ;
/// ce contrôle protège contre un fichier du vault qui serait un lien
/// symbolique pointant ailleurs sur le disque. Fonctionne aussi quand le
/// fichier n'existe pas encore (écriture) en remontant aux ancêtres existants.
fn path_inside_vault(vault_path: &str, candidate: &std::path::Path) -> bool {
    let Ok(base) = std::path::Path::new(vault_path).canonicalize() else {
        return false;
    };
    let mut probe = candidate;
    while !probe.exists() {
        match probe.parent() {
            Some(p) if p != probe => probe = p,
            _ => break,
        }
    }
    matches!(probe.canonicalize(), Ok(resolved) if resolved.starts_with(&base))
}

async fn serve_player_app() -> impl IntoResponse {
    Html(PLAYER_APP_HTML)
}

async fn serve_manifest() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "application/manifest+json; charset=utf-8")], MANIFEST_JSON)
}

async fn serve_sw() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "application/javascript; charset=utf-8")], SERVICE_WORKER_JS)
}

async fn serve_icon() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "image/svg+xml; charset=utf-8")], ICON_SVG)
}

// Vraies icônes PNG (les anciennes routes .png renvoyaient le SVG)
async fn serve_icon_192() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "image/png")], ICON_PNG_192)
}

async fn serve_icon_512() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "image/png")], ICON_PNG_512)
}

async fn serve_carnet_mj() -> impl IntoResponse {
    Html(CARNET_MJ_HTML)
}

async fn handle_status(
    State(state): State<std::sync::Arc<ServerInner>>,
) -> impl IntoResponse {
    let vault = state.current_vault_path.lock().await.clone();
    let port = state.port.lock().await.unwrap_or(7438);
    let pc_name = pc_display_name();
    let campaign = vault.as_deref().and_then(campaign_name_from_path);
    let table_name = match &campaign {
        Some(c) => format!("{c} ({pc_name})"),
        None => format!("Grimoire de {pc_name}"),
    };
    axum::Json(serde_json::json!({
        "status": "ok",
        "app": "grimoire",
        "service": "grimoire_desktop",
        "version": env!("CARGO_PKG_VERSION"),
        "port": port,
        "has_vault": vault.is_some(),
        // Nom lisible affiché par l'APK à la place de l'IP
        "table_name": table_name,
        "pc_name": pc_name,
        "campaign": campaign,
    }))
}

/// Nom de la machine du MJ (ex. « MADPC »), utilisé pour reconnaître la table.
fn pc_display_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "PC du MJ".to_string())
}

/// Nom de la campagne = dernier dossier du chemin du vault.
fn campaign_name_from_path(path: &str) -> Option<String> {
    path.trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// Liste publique des personnages disponibles pour sélection sur smartphone
async fn handle_public_characters(
    State(state): State<std::sync::Arc<ServerInner>>,
) -> impl IntoResponse {
    let chars = state.saved_characters.lock().await;
    let list: Vec<serde_json::Value> = chars.iter().map(|(name, sc)| {
        let race = sc.data.get("race").and_then(|v| v.as_str()).unwrap_or("");
        let voc = sc.data.get("voc").or_else(|| sc.data.get("car")).and_then(|v| v.as_str()).unwrap_or("");
        let has_pwd = sc.password.as_ref().map(|p| !p.trim().is_empty()).unwrap_or(false);
        serde_json::json!({
            "name": name,
            "has_password": has_pwd,
            "race": race,
            "voc": voc,
        })
    }).collect();
    axum::Json(list)
}

#[derive(Deserialize)]
pub struct ReadNoteQuery {
    pub path: String,
}

fn slugify_clean(title: &str) -> String {
    let s: String = title
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'à' | 'â' | 'ä' => 'a',
            'î' | 'ï' => 'i',
            'ô' | 'ö' => 'o',
            'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            c if c.is_ascii_alphanumeric() || c == '-' || c == '_' => c,
            _ => '_',
        })
        .collect();
    let trimmed = s.trim_matches('_');
    if trimmed.is_empty() {
        "note".to_string()
    } else {
        trimmed.to_string()
    }
}

struct MjSaveResult {
    success: bool,
    error: Option<String>,
    path: Option<String>,
    conflict: bool,
    message: String,
}

/// Ecrit une note en creant son dossier parent ; l'erreur est PROPAGEE
/// (avant ce correctif, un `let _ =` la transformait en faux succes).
fn write_to_note(target: &std::path::Path, content: &str) -> std::io::Result<()> {
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::write(target, content)
}

async fn save_mj_note_internal(state: &std::sync::Arc<ServerInner>, payload: &serde_json::Value) -> MjSaveResult {
    let title = payload.get("title").and_then(|v| v.as_str()).unwrap_or("Note Sans Titre");
    let content = payload.get("content").and_then(|v| v.as_str()).unwrap_or("");
    let folder = payload.get("folder").and_then(|v| v.as_str()).unwrap_or("Notes/Mobile");
    let pc_path_opt = payload.get("pcPath").or_else(|| payload.get("pc_path")).and_then(|v| v.as_str());
    let updated_at = payload.get("updatedAt").and_then(|v| v.as_u64()).unwrap_or(0);

    let vp_opt = state.current_vault_path.lock().await.clone();
    let Some(vault_path) = vp_opt else {
        return MjSaveResult {
            success: false,
            error: Some("Aucun Vault actif sur le PC".to_string()),
            path: None,
            conflict: false,
            message: String::new(),
        };
    };

    let v_base = std::path::Path::new(&vault_path);

    // Déterminer le fichier cible : soit le pcPath s'il est valide, soit sous le dossier cible.
    // AUCUN create_dir_all ici : les controles de perimetre passent AVANT
    // toute creation de dossier (un dossier symlinke ne doit pas permettre
    // de creer des arborescences hors du vault).
    let target_file = if let Some(pc_path) = pc_path_opt {
        let clean_rel = crate::commands::addons::sanitize_relative_path(pc_path);
        let full = v_base.join(&clean_rel);
        if full.starts_with(v_base) {
            full
        } else {
            let rel_folder = crate::commands::addons::sanitize_relative_path(folder);
            v_base.join(&rel_folder).join(format!("{}.md", slugify_clean(title)))
        }
    } else {
        let rel_folder = crate::commands::addons::sanitize_relative_path(folder);
        v_base.join(&rel_folder).join(format!("{}.md", slugify_clean(title)))
    };

    // 0. Confinement : les fichiers internes du coffre (.grimoire/,
    // .grimoire_backups/) sont hors de portee des ecritures distantes.
    if let Ok(rel) = target_file.strip_prefix(v_base) {
        if path_has_internal_segment(rel) {
            return MjSaveResult {
                success: false,
                error: Some("Sécurité : écriture dans un dossier interne du coffre refusée.".to_string()),
                path: None,
                conflict: false,
                message: String::new(),
            };
        }
    }

    // 0bis. Défense en profondeur : refuser toute écriture dont le chemin résolu
    // (symlinks compris) sortirait du vault.
    if !path_inside_vault(&vault_path, &target_file) {
        return MjSaveResult {
            success: false,
            error: Some("Sécurité : chemin hors du vault refusé.".to_string()),
            path: None,
            conflict: false,
            message: String::new(),
        };
    }

    // 1. Protection anti-effacement : refuser d'écraser un fichier existant par du vide
    if content.trim().is_empty() && target_file.exists() {
        if let Ok(existing) = std::fs::read_to_string(&target_file) {
            if !existing.trim().is_empty() {
                return MjSaveResult {
                    success: false,
                    error: Some("Sécurité : Refus d'écraser une note existante avec un contenu vide depuis le mobile.".to_string()),
                    path: None,
                    conflict: false,
                    message: String::new(),
                };
            }
        }
    }

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    let mut saved_as_conflict = false;
    let mut final_saved_path = target_file.clone();
    let mut write_error: Option<String> = None;

    if target_file.exists() {
        if let Ok(existing_content) = std::fs::read_to_string(&target_file) {
            if existing_content.trim() != content.trim() {
                // Sauvegarde automatique préventive dans .grimoire_backups/mobile_sync/
                let backup_dir = v_base.join(".grimoire_backups").join("mobile_sync");
                let _ = std::fs::create_dir_all(&backup_dir);
                let stem = target_file.file_stem().and_then(|s| s.to_str()).unwrap_or("note");
                let backup_file = backup_dir.join(format!("{}_{}.bak.md", stem, now));
                let _ = std::fs::write(&backup_file, &existing_content);

                // Conflit si le fichier PC a été modifié après le timestamp du mobile
                let pc_mtime = target_file.metadata().ok().and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);

                // Si le fichier PC est plus récent de plus de 5 secondes que le mobile
                if updated_at > 0 && pc_mtime > updated_at + 5000 {
                    // Conserver la version PC et enregistrer la version mobile sous un nom de conflit
                    let conflict_file = target_file.with_file_name(format!("{}_conflit_mobile_{}.md", stem, now));
                    if let Some(parent) = conflict_file.parent() {
                        if let Err(e) = std::fs::create_dir_all(parent) {
                            write_error = Some(e.to_string());
                        }
                    }
                    if write_error.is_none() {
                        if let Err(e) = std::fs::write(&conflict_file, content) {
                            write_error = Some(e.to_string());
                        }
                    }
                    final_saved_path = conflict_file;
                    saved_as_conflict = true;
                } else if let Err(e) = write_to_note(&target_file, content) {
                    write_error = Some(e.to_string());
                }
            }
        } else if let Err(e) = write_to_note(&target_file, content) {
            write_error = Some(e.to_string());
        }
    } else {
        // Nouveau fichier
        if let Err(e) = write_to_note(&target_file, content) {
            write_error = Some(e.to_string());
        }
    }

    // Une erreur disque ne doit plus etre rapportee comme un succes :
    // la note serait perdue en silence.
    if let Some(e) = write_error {
        return MjSaveResult {
            success: false,
            error: Some(format!("Écriture de la note impossible : {e}")),
            path: None,
            conflict: false,
            message: String::new(),
        };
    }

    let rel_saved = final_saved_path.strip_prefix(v_base)
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| "note.md".to_string());

    let mut enriched_payload = payload.clone();
    if let Some(obj) = enriched_payload.as_object_mut() {
        obj.insert("saved_rel_path".to_string(), serde_json::Value::String(rel_saved.clone()));
        obj.insert("path".to_string(), serde_json::Value::String(rel_saved.clone()));
        obj.insert("already_saved".to_string(), serde_json::Value::Bool(true));
        obj.insert("is_conflict".to_string(), serde_json::Value::Bool(saved_as_conflict));
    }

    if saved_as_conflict {
        notify_os(state, "⚠️ Conflit Note Mobile", &format!("{} (sauvegardé en copie séparée)", title)).await;
    } else {
        notify_os(state, "📝 Note MJ reçue", title).await;
    }

    emit_to_gm(state, "mj_note_received", enriched_payload).await;

    MjSaveResult {
        success: true,
        error: None,
        path: Some(rel_saved),
        conflict: saved_as_conflict,
        message: if saved_as_conflict {
            "Note sauvegardée comme copie de conflit car la version PC était plus récente".to_string()
        } else {
            "Note enregistrée en toute sécurité sur le PC".to_string()
        },
    }
}

async fn handle_mj_note_post(
    State(state): State<std::sync::Arc<ServerInner>>,
    axum::extract::Json(payload): axum::extract::Json<serde_json::Value>,
) -> impl IntoResponse {
    let res = save_mj_note_internal(&state, &payload).await;
    if res.success {
        axum::Json(serde_json::json!({
            "success": true,
            "message": res.message,
            "path": res.path,
            "conflict": res.conflict
        }))
    } else {
        axum::Json(serde_json::json!({
            "success": false,
            "error": res.error.unwrap_or_else(|| "Erreur inconnue".to_string())
        }))
    }
}

async fn handle_mj_vault_notes(
    State(state): State<std::sync::Arc<ServerInner>>,
) -> impl IntoResponse {
    let vp_opt = state.current_vault_path.lock().await.clone();
    let mut notes_list: Vec<serde_json::Value> = Vec::new();

    if let Some(vault_path) = vp_opt {
        let v_base = std::path::Path::new(&vault_path);
        if v_base.is_dir() {
            for entry in WalkDir::new(v_base)
                .into_iter()
                .filter_entry(|e| {
                    let name = e.file_name().to_string_lossy();
                    !name.starts_with('.') && name != "node_modules" && name != "target"
                })
                .filter_map(|e| e.ok())
            {
                if entry.file_type().is_file() {
                    let p = entry.path();
                    if p.extension().and_then(|ext| ext.to_str()) == Some("md") {
                        if let Ok(rel) = p.strip_prefix(v_base) {
                            let rel_str = rel.to_string_lossy().replace('\\', "/");
                            let file_size = entry.metadata().map(|m| m.len()).unwrap_or(0);
                            let mod_time = entry.metadata().ok().and_then(|m| m.modified().ok())
                                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                                .map(|d| d.as_millis() as u64)
                                .unwrap_or(0);

                            let mut title = p.file_stem().and_then(|s| s.to_str()).unwrap_or("Sans titre").to_string();
                            let mut snippet = String::new();

                            if let Ok(content) = std::fs::read_to_string(p) {
                                for line in content.lines() {
                                    let trimmed = line.trim();
                                    if trimmed.starts_with("# ") && title == p.file_stem().and_then(|s| s.to_str()).unwrap_or("") {
                                        title = trimmed.trim_start_matches("# ").trim().to_string();
                                    } else if !trimmed.is_empty() && !trimmed.starts_with('#') && !trimmed.starts_with("---") && snippet.is_empty() {
                                        snippet = trimmed.chars().take(100).collect();
                                    }
                                    if !snippet.is_empty() && title != p.file_stem().and_then(|s| s.to_str()).unwrap_or("") {
                                        break;
                                    }
                                }
                            }

                            notes_list.push(serde_json::json!({
                                "path": rel_str,
                                "title": title,
                                "snippet": snippet,
                                "size": file_size,
                                "updated": mod_time,
                            }));
                        }
                    }
                }
            }
        }
    }

    notes_list.sort_by(|a, b| {
        let ta = a.get("updated").and_then(|v| v.as_u64()).unwrap_or(0);
        let tb = b.get("updated").and_then(|v| v.as_u64()).unwrap_or(0);
        tb.cmp(&ta)
    });

    axum::Json(serde_json::json!({ "notes": notes_list }))
}

async fn handle_mj_read_note(
    State(state): State<std::sync::Arc<ServerInner>>,
    Query(query): Query<ReadNoteQuery>,
) -> impl IntoResponse {
    let vp_opt = state.current_vault_path.lock().await.clone();
    if let Some(vault_path) = vp_opt {
        let sanitized = crate::commands::addons::sanitize_relative_path(&query.path);
        // Les fichiers internes (.grimoire/ : comptes joueurs et mots de
        // passe, config, historique) ne sont pas des notes : lecture refusee.
        if path_has_internal_segment(&sanitized) {
            return axum::Json(serde_json::json!({ "success": false, "error": "Fichier interne du coffre" }));
        }
        let full_path = std::path::Path::new(&vault_path).join(&sanitized);

        // Défense en profondeur : refuser la lecture si le chemin résolu sort
        // du vault (lien symbolique pointant hors du coffre, par exemple).
        if path_inside_vault(&vault_path, &full_path) {
            if let Ok(content) = std::fs::read_to_string(&full_path) {
                let title = full_path.file_stem().and_then(|s| s.to_str()).unwrap_or("Note").to_string();
                return axum::Json(serde_json::json!({
                    "success": true,
                    "path": query.path,
                    "title": title,
                    "content": content
                }));
            }
        }
    }
    axum::Json(serde_json::json!({ "success": false, "error": "Fichier introuvable ou vault non configuré" }))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<std::sync::Arc<ServerInner>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws(socket, state))
}

async fn handle_ws(mut socket: WebSocket, state: std::sync::Arc<ServerInner>) {
    let player_id = uuid::Uuid::new_v4().to_string();
    let mut rx = state.broadcast_tx.subscribe();
    let (unicast_sender, mut unicast_rx) = tokio::sync::mpsc::unbounded_channel::<String>();

    // Wait for join message with timeout
    let (name, password) = if let Ok(Some(Ok(Message::Text(raw)))) =
        timeout(Duration::from_secs(JOIN_HANDSHAKE_TIMEOUT_SECS), socket.recv()).await
    {
        if let Ok(env) = serde_json::from_str::<WsEnvelope>(&raw) {
            if env.event == "join" {
                let n = normalize_player_name(
                    env.data.get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Joueur")
                );
                let p = env.data.get("password")
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
                (n, p)
            } else { return; }
        } else { return; }
    } else { return; };

    // Recherche insensible à la casse et trimée dans saved_characters
    let matched_account = {
        let chars = state.saved_characters.lock().await;
        let clean_name = name.trim().to_lowercase();
        chars.iter()
            .find(|(k, _)| k.trim().to_lowercase() == clean_name)
            .map(|(k, v)| (k.clone(), v.clone()))
    };

    // Si un compte existe, vérifier le mot de passe s'il en a un
    let mut password_migration: Option<String> = None;
    if let Some((ref account_key, ref saved)) = matched_account {
        if let Some(ref saved_pwd) = saved.password {
            let sp = saved_pwd.trim();
            if !sp.is_empty() {
                let provided = password.as_deref().unwrap_or("").trim();
                if !player_password_matches(account_key, sp, provided) {
                    let msg = serde_json::to_string(&WsEnvelope {
                        event: "auth_error".into(),
                        data: serde_json::json!({ "message": "Mot de passe incorrect pour ce personnage." }),
                    }).unwrap_or_default();
                    let _ = socket.send(Message::Text(msg)).await;
                    return;
                }
                // Ancien compte encore en clair : le reecrire hache.
                if !is_hashed_password(sp) {
                    password_migration = Some(hash_player_password(account_key, sp));
                }
            }
        }
    }
    if let (Some((ref account_key, _)), Some(hashed)) = (&matched_account, password_migration) {
        let mut chars = state.saved_characters.lock().await;
        if let Some(sc) = chars.get_mut(account_key) {
            sc.password = Some(hashed);
        }
        drop(chars);
        save_characters_to_disk(&state).await;
    }

    // Nom canonique (preserve la casse du MJ si le compte existe)
    let final_name = matched_account.as_ref().map(|(n, _)| n.clone()).unwrap_or(name);

    // Register player
    state.unicast_tx.lock().await.insert(player_id.clone(), unicast_sender);
    {
        let mut players = state.players.lock().await;
        players.insert(player_id.clone(), PlayerInfo {
            id: player_id.clone(),
            name: final_name.clone(),
            character: serde_json::Value::Null,
            character_path: None,
            conditions: vec![],
            active_turn: false,
            pending_xp: None,
        });
    }

    // Enregistrer le mot de passe pour les nouveaux joueurs (hache, jamais en clair)
    {
        let mut chars = state.saved_characters.lock().await;
        if !chars.contains_key(&final_name) && password.is_some() {
            chars.insert(final_name.clone(), SavedCharacter {
                data: serde_json::Value::Null,
                path: None,
                password: password.as_ref().map(|p| hash_player_password(&final_name, p)),
            });
        }
    }
    save_characters_to_disk(&state).await;

    // Notify GM of new player
    emit_to_gm(&state, "player_joined", serde_json::json!({
        "id": player_id, "name": final_name
    })).await;
    notify_os(&state, "Joueur connecté", &final_name).await;
    broadcast_group_state(&state).await;

    // Send welcome
    let welcome = serde_json::to_string(&WsEnvelope {
        event: "welcome".into(),
        data: serde_json::json!({ "id": player_id, "name": final_name, "heartbeat": true }),
    }).unwrap_or_default();
    let _ = socket.send(Message::Text(welcome)).await;

    // Send game config (races, carrières…) if available
    if let Some(cfg) = state.game_config.lock().await.clone() {
        let msg = serde_json::to_string(&WsEnvelope {
            event: "game_config".into(),
            data: cfg,
        }).unwrap_or_default();
        let _ = socket.send(Message::Text(msg)).await;
    }

    let already_seen = !state.seen_players.lock().await.insert(final_name.clone());
    let mut ignore_sheet = ignore_phone_sheet(matched_account.as_ref().map(|(_, s)| s), already_seen);
    let joined_at = std::time::Instant::now();

    // Restore saved character if player reconnects with same name
    if let Some((_, saved)) = matched_account {
        {
            let mut players = state.players.lock().await;
            if let Some(p) = players.get_mut(&player_id) {
                p.character = saved.data.clone();
                p.character_path = saved.path.clone();
            }
        }
        let msg = serde_json::to_string(&WsEnvelope {
            event: "restore_character".into(),
            data: saved.data,
        }).unwrap_or_default();
        let _ = socket.send(Message::Text(msg)).await;
    }

    // La carte n'utilise pas broadcast_tx : watch ne garde que le dernier
    // aperçu, et un joueur qui rejoint reçoit l'état le plus récent.
    let mut map_rx = state.live_map.subscribe();
    if !live_map::send_latest(&mut socket, &mut map_rx).await {
        state.players.lock().await.remove(&player_id);
        state.unicast_tx.lock().await.remove(&player_id);
        broadcast_group_state(&state).await;
        return;
    }

    // Main loop
    loop {
        tokio::select! {
            changed = map_rx.changed() => {
                if changed.is_err() { break; }
                if !live_map::send_latest(&mut socket, &mut map_rx).await { break; }
            }
            // Broadcast from server → player
            msg = rx.recv() => {
                match msg {
                    Ok(text) => { if socket.send(Message::Text(text)).await.is_err() { break; } }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(_) => break,
                }
            }
            // Message privé ciblé pour ce joueur uniquement (send_to_player)
            msg = unicast_rx.recv() => {
                match msg {
                    Some(text) => if socket.send(Message::Text(text)).await.is_err() { break; },
                    None => break, // déconnecté par switch_campaign
                }
            }
            // Message from player → server
            msg = socket.recv() => {
                match msg {
                    Some(Ok(Message::Text(raw))) => {
                        if let Ok(env) = serde_json::from_str::<WsEnvelope>(&raw) {
                            if ignore_sheet && env.event == "character_update" {
                                ignore_sheet = false;
                                if joined_at.elapsed() < Duration::from_secs(5) { continue; }
                            }
                            handle_player_message(&state, &player_id, &final_name, env).await;
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Err(_)) => break,
                    _ => {}
                }
            }
        }
    }

    // Clean up
    state.players.lock().await.remove(&player_id);
    state.unicast_tx.lock().await.remove(&player_id);
    emit_to_gm(&state, "player_left", serde_json::json!({ "id": player_id, "name": final_name })).await;
    broadcast_group_state(&state).await;
}

async fn handle_player_message(
    state: &std::sync::Arc<ServerInner>,
    player_id: &str,
    player_name: &str,
    env: WsEnvelope,
) {
    match env.event.as_str() {
        // Réponse ciblée aux Compagnons récents. Aucun changement de fiche.
        "client_ping" => {
            if let Ok(msg) = serde_json::to_string(&WsEnvelope {
                event: "client_pong".into(), data: serde_json::json!({})
            }) {
                send_to_player(state, player_id, msg).await;
            }
        }
        "character_update" => {
            let char_data = env.data.clone();
            let mut path = None;
            // Nom COURANT du joueur : si le MJ l'a renomme pendant la session,
            // players contient le nouveau nom alors que cette tache garde
            // l'ancien — ecrire sous l'ancien recreait le compte supprime,
            // sans mot de passe.
            let current_name = {
                let mut players = state.players.lock().await;
                match players.get_mut(player_id) {
                    Some(p) => {
                        p.character = char_data.clone();
                        path = p.character_path.clone();
                        p.name.clone()
                    }
                    None => player_name.to_string(),
                }
            };
            {
                let mut chars = state.saved_characters.lock().await;
                let existing_pwd = chars.get(&current_name).and_then(|s| s.password.clone());
                chars.insert(current_name.clone(), SavedCharacter { data: char_data.clone(), path: path.clone(), password: existing_pwd });
            }
            save_characters_to_disk(state).await;
            emit_to_gm(state, "player_character_update", serde_json::json!({
                "id": player_id, "name": current_name, "character": char_data, "path": path
            })).await;
            broadcast_group_state(state).await;
        }
        "journal_push" => {
            emit_to_gm(state, "player_journal_push", serde_json::json!({
                "id": player_id, "name": player_name, "entry": env.data
            })).await;
        }
        // Actions déclarées entre deux séances (envoyées dès que le téléphone rejoint la table).
        "downtime_push" => {
            emit_to_gm(state, "player_downtime", serde_json::json!({
                "id": player_id, "name": player_name, "actions": env.data.get("actions").cloned().unwrap_or_default()
            })).await;
        }
        "mj_note_push" => {
            save_mj_note_internal(state, &env.data).await;
        }
        "ai_query" => {
            // Forward AI query to Ollama
            let prompt = env.data.get("prompt").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let model = env.data.get("model").and_then(|v| v.as_str()).unwrap_or("llama3").to_string();
            let sys = env.data.get("system").and_then(|v| v.as_str()).unwrap_or("Tu es un assistant de jeu de rôle Fantasy.").to_string();
            
            let srv_clone = state.clone();
            let pid_clone = player_id.to_string();
            let app_handle_opt = state.app_handle.lock().await.clone();
            
            if let Some(app_handle) = app_handle_opt {
                tokio::spawn(async move {
                    match crate::commands::ai::ask_ollama(app_handle, prompt, model, sys).await {
                        Ok(resp) => {
                            let msg = serde_json::to_string(&WsEnvelope {
                                event: "ai_response".into(),
                                data: serde_json::json!({ "response": resp }),
                            }).unwrap_or_default();
                            send_to_player(&srv_clone, &pid_clone, msg).await;
                        }
                        Err(e) => {
                            let msg = serde_json::to_string(&WsEnvelope {
                                event: "ai_response".into(),
                                data: serde_json::json!({ "error": e }),
                            }).unwrap_or_default();
                            send_to_player(&srv_clone, &pid_clone, msg).await;
                        }
                    }
                });
            }
        }
        "dice_roll_broadcast" => {
            // Broadcast a visual dice roll to the VTT
            emit_to_gm(state, "visual_dice_roll", serde_json::json!({
                "id": player_id, "name": player_name, "roll": env.data
            })).await;
        }
        "roll" | "action" => {
            emit_to_gm(state, &format!("player_{}", env.event), serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        // Soundboard du smartphone (Cor, Choc, Sort…)
        "play_sound" => {
            emit_to_gm(state, "player_play_sound", serde_json::json!({
                "id": player_id, "name": player_name,
                "sound_id": env.data.get("id").and_then(|v| v.as_str()).unwrap_or(""),
            })).await;
        }
        // Chat privé vers le MJ uniquement
        "chat" | "whisper" => {
            let msg_text = env.data.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let is_whisper = env.event == "whisper";
            emit_to_gm(state, "player_chat", serde_json::json!({
                "id": player_id, "name": player_name,
                "message": msg_text,
                "private": is_whisper,
            })).await;
            if is_whisper {
                notify_os(state, &format!("Chuchotement — {}", player_name), &msg_text).await;
            }
        }
        // Chat de groupe — relayé à tous les joueurs
        "group_chat" => {
            if let Ok(msg) = serde_json::to_string(&WsEnvelope {
                event: "group_chat_msg".into(),
                data: serde_json::json!({
                    "from": player_name,
                    "from_id": player_id,
                    "message": env.data.get("message").and_then(|v| v.as_str()).unwrap_or(""),
                }),
            }) {
                let _ = state.broadcast_tx.send(msg);
            }
            emit_to_gm(state, "player_chat", serde_json::json!({
                "id": player_id, "name": player_name,
                "message": env.data.get("message").and_then(|v| v.as_str()).unwrap_or(""),
                "group": true,
            })).await;
        }
        // Réaction emoji — relayée à tous
        "reaction" => {
            if let Ok(msg) = serde_json::to_string(&WsEnvelope {
                event: "player_reaction".into(),
                data: serde_json::json!({
                    "from": player_name,
                    "emoji": env.data.get("emoji").and_then(|v| v.as_str()).unwrap_or("👍"),
                }),
            }) {
                let _ = state.broadcast_tx.send(msg);
            }
            emit_to_gm(state, "player_reaction", serde_json::json!({
                "id": player_id, "name": player_name,
                "emoji": env.data.get("emoji").and_then(|v| v.as_str()).unwrap_or("👍"),
            })).await;
        }
        // Déplacement de token par le joueur
        "token_move" => {
            emit_to_gm(state, "player_token_move", serde_json::json!({
                "id": player_id,
                "name": player_name,
                "dx": env.data.get("dx").and_then(|v| v.as_i64()).unwrap_or(0),
                "dy": env.data.get("dy").and_then(|v| v.as_i64()).unwrap_or(0),
            })).await;
        }
        // Jet d'initiative — partagé avec MJ et groupe
        "initiative_roll" => {
            if let Ok(msg) = serde_json::to_string(&WsEnvelope {
                event: "group_chat_msg".into(),
                data: serde_json::json!({
                    "from": "⚡ Initiative",
                    "message": format!("{} : {}", player_name,
                        env.data.get("result").and_then(|v| v.as_i64()).unwrap_or(0)),
                }),
            }) {
                let _ = state.broadcast_tx.send(msg);
            }
            emit_to_gm(state, "player_initiative", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        "request_xp" => {
            let amount = env.data.get("amount").and_then(|v| v.as_u64()).unwrap_or(1) as u32;
            {
                let mut players = state.players.lock().await;
                if let Some(p) = players.get_mut(player_id) {
                    p.pending_xp = Some(amount);
                }
            }
            emit_to_gm(state, "player_xp_request", serde_json::json!({
                "id": player_id, "name": player_name, "amount": amount,
            })).await;
            notify_os(state, &format!("Demande XP — {}", player_name), &format!("{} demande {} XP", player_name, amount)).await;
        }
        "sketch_push" => {
            emit_to_gm(state, "player_sketch_push", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        "spawn_token" => {
            // Même identité canonique et même fiche que la mise à jour précédente.
            let (name, character) = {
                let players = state.players.lock().await;
                match players.get(player_id) {
                    Some(p) => (p.name.clone(), p.character.clone()),
                    None => return,
                }
            };
            let image = ["portrait","imageUrl","avatar"].iter().find_map(|k|
                character.get(*k).and_then(|v| v.as_str()).filter(|s| !s.is_empty()));
            emit_to_gm(state, "player_spawn_token", serde_json::json!({
                "id": player_id, "name": name, "image": image,
                "character": {
                    "nom": character.get("nom"),
                    "portrait": image,
                    "hp": character.get("hp").or_else(|| character.get("bless")),
                    "maxhp": character.get("maxhp").or_else(|| character.pointer("/profil/act/b"))
                }
            })).await;
        }
        "poll_vote" => {
            let option = env.data.get("option").and_then(|v| v.as_str()).unwrap_or("").to_string();
            emit_to_gm(state, "player_poll_vote", serde_json::json!({
                "id": player_id, "name": player_name, "option": option
            })).await;
        }
        "herbo_identify_attempt" => {
            emit_to_gm(state, "player_herbo_identify", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        "herbo_gather_attempt" => {
            emit_to_gm(state, "player_herbo_gather", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        "herbo_trade_transaction" => {
            emit_to_gm(state, "player_herbo_trade", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        "herbo_alchemy_coop_step" => {
            emit_to_gm(state, "player_alchemy_step", serde_json::json!({
                "id": player_id, "name": player_name, "data": env.data
            })).await;
        }
        _ => {}
    }
}

async fn emit_to_gm(state: &std::sync::Arc<ServerInner>, event: &str, data: serde_json::Value) {
    if let Some(handle) = state.app_handle.lock().await.as_ref() {
        let _ = handle.emit(event, data);
    }
}

async fn notify_os(state: &std::sync::Arc<ServerInner>, title: &str, body: &str) {
    use tauri_plugin_notification::NotificationExt;
    if let Some(handle) = state.app_handle.lock().await.as_ref() {
        let _ = handle.notification().builder().title(title).body(body).show();
    }
}

/// Envoie un message WS à un seul joueur, via son canal de connexion dédié (unicast_tx).
/// Les autres joueurs connectés ne reçoivent jamais cette trame (contrairement à un
/// envoi via broadcast_tx, qui diffuse physiquement à tous les sockets).
async fn send_to_player(state: &std::sync::Arc<ServerInner>, player_id: &str, msg: String) {
    if let Some(tx) = state.unicast_tx.lock().await.get(player_id) {
        let _ = tx.send(msg);
    }
}

/// Diffuse l'état du groupe à tous les joueurs connectés
async fn broadcast_group_state(state: &std::sync::Arc<ServerInner>) {
    let players = state.players.lock().await;
    let summary: Vec<serde_json::Value> = players.values().map(|p| {
        let hp = p.character.get("bless").and_then(|v| v.as_i64()).unwrap_or(0);
        let max_hp = p.character.pointer("/profil/act/b")
            .and_then(|v| v.as_str()).and_then(|s| s.parse::<i64>().ok())
            .or_else(|| p.character.get("maxhp").and_then(|v| v.as_i64()))
            .unwrap_or(0);
        serde_json::json!({
            "id": p.id, "name": p.name,
            "hp": hp, "maxhp": max_hp,
            "character_path": p.character_path,
            "conditions": p.conditions,
            "active_turn": p.active_turn,
            "pending_xp": p.pending_xp,
        })
    }).collect();
    drop(players);
    if let Ok(msg) = serde_json::to_string(&WsEnvelope {
        event: "group_state".into(),
        data: serde_json::json!({ "players": summary }),
    }) {
        let _ = state.broadcast_tx.send(msg);
    }
    // Also emit to GM (Player View)
    emit_to_gm(state, "sync_party_state", serde_json::json!({ "players": summary })).await;
}

// ── Utilities ─────────────────────────────────────────────────────────────────

pub(crate) fn local_ip() -> Option<String> {
    use std::net::UdpSocket;
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    sock.local_addr().ok().map(|a| a.ip().to_string())
}

pub(crate) fn generate_qr_svg(url: &str) -> String {
    use qrcode::QrCode;
    use qrcode::render::svg;
    match QrCode::new(url.as_bytes()) {
        Ok(code) => code
            .render::<svg::Color<'_>>()
            .min_dimensions(200, 200)
            .quiet_zone(false)
            .build(),
        Err(_) => String::new(),
    }
}

// ── Embedded player web app ───────────────────────────────────────────────────

const PLAYER_APP_HTML: &str = include_str!("player_app.html");
const CARNET_MJ_HTML: &str = include_str!("carnet_mj.html");
const MANIFEST_JSON: &str = include_str!("manifest.webmanifest");
const SERVICE_WORKER_JS: &str = include_str!("sw.js");
const ICON_SVG: &str = include_str!("icon.svg");
const ICON_PNG_192: &[u8] = include_bytes!("icon-192.png");
const ICON_PNG_512: &[u8] = include_bytes!("icon-512.png");

#[cfg(test)]
mod mdns_tests {
    use super::{mdns_announce, mdns_stop, MDNS_SERVICE_TYPE};

    /// La table annoncée par Grimoire doit être trouvable sur le réseau local.
    #[test]
    fn la_table_est_annoncee_en_mdns() {
        let ip = super::local_ip().unwrap_or_else(|| "127.0.0.1".to_string());
        mdns_announce(&ip, 7438);
        let browser = mdns_sd::ServiceDaemon::new().expect("daemon de recherche");
        let rx = browser.browse(MDNS_SERVICE_TYPE).expect("browse");
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        let mut trouve = None;
        while std::time::Instant::now() < deadline {
            if let Ok(mdns_sd::ServiceEvent::ServiceResolved(info)) =
                rx.recv_timeout(std::time::Duration::from_millis(500))
            {
                trouve = Some((info.get_port(), info.get_addresses().iter().map(|a| a.to_string()).collect::<Vec<_>>()));
                break;
            }
        }
        let _ = browser.shutdown();
        mdns_stop();
        let (port, addrs) = trouve.expect("table Grimoire introuvable en mDNS");
        assert_eq!(port, 7438);
        assert!(addrs.contains(&ip), "adresse annoncée {addrs:?}, attendue {ip}");
    }
}

#[cfg(test)]
mod campaign_tests {
    use super::*;

    fn fiche(nom: &str, pwd: Option<&str>) -> SavedCharacter {
        SavedCharacter { data: serde_json::json!({ "nom": nom }), path: None, password: pwd.map(String::from) }
    }

    #[test]
    fn la_fiche_de_la_campagne_est_prioritaire_a_la_connexion() {
        let vide = SavedCharacter { data: serde_json::Value::Null, path: None, password: None };
        assert!(ignore_phone_sheet(Some(&fiche("Ana B", None)), false));
        assert!(!ignore_phone_sheet(Some(&fiche("Ana B", None)), true), "coupure réseau");
        assert!(!ignore_phone_sheet(Some(&vide), false), "compte sans fiche");
        assert!(!ignore_phone_sheet(None, false), "nouveau joueur");
    }

    #[test]
    fn les_fiches_ne_passent_pas_d_une_campagne_a_l_autre() {
        let mut chars = HashMap::from([
            ("Ana".into(), fiche("Ana A", None)), ("Bo".into(), fiche("Bo A", None)),
            ("Cy".into(), fiche("Cy A", None)), ("Di".into(), fiche("Di A", Some("ok"))),
        ]);
        let mut players: HashMap<String, PlayerInfo> = ["Ana", "Bo", "Cy", "Di"].into_iter().map(|n| (n.to_string(), PlayerInfo {
            id: n.into(), name: n.into(), character: chars[n].data.clone(), character_path: Some("a.md".into()),
            conditions: vec!["poison".into()], active_turn: true, pending_xp: Some(1),
        })).collect();
        let b = HashMap::from([
            ("Ana".into(), fiche("Ana B", None)), ("Cy".into(), fiche("Cy B", Some("secret"))),
            ("Di".into(), fiche("Di B", Some("ok"))),
        ]);

        let (mut restore, refuse) = replace_campaign(&mut chars, &mut players, b);

        assert_eq!(chars.len(), 3, "Bo ne doit pas arriver dans la nouvelle campagne");
        assert_eq!(chars["Ana"].data["nom"], "Ana B");
        restore.sort_by(|x, y| x.0.cmp(&y.0));
        assert_eq!(restore.iter().map(|r| r.0.as_str()).collect::<Vec<_>>(), ["Ana", "Di"]);
        assert_eq!(refuse, ["Cy"], "mot de passe non prouvé");
        assert_eq!(players["Ana"].character["nom"], "Ana B");
        assert!(players["Bo"].character.is_null() && players["Bo"].conditions.is_empty());
        assert!(players["Cy"].character.is_null());
    }
}

// Le test réseau complet est exécuté sur Linux/macOS ; sous Windows, le
// harnais Tauri lie des DLL système qui empêchent son exécution (0xc0000139).
#[cfg(all(test, not(target_os = "windows")))]
mod live_map_websocket_tests {
    use super::*;
    use futures_util::StreamExt;
    use tokio_tungstenite::{client_async, tungstenite::Message as ClientMessage, WebSocketStream};
    use tokio::net::TcpStream;
    type Client = WebSocketStream<TcpStream>;

    async fn receive(client: &mut Client, name: &str) -> serde_json::Value {
        timeout(Duration::from_secs(5), async {
            loop {
                let msg = client.next().await.expect("socket fermée").expect("lecture WS");
                if let ClientMessage::Text(text) = msg {
                    let parsed: serde_json::Value = serde_json::from_str(&text).unwrap();
                    if parsed["event"] == name { return parsed["data"].clone(); }
                }
            }
        }).await.expect("événement WS attendu")
    }
    async fn join(url: &str, _name: &str) -> Client {
        let addr = url.strip_prefix("ws://").unwrap().split('/').next().unwrap();
        let stream = TcpStream::connect(addr).await.unwrap();
        let (client, _) = client_async(url, stream).await.unwrap();
        client
    }

    #[tokio::test]
    async fn websocket_live_map_latest_pause_and_reset() {
        // Serveur jetable sur boucle locale ; aucune fiche ni campagne réelle.
        let state = new_server();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("ws://{}/ws", listener.local_addr().unwrap());
        async fn map_socket(ws: WebSocketUpgrade, State(state): State<std::sync::Arc<ServerInner>>) -> impl IntoResponse {
            ws.on_upgrade(move |mut socket| async move {
                // Transport de carte identique à la boucle réelle après authentification.
                let mut rx = state.live_map.subscribe();
                if !live_map::send_latest(&mut socket, &mut rx).await { return; }
                loop {
                    tokio::select! {
                        changed = rx.changed() => {
                            if changed.is_err() || !live_map::send_latest(&mut socket, &mut rx).await { break; }
                        }
                        msg = socket.recv() => { if msg.is_none() || matches!(msg, Some(Ok(Message::Close(_)))) { break; } }
                    }
                }
            })
        }
        let router = Router::new().route("/ws", get(map_socket)).with_state(state.clone());
        let task = tokio::spawn(async move { axum::serve(listener, router).await.unwrap(); });
        let mut a = join(&url, "Test A").await;
        assert_eq!(receive(&mut a,"map_live_state").await["state"],"off");
        let lease = state.live_map.start();
        assert_eq!(receive(&mut a,"map_live_state").await["state"],"waiting");
        state.live_map.update(&lease,"frame",Some("scene-a".into()),Some("data:image/png;base64,AAAA".into())).unwrap();
        let first = receive(&mut a,"map_snapshot").await;
        assert_eq!(first["live"],true);
        assert_eq!(first["map_key"],"scene-a");
        state.live_map.update(&lease,"frame",Some("scene-a".into()),Some("data:image/png;base64,BBBB".into())).unwrap();
        let mut b = join(&url,"Test B").await;
        assert_eq!(receive(&mut b,"map_snapshot").await["image_data"],"data:image/png;base64,BBBB");
        assert_eq!(receive(&mut a,"map_snapshot").await["image_data"],"data:image/png;base64,BBBB");
        state.live_map.pause(&lease).unwrap();
        assert_eq!(receive(&mut a,"map_live_state").await["state"],"paused");
        assert_eq!(receive(&mut b,"map_live_state").await["state"],"paused");
        state.live_map.reset();
        assert_eq!(receive(&mut a,"map_live_state").await["clear"],true);
        assert_eq!(receive(&mut b,"map_live_state").await["clear"],true);
        assert!(state.live_map.update(&lease,"frame",Some("scene-a".into()),Some("data:image/png;base64,AAAA".into())).is_err());
        let _ = a.close(None).await; let _ = b.close(None).await;
        task.abort();
    }
}
