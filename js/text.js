// Text templating for event narration, causes of death, eulogies, etc.
//
// Placeholders (X = A or B):
//   {X}          name: "Karen Spano (NE)" on first mention, "Karen" after
//                (full name every time if both tributes share a first name)
//   {X_full}     always "Karen Spano (NE)"
//   {X_first}    always "Karen"
//   {X_he} {X_him} {X_his} {X_himself}   pronouns from gender (he/she, they if unknown);
//                capitalize the field to capitalize the word: {X_He}, {X_His}
//   {X_weapon}   their first weapon, lowercase ("knife", "bow and arrows"), or "fists".
//                Write it as "with {X_his} {X_weapon}" so every weapon reads naturally.

const PRONOUNS = {
  male:   { he: 'he',   him: 'him',  his: 'his',   himself: 'himself' },
  female: { he: 'she',  him: 'her',  his: 'her',   himself: 'herself' },
  other:  { he: 'they', him: 'them', his: 'their', himself: 'themselves' },
};

export function pronoun(tribute, form) {
  const set = PRONOUNS[tribute?.gender] || PRONOUNS.other;
  const word = set[form.toLowerCase()];
  if (!word) return null;
  return form[0] === form[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word;
}

export function fullLabel(t) { return `${t.name} (${t.state_abbreviation})`; }
export function firstName(t) { return t.name.split(' ')[0]; }

export function weaponName(t) {
  const weapon = t.inventory?.find(i => i.type === 'weapon');
  return weapon ? weapon.name.toLowerCase().replace(/\s*&\s*/g, ' and ') : 'fists';
}

/**
 * Fill {A}/{B} placeholders. With { fullNames: true } every bare {A}/{B}
 * uses the full label (for standalone strings like a cause of death).
 */
export function fillText(text, A, B, { fullNames = false } = {}) {
  const sharedFirst = A && B && firstName(A) === firstName(B);
  const seen = { A: false, B: false };
  return text.replace(/\{(A|B)(?:_([A-Za-z]+))?\}/g, (match, who, field) => {
    const t = who === 'A' ? A : B;
    if (!t) return '';
    if (!field) {
      const short = !fullNames && seen[who] && !sharedFirst;
      seen[who] = true;
      return short ? firstName(t) : fullLabel(t);
    }
    if (field === 'full') { seen[who] = true; return fullLabel(t); }
    if (field === 'first') return firstName(t);
    if (field === 'weapon') return weaponName(t);
    return pronoun(t, field) ?? match;
  });
}

/** Fill single-tribute pronoun placeholders: {he} {him} {his} {himself} (capitalize for {He} etc.). */
export function fillPronouns(text, tribute) {
  return text.replace(/\{(he|him|his|himself|He|Him|His|Himself)\}/g, (m, form) => pronoun(tribute, form));
}
