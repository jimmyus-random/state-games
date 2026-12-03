// Core game engine — no DOM access, pure data transformation

import { getFaceUrl } from './faces.js';
import { generateName, generateGender } from './names.js';
import {
  checkAllianceFormation,
  tickAllianceStability,
  dissolveAlliance,
  sameAlliance,
  adjustAllianceStability
} from './alliances.js';

// ─── Loaded data ───────────────────────────────────────────────────────────────
let eventsCorDay = [];
let eventsNight = [];
let itemsData = [];
let rolesData = [];
let statesData = [];

export async function loadEngineData(data) {
  eventsCorDay = data.eventsCorDay;
  eventsNight = data.eventsNight;
  itemsData = data.items;
  rolesData = data.roles;
  statesData = data.states;
}

// ─── Initialization ────────────────────────────────────────────────────────────
export function initGame(profile) {
  const settings = profile.settings;
  const selectedStates = selectRandomStates(settings.state_count);
  const tributes = [];

  for (const state of selectedStates) {
    // Assign genders: aim for male_ratio
    const count = settings.tributes_per_state;
    const genders = [];
    let maleCount = Math.round(count * settings.male_ratio);
    for (let i = 0; i < count; i++) {
      genders.push(i < maleCount ? 'male' : 'female');
    }
    // Shuffle genders
    for (let i = genders.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [genders[i], genders[j]] = [genders[j], genders[i]];
    }

    for (let i = 0; i < count; i++) {
      const gender = genders[i];
      const usedNames = tributes.map(t => t.name);
      const name = generateName(state.name, gender, usedNames);
      const role = selectRole(profile.settings.role_weights);
      const attributes = generateAttributes(role);
      const background = generateBackground(role, name, state.name);
      const faceUrl = getFaceUrl(name, gender);
      const allianceLikelihood = computeAllianceLikelihood(attributes, role);
      const startingItems = assignStartingItems(role);

      tributes.push({
        id: `t_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        name,
        gender,
        state: state.name,
        state_abbreviation: state.abbreviation,
        role: role.id,
        role_name: role.name,
        background,
        faceUrl,
        attributes: { ...attributes },
        effective_attributes: computeEffectiveAttributes({ attributes, statuses: [], hunger: 0, thirst: 0 }),
        hunger: 0,
        thirst: 0,
        inventory: startingItems,
        statuses: [],
        alliance_id: null,
        alliance_likelihood: allianceLikelihood,
        alive: true,
        kills: 0,
        cycle_died: null,
        cause_of_death: null
      });
    }
  }

  return {
    tributes,
    alliances: [],
    cycle: 0,
    phase: 'setup',
    dramaWeight: settings.drama_weight_start,
    deaths_this_cycle: [],
    events_this_phase: [],
    all_events: [],
    winner: null,
    settings
  };
}

function selectRandomStates(count) {
  const shuffled = [...statesData].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, statesData.length));
}

function selectRole(roleWeights = {}) {
  if (roleWeights && Object.keys(roleWeights).length > 0) {
    const weighted = [];
    for (const role of rolesData) {
      const w = roleWeights[role.id] ?? 1;
      for (let i = 0; i < Math.round(w * 10); i++) weighted.push(role);
    }
    return weighted[Math.floor(Math.random() * weighted.length)];
  }
  return rolesData[Math.floor(Math.random() * rolesData.length)];
}

function generateAttributes(role) {
  const base = { STR: 8, AGI: 8, PER: 8, INT: 8, WIS: 8, CHA: 8, CON: 8 };
  const mods = role.attribute_modifiers;
  const attrs = {};

  for (const stat of Object.keys(base)) {
    if (role.is_wildcard) {
      attrs[stat] = 6 + Math.floor(Math.random() * 9); // 6–14
    } else {
      const variance = Math.floor(Math.random() * 7) - 3; // -3 to +3
      attrs[stat] = Math.max(1, Math.min(20, base[stat] + (mods[stat] || 0) + variance));
    }
  }
  return attrs;
}

function computeAllianceLikelihood(attributes, role) {
  const base = (attributes.CHA + attributes.WIS) / 2;
  const roleMod = role.alliance_modifier || 0;
  const wildMod = role.is_wildcard ? (Math.random() * 30 - 10) : 0;
  return Math.max(0, Math.min(100, base + roleMod + wildMod));
}

function generateBackground(role, name, stateName) {
  const templates = role.background_templates;
  const template = templates[Math.floor(Math.random() * templates.length)];
  return template.replace(/{name}/g, name).replace(/{state}/g, stateName);
}

function assignStartingItems(role) {
  const weights = role.starting_item_weights || {};
  const pool = [];
  for (const [itemId, weight] of Object.entries(weights)) {
    for (let i = 0; i < weight; i++) pool.push(itemId);
  }
  if (pool.length === 0) return [];
  const itemId = pool[Math.floor(Math.random() * pool.length)];
  const item = itemsData.find(i => i.id === itemId);
  return item ? [{ ...item }] : [];
}

export function computeEffectiveAttributes(tribute) {
  const eff = { ...tribute.attributes };
  if (tribute.statuses.includes('Starving')) { eff.STR -= 2; eff.AGI -= 2; }
  if (tribute.statuses.includes('Parched')) { eff.AGI -= 3; eff.PER -= 2; }
  if (tribute.statuses.includes('Wounded')) { eff.STR -= 2; eff.AGI -= 1; }
  for (const stat of Object.keys(eff)) eff[stat] = Math.max(1, eff[stat]);
  return eff;
}

// ─── Phase runners ─────────────────────────────────────────────────────────────
export function runCornucopia(state) {
  const events = runPhase(state, 'cornucopia');
  updateHungerThirst(state);
  updateStatuses(state);
  updateDramaWeight(state);
  const deaths = events.flatMap(e => e.deaths);
  state.deaths_this_cycle.push(...deaths);
  state.events_this_phase = events;
  state.all_events.push(...events);
  state.phase = 'cornucopia_done';

  // Initial alliance check
  const newAlliances = checkAllianceFormation(state.tributes, state.alliances, state.settings, state.cycle);
  state.alliances.push(...newAlliances);

  return { events, deaths, newState: state };
}

export function runDayPhase(state) {
  state.cycle++;
  state.deaths_this_cycle = []; // cornucopia deaths shown via runCornucopia's own return value
  const events = runPhase(state, 'day');
  updateHungerThirst(state);
  updateStatuses(state);
  updateDramaWeight(state);

  const newAlliances = checkAllianceFormation(state.tributes, state.alliances, state.settings, state.cycle);
  state.alliances.push(...newAlliances);

  const breakups = tickAllianceStability(state.alliances, state.tributes, state.cycle, state.dramaWeight);
  for (const id of breakups) dissolveAlliance(id, state.tributes, state.alliances);

  const deaths = events.flatMap(e => e.deaths);
  state.deaths_this_cycle.push(...deaths);
  state.events_this_phase = events;
  state.all_events.push(...events);
  state.phase = 'day_done';

  checkWinner(state);
  return { events, deaths, newState: state };
}

export function runNightPhase(state) {
  const events = runPhase(state, 'night');
  updateHungerThirst(state);
  updateStatuses(state);
  updateDramaWeight(state);

  const breakups = tickAllianceStability(state.alliances, state.tributes, state.cycle, state.dramaWeight);
  for (const id of breakups) dissolveAlliance(id, state.tributes, state.alliances);

  const deaths = events.flatMap(e => e.deaths);
  state.deaths_this_cycle.push(...deaths);
  state.events_this_phase = events;
  state.all_events.push(...events);
  state.phase = 'night_done';

  checkWinner(state);
  return { events, deaths, newState: state };
}

export function runFallenAnnouncement(state) {
  // deaths_this_cycle holds tribute IDs — resolve them to objects here
  const fallen = state.deaths_this_cycle
    .map(id => state.tributes.find(t => t.id === id))
    .filter(Boolean);

  const eulogies = fallen.map(t => ({
    tribute: t,
    eulogy: generateEulogy(t, state.cycle)
  }));
  state.phase = 'announcement_done';
  return { fallen, eulogies, newState: state };
}

// ─── Phase logic ───────────────────────────────────────────────────────────────
function runPhase(state, phase) {
  const pool = phase === 'night' ? eventsNight : eventsCorDay;
  const phaseEvents = pool.filter(e => e.phase.includes(phase));
  const results = [];
  const aliveTributes = state.tributes.filter(t => t.alive);
  const processed = new Set();

  for (const tribute of aliveTributes) {
    if (processed.has(tribute.id)) continue;
    if (!tribute.alive) continue;

    // Update effective attributes
    tribute.effective_attributes = computeEffectiveAttributes(tribute);

    // Find valid events for this tribute
    const validEvents = phaseEvents.filter(evt => {
      if (evt.participants === 1) return checkConditions(evt, tribute, null, state);
      return false; // duo events handled separately
    });

    // Find valid duo events
    const validDuoEvents = phaseEvents.filter(evt => {
      if (evt.participants !== 2) return false;
      return aliveTributes.some(other =>
        other.id !== tribute.id && !processed.has(other.id) && other.alive &&
        checkConditions(evt, tribute, other, state)
      );
    });

    const allValid = [...validEvents, ...validDuoEvents];
    if (allValid.length === 0) continue;

    const chosen = weightedRandom(allValid, evt => calculateWeight(evt, tribute, state));
    if (!chosen) continue;

    let result;
    if (chosen.participants === 2) {
      const partners = aliveTributes.filter(other =>
        other.id !== tribute.id && !processed.has(other.id) && other.alive &&
        checkConditions(chosen, tribute, other, state)
      );
      if (partners.length === 0) continue;
      const partner = weightedRandom(partners, p => {
        if (chosen.category === 'alliance' || chosen.category === 'social') {
          return sameAlliance(tribute, p) ? 2 : 0.5;
        }
        return sameAlliance(tribute, p) ? 0.1 : 1;
      });
      if (!partner) continue;
      result = resolveEvent(chosen, tribute, partner, state);
      processed.add(tribute.id);
      processed.add(partner.id);
    } else {
      result = resolveEvent(chosen, tribute, null, state);
      processed.add(tribute.id);
    }

    if (result) results.push(result);
  }

  return results;
}

function calculateWeight(evt, tribute, state) {
  const w = evt.weight_base *
    Math.pow(state.dramaWeight, evt.drama_multiplier || 0) *
    (1 + (tribute.hunger / 100) * (evt.hunger_weight || 0)) *
    (1 + (tribute.thirst / 100) * (evt.thirst_weight || 0));
  return Math.max(0.001, w);
}

function checkConditions(evt, tributeA, tributeB, state) {
  const condA = evt.conditions?.A || {};
  const condB = evt.conditions?.B || {};

  if (condA.alive !== undefined && tributeA.alive !== condA.alive) return false;
  if (!checkAttrConditions(condA, tributeA)) return false;
  if (condA.min_hunger !== undefined && tributeA.hunger < condA.min_hunger) return false;
  if (condA.max_hunger !== undefined && tributeA.hunger > condA.max_hunger) return false;
  if (condA.min_thirst !== undefined && tributeA.thirst < condA.min_thirst) return false;
  if (condA.max_thirst !== undefined && tributeA.thirst > condA.max_thirst) return false;
  if (condA.has_item && !tributeA.inventory.some(i => i.id === condA.has_item)) return false;
  if (condA.has_item_type && !tributeA.inventory.some(i => i.type === condA.has_item_type)) return false;
  if (condA.in_alliance !== undefined) {
    const inAlliance = !!tributeA.alliance_id;
    if (inAlliance !== condA.in_alliance) return false;
  }

  if (evt.conditions?.min_cycle && state.cycle < evt.conditions.min_cycle) return false;

  if (tributeB) {
    if (condB.alive !== undefined && tributeB.alive !== condB.alive) return false;
    if (!checkAttrConditions(condB, tributeB)) return false;
    if (condB.min_hunger !== undefined && tributeB.hunger < condB.min_hunger) return false;
    if (condB.max_hunger !== undefined && tributeB.hunger > condB.max_hunger) return false;
    if (condB.in_alliance !== undefined) {
      const inAlliance = !!tributeB.alliance_id;
      if (inAlliance !== condB.in_alliance) return false;
    }
    if (condB.has_item && !tributeB.inventory.some(i => i.id === condB.has_item)) return false;
    if (condB.has_item_type && !tributeB.inventory.some(i => i.type === condB.has_item_type)) return false;

    const rel = evt.conditions?.relationship;
    if (rel === 'allied' && !sameAlliance(tributeA, tributeB)) return false;
    if (rel === 'not_allied' && sameAlliance(tributeA, tributeB)) return false;
    if (rel === 'enemy_or_neutral' && sameAlliance(tributeA, tributeB)) return false;
    if (rel === 'same_state' && tributeA.state !== tributeB.state) return false;
  }

  return true;
}

function checkAttrConditions(cond, tribute) {
  const attrs = tribute.effective_attributes;
  for (const stat of ['STR', 'AGI', 'PER', 'INT', 'WIS', 'CHA', 'CON']) {
    if (cond[`min_${stat}`] !== undefined && attrs[stat] < cond[`min_${stat}`]) return false;
    if (cond[`max_${stat}`] !== undefined && attrs[stat] > cond[`max_${stat}`]) return false;
  }
  return true;
}

function resolveEvent(evt, tributeA, tributeB, state) {
  let outcomeKey;

  switch (evt.resolution) {
    case 'always':
      outcomeKey = Object.keys(evt.outcomes)[0];
      break;

    case 'combat': {
      // Check escape first
      if (evt.outcomes.escape) {
        const escapeRoll = tributeB.effective_attributes.AGI + Math.floor(Math.random() * 20) + 1;
        if (escapeRoll >= 12) { outcomeKey = 'escape'; break; }
      }
      const attackerKey = evt.attacker || 'A';
      const attacker = attackerKey === 'A' ? tributeA : tributeB;
      const defender = attackerKey === 'A' ? tributeB : tributeA;
      const attackRoll = attacker.effective_attributes.STR + getWeaponBonus(attacker) + d(10);
      const defenseRoll = defender.effective_attributes.CON + getArmorBonus(defender) + Math.floor(defender.effective_attributes.AGI / 2) + d(10);
      outcomeKey = attackRoll > defenseRoll
        ? `${attackerKey}_wins`
        : (attackerKey === 'A' ? 'B_wins' : 'A_wins');
      break;
    }

    case 'alliance_check': {
      const allianceRoll = (tributeA.alliance_likelihood + (tributeB ? tributeB.alliance_likelihood : 50)) / 200;
      outcomeKey = Math.random() < allianceRoll ? 'success' : 'fail';
      break;
    }

    default: {
      if (evt.resolution && evt.resolution.startsWith('attribute_check:')) {
        const [, stat, dcStr] = evt.resolution.split(':');
        const dc = parseInt(dcStr, 10);
        const roll = tributeA.effective_attributes[stat] + d(20);
        outcomeKey = roll >= dc ? 'success' : 'fail';
      } else if (evt.resolution && evt.resolution.startsWith('random:')) {
        const pct = parseInt(evt.resolution.split(':')[1], 10) / 100;
        outcomeKey = Math.random() < pct ? 'success' : 'fail';
      } else {
        outcomeKey = Object.keys(evt.outcomes)[0];
      }
      break;
    }
  }

  const outcome = evt.outcomes[outcomeKey];
  if (!outcome) return null;

  const deaths = [];
  const items_changed = [];

  // Substitute text — include state abbreviation after each name
  const labelA = `${tributeA.name} (${tributeA.state_abbreviation})`;
  const labelB = tributeB ? `${tributeB.name} (${tributeB.state_abbreviation})` : '';
  let text = outcome.text
    .replace(/{A}/g, labelA)
    .replace(/{B}/g, labelB);

  // Apply A effects
  if (outcome.A_effects) {
    applyEffects(tributeA, outcome.A_effects, deaths, items_changed, tributeA, tributeB, state);
  }
  // Apply B effects
  if (outcome.B_effects && tributeB) {
    applyEffects(tributeB, outcome.B_effects, deaths, items_changed, tributeA, tributeB, state);
  }

  return {
    id: `${evt.id}_${Date.now()}`,
    event_id: evt.id,
    phase: evt.phase[0],
    category: evt.category,
    text,
    tributes_involved: tributeB
      ? [tributeA.id, tributeB.id]
      : [tributeA.id],
    deaths: deaths.map(t => t.id),
    items_changed,
    cycle: state.cycle
  };
}

function applyEffects(tribute, effects, deaths, items_changed, tributeA, tributeB, state) {
  if (effects.dead) {
    tribute.alive = false;
    tribute.cycle_died = state.cycle;
    const causeRaw = effects.cause || 'unknown causes';
    tribute.cause_of_death = causeRaw
      .replace(/{A}/g, `${tributeA.name} (${tributeA.state_abbreviation})`)
      .replace(/{B}/g, tributeB ? `${tributeB.name} (${tributeB.state_abbreviation})` : '');
    if (tribute.alliance_id) {
      const idx = state.alliances.findIndex(a => a.id === tribute.alliance_id);
      if (idx >= 0) {
        state.alliances[idx].members = state.alliances[idx].members.filter(id => id !== tribute.id);
      }
      tribute.alliance_id = null;
    }
    deaths.push(tribute);
  }

  // kills is on the KILLER's effects — tribute here is the killer
  if (effects.kills) {
    tribute.kills += effects.kills;
  }

  if (effects.hunger !== undefined) tribute.hunger = Math.min(100, Math.max(0, tribute.hunger + effects.hunger));
  if (effects.thirst !== undefined) tribute.thirst = Math.min(100, Math.max(0, tribute.thirst + effects.thirst));
  if (effects.hunger_restore !== undefined) tribute.hunger = Math.max(0, tribute.hunger - effects.hunger_restore);
  if (effects.thirst_restore !== undefined) tribute.thirst = Math.max(0, tribute.thirst - effects.thirst_restore);

  if (effects.wound) {
    if (!tribute.statuses.includes('Wounded')) tribute.statuses.push('Wounded');
  }
  if (effects.heal_wound) {
    tribute.statuses = tribute.statuses.filter(s => s !== 'Wounded');
  }

  const addItem = effects.add_item || effects.add_item_2;
  if (effects.add_item) giveItem(tribute, effects.add_item, items_changed);
  if (effects.add_item_2) giveItem(tribute, effects.add_item_2, items_changed);

  if (effects.remove_item) removeItem(tribute, effects.remove_item, items_changed);

  if (effects.status_add) {
    const statuses = Array.isArray(effects.status_add) ? effects.status_add : [effects.status_add];
    for (const s of statuses) if (!tribute.statuses.includes(s)) tribute.statuses.push(s);
  }
  if (effects.status_add_2) {
    if (!tribute.statuses.includes(effects.status_add_2)) tribute.statuses.push(effects.status_add_2);
  }
  if (effects.status_remove) {
    const statuses = Array.isArray(effects.status_remove) ? effects.status_remove : [effects.status_remove];
    tribute.statuses = tribute.statuses.filter(s => !statuses.includes(s));
  }

  if (effects.alliance_form && tributeB) {
    // Formation is handled by the caller — mark it
    effects._alliance_form_requested = true;
  }
  if (effects.alliance_break) {
    if (tribute.alliance_id) {
      dissolveAlliance(tribute.alliance_id, state.tributes, state.alliances);
    }
  }
  if (effects.alliance_stability_change && tribute.alliance_id) {
    adjustAllianceStability(tribute.alliance_id, state.alliances, effects.alliance_stability_change);
  }

  for (const stat of ['STR', 'AGI', 'PER', 'INT', 'WIS', 'CHA', 'CON']) {
    const change = effects[`${stat}_change`];
    if (change) {
      tribute.attributes[stat] = Math.max(1, Math.min(20, tribute.attributes[stat] + change));
    }
  }

  tribute.effective_attributes = computeEffectiveAttributes(tribute);
}

function giveItem(tribute, itemIdOrRandom, items_changed) {
  let item;
  if (itemIdOrRandom === 'random_weapon') {
    const weapons = itemsData.filter(i => i.type === 'weapon');
    item = weapons[Math.floor(Math.random() * weapons.length)];
  } else if (itemIdOrRandom === 'random_food') {
    const food = itemsData.filter(i => i.type === 'food');
    item = food[Math.floor(Math.random() * food.length)];
  } else if (itemIdOrRandom === 'random_tool') {
    const tools = itemsData.filter(i => i.type === 'tool');
    item = tools[Math.floor(Math.random() * tools.length)];
  } else if (itemIdOrRandom === 'random_item') {
    item = itemsData[Math.floor(Math.random() * itemsData.length)];
  } else {
    item = itemsData.find(i => i.id === itemIdOrRandom);
  }
  if (item) {
    tribute.inventory.push({ ...item });
    items_changed.push({ tributeId: tribute.id, action: 'add', item: item.id });
  }
}

function removeItem(tribute, itemIdOrRandom, items_changed) {
  let idx = -1;
  if (itemIdOrRandom === 'random_food') {
    idx = tribute.inventory.findIndex(i => i.type === 'food');
  } else if (itemIdOrRandom === 'random_item') {
    if (tribute.inventory.length > 0) idx = Math.floor(Math.random() * tribute.inventory.length);
  } else {
    idx = tribute.inventory.findIndex(i => i.id === itemIdOrRandom);
  }
  if (idx >= 0) {
    items_changed.push({ tributeId: tribute.id, action: 'remove', item: tribute.inventory[idx].id });
    tribute.inventory.splice(idx, 1);
  }
}

// ─── Hunger / Thirst ───────────────────────────────────────────────────────────
function updateHungerThirst(state) {
  for (const tribute of state.tributes) {
    if (!tribute.alive) continue;
    const conFactor = Math.max(0.3, 1 - tribute.effective_attributes.CON / 40);
    tribute.hunger = Math.min(100, tribute.hunger + state.settings.hunger_rate * conFactor);
    tribute.thirst = Math.min(100, tribute.thirst + state.settings.thirst_rate * conFactor);

    // Death check at extreme values
    if (tribute.hunger >= 95 || tribute.thirst >= 95) {
      const deathRoll = d(20) + tribute.effective_attributes.CON;
      if (deathRoll < 15) {
        tribute.alive = false;
        tribute.cycle_died = state.cycle;
        tribute.cause_of_death = tribute.hunger >= 95
          ? 'starvation'
          : 'dehydration';
        state.deaths_this_cycle.push(tribute.id);
      }
    }
  }
}

function updateStatuses(state) {
  for (const tribute of state.tributes) {
    if (!tribute.alive) continue;
    // Hunger statuses
    if (tribute.hunger >= 70) {
      if (!tribute.statuses.includes('Starving')) tribute.statuses.push('Starving');
      tribute.statuses = tribute.statuses.filter(s => s !== 'Hungry');
    } else if (tribute.hunger >= 40) {
      if (!tribute.statuses.includes('Hungry')) tribute.statuses.push('Hungry');
    } else {
      tribute.statuses = tribute.statuses.filter(s => s !== 'Hungry' && s !== 'Starving');
    }
    // Thirst statuses
    if (tribute.thirst >= 70) {
      if (!tribute.statuses.includes('Parched')) tribute.statuses.push('Parched');
      tribute.statuses = tribute.statuses.filter(s => s !== 'Thirsty');
    } else if (tribute.thirst >= 40) {
      if (!tribute.statuses.includes('Thirsty')) tribute.statuses.push('Thirsty');
    } else {
      tribute.statuses = tribute.statuses.filter(s => s !== 'Thirsty' && s !== 'Parched');
    }
    tribute.effective_attributes = computeEffectiveAttributes(tribute);
  }
}

function updateDramaWeight(state) {
  const alive = state.tributes.filter(t => t.alive).length;
  const total = state.tributes.length;
  const deathBonus = ((total - alive) / total) * 1.5;
  state.dramaWeight = Math.min(5.0,
    state.dramaWeight + state.settings.drama_weight_rate + deathBonus * 0.05
  );
}

function checkWinner(state) {
  const alive = state.tributes.filter(t => t.alive);
  if (alive.length <= 1) {
    state.winner = alive[0] || null;
    state.phase = 'ended';
  }
}

// ─── Eulogy ────────────────────────────────────────────────────────────────────
const eulogyTemplates = [
  "{name} of {state} came to these games as a {role}. {bg_line} In the end, they fell on day {cycle} — {cause}.",
  "From {state}, {name} entered the arena as a {role}. {bg_line} The games claimed them on day {cycle}, {cause}.",
  "{name}, tribute from {state}. A {role} to the last. {bg_line} They were lost on day {cycle}, {cause}.",
];

function generateEulogy(tribute, cycle) {
  const template = eulogyTemplates[Math.floor(Math.random() * eulogyTemplates.length)];
  const bgSentences = tribute.background.split('. ');
  const bgLine = bgSentences[bgSentences.length - 1] || bgSentences[0];
  return template
    .replace('{name}', tribute.name)
    .replace('{state}', tribute.state)
    .replace('{role}', tribute.role_name || tribute.role)
    .replace('{bg_line}', bgLine.endsWith('.') ? bgLine : bgLine + '.')
    .replace('{cycle}', tribute.cycle_died ?? cycle)
    .replace('{cause}', tribute.cause_of_death || 'unknown causes');
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function d(sides) { return Math.floor(Math.random() * sides) + 1; }

function getWeaponBonus(tribute) {
  const weapon = tribute.inventory.find(i => i.type === 'weapon');
  return weapon ? (weapon.stats.attack_bonus || 0) : 0;
}

function getArmorBonus(tribute) {
  return tribute.inventory
    .filter(i => i.type === 'armor')
    .reduce((sum, a) => sum + (a.stats.defense_bonus || 0), 0);
}

function weightedRandom(arr, weightFn) {
  const weights = arr.map(weightFn);
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return arr[Math.floor(Math.random() * arr.length)];
  let r = Math.random() * total;
  for (let i = 0; i < arr.length; i++) {
    r -= weights[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}
