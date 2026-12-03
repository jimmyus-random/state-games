// Alliance formation, stability tracking, and dissolution

let allianceCounter = 0;

export function createAlliance(memberIds) {
  allianceCounter++;
  return {
    id: `alliance_${allianceCounter}`,
    color_index: ((allianceCounter - 1) % 10) + 1,
    members: [...memberIds],
    stability: 80,
    formed_cycle: 0
  };
}

export function checkAllianceFormation(tributes, alliances, settings, cycle) {
  const newAlliances = [];
  const unallied = tributes.filter(t => t.alive && !t.alliance_id);

  for (const tributeA of unallied) {
    if (tributeA.alliance_id) continue; // may have just been allied this loop

    for (const tributeB of unallied) {
      if (tributeB.id === tributeA.id) continue;
      if (tributeB.alliance_id) continue;
      if (!tributeB.alive) continue;

      // Calculate alliance probability
      const baseProb = (tributeA.alliance_likelihood + tributeB.alliance_likelihood) / 200;
      let prob = baseProb * settings.alliance_frequency;

      // Geographic bonus
      const stateBonus = getAllianceGeographyBonus(tributeA, tributeB, settings);
      prob += stateBonus;

      // Don't exceed 90%
      prob = Math.min(0.9, prob);

      if (Math.random() < prob) {
        // Check max alliance size
        const existingAlliance = findAllianceWithRoom(alliances, settings.max_alliance_size);
        if (existingAlliance && Math.random() < 0.3) {
          // Join an existing alliance
          if (existingAlliance.members.length < settings.max_alliance_size) {
            existingAlliance.members.push(tributeA.id);
            tributeA.alliance_id = existingAlliance.id;
            break;
          }
        } else {
          // Form a new alliance
          const alliance = createAlliance([tributeA.id, tributeB.id]);
          alliance.formed_cycle = cycle;
          newAlliances.push(alliance);
          tributeA.alliance_id = alliance.id;
          tributeB.alliance_id = alliance.id;
          break;
        }
      }
    }
  }

  return newAlliances;
}

function getAllianceGeographyBonus(tributeA, tributeB, settings) {
  if (tributeA.state === tributeB.state) {
    return settings.allow_same_state_alliances ? settings.same_state_alliance_bonus : -1;
  }
  // Check if neighbor states (we don't have neighbor data here, so use a small bonus)
  return settings.neighbor_state_alliance_bonus * 0.5;
}

function findAllianceWithRoom(alliances, maxSize) {
  const eligible = alliances.filter(a => a.members.length < maxSize && a.stability > 50);
  if (eligible.length === 0) return null;
  return eligible[Math.floor(Math.random() * eligible.length)];
}

export function tickAllianceStability(alliances, tributes, cycle, dramaWeight) {
  const breakups = [];

  for (const alliance of alliances) {
    // Remove dead members
    alliance.members = alliance.members.filter(id => {
      const t = tributes.find(t => t.id === id);
      return t && t.alive;
    });

    // Disband if 1 or fewer members
    if (alliance.members.length <= 1) {
      breakups.push(alliance.id);
      continue;
    }

    // Natural stability decay accelerates with drama
    const decay = 2 + (dramaWeight - 1) * 3;
    alliance.stability = Math.max(0, alliance.stability - decay);

    // Low stability triggers breakup chance
    if (alliance.stability < 30) {
      const breakChance = (30 - alliance.stability) / 100 * dramaWeight;
      if (Math.random() < breakChance) {
        breakups.push(alliance.id);
      }
    }
  }

  return breakups;
}

export function dissolveAlliance(allianceId, tributes, alliances) {
  for (const tribute of tributes) {
    if (tribute.alliance_id === allianceId) {
      tribute.alliance_id = null;
    }
  }
  const idx = alliances.findIndex(a => a.id === allianceId);
  if (idx >= 0) alliances.splice(idx, 1);
}

export function getAllianceMembers(allianceId, tributes) {
  return tributes.filter(t => t.alliance_id === allianceId && t.alive);
}

export function sameAlliance(tributeA, tributeB) {
  if (!tributeA.alliance_id || !tributeB.alliance_id) return false;
  return tributeA.alliance_id === tributeB.alliance_id;
}

export function adjustAllianceStability(allianceId, alliances, delta) {
  const alliance = alliances.find(a => a.id === allianceId);
  if (alliance) {
    alliance.stability = Math.max(0, Math.min(100, alliance.stability + delta));
  }
}
