// Aperçu mobile indépendant de l'écran MJ. Ne jamais transmettre un canvas DOM brut.
// La carte, les couches publiques et les pions autorisés sont composés localement ;
// le brouillard opaque est appliqué avant les seuls marqueurs joueurs explicitement publics.
import type { FowShape, Token, MapPin, WallDef } from '../stores/vtt.svelte';
import { hasLineOfSight, isPointInFieldOfView } from './geometrie.ts';

export interface MobileMapSnapshotInput {
  width: number;
  height: number;
  map: CanvasImageSource | null;
  dungeon?: CanvasImageSource | null;
  spells?: CanvasImageSource | null;
  drawings?: CanvasImageSource | null;
  lighting?: CanvasImageSource | null;
  portraits?: ReadonlyMap<string, CanvasImageSource>;
  gridSize: number;
  showGrid: boolean;
  showTokenNames: boolean;
  showTokenHpBars: boolean;
  showPins: boolean;
  fowEnabled: boolean;
  fowShapes: FowShape[];
  tokens: Token[];
  pins: MapPin[];
  walls: WallDef[];
  blackout: boolean;
}

const FOG = '#0a0e1a';
const MAX_DIMENSION = 1440;
const finite = (...values: number[]) => values.every(Number.isFinite);
const invisible = (t: Token) => t.conditions?.some(c => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'invisible') ?? false;

// Une source de vision cachée ou invisible ne doit jamais éclaircir le brouillard.
export function mobileVisionSources(tokens: Token[]): Token[] {
  return tokens.filter(t => !t.isEnemy && t.visible !== false && !invisible(t)
    && finite(t.x, t.y, t.visionRange ?? 0) && (t.visionRange ?? 0) > 0);
}

export function mobileVisiblePins(pins: MapPin[]): MapPin[] {
  return pins.filter(p => p.playerVisible !== false && (!p.secret || p.revealed === true) && finite(p.x, p.y));
}

// Les pions explicitement masqués ou invisibles ne sont jamais exportés.
// Les pions dont la visibilité n'est pas déclarée suivent la vision des alliés.
export function mobileVisibleTokens(tokens: Token[], gridSize: number, walls: WallDef[]): Token[] {
  const observers = mobileVisionSources(tokens);
  return tokens.filter(t => {
    if (t.visible === false || invisible(t) || !finite(t.x, t.y, t.size) || t.size <= 0) return false;
    if (t.visible === true) return true;
    return observers.some(o => {
      const d = Math.hypot(t.x - o.x, t.y - o.y);
      if (d > (o.visionRange ?? 0) * gridSize) return false;
      const rot = o.rotation ?? o.physicalRotation ?? 0;
      const fov = o.visionAngle ?? 360;
      if (!finite(rot, fov)) return false;
      if (d > gridSize * .8 && !isPointInFieldOfView(o.x, o.y, rot, fov, t.x, t.y)) return false;
      return hasLineOfSight(o.x, o.y, t.x, t.y, walls);
    });
  });
}

export function mobileSnapshotSize(width: number, height: number): { width: number; height: number; scale: number } {
  if (!finite(width, height) || width <= 0 || height <= 0) throw new Error('Dimensions de carte invalides.');
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Rendu de l’aperçu joueur indisponible.');
  return ctx;
}

function color(value: number | undefined, defaultColor: string): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? '#' + (Math.trunc(value) & 0xffffff).toString(16).padStart(6, '0')
    : defaultColor;
}

// Polygone conservateur : un mur fermé coupe aussi l'apparition de la carte,
// pas seulement celle des pions. Les rayons sont bornés par les extrémités
// des segments et par le rayon de vision, sans données liées à la caméra MJ.
export function mobileVisionPolygon(x: number, y: number, radius: number, rot: number, fov: number, walls: WallDef[]): {x:number;y:number}[] {
  if (!finite(x,y,radius,rot,fov) || radius <= 0 || fov <= 0) return [];
  const segments: {ax:number;ay:number;bx:number;by:number}[] = [];
  for (const wall of walls) {
    if (wall.type === 'door' && wall.isOpen) continue;
    for (let i=0;i+1<(wall.points||[]).length;i++) {
      const a=wall.points[i], b=wall.points[i+1];
      if (finite(a.x,a.y,b.x,b.y) && (a.x!==b.x||a.y!==b.y)) segments.push({ax:a.x,ay:a.y,bx:b.x,by:b.y});
    }
  }
  const center=(rot-90)*Math.PI/180, half=Math.min(360,fov)*Math.PI/360;
  const norm=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
  const angles:number[]=[];
  const steps=Math.max(16,Math.ceil(180*Math.min(360,fov)/360));
  for(let i=0;i<=steps;i++) angles.push(-half+2*half*i/steps);
  for(const s of segments) for(const [px,py] of [[s.ax,s.ay],[s.bx,s.by]]) {
    const offset=norm(Math.atan2(py-y,px-x)-center);
    for(const delta of [-.00001,0,.00001]) if(offset+delta>=-half&&offset+delta<=half) angles.push(offset+delta);
  }
  angles.sort((a,b)=>a-b);
  const cross=(ax:number,ay:number,bx:number,by:number)=>ax*by-ay*bx;
  return angles.map(offset=>{
    const a=center+offset,dx=Math.cos(a),dy=Math.sin(a);
    let distance=radius;
    for(const s of segments){
      const sx=s.bx-s.ax,sy=s.by-s.ay,den=cross(dx,dy,sx,sy);
      if(Math.abs(den)<1e-9)continue;
      const qx=s.ax-x,qy=s.ay-y;
      const t=cross(qx,qy,sx,sy)/den, u=cross(qx,qy,dx,dy)/den;
      if(t>=0&&u>=0&&u<=1)distance=Math.min(distance,Math.max(0,t-.05));
    }
    return {x:x+dx*distance,y:y+dy*distance};
  });
}

function paintVision(ctx: CanvasRenderingContext2D, x:number,y:number,radius:number,rot:number,fov:number,walls:WallDef[]) {
  if(walls.length===0){
    ctx.beginPath();
    if(fov>=360)ctx.arc(x,y,radius,0,Math.PI*2);
    else{const a=(rot-90)*Math.PI/180,half=fov*Math.PI/360;ctx.moveTo(x,y);ctx.arc(x,y,radius,a-half,a+half);ctx.closePath();}
  }else{
    const points=mobileVisionPolygon(x,y,radius,rot,fov,walls);if(!points.length)return;
    ctx.beginPath();if(fov<360)ctx.moveTo(x,y);else ctx.moveTo(points[0].x,points[0].y);
    for(const p of points)ctx.lineTo(p.x,p.y);
    ctx.closePath();
  }
  ctx.fill();
}

function drawFog(input: MobileMapSnapshotInput, out: HTMLCanvasElement, output: CanvasRenderingContext2D) {
  if (!input.fowEnabled) return;
  const mask = document.createElement('canvas');
  mask.width = out.width; mask.height = out.height;
  const m = context(mask);
  m.setTransform(out.width / input.width, 0, 0, out.height / input.height, 0, 0);
  m.fillStyle = FOG;
  m.fillRect(0, 0, input.width, input.height);
  // Les masquages manuels ont priorité sur la vision dynamique. Une révélation
  // manuelle ultérieure peut naturellement retirer un masquage antérieur.
  const explicit = document.createElement('canvas');
  explicit.width=mask.width;explicit.height=mask.height;
  const e=context(explicit);e.setTransform(out.width/input.width,0,0,out.height/input.height,0,0);
  for (const shape of input.fowShapes) {
    if (!finite(shape.x, shape.y)) continue;
    const reveal=(shape.op || 'reveal') === 'reveal';
    for(const surface of [m,e]){
      surface.globalCompositeOperation=reveal?'destination-out':'source-over';
      surface.fillStyle=FOG;surface.beginPath();
      if(shape.type==='circle'&&finite(shape.radius??0)&&(shape.radius??0)>0)surface.arc(shape.x,shape.y,shape.radius!,0,Math.PI*2);
      else if(shape.type==='rect'&&finite(shape.width??0,shape.height??0))surface.rect(shape.x,shape.y,shape.width??0,shape.height??0);
      else continue;
      surface.fill();
    }
  }
  // Vision de la vue joueur : un cercle, ou le cône orienté et le rayon immédiat.
  m.globalCompositeOperation = 'destination-out';
  for (const t of mobileVisionSources(input.tokens)) {
    const radius = (t.visionRange ?? 0) * input.gridSize;
    const fov = t.visionAngle ?? 360;
    const rot = t.rotation ?? t.physicalRotation ?? 0;
    if (!finite(radius, rot, fov) || radius <= 0 || fov <= 0) continue;
    if(fov>=360)paintVision(m,t.x,t.y,radius,rot,360,input.walls);
    else{
      paintVision(m,t.x,t.y,Math.min(radius,input.gridSize*.8),rot,360,input.walls);
      paintVision(m,t.x,t.y,radius,rot,fov,input.walls);
    }
  }
  // Ne laisser aucun pixel semi-transparent dans le brouillard, même aux bords
  // anti-crénelés. Seuls les pixels totalement révélés montrent le contenu.
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.globalCompositeOperation = 'source-over';
  m.drawImage(explicit, 0, 0);
  const pixels = m.getImageData(0, 0, mask.width, mask.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i + 3] !== 0) {
      pixels.data[i] = 10; pixels.data[i + 1] = 14; pixels.data[i + 2] = 26; pixels.data[i + 3] = 255;
    }
  }
  m.putImageData(pixels, 0, 0);
  output.setTransform(1, 0, 0, 1, 0, 0);
  output.globalAlpha = 1;
  output.globalCompositeOperation = 'source-over';
  output.drawImage(mask, 0, 0);
}

export function renderMobileMapSnapshot(input: MobileMapSnapshotInput): HTMLCanvasElement {
  const size = mobileSnapshotSize(input.width, input.height);
  if (!finite(input.gridSize) || input.gridSize <= 0) throw new Error('Taille de grille invalide.');
  const canvas = document.createElement('canvas');
  canvas.width = size.width; canvas.height = size.height;
  const ctx = context(canvas);
  ctx.fillStyle = FOG; ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Écran noir : ne lire ni peindre la source brute ou un pion.
  if (input.blackout) return canvas;
  if (!input.map) throw new Error('La carte joueur n’est pas encore prête.');
  ctx.setTransform(canvas.width / input.width, 0, 0, canvas.height / input.height, 0, 0);
  const layer = (image: CanvasImageSource | null | undefined) => {
    if (image) ctx.drawImage(image, 0, 0, input.width, input.height);
  };
  layer(input.map);
  layer(input.dungeon);
  if (input.showGrid && input.gridSize * size.scale >= 4) {
    ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= input.width; x += input.gridSize) { ctx.moveTo(x, 0); ctx.lineTo(x, input.height); }
    for (let y = 0; y <= input.height; y += input.gridSize) { ctx.moveTo(0, y); ctx.lineTo(input.width, y); }
    ctx.stroke();
  }
  layer(input.drawings);
  layer(input.spells);
  // Les pions joueurs volontairement publics restent identifiables même si
  // aucun pixel de décor ne leur est encore révélé. Les autres pions, dont
  // les ennemis et les joueurs masqués/invisibles, restent sous le brouillard.
  const visibleTokens=mobileVisibleTokens(input.tokens,input.gridSize,input.walls);
  const publicPlayers=visibleTokens.filter(t=>!!t.playerId && !t.isEnemy && t.visible===true);
  const drawToken=(t:Token)=>{
    const r = t.size / 2;
    ctx.fillStyle = color(t.color, t.isEnemy ? '#b54b4b' : '#3a8b89'); ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    const portrait=input.portraits?.get(t.id);
    if(portrait){
      ctx.save();ctx.beginPath();ctx.arc(t.x,t.y,r,0,Math.PI*2);ctx.clip();
      ctx.drawImage(portrait,t.x-r,t.y-r,r*2,r*2);ctx.restore();
    }
    if (input.showTokenNames && t.name) {
      ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3;
      ctx.strokeStyle = '#080a0b'; ctx.fillStyle = '#ffffff';
      ctx.strokeText(t.name.slice(0, 80), t.x, t.y - r - 6); ctx.fillText(t.name.slice(0, 80), t.x, t.y - r - 6);
    }
    if (input.showTokenHpBars && finite(t.maxHp ?? 0, t.hp ?? t.maxHp ?? 0) && (t.maxHp ?? 0) > 0) {
      const pct = Math.max(0, Math.min(1, (t.hp ?? t.maxHp!) / t.maxHp!));
      const w = Math.max(22, t.size * .85); ctx.fillStyle = '#17202b'; ctx.fillRect(t.x-w/2, t.y+r+4, w, 5);
      ctx.fillStyle = pct > .5 ? '#22c55e' : pct > .2 ? '#eab308' : '#ef4444'; ctx.fillRect(t.x-w/2, t.y+r+4, w*pct, 5);
    }
  };
  for(const t of visibleTokens)if(!publicPlayers.includes(t))drawToken(t);
  if (input.showPins) for (const p of mobileVisiblePins(input.pins)) {
    ctx.fillStyle = color(p.color, '#e5a853'); ctx.strokeStyle = '#14141a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    if (p.label) {
      ctx.font='bold 12px sans-serif'; ctx.textAlign='center'; ctx.lineWidth=3; ctx.strokeStyle='#080a0b'; ctx.fillStyle='#fff';
      ctx.strokeText(p.label.slice(0, 80),p.x,p.y-10);ctx.fillText(p.label.slice(0, 80),p.x,p.y-10);
    }
  }
  if (input.lighting) { ctx.globalAlpha = .92; layer(input.lighting); ctx.globalAlpha = 1; }
  drawFog(input, canvas, ctx); // Tous les pixels du décor et marqueurs non joueurs restent protégés.
  ctx.setTransform(canvas.width/input.width,0,0,canvas.height/input.height,0,0);
  for(const t of publicPlayers)drawToken(t); // Symboles explicitement publics uniquement.
  return canvas;
}

// Le composant VTT MJ fournit la scène active. Aucun fallback vers un canvas DOM.
type SnapshotProvider = () => string;
let provider: SnapshotProvider | null = null;
let revisionProvider: (() => string) | null = null;
export function registerMobileMapSnapshot(capture: SnapshotProvider, revision?: () => string): () => void {
  provider = capture;
  revisionProvider = revision ?? null;
  return () => { if (provider === capture) { provider = null; revisionProvider = null; } };
}
// Révision locale uniquement. Les données qui la composent ne sont jamais envoyées.
export function mobileMapSnapshotRevision(): string {
  return revisionProvider?.() ?? (provider ? 'provider' : 'absent');
}
export function captureMobileMapSnapshot(): string {
  if (!provider) throw new Error('Ouvrez la table virtuelle du MJ avant d’envoyer la carte.');
  const data = provider();
  if (!data.startsWith('data:image/png;base64,') || data.length <= 22) throw new Error('Aperçu joueur invalide. Rien n’a été envoyé.');
  return data;
}