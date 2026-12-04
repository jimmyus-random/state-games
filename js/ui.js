// UI rendering — no game state mutation, reads only

import { pronoun } from './text.js';

const ALLIANCE_COLORS = [
  '#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6',
  '#EC4899','#14B8A6','#F97316','#6366F1','#84CC16'
];

// ─── Setup screen ──────────────────────────────────────────────────────────────
export function renderSetupScreen(gameState, profiles) {
  const screen = document.getElementById('setup-screen');
  const { tributes, settings } = gameState;

  document.getElementById('state-count').value = settings.state_count;
  document.getElementById('state-count-display').textContent = settings.state_count;
  document.getElementById('tributes-per-state').value = settings.tributes_per_state;

  renderProfileList(profiles);
  renderTributeGrid(tributes, gameState.alliances);
}

function renderProfileList(profiles) {
  const select = document.getElementById('profile-select');
  const selected = select.value; // rebuilding the options would otherwise reset to "New Profile"
  select.innerHTML = '<option value="">— New Profile —</option>';
  for (const p of profiles) {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.name;
    select.appendChild(opt);
  }
  // Keep the selection if that profile still exists (falls back to "New Profile" after a delete)
  select.value = profiles.some(p => p.name === selected) ? selected : '';
}

export function renderTributeGrid(tributes, alliances) {
  const grid = document.getElementById('tribute-grid');
  grid.innerHTML = '';

  for (const tribute of tributes) {
    const card = document.createElement('div');
    card.className = 'tribute-setup-card';
    card.dataset.id = tribute.id;

    card.innerHTML = `
      <img src="${tribute.faceUrl}" alt="${tribute.name}" class="tribute-face-setup" loading="lazy" />
      <div class="tribute-setup-info">
        <input type="text" class="tribute-name-editor" data-id="${tribute.id}" value="${escapeAttr(tribute.name)}" aria-label="Tribute name" />
        <div class="tribute-setup-meta">${tribute.state_abbreviation} · ${capitalize(tribute.role)}</div>
        <div class="tribute-setup-gender">${capitalize(tribute.gender)}</div>
        <details class="tribute-background-details">
          <summary>Background</summary>
          <textarea class="tribute-bg-editor" data-id="${tribute.id}" rows="3">${tribute.background}</textarea>
        </details>
      </div>
    `;
    grid.appendChild(card);
  }
}

// ─── Cornucopia ────────────────────────────────────────────────────────────────
export function renderCornucopiaIntro() {
  setPhaseHeader('THE CORNUCOPIA', 'The tributes wait on their platforms. When the gong sounds, they run.');
  clearEventLog();
  document.getElementById('btn-next-phase').textContent = 'Sound the Gong →';
}

export function renderCornucopiaPhase(events) {
  const anyDeaths = events.some(e => e.deaths && e.deaths.length > 0);
  setPhaseHeader('THE CORNUCOPIA', anyDeaths
    ? 'Everyone runs for the supplies. Not everyone makes it back out.'
    : 'Everyone runs for the supplies, and somehow everyone makes it back out.');
  appendEvents(events, 'cornucopia');
  document.getElementById('btn-next-phase').textContent = 'Advance to Day 1 →';
}

// ─── Day / Night ───────────────────────────────────────────────────────────────
export function renderDayPhase(events, cycle, arena) {
  collapseCurrentPhase();
  setPhaseHeader(`DAY ${cycle}`, getDayFlavor(cycle, arena));
  clearEventLog();
  appendEvents(events, 'day');
  document.getElementById('btn-next-phase').textContent = `Advance to Night ${cycle} →`;
}

export function renderNightPhase(events, cycle) {
  collapseCurrentPhase();
  setPhaseHeader(`NIGHT ${cycle}`, 'It gets dark and cold. Nobody sleeps much.');
  clearEventLog();
  appendEvents(events, 'night');
  document.getElementById('btn-next-phase').textContent = 'Reveal the Fallen →';
}

// ─── Fallen announcement ───────────────────────────────────────────────────────
export function renderFallenAnnouncement(eulogies, cycle) {
  const overlay = document.getElementById('fallen-overlay');
  const container = document.getElementById('fallen-cards');
  container.innerHTML = '';

  const nightLabel = cycle === 0 ? 'NIGHT AFTER THE CORNUCOPIA' : `NIGHT ${cycle}`;
  document.getElementById('fallen-title').textContent =
    eulogies.length === 0
      ? `${nightLabel} — NO TRIBUTES FELL`
      : `${nightLabel} — THE FALLEN`;

  for (const { tribute, eulogy } of eulogies) {
    const card = document.createElement('div');
    card.className = 'fallen-card';
    card.innerHTML = `
      <img src="${tribute.faceUrl}" alt="${tribute.name}" class="fallen-face" loading="lazy" />
      <div class="fallen-info">
        <div class="fallen-name">${tribute.name}</div>
        <div class="fallen-meta">${tribute.state} · ${capitalize(tribute.role)}</div>
        <p class="fallen-eulogy">${eulogy}</p>
      </div>
    `;
    container.appendChild(card);
  }

  overlay.classList.remove('hidden');
}

export function hideFallenAnnouncement() {
  document.getElementById('fallen-overlay').classList.add('hidden');
}

// ─── Winner screen ─────────────────────────────────────────────────────────────
export function showWinner(tribute, cycle, allEvents = [], allTributes = []) {
  collapseCurrentPhase();

  // The final cycle: every event from the last day/night (or the cornucopia)
  const finalEvents = allEvents.filter(e => e.cycle === cycle);
  const finalIds = new Set(finalEvents.map(e => e.id));
  const { notable, assessment } = buildWinnerSummary(tribute, allEvents.filter(e => !finalIds.has(e.id)), allTributes);

  const notablHtml = notable.length > 0
    ? `<div class="winner-notable">
        <div class="winner-section-label">Notable Moments</div>
        ${notable.map(e => `
          <div class="winner-moment">
            <span class="winner-moment-label">${eventPhaseLabel(e)}</span>
            <span class="winner-moment-text">${e.text}</span>
          </div>`).join('')}
      </div>`
    : '';

  const area = document.getElementById('phase-content');
  area.innerHTML = `
    <div class="winner-screen">
      <div class="winner-label">WINNER</div>
      <img src="${tribute.faceUrl}" alt="${tribute.name}" class="winner-face" />
      <div class="winner-name">${tribute.name}</div>
      <div class="winner-meta">${tribute.state} · ${capitalize(tribute.role_name || tribute.role)}</div>
      <div class="winner-stats">
        <span>${tribute.kills} kill${tribute.kills !== 1 ? 's' : ''}</span>
        <span>${cycle} cycle${cycle !== 1 ? 's' : ''} survived</span>
        <span>${tribute.inventory.length} item${tribute.inventory.length !== 1 ? 's' : ''} remaining</span>
      </div>
      ${renderFinalCycle(finalEvents, tribute)}
      ${notablHtml}
      <div class="winner-assessment">
        <div class="winner-section-label">Spectator's Assessment</div>
        <p>${assessment}</p>
      </div>
      <div class="confetti"></div>
    </div>
  `;
  document.getElementById('btn-next-phase').textContent = 'Start a New Game';
  document.getElementById('btn-next-phase').dataset.action = 'restart';
}

function renderFinalCycle(events, winner) {
  if (events.length === 0) return '';
  const lastDeath = [...events].reverse().find(e => e.deaths && e.deaths.length > 0);

  const groups = [];
  for (const e of events) {
    const label = eventPhaseLabel(e);
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, events: [] });
    groups[groups.length - 1].events.push(e);
  }

  return `
    <div class="winner-final">
      <div class="winner-section-label">How It Ended</div>
      ${groups.map(g => `
        <div class="winner-final-phase">${g.label}</div>
        ${g.events.map(e => {
          const isDeath = e.deaths && e.deaths.length > 0;
          const involvesWinner = e.tributes_involved && e.tributes_involved.includes(winner.id);
          const cls = ['winner-final-event', isDeath ? 'is-death' : '', involvesWinner ? 'is-winner' : ''].join(' ');
          const tag = e === lastDeath ? '<span class="winner-final-tag">The Final Blow</span>' : '';
          return `<div class="${cls}">${tag}${e.text}${isDeath ? ' <span class="death-icon">☠</span>' : ''}</div>`;
        }).join('')}
      `).join('')}
    </div>`;
}

function eventPhaseLabel(evt) {
  if (evt.phase === 'cornucopia') return 'Cornucopia';
  if (evt.phase === 'day') return `Day ${evt.cycle}`;
  if (evt.phase === 'night') return `Night ${evt.cycle}`;
  return '';
}

function buildWinnerSummary(tribute, allEvents, allTributes) {
  const id = tribute.id;
  const myEvents = allEvents.filter(e => e.tributes_involved && e.tributes_involved.includes(id));

  // Events where winner made a kill
  const killEvents = myEvents.filter(e => e.deaths.length > 0 && !e.deaths.includes(id));
  // Events where winner survived combat
  const survivalEvents = myEvents.filter(e =>
    e.category === 'combat' && e.deaths.length > 0 && e.deaths.includes(id) === false
  );
  // Alliance/social events
  const allianceEvents = myEvents.filter(e => e.category === 'alliance' || e.category === 'social');

  // Pick up to 3 notable moments: kills first, then survival, then alliance
  const seen = new Set();
  const notable = [];
  for (const e of [...killEvents, ...survivalEvents, ...allianceEvents]) {
    if (notable.length >= 3) break;
    if (!seen.has(e.id)) { notable.push(e); seen.add(e.id); }
  }
  // Fill remaining slots with any events involving winner
  for (const e of myEvents) {
    if (notable.length >= 3) break;
    if (!seen.has(e.id)) { notable.push(e); seen.add(e.id); }
  }

  const assessment = generateAssessment(tribute, killEvents.length, allianceEvents.length, myEvents.length);
  return { notable, assessment };
}

function generateAssessment(tribute, killCount, allianceCount, totalEvents) {
  const role = tribute.role;
  const name = tribute.name.split(' ')[0];
  const state = tribute.state;
  const he = pronoun(tribute, 'he'), He = pronoun(tribute, 'He');
  const his = pronoun(tribute, 'his'), him = pronoun(tribute, 'him');
  const was = tribute.gender === 'male' || tribute.gender === 'female' ? 'was' : 'were';

  // Opening line — based on kill count
  let opening;
  if (killCount >= 5) {
    opening = `${name} killed ${killCount} tributes. Nobody else came close.`;
  } else if (killCount >= 3) {
    opening = `${name} killed ${killCount} tributes. When ${he} had to fight, ${he} won.`;
  } else if (killCount === 2) {
    opening = `${name} killed twice, and only when ${he} had to.`;
  } else if (killCount === 1) {
    opening = `${name} killed exactly one tribute. It was enough.`;
  } else {
    opening = `${name} never killed anyone. ${He} hid, ran, and outlasted everyone else.`;
  }

  // Middle line — based on alliance activity
  let middle;
  if (allianceCount >= 3) {
    middle = `${He} kept making allies, and ${he} used every one of them.`;
  } else if (allianceCount >= 1) {
    middle = `${He} took help when ${he} needed it but never trusted it all the way.`;
  } else {
    middle = `${He} did it alone and never let anyone close.`;
  }

  // Closing line — based on role
  const roleLines = {
    hunter:      `${He} hunted in ${state} for years. The arena wasn't that different.`,
    survivalist: `${He} always found water and always found food. Everyone else ran out first.`,
    strategist:  `${He} waited while the others wore each other down, then made ${his} move.`,
    charmer:     `People liked ${him}. It's hard to kill someone you like.`,
    brute:       `${He} was stronger than everyone else, and smarter than people gave ${him} credit for.`,
    scout:       `${He} ${was} fast, quiet, and never where anyone expected ${him} to be.`,
    healer:      `${He} didn't win by hurting people. ${He} won by not dying from what they did to ${him}.`,
    coward:      `Nobody thought ${name} would win. That's exactly why ${he} did.`,
    leader:      `People followed ${him} until the very end. Then ${he} was the only one left.`,
    wildcard:    `Nobody could predict ${him}. Not the other tributes, and not the people watching.`,
  };
  const closing = roleLines[role] || `${state} has a winner.`;

  return `${opening} ${middle} ${closing}`;
}

// ─── Sidebar ───────────────────────────────────────────────────────────────────
export function renderSidebar(tributes, alliances) {
  const alive = tributes.filter(t => t.alive);
  const dead = tributes.filter(t => !t.alive);

  renderSidebarSection(alive, alliances, 'sidebar-alive', false);
  renderSidebarSection(dead, alliances, 'sidebar-dead', true);

  document.getElementById('sidebar-alive-count').textContent = alive.length;
  document.getElementById('sidebar-dead-count').textContent = dead.length;
}

function renderSidebarSection(tributes, alliances, containerId, isDead) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  for (const tribute of tributes) {
    const alliance = alliances.find(a => a.id === tribute.alliance_id);
    const allianceColor = alliance
      ? ALLIANCE_COLORS[(alliance.color_index - 1) % ALLIANCE_COLORS.length]
      : null;

    const statusClass = isDead ? 'status-dead'
      : tribute.hunger >= 90 || tribute.thirst >= 90 ? 'status-critical'
      : tribute.statuses.includes('Wounded') || tribute.hunger >= 70 || tribute.thirst >= 70 ? 'status-danger'
      : tribute.hunger >= 40 || tribute.thirst >= 40 ? 'status-warning'
      : 'status-healthy';

    const row = document.createElement('div');
    row.className = `sidebar-tribute ${statusClass}`;
    row.dataset.id = tribute.id;

    const statusIcons = getStatusIcons(tribute);

    row.innerHTML = `
      <img src="${tribute.faceUrl}" alt="${tribute.name}" class="sidebar-face" loading="lazy" />
      <div class="sidebar-tribute-info">
        <div class="sidebar-name">${tribute.name}</div>
        <div class="sidebar-meta">${tribute.state_abbreviation} · ${capitalize(tribute.role)}</div>
        <div class="sidebar-statuses">${statusIcons}</div>
      </div>
    `;

    const info = row.querySelector('.sidebar-tribute-info');

    // Expandable alliance — only when alive and in an alliance
    if (!isDead && alliance) {
      const allyColor = allianceColor;
      const members = alliance.members
        .map(id => tributes.find(t => t.id === id))
        .filter(Boolean)
        .filter(t => t.id !== tribute.id);

      const allianceEl = document.createElement('details');
      allianceEl.className = 'sidebar-inventory sidebar-alliance';
      allianceEl.innerHTML = `<summary><span class="alliance-dot" style="background:${allyColor}"></span> Alliance (${alliance.members.length})</summary>`;
      const list = document.createElement('ul');
      for (const ally of members) {
        const li = document.createElement('li');
        li.textContent = `${ally.name} (${ally.state_abbreviation})`;
        list.appendChild(li);
      }
      allianceEl.appendChild(list);
      info.appendChild(allianceEl);
    }

    // Expandable inventory
    if (!isDead && tribute.inventory.length > 0) {
      const inv = document.createElement('details');
      inv.className = 'sidebar-inventory';
      inv.innerHTML = `<summary>Inventory (${tribute.inventory.length})</summary>`;
      const list = document.createElement('ul');
      for (const item of tribute.inventory) {
        const li = document.createElement('li');
        li.textContent = item.name;
        list.appendChild(li);
      }
      inv.appendChild(list);
      info.appendChild(inv);
    }

    container.appendChild(row);
  }
}

function getStatusIcons(tribute) {
  const icons = [];
  if (tribute.statuses.includes('Wounded')) icons.push('<span class="status-icon wound-icon" title="Wounded">⚔</span>');
  if (tribute.statuses.includes('Starving')) icons.push('<span class="status-icon starving-icon" title="Starving">💀</span>');
  else if (tribute.statuses.includes('Hungry')) icons.push('<span class="status-icon hungry-icon" title="Hungry">🌾</span>');
  if (tribute.statuses.includes('Parched')) icons.push('<span class="status-icon parched-icon" title="Parched">🏜</span>');
  else if (tribute.statuses.includes('Thirsty')) icons.push('<span class="status-icon thirsty-icon" title="Thirsty">💧</span>');
  if (tribute.statuses.includes('Sheltered')) icons.push('<span class="status-icon shelter-icon" title="Sheltered">🏕</span>');
  if (tribute.statuses.includes('Hidden')) icons.push('<span class="status-icon hidden-icon" title="Hidden">👁</span>');
  return icons.join('');
}

// ─── Event log ─────────────────────────────────────────────────────────────────
function appendEvents(events, phase) {
  const log = document.getElementById('event-log');
  for (const evt of events) {
    const entry = document.createElement('div');
    const isDeath = evt.deaths && evt.deaths.length > 0;
    const isAlliance = evt.category === 'alliance' || evt.category === 'social';
    entry.className = `event-entry ${isDeath ? 'event-death' : ''} ${isAlliance ? 'event-alliance' : ''} event-${phase}`;
    entry.textContent = evt.text;
    if (isDeath) {
      const icon = document.createElement('span');
      icon.className = 'death-icon';
      icon.textContent = ' ☠';
      entry.appendChild(icon);
    }
    log.appendChild(entry);
    log.scrollTop = log.scrollHeight;
  }
}

function clearEventLog() {
  document.getElementById('event-log').innerHTML = '';
}

// ─── Phase header ──────────────────────────────────────────────────────────────
function setPhaseHeader(title, subtitle) {
  document.getElementById('phase-title').textContent = title;
  document.getElementById('phase-subtitle').textContent = subtitle;
}

// ─── History accordion ─────────────────────────────────────────────────────────
export function collapseCurrentPhase() {
  const log = document.getElementById('event-log');
  const title = document.getElementById('phase-title').textContent;
  const events = Array.from(log.querySelectorAll('.event-entry')).map(e => e.textContent);

  if (events.length === 0) return;

  const history = document.getElementById('phase-history');
  const section = document.createElement('details');
  section.className = 'history-section';
  section.innerHTML = `<summary class="history-summary">${title} — ${events.length} event${events.length !== 1 ? 's' : ''}</summary>`;
  const inner = document.createElement('div');
  inner.className = 'history-events';
  for (const text of events) {
    const p = document.createElement('p');
    p.textContent = text;
    inner.appendChild(p);
  }
  section.appendChild(inner);
  history.insertBefore(section, history.firstChild); // newest first
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
// Subtitle for the start of a day, based on how the arena actually looks.
// Each situation has a few lines that rotate by day, so back-to-back days differ.
const DAY_LINES = {
  lastTwo:  ['It\'s down to the last two.', 'Two of them left. Only one goes home.'],
  few:      ['There are only a few of them left.', 'The arena feels empty now.', 'Almost nobody is left.'],
  mostDead: ['Most of them are dead now.', 'The arena is a lot quieter than it was.', 'Fewer of them every morning.'],
  halfway:  ['Half of them are gone.', 'The arena is getting quieter.'],
  needy:    ['Most of them are hungry or thirsty now.', 'Food and water are getting hard to find.', 'Nobody has eaten well in days.'],
  quiet:    ['Another day in the arena.', 'The sun comes up again.', 'The arena is quiet. For now.'],
};

function getDayFlavor(cycle, arena) {
  const pick = lines => lines[cycle % lines.length];
  if (!arena) return pick(DAY_LINES.quiet);
  if (arena.alive <= 2) return pick(DAY_LINES.lastTwo);
  if (arena.alive <= 4) return pick(DAY_LINES.few);
  if (cycle === 1) return 'The sun comes up on the first full day.';
  const needy = arena.needyShare >= 0.5;
  if (arena.alive < arena.total / 2) return pick(needy ? [...DAY_LINES.mostDead, ...DAY_LINES.needy] : DAY_LINES.mostDead);
  if (arena.alive <= arena.total / 2) return pick(DAY_LINES.halfway);
  if (needy) return pick(DAY_LINES.needy);
  return pick(DAY_LINES.quiet);
}

function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
