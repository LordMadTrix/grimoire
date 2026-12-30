//! Galerie Compagnon : le catalogue d'images public déjà intégré à Grimoire,
//! strictement limité au dossier Token. Aucune lecture du coffre ou du Drive privé.
use axum::Json;
use serde::Serialize;
use std::{collections::HashSet, sync::OnceLock};

const TOKENS: &str = include_str!("../../../public/drive-fragments/Token.json");

#[derive(Debug, Serialize)]
pub(super) struct PortraitToken {
    id: String,
    name: String,
    category: String,
}

fn clean_label(label: &str, max_chars: usize) -> String {
    label.trim().chars().filter(|c| !c.is_control()).take(max_chars).collect()
}

fn tokens_only(raw: &str) -> Vec<PortraitToken> {
    let rows = serde_json::from_str::<Vec<serde_json::Value>>(raw).unwrap_or_default();
    let mut seen = HashSet::new();
    rows.into_iter().filter_map(|row| {
        let fields = row.as_array()?;
        let id = fields.first()?.as_str()?;
        let path = fields.get(1)?.as_str()?;
        let label = fields.get(2)?.as_str()?;
        if !(10..=100).contains(&id.len()) || !id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-') {
            return None;
        }
        // Aucun chemin personnalisé : trois segments minimum, le dossier Token
        // doit être strictement à la racine assets/, pas sous maps/ ou stamps/.
        let parts: Vec<_> = path.split('/').collect();
        if parts.len() < 3 || !parts[0].eq_ignore_ascii_case("assets") ||
            !["token", "tokens"].iter().any(|folder| parts[1].eq_ignore_ascii_case(folder)) ||
            parts.iter().any(|p| p.is_empty() || *p == "." || *p == ".." || p.contains('\\') || p.chars().any(char::is_control)) {
            return None;
        }
        let file = parts.last()?;
        let ext = file.rsplit_once('.')?.1.to_ascii_lowercase();
        if !matches!(ext.as_str(), "png" | "webp" | "jpg" | "jpeg") { return None; }
        let name = clean_label(label, 120);
        let category = clean_label(if parts.len() > 3 { parts[2] } else { "Général" }, 100);
        if name.is_empty() || category.is_empty() || !seen.insert(id.to_owned()) { return None; }
        Some(PortraitToken { id: id.into(), name, category })
    }).collect()
}

/// N'expose que les références d'images du catalogue Céleste préexistant.
/// Aucun URL fourni par le client, aucune clef, aucun contenu de campagne.
pub(super) async fn serve_catalog() -> Json<&'static [PortraitToken]> {
    static CATALOG: OnceLock<Vec<PortraitToken>> = OnceLock::new();
    Json(CATALOG.get_or_init(|| tokens_only(TOKENS)).as_slice())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filtre_strictement_tokens() {
        let raw = r#"[
            ["abcdefghij", "assets/Token/Humans/hero.png", "Héros"],
            ["abcdefghij", "assets/Token/Humans/hero2.png", "Dupliqué"],
            ["0123456789", "assets/maps/Token/map.png", "Carte secrète"],
            ["012345678a", "assets/stamps/token/trap.png", "Piège"],
            ["012345678b", "assets/Token/../maps/map.png", "Traversée"],
            ["012345678c", "assets/Token/Humans/evil.svg", "SVG"],
            ["https://example.com", "assets/Token/Humans/bad.png", "URL"],
            ["012345678d", "assets/Token/Humans/ok.webp", "Autre héros"],
            ["012345678e", "assets/Token/hero.jpg", "Sans dossier"]
        ]"#;
        let data = tokens_only(raw);
        assert_eq!(data.len(), 3);
        assert_eq!(data[0].name, "Héros");
        assert_eq!(data[0].category, "Humans");
        assert_eq!(data[2].category, "Général");
        let json = serde_json::to_value(&data).unwrap();
        assert!(json[0].get("path").is_none());
        assert!(json[0].get("url").is_none());
    }

    #[test]
    fn catalogue_celeste_disponible() {
        let tokens = tokens_only(TOKENS);
        assert!(tokens.len() > 1_000);
        assert!(tokens.iter().any(|p| p.category == "Humans"));
    }
}
