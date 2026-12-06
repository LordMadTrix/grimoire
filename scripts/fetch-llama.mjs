// Récupère le moteur llama.cpp (Windows, Vulkan + processeur) embarqué dans Grimoire.
// Version et empreinte figées : pour mettre à jour, changer les deux ensemble.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = 'b12927';
const SHA256 = 'c46118e5519f1b5f3718f6326cf3fb68bfc1b7e0dfd103ee70ace4a95f086ad8';
const NOM = `llama-${VERSION}-bin-win-vulkan-x64.zip`;

const dest = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'resources', 'llama');
const marque = path.join(dest, 'VERSION');

if (process.platform !== 'win32') {
  console.log('Moteur embarqué : Windows seulement pour le moment.');
} else if (fs.existsSync(marque) && fs.readFileSync(marque, 'utf-8') === VERSION) {
  console.log(`llama.cpp ${VERSION} déjà présent.`);
} else {
  const rep = await fetch(`https://github.com/ggml-org/llama.cpp/releases/download/${VERSION}/${NOM}`);
  if (!rep.ok) throw new Error(`Téléchargement impossible : ${rep.status}`);
  const zip = Buffer.from(await rep.arrayBuffer());
  const somme = createHash('sha256').update(zip).digest('hex');
  if (somme !== SHA256) throw new Error(`Empreinte inattendue : ${somme}`);

  const tmp = fs.mkdtempSync(path.join(path.dirname(dest), 'tmp-'));
  try {
    fs.writeFileSync(path.join(tmp, 'm.zip'), zip);
    const sortie = path.join(tmp, 'x');
    fs.mkdirSync(sortie);
    // tar de Windows : lit les zip, contrairement au tar de Git Bash
    execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', path.join(tmp, 'm.zip'), '-C', sortie]);
    const fichiers = fs.readdirSync(sortie, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
    for (const f of fs.readdirSync(dest)) if (f !== '.gitkeep' && f !== 'LICENSE-llama.cpp') fs.rmSync(path.join(dest, f), { recursive: true });
    for (const f of fichiers) {
      // Le serveur et ses bibliothèques suffisent, plus les licences.
      const inutile = f.name === 'ggml-rpc.dll' || (f.name.endsWith('-impl.dll') && f.name !== 'llama-server-impl.dll');
      if (!inutile && (f.name === 'llama-server.exe' || f.name.endsWith('.dll') || /licen[cs]e/i.test(f.name))) {
        fs.copyFileSync(path.join(f.parentPath, f.name), path.join(dest, f.name));
      }
    }
    if (!fs.existsSync(path.join(dest, 'llama-server.exe'))) throw new Error('llama-server.exe absent de l’archive');
    fs.writeFileSync(marque, VERSION);
    console.log(`llama.cpp ${VERSION} installé.`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
