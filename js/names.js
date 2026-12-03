// Culturally appropriate name generation per US state

let namesData = null;
let statesData = null;

export async function loadNameData(namesJson, statesJson) {
  namesData = namesJson;
  statesData = statesJson;
}

export function generateGender(maleRatio = 0.5) {
  return Math.random() < maleRatio ? 'male' : 'female';
}

export function generateName(state, gender, usedNames = []) {
  if (!namesData || !statesData) throw new Error('Name data not loaded.');

  const stateData = statesData.find(s => s.name === state);
  const culture = stateData ? stateData.culture : 'midwestern';
  const pool = namesData[culture] || namesData['midwestern'];

  const firstNames = pool[gender] || pool['male'];
  const surnames = pool.surnames;

  // Try to find an unused combination
  let firstName, lastName, fullName;
  let attempts = 0;
  do {
    firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
    lastName = surnames[Math.floor(Math.random() * surnames.length)];
    fullName = `${firstName} ${lastName}`;
    attempts++;
  } while (usedNames.includes(fullName) && attempts < 50);

  return fullName;
}
