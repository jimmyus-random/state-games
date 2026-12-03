// Gamemaster profile management — save/load/export/import

const STORAGE_KEY = 'state_games_profiles';

export function getDefaultSettings() {
  return {
    tributes_per_state: 2,
    state_count: 12,
    male_ratio: 0.5,
    hunger_rate: 8,
    thirst_rate: 10,
    drama_weight_start: 1.0,
    drama_weight_rate: 0.15,
    alliance_frequency: 0.6,
    max_alliance_size: 4,
    cornucopia_items_total: 30,
    allow_same_state_alliances: true,
    neighbor_state_alliance_bonus: 0.2,
    same_state_alliance_bonus: 0.3
  };
}

export function loadProfiles() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveProfile(profile) {
  const profiles = loadProfiles();
  const existing = profiles.findIndex(p => p.name === profile.name);
  if (existing >= 0) {
    profiles[existing] = profile;
  } else {
    profiles.push(profile);
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
}

export function deleteProfile(name) {
  const profiles = loadProfiles().filter(p => p.name !== name);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
}

export function exportProfile(profile) {
  const json = JSON.stringify(profile, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${profile.name.replace(/\s+/g, '_')}_gamemaster.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function importProfile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const profile = JSON.parse(e.target.result);
        if (!profile.name || !profile.settings) {
          reject(new Error('Invalid profile file: missing name or settings.'));
          return;
        }
        resolve(profile);
      } catch {
        reject(new Error('Could not parse profile file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsText(file);
  });
}
