// Rendu Markdown de l'aperçu et de l'export PDF de l'éditeur, sorti d'Editor.svelte.
// Callouts, dés cliquables, tableaux, listes imbriquées et images ![[...]] du coffre.

import { readFileBase64 } from '$lib/api';
import { getVaultPath } from '$lib/stores/vault.svelte';
import { CALLOUT_TYPES } from './calloutPlugin';

export function esc(s: string) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

export function renderInline(raw: string): string {
  let s = esc(raw);

  // Standard markdown images: ![alt](url)
  s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+|[^\s)]+\.(?:png|jpg|jpeg|webp|gif|svg))\)/gi, '<img src="$2" alt="$1" style="max-width:100%;border-radius:6px;margin:4px 0" loading="lazy">');

  // Wiki images: ![[path.ext]]
  s = s.replace(/!\[\[([^\]]+\.(?:png|jpg|jpeg|webp|gif|svg))\]\]/gi, '<span class="preview-wiki-img" data-img-path="$1">🖼️ $1</span>');

  // Markdown external links [label](url)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1 ↗</a>');

  // WikiLinks [[note]] ou [[note|alias]] ou [[map:scene]]
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => {
    const cleanTarget = target.trim();
    const display = label ? label.trim() : cleanTarget;
    if (cleanTarget.toLowerCase().startsWith('map:')) {
      return `<a class="wikilink map-link" data-href="${esc(cleanTarget)}">🗺️ ${esc(display)}</a>`;
    }
    const href = cleanTarget.endsWith('.md') ? cleanTarget : `${cleanTarget}.md`;
    return `<a class="wikilink" data-href="${esc(href)}">${esc(display)}</a>`;
  });

  // Formules de dés cliquables dans l'aperçu
  s = s.replace(/\b(\d{1,2}d\d{1,3}(?:\s*[+-]\s*\d{1,3})?|d\d{1,3}(?:\s*[+-]\s*\d{1,3})?)\b/gi, (match) => {
    return `<button type="button" class="preview-dice-btn" data-formula="${match}" title="🎲 Cliquer pour lancer ${match}">🎲 ${match}</button>`;
  });

  // Notes secrètes du MJ %% secret %%
  s = s.replace(/%%([\s\S]*?)%%/g, '<span class="preview-gm-comment" title="Note confidentielle MJ">👁️‍🗨️ $1</span>');

  // Bold + italic
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic
  s = s.replace(/\*(.+?)\*/g, '<em>$1</em>');
  s = s.replace(/(^|\W)_(.+?)_(\W|$)/g, '$1<em>$2</em>$3');
  // Strikethrough & Highlight
  s = s.replace(/~~(.+?)~~/g, '<del>$1</del>');
  s = s.replace(/==(.+?)==/g, '<mark>$1</mark>');
  // Inline code
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');

  return s;
}

export function renderTable(lines: string[]): string {
  const rows = lines.map(l => l.replace(/^\||\|$/g,'').split('|').map(c => c.trim()));
  if (rows.length < 1) return '';
  const isAlignRow = (r: string[]) => r.every(c => /^:?-+:?$/.test(c));
  const alignments = rows.length > 1 && isAlignRow(rows[1])
    ? rows[1].map(c => {
        if (c.startsWith(':') && c.endsWith(':')) return 'center';
        if (c.endsWith(':')) return 'right';
        return 'left';
      })
    : [];

  let html = '<table><thead><tr>';
  rows[0].forEach((h, idx) => {
    const align = alignments[idx] ? ` style="text-align:${alignments[idx]}"` : '';
    html += `<th${align}>${renderInline(h)}</th>`;
  });
  html += '</tr></thead><tbody>';
  for (let i = 1; i < rows.length; i++) {
    if (isAlignRow(rows[i])) continue;
    html += '<tr>' + rows[i].map((c, idx) => {
      const align = alignments[idx] ? ` style="text-align:${alignments[idx]}"` : '';
      return `<td${align}>${renderInline(c)}</td>`;
    }).join('') + '</tr>';
  }
  return html + '</tbody></table>';
}

export async function markdownToHtml(md: string, resolveImages = false): Promise<string> {
  const vaultPath = getVaultPath();
  // Strip frontmatter
  const stripped = md.replace(/^---\n[\s\S]*?\n---\n?/, '').trim();
  const lines = stripped.split('\n');
  let html = '';
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Empty line
    if (!line.trim()) { i++; continue; }

    // Table block
    if (line.trim().startsWith('|') && i + 1 < lines.length) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      html += renderTable(tableLines);
      continue;
    }

    // Code block
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      i++;
      let rawCode = '';
      while (i < lines.length && !lines[i].startsWith('```')) {
        rawCode += lines[i] + '\n';
        i++;
      }
      i++;

      // Commande Carte Markdown : ```map
      if (lang.toLowerCase() === 'map') {
        const mapTarget = rawCode.trim();
        html += `
          <div class="md-map-block" data-map-target="${esc(mapTarget)}">
            <div class="md-map-card">
              <div class="md-map-icon-box">🗺️</div>
              <div class="md-map-details">
                <span class="md-map-badge">COMMANDE CARTE VTT & JOUEURS</span>
                <div class="md-map-name">${esc(mapTarget || 'Carte')}</div>
                <div class="md-map-sub">Cliquez pour afficher sur la Table Virtuelle et projeter sur l'écran Joueurs</div>
              </div>
              <div class="md-map-btns">
                <button type="button" class="md-map-btn btn-primary" data-action="load-map" data-map="${esc(mapTarget)}">
                  🚀 Afficher sur VTT & Joueurs
                </button>
                <button type="button" class="md-map-btn btn-secondary" data-action="player-only" data-map="${esc(mapTarget)}" title="Projeter directement sur l'écran joueur">
                  🖥️ Vue Joueurs Directe
                </button>
              </div>
            </div>
          </div>
        `;
        continue;
      }

      const code = esc(rawCode);
      html += `<pre><code${lang ? ` class="language-${lang}"` : ''}>${code}</code></pre>`;
      continue;
    }

    // Headings
    const hm = line.match(/^(#{1,6})\s+(.+)/);
    if (hm) {
      html += `<h${hm[1].length}>${renderInline(hm[2])}</h${hm[1].length}>`;
      i++;
      continue;
    }

    // HR
    if (/^---+$/.test(line.trim())) {
      html += '<hr>';
      i++;
      continue;
    }

    // Callouts & Blockquotes
    if (line.startsWith('> ') || line === '>') {
      const firstQuote = line.replace(/^>\s?/, '');
      const calloutMatch = firstQuote.match(/^\[!([a-zA-Z0-9_-]+)\](?:\s+(.*))?$/i);

      if (calloutMatch) {
        const rawType = calloutMatch[1].toLowerCase();
        const customTitle = calloutMatch[2]?.trim();
        const meta = CALLOUT_TYPES[rawType] || {
          type: rawType,
          icon: '📌',
          label: rawType.charAt(0).toUpperCase() + rawType.slice(1),
          color: '#e5a853',
          bgColor: 'rgba(229, 168, 83, 0.08)'
        };
        const title = customTitle || meta.label;

        i++;
        const bodyLines: string[] = [];
        while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) {
          bodyLines.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }

        const bodyContent = bodyLines
          .filter(Boolean)
          .map(l => `<p>${renderInline(l)}</p>`)
          .join('');

        const isReadAloud = meta.type === 'readaloud';
        const rawCalloutText = bodyLines.join('\n');
        const quickShareBtn = isReadAloud
          ? `<button type="button" class="callout-share-btn" data-title="${esc(title)}" data-body="${esc(rawCalloutText)}" title="📤 Projeter ce récit aux Joueurs (TV & Smartphones)">📤 Projeter</button>`
          : '';

        html += `<div class="preview-callout callout-${meta.type}" style="border-left-color:${meta.color}; background:${meta.bgColor};">
          <div class="callout-header">
            <span class="callout-icon">${meta.icon}</span>
            <strong style="color:${meta.color};">${esc(title)}</strong>
            ${quickShareBtn}
          </div>
          ${bodyContent ? `<div class="callout-content">${bodyContent}</div>` : ''}
        </div>`;
        continue;
      } else {
        // Standard blockquote
        const quoteLines: string[] = [];
        while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) {
          quoteLines.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        const quoteContent = quoteLines
          .filter(Boolean)
          .map(l => `<p>${renderInline(l)}</p>`)
          .join('');
        html += `<blockquote>${quoteContent}</blockquote>`;
        continue;
      }
    }

    // Checklists & Unordered lists
    if (/^\s*[-*+]\s+/.test(line)) {
      html += '<ul class="preview-list">';
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const itemMatch = lines[i].match(/^\s*[-*+]\s+(.*)/);
        if (itemMatch) {
          const rawItem = itemMatch[1];
          const checkDone = rawItem.match(/^\[x\]\s*(.*)/i);
          const checkOpen = rawItem.match(/^\[ \]\s*(.*)/);
          if (checkDone) {
            html += `<li class="checklist-item done"><span class="check-box checked">☑</span><span>${renderInline(checkDone[1])}</span></li>`;
          } else if (checkOpen) {
            html += `<li class="checklist-item"><span class="check-box">☐</span><span>${renderInline(checkOpen[1])}</span></li>`;
          } else {
            html += `<li>${renderInline(rawItem)}</li>`;
          }
        }
        i++;
      }
      html += '</ul>';
      continue;
    }

    // Ordered lists
    if (/^\s*\d+\.\s+/.test(line)) {
      html += '<ol class="preview-list">';
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemMatch = lines[i].match(/^\s*\d+\.\s+(.*)/);
        if (itemMatch) {
          html += `<li>${renderInline(itemMatch[1])}</li>`;
        }
        i++;
      }
      html += '</ol>';
      continue;
    }

    // Normal paragraph
    html += `<p>${renderInline(line)}</p>`;
    i++;
  }

  // Resolve ![[path]] image tags to base64 if vaultPath is available
  if (vaultPath) {
    const wikiImgs = [...html.matchAll(/data-img-path="([^"]+)"/g)];
    for (const m of wikiImgs) {
      try {
        const b64 = await readFileBase64(`${vaultPath}/${m[1]}`, vaultPath);
        const ext = m[1].split('.').pop()?.toLowerCase() ?? 'png';
        const mime = (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : `image/${ext}`;
        html = html.replace(
          `<span class="preview-wiki-img" data-img-path="${m[1]}">🖼️ ${m[1]}</span>`,
          `<img src="data:${mime};base64,${b64}" alt="${esc(m[1])}" style="max-width:100%;border-radius:6px;margin:6px 0;display:block;">`
        );
      } catch {}
    }
  }

  return html;
}
