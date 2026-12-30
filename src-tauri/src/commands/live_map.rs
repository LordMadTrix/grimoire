
use serde_json::json;
use std::sync::Mutex;
use tokio::sync::watch;

// Une seule image en mémoire par table ; un téléphone lent saute les images
// intermédiaires au lieu de remplir la file des événements de jeu.
pub(super) struct LiveMap {
    lease: Mutex<Option<String>>,
    latest: watch::Sender<String>,
}

fn event(name: &str, data: serde_json::Value) -> String {
    json!({ "event": name, "data": data }).to_string()
}

pub(super) async fn send_latest(socket: &mut axum::extract::ws::WebSocket, rx: &mut watch::Receiver<String>) -> bool {
    let frame = rx.borrow_and_update().clone();
    matches!(tokio::time::timeout(std::time::Duration::from_secs(8), socket.send(axum::extract::ws::Message::Text(frame))).await, Ok(Ok(())))
}

fn status(state: &str, clear: bool) -> String {
    event("map_live_state", json!({ "state": state, "clear": clear }))
}

impl LiveMap {
    pub fn new() -> Self {
        let (latest, _) = watch::channel(status("off", true));
        Self { lease: Mutex::new(None), latest }
    }

    pub fn subscribe(&self) -> watch::Receiver<String> { self.latest.subscribe() }

    pub fn reset(&self) {
        let mut active = self.lease.lock().unwrap();
        *active = None;
        self.latest.send_replace(status("off", true));
    }

    pub fn start(&self) -> String {
        let mut active = self.lease.lock().unwrap();
        let lease = uuid::Uuid::new_v4().to_string();
        *active = Some(lease.clone());
        self.latest.send_replace(status("waiting", false));
        lease
    }

    pub fn manual(&self, image: String) -> Result<(), String> {
        let active = self.lease.lock().unwrap();
        if active.is_some() { return Err("La carte est déjà partagée en direct.".into()); }
        if !image.starts_with("data:image/png;base64,") || image.len() <= 22 || image.len() > 16_000_000 {
            return Err("Aperçu de carte invalide ou trop volumineux.".into());
        }
        // Le même canal sans file d'attente empêche de rejouer une ancienne carte.
        self.latest.send_replace(event("map_snapshot", json!({ "image_data": image, "live": false })));
        Ok(())
    }

    pub fn pause(&self, lease: &str) -> Result<(), String> {
        let mut active = self.lease.lock().unwrap();
        if active.as_deref() != Some(lease) { return Err("Partage de carte expiré.".into()); }
        *active = None;
        self.latest.send_replace(status("paused", false));
        Ok(())
    }

    pub fn update(&self, lease: &str, mode: &str, map_key: Option<String>, image: Option<String>) -> Result<(), String> {
        // Verrou commun au démarrage, à la pause et au changement de campagne :
        // une capture tardive d'une ancienne table ne peut pas écraser le reset.
        let active = self.lease.lock().unwrap();
        if active.as_deref() != Some(lease) { return Err("Partage de carte expiré.".into()); }
        match mode {
            "heartbeat" => {},
            "waiting" => { self.latest.send_replace(status("waiting", true)); },
            "frame" => {
                let key = map_key.filter(|s| !s.is_empty() && s.len() <= 80 && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
                    .ok_or("Identifiant de carte invalide.")?;
                let data = image.filter(|s| s.starts_with("data:image/png;base64,") && s.len() > 22 && s.len() <= 16_000_000)
                    .ok_or("Aperçu de carte invalide ou trop volumineux.")?;
                self.latest.send_replace(event("map_snapshot", json!({
                    "image_data": data, "map_key": key, "live": true
                })));
            },
            _ => return Err("Action de partage inconnue.".into()),
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const PNG: &str = "data:image/png;base64,AAAA";
    #[test]
    fn latest_only_pause_restart_and_campaign_reset() {
        let live = LiveMap::new();
        let mut rx = live.subscribe();
        let lease = live.start();
        live.update(&lease, "frame", Some("carte-1".into()), Some(PNG.into())).unwrap();
        live.update(&lease, "frame", Some("carte-2".into()), Some(PNG.into())).unwrap();
        assert!(rx.borrow_and_update().contains("carte-2"));
        let new_player = live.subscribe();
        assert!(new_player.borrow().contains("carte-2"));
        live.update(&lease, "heartbeat", None, None).unwrap();
        assert!(!rx.has_changed().unwrap());
        live.pause(&lease).unwrap();
        assert!(rx.borrow_and_update().contains("paused"));
        assert!(live.update(&lease, "frame", Some("carte-3".into()), Some(PNG.into())).is_err());
        let next = live.start();
        assert!(live.update(&lease, "waiting", None, None).is_err());
        live.update(&next, "waiting", None, None).unwrap();
        assert!(rx.borrow_and_update().contains("\"clear\":true"));
        live.reset();
        assert!(rx.borrow_and_update().contains("\"state\":\"off\""));
        assert!(live.update(&next, "heartbeat", None, None).is_err());
        assert!(!live.subscribe().borrow().contains("image_data"));
    }
    #[test]
    fn refuses_non_png_and_non_opaque_key() {
        let live = LiveMap::new();
        let lease = live.start();
        assert!(live.update(&lease, "frame", Some("C:/secret".into()), Some(PNG.into())).is_err());
        assert!(live.update(&lease, "frame", Some("ok".into()), Some("data:image/jpeg;base64,AAAA".into())).is_err());
    }
}
