use std::{
    collections::HashMap,
    net::Ipv4Addr,
    sync::{Arc, OnceLock},
};

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, State,
    },
    http::StatusCode,
    response::{Html, IntoResponse},
    routing::get,
    Router,
};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::{mpsc, watch, Mutex};
use uuid::Uuid;

use super::player_server::{generate_qr_svg, local_ip};

const PAGE: &str = include_str!("diffusion.html");
const MAX_SPECTATEURS: usize = 8;
const MAX_SIGNAL: usize = 65_536;

struct Table {
    code: String,
    port: u16,
    signaler: Box<dyn Fn(Value) + Send + Sync>,
    spectateurs: Mutex<HashMap<String, mpsc::Sender<String>>>,
    arret: watch::Sender<bool>,
}

fn table_active() -> &'static Mutex<Option<Arc<Table>>> {
    static TABLE: OnceLock<Mutex<Option<Arc<Table>>>> = OnceLock::new();
    TABLE.get_or_init(|| Mutex::new(None))
}

#[derive(Serialize)]
pub struct InfosDiffusion {
    url: String,
    qr_svg: String,
}

#[tauri::command]
pub async fn demarrer_diffusion(app: AppHandle) -> Result<InfosDiffusion, String> {
    let mut active = table_active().lock().await;
    if active.is_some() {
        return Err("Une diffusion est déjà en cours.".into());
    }
    let ip = local_ip().ok_or("Aucune adresse IPv4 de réseau local disponible.")?;
    let listener = tokio::net::TcpListener::bind((Ipv4Addr::UNSPECIFIED, 0))
        .await
        .map_err(|e| format!("Impossible d’ouvrir le serveur de diffusion : {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let code = Uuid::new_v4().simple().to_string();
    let url = format!("http://{ip}:{port}/direct/{code}");
    let (arret, mut fermer) = watch::channel(false);
    let signaler = Box::new(move |message| {
        let _ = app.emit_to("main", "diffusion-spectateur", message);
    });
    let table = Arc::new(Table {
        code,
        port,
        signaler,
        spectateurs: Mutex::new(HashMap::new()),
        arret,
    });
    let routes = routeur(table.clone());
    *active = Some(table);
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(listener, routes)
            .with_graceful_shutdown(async move {
                let _ = fermer.wait_for(|arrete| *arrete).await;
            })
            .await;
    });
    Ok(InfosDiffusion {
        qr_svg: generate_qr_svg(&url),
        url,
    })
}

#[tauri::command]
pub async fn arreter_diffusion() {
    if let Some(table) = table_active().lock().await.take() {
        table.arret.send_replace(true);
    }
}

fn url_relais_chrome(port: u16, code: &str, nom: &str) -> Result<reqwest::Url, String> {
    let mut url = reqwest::Url::parse(&format!("http://127.0.0.1:{port}/direct/{code}"))
        .map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("tv", nom);
    Ok(url)
}

#[tauri::command]
pub async fn ouvrir_diffusion_chrome(nom: String) -> Result<(), String> {
    let nom: String = nom
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(100)
        .collect();
    if nom.is_empty() {
        return Err("Choisis un écran Google Cast.".into());
    }
    let table = table_active()
        .lock()
        .await
        .clone()
        .ok_or("Démarre la diffusion avant d’ouvrir Chrome.")?;
    let url = url_relais_chrome(table.port, &table.code, &nom)?;
    lancer_chrome(url.as_str())
}

#[cfg(windows)]
fn lancer_chrome(url: &str) -> Result<(), String> {
    let chrome = ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(std::path::PathBuf::from)
        .map(|racine| {
            racine
                .join("Google")
                .join("Chrome")
                .join("Application")
                .join("chrome.exe")
        })
        .find(|fichier| fichier.is_file())
        .ok_or("Google Chrome est introuvable sur ce PC.")?;
    // Comme les autres lanceurs : empecher Chrome d'heriter les sockets
    // d'ecoute du serveur (sinon le port 7438 reste bloque au redemarrage).
    super::moteur::proteger_sockets();
    std::process::Command::new(chrome)
        .arg("--new-window")
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Impossible d’ouvrir Google Chrome : {e}"))
}

#[cfg(not(windows))]
fn lancer_chrome(_url: &str) -> Result<(), String> {
    Err("Ouvre le lien du direct dans Chrome, puis utilise le menu Caster.".into())
}

#[tauri::command]
pub async fn offre_diffusion(id: String, description: Value) -> Result<(), String> {
    if description["type"] != "offer"
        || description["sdp"]
            .as_str()
            .map_or(true, |s| s.len() > MAX_SIGNAL)
    {
        return Err("Offre de diffusion invalide.".into());
    }
    let table = table_active()
        .lock()
        .await
        .clone()
        .ok_or("Diffusion arrêtée.")?;
    let spectateurs = table.spectateurs.lock().await;
    let spectateur = spectateurs.get(&id).ok_or("Spectateur déconnecté.")?;
    spectateur
        .try_send(description.to_string())
        .map_err(|_| "Spectateur indisponible.".into())
}

const SERVICES_ECRANS: [(&str, &str); 2] = [
    ("_googlecast._tcp.local.", "Google Cast"),
    ("_airplay._tcp.local.", "AirPlay"),
];

#[derive(Serialize)]
pub struct EcranDetecte {
    identifiant: String,
    nom: String,
    protocole: &'static str,
}

fn ecran_detecte(
    info: &mdns_sd::ServiceInfo,
    service: &str,
    protocole: &'static str,
) -> EcranDetecte {
    let instance = info
        .get_fullname()
        .strip_suffix(service)
        .unwrap_or(info.get_fullname())
        .trim_end_matches('.');
    let nom = info
        .get_property_val_str("fn")
        .map(str::trim)
        .filter(|nom| !nom.is_empty())
        .unwrap_or(instance)
        .chars()
        .filter(|c| !c.is_control())
        .take(100)
        .collect();
    EcranDetecte {
        identifiant: info.get_fullname().to_owned(),
        nom,
        protocole,
    }
}

#[tauri::command]
pub async fn chercher_ecrans_reseau() -> Result<Vec<EcranDetecte>, String> {
    use mdns_sd::{ServiceDaemon, ServiceEvent};
    use tokio::time::{Duration, Instant};

    let daemon =
        ServiceDaemon::new().map_err(|e| format!("Découverte réseau indisponible : {e}"))?;
    let resultat = async {
        let cast = daemon
            .browse(SERVICES_ECRANS[0].0)
            .map_err(|e| e.to_string())?;
        let airplay = daemon
            .browse(SERVICES_ECRANS[1].0)
            .map_err(|e| e.to_string())?;
        let limite = Instant::now() + Duration::from_secs(3);
        let mut appareils = HashMap::new();
        loop {
            let (index, evenement) = tokio::select! {
                _ = tokio::time::sleep_until(limite) => break,
                resultat = cast.recv_async() => (0, resultat),
                resultat = airplay.recv_async() => (1, resultat),
            };
            match evenement.map_err(|e| e.to_string())? {
                ServiceEvent::ServiceResolved(info) => {
                    let (service, protocole) = SERVICES_ECRANS[index];
                    let ecran = ecran_detecte(&info, service, protocole);
                    appareils.insert(ecran.identifiant.clone(), ecran);
                }
                ServiceEvent::ServiceRemoved(_, identifiant) => {
                    appareils.remove(&identifiant);
                }
                _ => {}
            }
        }
        let mut ecrans: Vec<_> = appareils.into_values().collect();
        ecrans.sort_by(|a, b| a.nom.cmp(&b.nom).then(a.protocole.cmp(b.protocole)));
        Ok(ecrans)
    }
    .await;
    let _ = daemon.shutdown();
    resultat
}

fn routeur(table: Arc<Table>) -> Router {
    Router::new()
        .route("/direct/:code", get(page))
        .route("/direct/:code/ws", get(websocket))
        .with_state(table)
}

async fn page(State(table): State<Arc<Table>>, Path(code): Path<String>) -> impl IntoResponse {
    if table.code != code || *table.arret.borrow() {
        return StatusCode::NOT_FOUND.into_response();
    }
    (
        [
            ("cache-control", "no-store"),
            ("referrer-policy", "no-referrer"),
        ],
        Html(PAGE),
    )
        .into_response()
}

async fn websocket(
    State(table): State<Arc<Table>>,
    Path(code): Path<String>,
    ws: WebSocketUpgrade,
) -> impl IntoResponse {
    if table.code != code || *table.arret.borrow() {
        return StatusCode::NOT_FOUND.into_response();
    }
    ws.max_message_size(MAX_SIGNAL)
        .max_frame_size(MAX_SIGNAL)
        .on_upgrade(move |socket| regarder(socket, table))
        .into_response()
}

async fn regarder(mut socket: WebSocket, table: Arc<Table>) {
    let mut fermer = table.arret.subscribe();
    let id = Uuid::new_v4().to_string();
    let (tx, mut rx) = mpsc::channel::<String>(2);
    {
        let mut spectateurs = table.spectateurs.lock().await;
        if spectateurs.len() >= MAX_SPECTATEURS || *fermer.borrow() {
            return;
        }
        spectateurs.insert(id.clone(), tx);
    }
    (table.signaler)(json!({ "id": id, "action": "arrivee" }));
    let mut reponse_recue = false;
    loop {
        tokio::select! {
            _ = async { let _ = fermer.wait_for(|arrete| *arrete).await; } => break,
            offre = rx.recv() => {
                let Some(offre) = offre else { break };
                let envoi = tokio::time::timeout(std::time::Duration::from_secs(5), socket.send(Message::Text(offre))).await;
                if !matches!(envoi, Ok(Ok(()))) { break; }
            }
            message = socket.recv() => match message {
                Some(Ok(Message::Text(texte))) if !reponse_recue => {
                    let Ok(description) = serde_json::from_str::<Value>(&texte) else { break };
                    if description["type"] != "answer" || description["sdp"].as_str().is_none() {
                        break;
                    }
                    reponse_recue = true;
                    let nom: String = description["nom"].as_str().unwrap_or("").trim().chars()
                        .filter(|c| !c.is_control()).take(60).collect();
                    let description = json!({ "type": "answer", "sdp": description["sdp"] });
                    (table.signaler)(json!({
                        "id": id, "action": "reponse", "description": description, "nom": nom,
                    }));
                }
                Some(Ok(Message::Ping(_) | Message::Pong(_))) => {}
                _ => break,
            }
        }
    }
    table.spectateurs.lock().await.remove(&id);
    (table.signaler)(json!({ "id": id, "action": "depart" }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::{SinkExt, StreamExt};
    use tokio_tungstenite::{connect_async, tungstenite::Message as Trame};

    #[test]
    fn le_relais_reste_local_et_encode_le_nom_de_la_tv() {
        let url = url_relais_chrome(34210, "abc123", "TV du salon & cuisine").unwrap();
        assert_eq!(url.host_str(), Some("127.0.0.1"));
        assert_eq!(url.port(), Some(34210));
        assert_eq!(url.path(), "/direct/abc123");
        assert_eq!(url.query_pairs().next().unwrap().1, "TV du salon & cuisine");
    }

    #[test]
    fn utilise_le_nom_annonce_sinon_le_nom_de_service() {
        let (cast, protocole) = SERVICES_ECRANS[0];
        let tv = mdns_sd::ServiceInfo::new(
            cast,
            "cast-123",
            "test.local.",
            "192.168.1.5",
            8009,
            &[("fn", "TV du salon")][..],
        )
        .unwrap();
        assert_eq!(ecran_detecte(&tv, cast, protocole).nom, "TV du salon");

        let (airplay, protocole) = SERVICES_ECRANS[1];
        let tv = mdns_sd::ServiceInfo::new(
            airplay,
            "TV bureau",
            "test.local.",
            "192.168.1.6",
            7000,
            None,
        )
        .unwrap();
        assert_eq!(ecran_detecte(&tv, airplay, protocole).nom, "TV bureau");
    }

    #[tokio::test]
    async fn le_lien_prive_echange_les_signaux_et_expire_a_l_arret() {
        let (arret, _) = watch::channel(false);
        let (evenements, mut sortie) = mpsc::unbounded_channel();
        let table = Arc::new(Table {
            code: "table-test".into(),
            port: 0,
            signaler: Box::new(move |message| {
                let _ = evenements.send(message);
            }),
            spectateurs: Mutex::new(HashMap::new()),
            arret,
        });
        let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .unwrap();
        let adresse = listener.local_addr().unwrap();
        let routes = routeur(table.clone());
        let serveur = tokio::spawn(async move { axum::serve(listener, routes).await.unwrap() });
        let url = format!("http://{adresse}/direct/table-test");
        assert_eq!(reqwest::get(&url).await.unwrap().status(), StatusCode::OK);
        assert!(connect_async(format!("ws://{adresse}/direct/inconnu/ws"))
            .await
            .is_err());
        let (mut client, _) = connect_async(format!("ws://{adresse}/direct/table-test/ws"))
            .await
            .unwrap();
        let arrivee = sortie.recv().await.unwrap();
        assert_eq!(arrivee["action"], "arrivee");
        let id = arrivee["id"].as_str().unwrap();
        let offre = json!({"type": "offer", "sdp": "video et audio"}).to_string();
        table.spectateurs.lock().await[id]
            .send(offre.clone())
            .await
            .unwrap();
        assert_eq!(
            client.next().await.unwrap().unwrap().into_text().unwrap(),
            offre
        );
        let reponse = json!({"type": "answer", "sdp": "reponse", "nom": "TV du salon"});
        client.send(Trame::Text(reponse.to_string())).await.unwrap();
        let evenement = sortie.recv().await.unwrap();
        assert_eq!(
            evenement["description"],
            json!({"type": "answer", "sdp": "reponse"})
        );
        assert_eq!(evenement["nom"], "TV du salon");
        table.arret.send_replace(true);
        assert_eq!(sortie.recv().await.unwrap()["action"], "depart");
        assert_eq!(
            reqwest::get(url).await.unwrap().status(),
            StatusCode::NOT_FOUND
        );
        serveur.abort();
    }
}
