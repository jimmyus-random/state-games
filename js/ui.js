// UI rendering — no game state mutation, reads only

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
  setPhaseHeader('THE CORNUCOPIA', 'The tributes launch off their pedestals. The gong echoes across the arena.');
  clearEventLog();
  document.getElementById('btn-next-phase').textContent = 'Sound the Gong →';
}

export function renderCornucopiaPhase(events) {
  setPhaseHeader('THE CORNUCOPIA', 'The opening bloodbath.');
  appendEvents(events, 'cornucopia');
  document.getElementById('btn-next-phase').textContent = 'Advance to Day 1 →';
}

// ─── Day / Night ───────────────────────────────────────────────────────────────
export function renderDayPhase(events, cycle) {
  collapseCurrentPhase();
  setPhaseHeader(`DAY ${cycle}`, getDayFlavor(cycle));
  clearEventLog();
  appendEvents(events, 'day');
  document.getElementById('btn-next-phase').textContent = `Advance to Night ${cycle} →`;
}

export function renderNightPhase(events, cycle) {
  collapseCurrentPhase();
  setPhaseHeader(`NIGHT ${cycle}`, 'Darkness falls on the arena.');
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
  const name = tribute.name;
  const state = tribute.state;

  // Opening line — based on kill count
  let opening;
  if (killCount >= 5) {
    opening = `${name} cut through the field without hesitation — the bloodiest victor in recent memory.`;
  } else if (killCount >= 3) {
    opening = `Few tributes could match ${name}'s lethality when the moment demanded it.`;
  } else if (killCount === 2) {
    opening = `${name} proved willing to do what was necessary, eliminating threats with cold precision.`;
  } else if (killCount === 1) {
    opening = `${name} struck exactly once — and that was enough to change the shape of the Games.`;
  } else {
    opening = `${name} never drew blood. Survival came through patience and endurance, not force — a rarer feat than it sounds.`;
  }

  // Middle line — based on alliance activity
  let middle;
  if (allianceCount >= 3) {
    middle = `They understood that alliances, however temporary, buy time. They played that angle well.`;
  } else if (allianceCount >= 1) {
    middle = `They weren't above cooperation when it served them — but knew better than to trust it completely.`;
  } else {
    middle = `They moved through the arena alone, trusting no one to watch their back.`;
  }

  // Closing line — based on role
  const roleLines = {
    hunter:      `${state} produces good hunters. This one was exceptional.`,
    survivalist: `The arena tested their survivalist instincts at every turn. They answered each time.`,
    strategist:  `Patient and calculating, they let others exhaust themselves before making their move.`,
    charmer:     `Likable to the last — it's hard to target someone you can't bring yourself to dislike.`,
    brute:       `Raw strength carried them further than raw strength usually does. They were smarter than they looked.`,
    scout:       `Quick and observant, they were rarely surprised — and never where their enemies expected them to be.`,
    healer:      `An unconventional victor. Their edge wasn't dominance; it was the ability to outlast every crisis.`,
    coward:      `No one bet on ${name}. That was their greatest advantage.`,
    leader:      `They commanded respect from the start. In an arena, respect is a shield — until it isn't.`,
    wildcard:    `Unpredictable from the first day, they kept every other tribute guessing. That uncertainty was their real weapon.`,
  };
  const closing = roleLines[role] || `${state} can claim their victor with pride.`;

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
function getDayFlavor(cycle) {
  const lines = [
    'The arena breathes.',
    'Another day in the arena.',
    'The survivors press on.',
    'The games continue.',
    'Fewer now. Each one knows it.',
    'The end draws closer.',
    'The arena grows quiet — in a dangerous way.',
    'Only the strongest remain.',
  ];
  return lines[Math.min(cycle - 1, lines.length - 1)];
}

function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
