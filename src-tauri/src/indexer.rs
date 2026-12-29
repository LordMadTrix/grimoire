use rusqlite::{Connection, params};
use regex::Regex;
use std::path::Path;
use std::sync::LazyLock;
use walkdir::WalkDir;

static LINK_REGEX: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\[\[([^\]|]+)(?:\|[^\]]+)?\]\]").unwrap()
});

static FRONTMATTER_REGEX: LazyLock<Regex> = LazyLock::new(|| {
    // \r? : les fichiers Windows en CRLF doivent aussi etre reconnus.
    Regex::new(r"(?s)^---\r?\n(.*?)\r?\n---").unwrap()
});

/// Initialise la base SQLite avec les tables FTS5 et liens
pub fn init_db(db: &Connection) -> Result<(), rusqlite::Error> {
    db.execute_batch(
        "CREATE VIRTUAL TABLE IF NOT EXISTS entities USING fts5(
            path, title, entity_type, tags, content,
            tokenize='unicode61 remove_diacritics 2'
        );

        CREATE TABLE IF NOT EXISTS links (
            source_path TEXT NOT NULL,
            target_path TEXT NOT NULL,
            context TEXT DEFAULT '',
            PRIMARY KEY (source_path, target_path)
        );

        CREATE TABLE IF NOT EXISTS metadata (
            key TEXT PRIMARY KEY,
            value TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_links_target ON links(target_path);"
    )?;
    // Migrate: add label/rel_type columns if they don't exist yet
    let _ = db.execute("ALTER TABLE links ADD COLUMN label TEXT DEFAULT ''", []);
    let _ = db.execute("ALTER TABLE links ADD COLUMN rel_type TEXT DEFAULT ''", []);
    let _ = db.execute("CREATE INDEX IF NOT EXISTS idx_links_target ON links(target_path)", []);
    Ok(())
}

/// Ré-indexe tout le vault depuis le système de fichiers avec une transaction unique
pub fn reindex_vault(vault_path: &Path, db: &Connection) -> Result<usize, Box<dyn std::error::Error>> {
    db.execute_batch("BEGIN TRANSACTION;")?;

    let result = (|| -> Result<usize, Box<dyn std::error::Error>> {
        // Nettoyer les anciennes données
        db.execute("DELETE FROM entities", [])?;
        db.execute("DELETE FROM links", [])?;

        let mut stmt_entity = db.prepare_cached(
            "INSERT INTO entities (path, title, entity_type, tags, content) VALUES (?1,?2,?3,?4,?5)"
        )?;
        let mut stmt_link = db.prepare_cached(
            "INSERT OR IGNORE INTO links (source_path, target_path, context, label, rel_type) VALUES (?1,?2,?3,'','')"
        )?;
        let mut stmt_rel = db.prepare_cached(
            "INSERT OR REPLACE INTO links (source_path, target_path, context, label, rel_type) VALUES (?1,?2,'',?3,?4)"
        )?;

        let mut count: usize = 0;

        for entry in WalkDir::new(vault_path)
            .into_iter()
            .filter_map(|e| e.ok())
            .filter(|e| {
                e.path().extension().is_some_and(|ext| ext == "md")
            })
        {
            // Un fichier illisible (encodage non-UTF8, verrouillé, permission refusée) ne doit
            // pas faire échouer toute la ré-indexation
            let content = match std::fs::read_to_string(entry.path()) {
                Ok(c) => c,
                Err(e) => {
                    log::warn!("Skipping unreadable file {}: {}", entry.path().display(), e);
                    continue;
                }
            };
            // Chemin relatif normalise en '/' (comme index_single_file et
            // remove_from_index) : sans cela, Windows desynchronise l'index.
            let rel_path = match entry.path().strip_prefix(vault_path) {
                Ok(p) => p.to_string_lossy().replace('\\', "/"),
                Err(_) => continue,
            };
            // Dossiers caches : juges sur le chemin RELATIF au vault, pas sur
            // le chemin absolu (un ancetre du vault peut commencer par '.').
            if rel_path.split('/').any(|c| c.starts_with('.')) {
                continue;
            }

            // Extraire le frontmatter YAML
            let (title, entity_type, tags, body) = parse_frontmatter(&content, &rel_path);

            // Indexer dans FTS5
            stmt_entity.execute(params![rel_path, title, entity_type, tags, body])?;

            // Extraire les liens [[...]]
            for cap in LINK_REGEX.captures_iter(&content) {
                if let Some(target) = cap.get(1) {
                    let target_str = target.as_str().trim();
                    let context = extract_context(&content, cap.get(0).unwrap().start());

                    stmt_link.execute(params![rel_path, target_str, context])?;
                }
            }

            // Extraire les relations nommées du frontmatter (relations: [{target, label, type}])
            if let Some(caps) = FRONTMATTER_REGEX.captures(&content) {
                let yaml_str = caps.get(1).unwrap().as_str();
                if let Ok(yaml) = serde_yaml::from_str::<serde_yaml::Value>(yaml_str) {
                    if let Some(relations) = yaml.get("relations").and_then(|v| v.as_sequence()) {
                        for rel in relations {
                            let target = rel.get("target").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                            let label = rel.get("label").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                            let rel_type = rel.get("type").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                            if !target.is_empty() {
                                let _ = stmt_rel.execute(params![rel_path, target, label, rel_type]);
                            }
                        }
                    }
                }
            }

            count += 1;
        }

        // Stocker la date d'indexation
        db.execute(
            "INSERT OR REPLACE INTO metadata (key, value) VALUES ('last_index', datetime('now'))",
            [],
        )?;

        Ok(count)
    })();

    match result {
        Ok(count) => {
            db.execute_batch("COMMIT;")?;
            log::info!("Indexed {} markdown files from vault", count);
            Ok(count)
        }
        Err(e) => {
            let _ = db.execute_batch("ROLLBACK;");
            Err(e)
        }
    }
}

/// Indexe ou met à jour un fichier Markdown unique dans l'index FTS5 et la table des liens (delta sync instantané)
pub fn index_single_file(db: &Connection, rel_path: &str, content: &str) -> Result<(), rusqlite::Error> {
    let clean_rel = rel_path.replace('\\', "/");

    // Supprimer les entrées existantes pour ce fichier
    let _ = db.execute("DELETE FROM entities WHERE path = ?1", params![clean_rel]);
    let _ = db.execute("DELETE FROM links WHERE source_path = ?1", params![clean_rel]);

    let (title, entity_type, tags, body) = parse_frontmatter(content, &clean_rel);

    // Insérer dans FTS5
    db.execute(
        "INSERT INTO entities (path, title, entity_type, tags, content) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![clean_rel, title, entity_type, tags, body],
    )?;

    // Extraire les liens [[...]]
    let mut stmt_link = db.prepare_cached(
        "INSERT OR IGNORE INTO links (source_path, target_path, context, label, rel_type) VALUES (?1,?2,?3,'','')"
    )?;
    for cap in LINK_REGEX.captures_iter(content) {
        if let Some(target) = cap.get(1) {
            let target_str = target.as_str().trim();
            if !target_str.is_empty() {
                let context = extract_context(content, cap.get(0).unwrap().start());
                let _ = stmt_link.execute(params![clean_rel, target_str, context]);
            }
        }
    }

    // Relations YAML
    if let Some(caps) = FRONTMATTER_REGEX.captures(content) {
        let yaml_str = caps.get(1).unwrap().as_str();
        if let Ok(yaml) = serde_yaml::from_str::<serde_yaml::Value>(yaml_str) {
            if let Some(relations) = yaml.get("relations").and_then(|v| v.as_sequence()) {
                let mut stmt_rel = db.prepare_cached(
                    "INSERT OR REPLACE INTO links (source_path, target_path, context, label, rel_type) VALUES (?1,?2,'',?3,?4)"
                )?;
                for rel in relations {
                    let target = rel.get("target").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                    let label = rel.get("label").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                    let rel_type = rel.get("type").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                    if !target.is_empty() {
                        let _ = stmt_rel.execute(params![clean_rel, target, label, rel_type]);
                    }
                }
            }
        }
    }

    Ok(())
}

/// Supprime de l'index toutes les notes situees sous un prefixe de dossier
/// (suppression ou renommage d'un dossier entier).
pub fn remove_index_prefix(db: &Connection, rel_prefix: &str) -> Result<(), rusqlite::Error> {
    let clean = rel_prefix.replace('\\', "/");
    let prefix = clean.trim_end_matches('/');
    if prefix.is_empty() {
        return Ok(());
    }
    let like = format!("{prefix}/%");
    db.execute("DELETE FROM entities WHERE path LIKE ?1", params![like])?;
    db.execute("DELETE FROM links WHERE source_path LIKE ?1", params![like])?;
    Ok(())
}

/// Supprime un fichier de l'index FTS5 et des liens
pub fn remove_from_index(db: &Connection, rel_path: &str) -> Result<(), rusqlite::Error> {
    let clean_rel = rel_path.replace('\\', "/");
    db.execute("DELETE FROM entities WHERE path = ?1", params![clean_rel])?;
    db.execute("DELETE FROM links WHERE source_path = ?1", params![clean_rel])?;
    Ok(())
}

/// Sanitise une requête utilisateur pour FTS5 — évite les crashes sur caractères spéciaux
fn sanitize_fts_query(raw: &str) -> String {
    raw.split_whitespace()
        .filter(|w| !w.is_empty())
        .map(|w| {
            let clean: String = w.chars().filter(|c| *c != '"').collect();
            format!("\"{}\"*", clean)
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Recherche full-text dans l'index
pub fn search(db: &Connection, query: &str, limit: usize) -> Result<Vec<SearchResult>, rusqlite::Error> {
    let safe_query = sanitize_fts_query(query);
    if safe_query.is_empty() {
        return Ok(vec![]);
    }

    let mut stmt = db.prepare(
        "SELECT path, title, entity_type, tags,
                snippet(entities, 4, '<mark>', '</mark>', '…', 32) as snippet,
                bm25(entities, 3.0, 10.0, 1.0, 5.0, 1.0) as rank
         FROM entities
         WHERE entities MATCH ?1
         ORDER BY rank
         LIMIT ?2"
    )?;

    let results = stmt.query_map(params![safe_query, limit as i64], |row| {
        Ok(SearchResult {
            path: row.get(0)?,
            title: row.get(1)?,
            entity_type: row.get(2)?,
            tags: row.get(3)?,
            snippet: row.get(4)?,
            rank: row.get(5)?,
        })
    })?
    .filter_map(|r| r.ok())
    .collect();

    Ok(results)
}

/// Récupère les backlinks (liens entrants) pour un fichier
pub fn get_backlinks(db: &Connection, target_path: &str) -> Result<Vec<BacklinkResult>, rusqlite::Error> {
    let normalized = target_path.replace('\\', "/");
    let target_no_ext = normalized.trim_end_matches(".md").to_string();
    let target_with_ext = format!("{target_no_ext}.md");
    let base_no_ext = std::path::Path::new(&target_no_ext)
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let base_with_ext = format!("{base_no_ext}.md");

    let mut stmt = db.prepare(
        "SELECT l.source_path, e.title, l.context
         FROM links l
         LEFT JOIN entities e ON e.path = l.source_path
         WHERE l.target_path = ?1
            OR l.target_path = ?2
            OR l.target_path = ?3
            OR l.target_path = ?4
            OR l.target_path = ?5
            OR l.target_path = ?6"
    )?;

    let results = stmt.query_map(
        params![
            normalized,
            target_no_ext,
            target_with_ext,
            base_no_ext,
            base_with_ext,
            target_path
        ],
        |row| {
            Ok(BacklinkResult {
                source_path: row.get(0)?,
                source_title: row.get::<_, Option<String>>(1)?.unwrap_or_default(),
                context: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
            })
        }
    )?
    .filter_map(|r| r.ok())
    .collect();

    Ok(results)
}

/// Récupère toutes les données du graphe (nœuds et liens)
pub fn get_graph_data(db: &Connection) -> Result<GraphData, rusqlite::Error> {
    // Récupérer les nœuds
    let mut stmt = db.prepare("SELECT path, title, entity_type FROM entities")?;
    let nodes: Vec<GraphNode> = stmt.query_map([], |row| {
        Ok(GraphNode {
            id: row.get(0)?,
            title: row.get(1)?,
            group: row.get(2)?,
        })
    })?
    .filter_map(|r| r.ok())
    .collect();

    // Récupérer les liens avec labels
    let mut stmt = db.prepare(
        "SELECT source_path, target_path, COALESCE(label,'') as label, COALESCE(rel_type,'') as rel_type FROM links"
    )?;
    let raw_links: Vec<GraphLink> = stmt.query_map([], |row| {
        Ok(GraphLink {
            source: row.get(0)?,
            target: row.get(1)?,
            label: row.get(2)?,
            rel_type: row.get(3)?,
        })
    })?
    .filter_map(|r| r.ok())
    .collect();

    let links = resolve_graph_links(&nodes, raw_links);
    Ok(GraphData { nodes, links })
}

/// Clé de comparaison d'un chemin de note : séparateurs '/', sans « .md », en minuscules.
fn note_key(path: &str) -> String {
    let normalized = path.trim().replace('\\', "/");
    normalized.strip_suffix(".md").unwrap_or(&normalized).to_lowercase()
}

/// Les liens sont stockés tels qu'écrits (`[[Aldric]]`, `[[pnj/Aldric]]`…) alors que les nœuds
/// portent le chemin du fichier (`notes\pnj\Aldric.md`) : on rattache chaque cible à son nœud,
/// par chemin complet puis par nom de fichier (s'il est unique), comme les rétroliens.
/// Les liens qui ne mènent à aucune note (`[[map:…]]`, note absente) sont écartés.
fn resolve_graph_links(nodes: &[GraphNode], raw_links: Vec<GraphLink>) -> Vec<GraphLink> {
    use std::collections::{HashMap, HashSet};

    let mut by_path: HashMap<String, &str> = HashMap::new();
    let mut by_name: HashMap<String, Option<&str>> = HashMap::new();
    for node in nodes {
        let key = note_key(&node.id);
        let name = key.rsplit('/').next().unwrap_or(&key).to_string();
        by_path.insert(key, &node.id);
        by_name
            .entry(name)
            .and_modify(|found| *found = None) // homonymes : ambigu, on ne devine pas
            .or_insert(Some(&node.id));
    }
    let resolve = |target: &str| -> Option<String> {
        let key = note_key(target);
        if let Some(id) = by_path.get(&key) {
            return Some(id.to_string());
        }
        // Chemin partiel (`pnj/Aldric`) : correspondance sur la fin du chemin
        if key.contains('/') {
            let suffix = format!("/{key}");
            let mut matches = by_path.iter().filter(|(k, _)| k.ends_with(&suffix));
            if let (Some((_, id)), None) = (matches.next(), matches.next()) {
                return Some(id.to_string());
            }
        }
        let name = key.rsplit('/').next().unwrap_or(&key);
        by_name.get(name).copied().flatten().map(str::to_string)
    };

    let mut seen = HashSet::new();
    raw_links
        .into_iter()
        .filter_map(|link| {
            let source = resolve(&link.source)?;
            let target = resolve(&link.target)?;
            if source == target || !seen.insert((source.clone(), target.clone())) {
                return None;
            }
            Some(GraphLink { source, target, ..link })
        })
        .collect()
}

#[cfg(test)]
mod graph_tests {
    use super::*;

    fn node(id: &str) -> GraphNode {
        GraphNode { id: id.into(), title: id.into(), group: "note".into() }
    }
    fn link(source: &str, target: &str) -> GraphLink {
        GraphLink { source: source.into(), target: target.into(), label: String::new(), rel_type: String::new() }
    }

    #[test]
    fn rattache_les_cibles_ecrites_aux_chemins_des_notes() {
        let nodes = vec![
            node("Bienvenue.md"),
            node("notes\\pnj\\Aldric.md"),
            node("notes/lieux/Le Sanctuaire Oublié.md"),
            node("a/Gorm.md"),
            node("b/Gorm.md"),
        ];
        let raw = vec![
            link("Bienvenue.md", "Aldric"),
            link("Bienvenue.md", "le sanctuaire oublié"),
            link("notes\\pnj\\Aldric.md", "notes/lieux/Le Sanctuaire Oublié.md"),
            link("Bienvenue.md", "aldric.md"),     // doublon de Aldric
            link("Bienvenue.md", "map:sanctuaire"), // pas une note
            link("Bienvenue.md", "Gorm"),           // homonymes : ambigu
            link("Bienvenue.md", "b/Gorm"),         // chemin partiel : sans ambiguïté
        ];
        let got: Vec<(String, String)> = resolve_graph_links(&nodes, raw)
            .into_iter()
            .map(|l| (l.source, l.target))
            .collect();
        assert_eq!(got, vec![
            ("Bienvenue.md".into(), "notes\\pnj\\Aldric.md".into()),
            ("Bienvenue.md".into(), "notes/lieux/Le Sanctuaire Oublié.md".into()),
            ("notes\\pnj\\Aldric.md".into(), "notes/lieux/Le Sanctuaire Oublié.md".into()),
            ("Bienvenue.md".into(), "b/Gorm.md".into()),
        ]);
    }
}

// ── Types ────────────────────────────────────────────────────────

#[derive(serde::Serialize, Clone, Debug)]
pub struct SearchResult {
    pub path: String,
    pub title: String,
    pub entity_type: String,
    pub tags: String,
    pub snippet: String,
    pub rank: f64,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct BacklinkResult {
    pub source_path: String,
    pub source_title: String,
    pub context: String,
}

#[derive(serde::Serialize)]
pub struct GraphData {
    pub nodes: Vec<GraphNode>,
    pub links: Vec<GraphLink>,
}

#[derive(serde::Serialize)]
pub struct GraphNode {
    pub id: String,
    pub title: String,
    pub group: String,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct GraphLink {
    pub source: String,
    pub target: String,
    pub label: String,
    pub rel_type: String,
}

// ── Helpers ──────────────────────────────────────────────────────

fn parse_frontmatter(content: &str, fallback_title: &str) -> (String, String, String, String) {
    if let Some(caps) = FRONTMATTER_REGEX.captures(content) {
        let yaml_str = caps.get(1).unwrap().as_str();
        let body = &content[caps.get(0).unwrap().end()..];

        // Parse YAML basique sans dépendance lourde
        let mut title = String::new();
        let mut entity_type = String::from("note");
        let mut tags = String::new();

        for line in yaml_str.lines() {
            let line = line.trim();
            if let Some(val) = line.strip_prefix("name:").or(line.strip_prefix("title:")) {
                title = val.trim().trim_matches('"').trim_matches('\'').to_string();
            } else if let Some(val) = line.strip_prefix("type:") {
                entity_type = val.trim().trim_matches('"').trim_matches('\'').to_string();
            } else if let Some(val) = line.strip_prefix("tags:") {
                tags = val.trim().to_string();
            }
        }

        if title.is_empty() {
            title = Path::new(fallback_title)
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
        }

        (title, entity_type, tags, body.to_string())
    } else {
        let title = Path::new(fallback_title)
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        (title, "note".to_string(), String::new(), content.to_string())
    }
}

fn extract_context(content: &str, pos: usize) -> String {
    let start = content[..pos].rfind('\n').map(|i| i + 1).unwrap_or(0);
    let end = content[pos..].find('\n').map(|i| pos + i).unwrap_or(content.len());
    content[start..end].trim().chars().take(120).collect()
}
