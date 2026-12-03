// Generates DiceBear avatar URLs for tribute portraits
// avataaars style — Bitmoji-like illustrated faces
// Seed = tribute name → consistent face throughout the game

const DICEBEAR_BASE = 'https://api.dicebear.com/7.x';
const BG_COLORS = 'b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf';

export function getFaceUrl(name, gender) {
  const style = gender === 'female' ? 'avataaars' : 'avataaars-neutral';
  const seed = encodeURIComponent(name);
  return `${DICEBEAR_BASE}/${style}/svg?seed=${seed}&backgroundColor=${BG_COLORS}&radius=50`;
}
