// Projection du fragment Token public vers une galerie de portraits sans chemins,
// URLs libres, cartes ou autres fichiers. Même validation que player_portraits.rs.
export function portraitTokensOnly(rows) {
  const result = [];
  const seen = new Set();
  const cleanLabel = (label, max) => Array.from(label.trim().replace(/\p{Cc}/gu, '')).slice(0, max).join('');
  if (!Array.isArray(rows)) return result;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const [id, filePath, label] = row;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{10,100}$/.test(id) || typeof filePath !== 'string' || typeof label !== 'string') continue;
    const parts = filePath.split('/');
    if (parts.length < 3 || parts[0].toLowerCase() !== 'assets' || !['token', 'tokens'].includes(parts[1].toLowerCase()) || parts.some(p => !p || p === '.' || p === '..' || /[\\\p{Cc}]/u.test(p))) continue;
    if (!/\.(?:png|webp|jpe?g)$/i.test(parts.at(-1))) continue;
    const name = cleanLabel(label, 120), category = cleanLabel(parts.length > 3 ? parts[2] : 'Général', 100);
    if (!name || !category || seen.has(id)) continue;
    seen.add(id);
    result.push({ id, name, category });
  }
  return result;
}
