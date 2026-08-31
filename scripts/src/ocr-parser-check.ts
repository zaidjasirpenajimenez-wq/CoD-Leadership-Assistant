import assert from "node:assert/strict";

// Keep this check in the scripts package without widening its TypeScript
// rootDir. The path is assembled so tsc does not pull the API source tree into
// the scripts project; tsx resolves the source module at runtime.
const parserPath = ["..", "..", "artifacts", "api-server", "src", "bot", "ocr.ts"].join("/");
const { parseProfileFromText, parseResourcesFromText } = await import(parserPath);

const labeledProfile = parseProfileFromText(
  "Nombre: Guardian\nServidor: 762\nCharacter ID: 5057 9040",
);
assert.deepEqual(labeledProfile, {
  characterId: "50579040",
  ign: "Guardian",
  gameServer: "762",
  alliance: null,
});

const hashedProfile = parseProfileFromText(
  "Name: Guardian\n#762 #5057-9040\nPower\n1,234,567\nKills\n890",
);
assert.deepEqual(hashedProfile, {
  characterId: "50579040",
  ign: "Guardian",
  gameServer: "762",
  alliance: null,
});

const statOnlyText = parseProfileFromText(
  "Power\n1,234,567\nKills\n890\nGold\n99,999",
);
assert.deepEqual(statOnlyText, {
  characterId: null,
  ign: null,
  gameServer: null,
  alliance: null,
});

assert.deepEqual(parseResourcesFromText(
  "Wood 1,200\nGold 2.500\nStone 800\nMana 10",
), {
  wood: 1200,
  gold: 2500,
  ore: 800,
  mana: 10,
  hasMana: true,
});

console.log("OCR parser checks passed");