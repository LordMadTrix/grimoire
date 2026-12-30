
import type { Token, Combatant } from '../stores/vtt.svelte';
export type PlayerIdentity = { id?: string | null; name?: string | null; character?: any };
const normalize = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const nonempty = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined;
function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const n = Number(value); return Number.isFinite(n) ? n : undefined;
}
export function playerPortrait(character: any): string | undefined {
  return nonempty(character?.portrait) ?? nonempty(character?.imageUrl) ?? nonempty(character?.avatar);
}
export function playerVitals(character: any): {hp?: number; maxHp?: number} {
  const hp = number(character?.hp) ?? number(character?.bless);
  const max = number(character?.maxhp) ?? number(character?.maxHp) ?? number(character?.profil?.act?.b);
  return {hp:hp===undefined?undefined:Math.max(0,hp),maxHp:max!==undefined&&max>0?max:undefined};
}
/** Identité persistante du compte, et non le nom seul d'un PNJ homonyme. */
export function isLinkedPlayerToken(token: Token, player: PlayerIdentity): boolean {
  if (!token.playerId || token.isEnemy) return false;
  const id=normalize(player.id), account=normalize(player.name);
  if(id&&normalize(token.playerId)===id)return true;
  if(!account)return false;
  if(token.playerAccountName)return normalize(token.playerAccountName)===account;
  if(normalize(token.playerId)===account)return true;
  return normalize(token.name)===account;
}
export function findLinkedPlayerToken(tokens: Token[], player: PlayerIdentity): Token | undefined {
  return tokens.find(t=>!t.isEnemy&&!!player.id&&t.playerId===player.id) ?? tokens.find(t=>isLinkedPlayerToken(t,player));
}
// Les avatars mobiles sont des images incorporées, pas des chemins libres sur le PC.
export function safeMobilePortrait(source: string | undefined): string | undefined {
  if(!source || source.length>3_000_000)return undefined;
  if(/^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\r\n]+$/i.test(source))return source;
  if(/^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+(?:=w\d+)?$/i.test(source))return source;
  return undefined;
}
export function reconcilePlayerTokens(tokens: Token[], player: PlayerIdentity): {tokens:Token[]; linkedIds:Set<string>; changed:boolean} {
  const account=nonempty(player.name), id=nonempty(player.id);
  const {hp,maxHp}=playerVitals(player.character);
  const portrait=safeMobilePortrait(playerPortrait(player.character));
  const hero=nonempty(player.character?.nom)??nonempty(player.character?.name);
  let changed=false;
  const linkedIds=new Set<string>();
  const out=tokens.map(t=>{
    if(!isLinkedPlayerToken(t,player))return t;
    linkedIds.add(t.id);
    const next={...t};
    if(id)next.playerId=id;
    if(account)next.playerAccountName=account;
    if(hero)next.name=hero;
    if(hp!==undefined)next.hp=hp;
    if(maxHp!==undefined)next.maxHp=maxHp;
    if(portrait!==undefined)next.imageUrl=portrait;
    if(next.playerId===t.playerId&&next.playerAccountName===t.playerAccountName&&next.name===t.name&&next.hp===t.hp&&next.maxHp===t.maxHp&&next.imageUrl===t.imageUrl)return t;
    changed=true;return next;
  });
  return {tokens:changed?out:tokens, linkedIds, changed};
}
export function reconcilePlayerCombatants(combatants: Combatant[], player: PlayerIdentity, linkedIds: Set<string>): Combatant[] {
  const account=normalize(player.name),hero=nonempty(player.character?.nom)??nonempty(player.character?.name);
  const {hp,maxHp}=playerVitals(player.character);
  // Prioriser le pion lié ; un combattant sans pion peut porter le nom du compte.
  const unlinked=account?combatants.filter(c=>!c.isEnemy&&!c.tokenId&&normalize(c.name)===account):[];
  let changed=false;
  const out=combatants.map(c=>{
    if(c.isEnemy||!(c.tokenId?linkedIds.has(c.tokenId):unlinked.length===1&&unlinked[0]===c))return c;
    const next={...c,name:hero??c.name,hp:hp??c.hp,maxHp:maxHp??c.maxHp};
    if(next.name===c.name&&next.hp===c.hp&&next.maxHp===c.maxHp)return c;
    changed=true;return next;
  });
  return changed?out:combatants;
}
