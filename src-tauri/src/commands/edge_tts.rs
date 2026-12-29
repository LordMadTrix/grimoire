use std::time::{SystemTime, UNIX_EPOCH};
use tauri::command;
use tokio_tungstenite::{connect_async, tungstenite::protocol::Message};
use tokio_tungstenite::tungstenite::http::Request;
use futures_util::{SinkExt, StreamExt};
use chrono::Utc;
use sha2::{Sha256, Digest};
use uuid::Uuid;

const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const SEC_MS_GEC_VERSION: &str = "1-143.0.3650.75";
const WIN_EPOCH: u64 = 11644473600;

fn generate_sec_ms_gec() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let ticks = now + WIN_EPOCH;
    let rounded = ticks - (ticks % 300);
    let str_to_hash = format!("{}{TRUSTED_CLIENT_TOKEN}", rounded * 10_000_000);
    
    let mut hasher = Sha256::new();
    hasher.update(str_to_hash.as_bytes());
    hex::encode(hasher.finalize()).to_uppercase()
}

fn escape_xml(unsafe_str: &str) -> String {
    unsafe_str
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

/// Synthétise un texte en voix neuronale IA haute définition Edge Neural TTS
#[command]
pub async fn tts_synthesize_neural(
    text: String,
    voice: String,
    rate: Option<f32>,
    pitch: Option<f32>,
) -> Result<Vec<u8>, String> {
    let _ = rustls::crypto::ring::default_provider().install_default();

    let clean_text = text.trim();
    if clean_text.is_empty() {
        return Err("Texte vide".into());
    }

    let voice_id = if voice.is_empty() {
        "fr-FR-HenriNeural".to_string()
    } else {
        voice
    };

    let rate_val = rate.unwrap_or(1.0);
    let pitch_val = pitch.unwrap_or(1.0);

    let rate_pct = ((rate_val - 1.0) * 100.0).round() as i32;
    let rate_str = if rate_pct >= 0 {
        format!("+{rate_pct}%")
    } else {
        format!("{rate_pct}%")
    };

    let pitch_hz = ((pitch_val - 1.0) * 100.0).round() as i32;
    let pitch_str = if pitch_hz >= 0 {
        format!("+{pitch_hz}Hz")
    } else {
        format!("{pitch_hz}Hz")
    };

    // ── Stratégie 1 : Appel direct au module système edge-tts (Python) ──
    for py_bin in &["python", "py", "python3"] {
        let temp_dir = std::env::temp_dir();
        let temp_file = temp_dir.join(format!("grimoire_tts_{}.mp3", Uuid::new_v4().simple()));

        let mut cmd = tokio::process::Command::new(py_bin);
        // Forme --option=valeur : une valeur negative ("-20%") ou un texte
        // commencant par "-" serait sinon pris pour un nouvel argument
        // par argparse et ferait echouer la synthese.
        let rate_arg = format!("--rate={rate_str}");
        let pitch_arg = format!("--pitch={pitch_str}");
        let text_arg = format!("--text={clean_text}");
        let media_arg = format!("--write-media={}", temp_file.to_string_lossy());
        cmd.args([
            "-m",
            "edge_tts",
            "--voice",
            &voice_id,
            &rate_arg,
            &pitch_arg,
            &text_arg,
            &media_arg,
        ]);

        #[cfg(windows)]
        {
            #[allow(unused_imports)]
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        if let Ok(output) = cmd.output().await {
            if output.status.success() && temp_file.exists() {
                if let Ok(bytes) = std::fs::read(&temp_file) {
                    let _ = std::fs::remove_file(&temp_file);
                    if !bytes.is_empty() {
                        return Ok(bytes);
                    }
                }
            }
            if temp_file.exists() {
                let _ = std::fs::remove_file(&temp_file);
            }
        }
    }

    let connection_id = Uuid::new_v4().simple().to_string();
    let sec_ms_gec = generate_sec_ms_gec();

    let uri = format!(
        "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken={TRUSTED_CLIENT_TOKEN}&ConnectionId={connection_id}&Sec-MS-GEC={sec_ms_gec}&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}"
    );

    let muid = Uuid::new_v4().simple().to_string().to_uppercase();

    let request = Request::builder()
        .uri(&uri)
        .header("Pragma", "no-cache")
        .header("Cache-Control", "no-cache")
        .header("Origin", "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold")
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0")
        .header("Accept-Encoding", "gzip, deflate, br, zstd")
        .header("Accept-Language", "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7")
        .header("Cookie", format!("muid={muid};"))
        .header("Host", "speech.platform.bing.com")
        .header("Sec-WebSocket-Key", tokio_tungstenite::tungstenite::handshake::client::generate_key())
        .header("Sec-WebSocket-Version", "13")
        .header("Connection", "Upgrade")
        .header("Upgrade", "websocket")
        .body(())
        .map_err(|e| format!("Erreur construction requête WebSocket : {e}"))?;

    let (mut ws_stream, _) = tokio::time::timeout(
        std::time::Duration::from_secs(15),
        connect_async(request),
    )
    .await
    .map_err(|_| "Délai de connexion au serveur Edge-TTS dépassé".to_string())?
    .map_err(|e| format!("Impossible de se connecter au serveur Edge-TTS : {e}"))?;

    let now_iso = Utc::now().to_rfc3339();

    // 1. Envoyer la configuration audio MP3
    let config_payload = serde_json::json!({
        "context": {
            "synthesis": {
                "audio": {
                    "metadataoptions": {
                        "sentenceBoundaryEnabled": "false",
                        "wordBoundaryEnabled": "false"
                    },
                    "outputFormat": "audio-24khz-48kbitrate-mono-mp3"
                }
            }
        }
    });

    let config_msg = format!(
        "X-Timestamp:{now_iso}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{config_payload}"
    );

    ws_stream
        .send(Message::Text(config_msg))
        .await
        .map_err(|e| format!("Erreur envoi config : {e}"))?;

    // 2. Envoyer le texte SSML avec pauses naturelles
    let escaped_text = escape_xml(clean_text)
        .replace("\n\n", "<break time='350ms'/>\n")
        .replace('\n', " ");
    let req_id = Uuid::new_v4().simple().to_string();
    let ssml = format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='fr-FR'><voice name='{voice_id}'><prosody pitch='{pitch_str}' rate='{rate_str}'>{escaped_text}</prosody></voice></speak>"
    );

    let ssml_msg = format!(
        "X-RequestId:{req_id}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{now_iso}\r\nPath:ssml\r\n\r\n{ssml}"
    );

    ws_stream
        .send(Message::Text(ssml_msg))
        .await
        .map_err(|e| format!("Erreur envoi SSML : {e}"))?;

    // 3. Réception des flux MP3 binaires
    let mut audio_bytes = Vec::new();

    loop {
        // Timeout de lecture : un flux qui se fige ne doit pas bloquer l'appel.
        let msg_res = match tokio::time::timeout(
            std::time::Duration::from_secs(30),
            ws_stream.next(),
        ).await {
            Ok(Some(m)) => m,
            Ok(None) => break,
            Err(_) => return Err("Délai de réception du flux Edge-TTS dépassé".into()),
        };
        match msg_res {
            Ok(Message::Text(txt)) => {
                if txt.contains("Path:turn.end") {
                    break;
                }
            }
            Ok(Message::Binary(bin)) => {
                if bin.len() > 2 {
                    let header_len = u16::from_be_bytes([bin[0], bin[1]]) as usize;
                    if bin.len() > 2 + header_len {
                        let header_part = String::from_utf8_lossy(&bin[2..2 + header_len]);
                        if header_part.contains("Path:audio") {
                            audio_bytes.extend_from_slice(&bin[2 + header_len..]);
                        }
                    }
                }
            }
            Ok(Message::Close(_)) => break,
            Err(e) => return Err(format!("Erreur flux audio : {e}")),
            _ => {}
        }
    }

    if audio_bytes.is_empty() {
        return Err("Aucun octet audio reçu du serveur de synthèse vocale.".into());
    }

    Ok(audio_bytes)
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct EdgeTtsStatus {
    pub python_available: bool,
    pub python_path: Option<String>,
    pub edge_tts_installed: bool,
    pub edge_tts_version: Option<String>,
    pub ready: bool,
}

/// Vérifie si Python et le module edge-tts sont installés sur la machine
#[command]
pub async fn check_edge_tts_status() -> Result<EdgeTtsStatus, String> {
    let mut python_found = false;
    let mut py_executable = None;

    for py_bin in &["python", "py", "python3"] {
        let mut cmd = tokio::process::Command::new(py_bin);
        cmd.arg("--version");
        #[cfg(windows)]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        if let Ok(output) = cmd.output().await {
            if output.status.success() {
                python_found = true;
                py_executable = Some(py_bin.to_string());
                break;
            }
        }
    }

    if !python_found {
        return Ok(EdgeTtsStatus {
            python_available: false,
            python_path: None,
            edge_tts_installed: false,
            edge_tts_version: None,
            ready: false,
        });
    }

    let py_bin = py_executable.unwrap_or_else(|| "python".to_string());

    let mut check_cmd = tokio::process::Command::new(&py_bin);
    check_cmd.args(["-m", "edge_tts", "--version"]);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        check_cmd.creation_flags(CREATE_NO_WINDOW);
    }

    if let Ok(output) = check_cmd.output().await {
        if output.status.success() {
            let ver_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let version = if ver_str.is_empty() {
                String::from_utf8_lossy(&output.stderr).trim().to_string()
            } else {
                ver_str
            };
            return Ok(EdgeTtsStatus {
                python_available: true,
                python_path: Some(py_bin),
                edge_tts_installed: true,
                edge_tts_version: if version.is_empty() { None } else { Some(version) },
                ready: true,
            });
        }
    }

    Ok(EdgeTtsStatus {
        python_available: true,
        python_path: Some(py_bin),
        edge_tts_installed: false,
        edge_tts_version: None,
        ready: false,
    })
}

/// Installe automatiquement edge-tts (et Python via winget si nécessaire) en 1 clic
#[command]
pub async fn install_edge_tts_auto() -> Result<String, String> {
    let mut py_executable = None;

    for py_bin in &["python", "py", "python3"] {
        let mut cmd = tokio::process::Command::new(py_bin);
        cmd.arg("--version");
        #[cfg(windows)]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        if let Ok(output) = cmd.output().await {
            if output.status.success() {
                py_executable = Some(py_bin.to_string());
                break;
            }
        }
    }

    // Si Python n'est pas encore présent sur Windows, tenter winget
    if py_executable.is_none() {
        #[cfg(windows)]
        {
            let mut winget = tokio::process::Command::new("winget");
            winget.args(["install", "-e", "--id", "Python.Python.3.11", "--accept-package-agreements", "--accept-source-agreements"]);
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            winget.creation_flags(CREATE_NO_WINDOW);
            let _ = winget.output().await;

            for py_bin in &["python", "py", "python3"] {
                let mut cmd = tokio::process::Command::new(py_bin);
                cmd.arg("--version");
                cmd.creation_flags(CREATE_NO_WINDOW);
                if let Ok(output) = cmd.output().await {
                    if output.status.success() {
                        py_executable = Some(py_bin.to_string());
                        break;
                    }
                }
            }
        }
    }

    let py_bin = py_executable.ok_or_else(|| {
        "Python n'est pas installé sur cet ordinateur. Installez Python depuis python.org ou Microsoft Store pour activer les 13 voix IA.".to_string()
    })?;

    // Exécuter pip install --upgrade edge-tts
    let mut pip_cmd = tokio::process::Command::new(&py_bin);
    pip_cmd.args(["-m", "pip", "install", "--upgrade", "edge-tts"]);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        pip_cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = pip_cmd.output().await.map_err(|e| format!("Erreur exécution pip : {e}"))?;

    if !output.status.success() {
        let mut user_pip = tokio::process::Command::new(&py_bin);
        user_pip.args(["-m", "pip", "install", "--upgrade", "--user", "edge-tts"]);
        #[cfg(windows)]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            user_pip.creation_flags(CREATE_NO_WINDOW);
        }
        let user_output = user_pip.output().await.map_err(|e| format!("Erreur exécution pip user : {e}"))?;
        if !user_output.status.success() {
            let stderr = String::from_utf8_lossy(&user_output.stderr);
            return Err(format!("Échec de l'installation de edge-tts : {stderr}"));
        }
    }

    // Vérifier la version installée
    let mut verify_cmd = tokio::process::Command::new(&py_bin);
    verify_cmd.args(["-m", "edge_tts", "--version"]);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        verify_cmd.creation_flags(CREATE_NO_WINDOW);
    }
    if let Ok(v_output) = verify_cmd.output().await {
        let ver = String::from_utf8_lossy(&v_output.stdout).trim().to_string();
        return Ok(format!("Les 13 Voix Neuronales IA (edge-tts {}) sont prêtes !", if ver.is_empty() { "7.x".to_string() } else { ver }));
    }

    Ok("Les Voix Neuronales IA sont installées et opérationnelles !".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[ignore = "appelle le service Edge-TTS de Microsoft, qui refuse les serveurs d'intégration continue : cargo test -- --ignored"]
    async fn test_edge_tts() {
        let res = tts_synthesize_neural("Bonjour aventurier".to_string(), "fr-FR-HenriNeural".to_string(), None, None).await;
        println!("Test Edge TTS result: {:?}", res.as_ref().map(|v| v.len()));
        assert!(res.is_ok(), "TTS failed: {:?}", res.err());
    }

    #[tokio::test]
    async fn test_check_python_edge_tts() {
        let res = check_edge_tts_status().await;
        println!("edge-tts status: {:?}", res);
        assert!(res.is_ok());
    }
}
