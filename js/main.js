import { loadEngineData, initGame, runCornucopia, runDayPhase, runNightPhase, runFallenAnnouncement, computeEffectiveAttributes } from './engine.js';
import { loadNameData } from './names.js';
import {
  renderSetupScreen, renderTributeGrid, renderCornucopiaIntro, renderCornucopiaPhase,
  renderDayPhase, renderNightPhase, renderFallenAnnouncement, hideFallenAnnouncement,
  renderSidebar, collapseCurrentPhase, showWinner
} from './ui.js';
import { loadProfiles, saveProfile, deleteProfile, exportProfile, importProfile, getDefaultSettings } from './gamemaster.js';

let gameState = null;
let currentPhase = 'setup'; // setup | cornucopia_intro | cornucopia | day | night | announcement | ended
let profiles = [];

// ─── Bootstrap ─────────────────────────────────────────────────────────────────
async function init() {
  const [eventsCorDay, eventsNight, items, roles, states, names] = await Promise.all([
    fetch('./data/events_cornucopia_day.json').then(r => r.json()),
    fetch('./data/events_night.json').then(r => r.json()),
    fetch('./data/items.json').then(r => r.json()),
    fetch('./data/roles.json').then(r => r.json()),
    fetch('./data/states.json').then(r => r.json()),
    fetch('./data/names.json').then(r => r.json()),
  ]);

  await loadEngineData({ eventsCorDay, eventsNight, items, roles, states });
  await loadNameData(names, states);

  profiles = loadProfiles();

  const defaultProfile = { name: 'Default', tributes: [], settings: getDefaultSettings() };
  gameState = initGame(defaultProfile);

  renderSetupScreen(gameState, profiles);
  setupEventListeners();
}

// ─── Event listeners ───────────────────────────────────────────────────────────
function setupEventListeners() {
  document.getElementById('btn-begin').addEventListener('click', startGame);
  document.getElementById('btn-next-phase').addEventListener('click', handleNextPhase);
  document.getElementById('btn-fallen-continue').addEventListener('click', handleFallenContinue);
  document.getElementById('btn-save-profile').addEventListener('click', handleSaveProfile);
  document.getElementById('btn-export-profile').addEventListener('click', handleExportProfile);
  document.getElementById('btn-import-profile').addEventListener('change', handleImportProfile);
  document.getElementById('btn-delete-profile').addEventListener('click', handleDeleteProfile);

  document.getElementById('profile-select').addEventListener('change', handleProfileSelect);

  document.getElementById('state-count').addEventListener('input', handleStateCountChange);
  document.getElementById('tributes-per-state').addEventListener('change', handleTributesChange);

  // Live name / background editing
  document.getElementById('tribute-grid').addEventListener('change', handleTributeEdit);

  // Profile name input
  document.getElementById('profile-name-input').addEventListener('input', () => {
    document.getElementById('btn-save-profile').disabled = !document.getElementById('profile-name-input').value.trim();
  });
}

// ─── Game start ────────────────────────────────────────────────────────────────
function startGame() {
  // Collect any name / background edits
  for (const ed of document.querySelectorAll('.tribute-name-editor, .tribute-bg-editor')) {
    handleTributeEdit({ target: ed });
  }

  document.getElementById('setup-screen').classList.add('hidden');
  document.getElementById('game-screen').classList.remove('hidden');

  currentPhase = 'cornucopia_intro';
  renderSidebar(gameState.tributes, gameState.alliances);
  renderCornucopiaIntro();
}

// ─── Phase machine ─────────────────────────────────────────────────────────────
function handleNextPhase() {
  const btn = document.getElementById('btn-next-phase');
  if (btn.dataset.action === 'restart') {
    location.reload();
    return;
  }

  switch (currentPhase) {
    case 'cornucopia_intro': {
      const result = runCornucopia(gameState);
      gameState = result.newState;
      renderCornucopiaPhase(result.events);
      renderSidebar(gameState.tributes, gameState.alliances);
      currentPhase = 'cornucopia';
      checkEndCondition();
      break;
    }
    case 'cornucopia': {
      // Show fallen from cornucopia before advancing to Day 1
      currentPhase = 'cornucopia_announcement';
      const annResult = runFallenAnnouncement(gameState);
      gameState = annResult.newState;
      renderFallenAnnouncement(annResult.eulogies, 0);
      break;
    }
    case 'cornucopia_announcement': {
      hideFallenAnnouncement();
      currentPhase = 'day';
      const dayStart = arenaSnapshot(gameState);
      const result = runDayPhase(gameState);
      gameState = result.newState;
      renderDayPhase(result.events, gameState.cycle, dayStart);
      renderSidebar(gameState.tributes, gameState.alliances);
      checkEndCondition();
      break;
    }
    case 'day': {
      currentPhase = 'night';
      const result = runNightPhase(gameState);
      gameState = result.newState;
      renderNightPhase(result.events, gameState.cycle);
      renderSidebar(gameState.tributes, gameState.alliances);
      checkEndCondition();
      break;
    }
    case 'night': {
      currentPhase = 'announcement';
      const result = runFallenAnnouncement(gameState);
      gameState = result.newState;
      renderFallenAnnouncement(result.eulogies, gameState.cycle);
      break;
    }
    case 'announcement': {
      // Called from handleFallenContinue after overlay is hidden
      currentPhase = 'day';
      const dayStart = arenaSnapshot(gameState);
      const result = runDayPhase(gameState);
      gameState = result.newState;
      renderDayPhase(result.events, gameState.cycle, dayStart);
      renderSidebar(gameState.tributes, gameState.alliances);
      checkEndCondition();
      break;
    }
  }
}

function handleFallenContinue() {
  hideFallenAnnouncement();
  if (gameState.phase === 'ended') {
    endGame();
    return;
  }
  // Hand off to the phase machine — 'announcement' and 'cornucopia_announcement'
  // both need to advance to day
  handleNextPhase();
}

// How the arena looks before a day's events run — drives the day subtitle
function arenaSnapshot(state) {
  const alive = state.tributes.filter(t => t.alive);
  const needy = alive.filter(t => t.statuses.some(s => ['Hungry', 'Starving', 'Thirsty', 'Parched'].includes(s)));
  return { alive: alive.length, total: state.tributes.length, needyShare: alive.length ? needy.length / alive.length : 0 };
}

function checkEndCondition() {
  if (gameState.phase === 'ended') {
    endGame();
  }
}

function endGame() {
  if (gameState.winner) {
    showWinner(gameState.winner, gameState.cycle, gameState.all_events, gameState.tributes);
  } else {
    document.getElementById('phase-title').textContent = 'THE GAMES HAVE ENDED';
    document.getElementById('phase-subtitle').textContent = 'No victor emerged.';
  }
  document.getElementById('btn-next-phase').textContent = 'Start a New Game';
  document.getElementById('btn-next-phase').dataset.action = 'restart';
  currentPhase = 'ended';
}

// ─── Settings handlers ─────────────────────────────────────────────────────────
function handleStateCountChange(e) {
  const val = parseInt(e.target.value, 10);
  document.getElementById('state-count-display').textContent = val;
  gameState.settings.state_count = val;
  regenerateRoster();
}

function handleTributesChange(e) {
  gameState.settings.tributes_per_state = parseInt(e.target.value, 10);
  regenerateRoster();
}

function regenerateRoster() {
  gameState = initGame({ name: 'Default', settings: gameState.settings });
  renderTributeGrid(gameState.tributes, gameState.alliances);
  renderSidebar(gameState.tributes, gameState.alliances);
}

function handleTributeEdit(e) {
  const el = e.target;
  const tribute = gameState.tributes.find(t => t.id === el.dataset.id);
  if (!tribute) return;

  if (el.classList.contains('tribute-bg-editor')) {
    tribute.background = el.value;
  } else if (el.classList.contains('tribute-name-editor')) {
    const newName = el.value.trim().replace(/\s+/g, ' ');
    if (!newName) { el.value = tribute.name; return; } // reject blank names
    if (newName === tribute.name) return;
    // Backgrounds are written with the name baked in — carry the rename through
    tribute.background = tribute.background.split(tribute.name).join(newName);
    const bgEditor = document.querySelector(`.tribute-bg-editor[data-id="${tribute.id}"]`);
    if (bgEditor) bgEditor.value = tribute.background;
    tribute.name = newName;
    el.value = newName;
  }
}

// ─── Profile handlers ───────────────────────────────────────────────────────────
function handleSaveProfile() {
  const name = document.getElementById('profile-name-input').value.trim();
  if (!name) return;
  const profile = {
    name,
    tributes: gameState.tributes,
    settings: gameState.settings
  };
  saveProfile(profile);
  profiles = loadProfiles();
  renderSetupScreen(gameState, profiles);
  document.getElementById('profile-select').value = name;
}

function handleExportProfile() {
  const name = document.getElementById('profile-name-input').value.trim() || 'Unnamed';
  exportProfile({ name, tributes: gameState.tributes, settings: gameState.settings });
}

async function handleImportProfile(e) {
  const file = e.target.files[0];
  e.target.value = ''; // allow re-importing the same file
  if (!file) return;
  try {
    const profile = await importProfile(file);
    saveProfile(profile);
    profiles = loadProfiles();
    gameState = initGame(profile);
    renderSetupScreen(gameState, profiles);
    document.getElementById('profile-select').value = profile.name;
    document.getElementById('profile-name-input').value = profile.name;
  } catch (err) {
    alert('Import failed: ' + err.message);
  }
}

function handleProfileSelect(e) {
  const name = e.target.value;
  if (!name) return;
  const profile = profiles.find(p => p.name === name);
  if (!profile) return;
  document.getElementById('profile-name-input').value = profile.name;
  gameState = initGame(profile);
  renderSetupScreen(gameState, profiles);
}

function handleDeleteProfile() {
  const name = document.getElementById('profile-select').value;
  if (!name) return;
  if (!confirm(`Delete profile "${name}"?`)) return;
  deleteProfile(name);
  profiles = loadProfiles();
  renderSetupScreen(gameState, profiles);
}

init().catch(err => {
  document.body.innerHTML = `<div style="color:red;padding:2rem;font-family:monospace;">
    Failed to load game data:<br>${err.message}
    <br><br>Make sure you are running a local HTTP server (python -m http.server 8080)
  </div>`;
  console.error(err);
});
