// Every balance number lives here as data (tuned one change at a time).
// Lighting/fog colors are derived from the approved STYLE FORMULA:
// desaturated mossy greens, cold grey stone, weak overcast light,
// near-black moonless night, faded safety-orange accents.
// bumped every update so returning players never load stale cached assets
export const ASSET_V = "?v=110";
import { HIGHLANDS } from "./highlands_cfg.js?v=110";   // update 104: the green mountains

const DEG = Math.PI / 180;   // update 30: model yaws are written in degrees

export const CFG = {
  seed: 20260714,

  world: {
    boundaryR: 402,          // the old circle — still the frame the rings hang on
    square: 1762, sq99: 1468, laySquare: 1398,   /* update 100: a fifth larger (1468 -> 1762 m). sq99 is the edge as it was: everything rolled against it is still rolled against it, and the new ring gets dice of its own - nothing that stands moves */   /* update 95: 5% larger again (1398 -> 1468 m). laySquare is the square every seeded placement was rolled in; it stays as it was, so nothing that stands moves - the new ring gets dice of its own */   /* update 93: 5% larger (1331 -> 1398) - the Bone Mentor's tunnel runs along x = 1331 and its east half lay past the old edge: an invisible wall down its middle */   // update 55: a tenth larger — the mine of floor -1 ran past the old edge
    extraApples: 20,           // update 39: twenty more apple trees, in the emptiest forest left            // update 38: +10% — ring9 grows the frontier (916 before)
    oldBoundaryR: 150,       // the original map stays untouched inside this
    fieldR: 52,              // open field radius around the ruin
    hutPos: [-22, -128],     // tree hut, off-axis — you have to find it
    // winding forest path: ruin door -> bends -> hut clearing
    pathPoints: [
      [0, -9], [7, -26], [-8, -44], [14, -64], [2, -84],
      [-14, -98], [-26, -112], [-22, -122],
    ],
    pathWidth: 4.6,
    treeCount: 850,
    treeSpacing: 2.6,
    treeMinR: 56, treeMaxR: 146,
    pathClearance: 5,        // no trees this close to the path line
    grassCount: 4200,
    twigCount: 90,
    appleTrees: [[-13, -40], [9, -70], [-30, -104]],
    applesPerTree: 3,
    // 10 chests scattered across the WHOLE map: one on the path, one on the
    // temple's first floor, one behind the hut, the rest deep in the forest.
    // [x, z, guaranteedKnife, y]
    chests: [
      [7, -28, false, 0],       // where the path enters the forest (update 78: a random chest; the knife and bandage wait in the start storage)
      [5, -5, false, 3.7],      // temple, first floor
      [-26, -139, false, 0],    // behind the hut
      [95, 62, false, 0], [-92, 78, false, 0], [58, -102, false, 0],
      [-108, -52, false, 0], [118, -18, false, 0], [-58, 34, false, 0],
      [30, 120, false, 0],
    ],
  },
  snakeChance: 0.1,            // a chest may hide a snake: ~10% hp bite
  // ---- update 69 (prompt37, update 1): the forest dressed up ----
  forestHills: { amp: 1.0, wave1: 70, wave2: 32, edge: 18, pathClear: 7, pathBlend: 15, grid: 5, templeFlatR: 96, templeBlendR: 160 },   // mild: a metre at most, flat at the temple, on the paths and in every landmark
  forest: {
    trunks: { count: 40, len: [5.5, 9], minR: 110, collideH: 0.7, slowFor: 2, slowMult: 0.4 },   // you jump them; a T-Rex crossing one runs at 40% for two seconds
    pickups: { mushrooms: 120, yellow: 60, white: 60, rosemary: 50, belladonna: 25, minR: 70 },  // spots; all back at morning
    meganeura: { every: 45, chance: 0.34 },   // while you run through the forest: every 45 s a one-in-three chance one bursts from a tree
    bats: { flocks: 2, perFlock: 5, chopChance: 0.55 },
    hits: {   // blows to kill, per weapon in hand
      meganeura: { knife: 4, machete: 3, hammer: 3, axe: 2, fists: 8, silver_dagger: 2, trex_dagger: 2, imp_dagger: 1, et_dagger: 2, et_sword: 1, et_spear: 1, default: 2 },
      bat: { knife: 2, axe: 1, fists: 4, default: 1 },
      beetle: { default: 1 },
    },
  },
  meganeura: { height: 0.7, speed: 3.2, chaseSpeed: 5.5, hp: 100, bite: [10, 15], biteEvery: 1.6, reach: 1.7, poisonChance: 0.25, poisonSacChance: 0.25, touchR: 0.95, orbitR: 4, stay: 90, giveUpR: 45, drops: [["raw_meganeura", 1]] },
  bat: { height: 0.3, speed: 4, chaseSpeed: 6.5, hp: 50, bite: 4, biteEvery: 2, reach: 1.4, giveUpR: 60, drops: [["bat_wing", 1]] },
  beetle: { height: 0.22, speed: 1.3, chaseSpeed: 1.3, hp: 1, bite: 5, biteEvery: 3, reach: 1.1, giveUpR: 25, drops: [["beetle_shell", 1]] },
  poison: { dur: 180, every: 3 },   // one point of health every three seconds for three minutes, never below one
  witchHut: { x: 378, z: -450, yaw: 20, r: 16, size: 5.6, wallH: 2.7, roofH: 2.6, table: [-1.2, -0.3], tableH: 0.95, bed: [1.5, -1.3], cauldron: [1.4, 1.2], witch: [1.0, -0.2, 270], vials: 10,
    wants: ["mushroom", "rosemary", "beetle_shell", "knife", "energy_drink", "egg", "flower"] },   // Monday..Sunday by day number (day 1 = Monday); Sunday: even day white flower, odd day yellow
  // update 73: herblore - aloe on the sand, what the pestle crushes, what the chests add, and the potions' numbers
  herbs: {
    aloe: { count: 5, spacing: 60, w: 1.15, h: 1.05, max: 5, moreChance: 0.5 },   // two leaves sure, then a coin toss up to five; the plant grows back next day
    blades: ["knife", "trex_dagger", "imp_dagger", "silver_dagger", "et_dagger", "et_sword"],
    crush: [["mushroom", "crushed_mushroom", 1], ["beetle_shell", "crushed_shell", 1], ["goat_horn", "crushed_horn", 1]],
    chest: { rosemaryPotion: 0.1, belladonnaPotion: 0.05, rosemaryPotions: ["potion_starvation", "potion_healing", "potion_energy", "potion_antidote"], belladonnaPotions: ["potion_predator", "potion_dread", "potion_thickskin", "potion_silence"],
      rosemary: 0.1, belladonna: 0.05, aloe: 1 / 30, valerian: 1 / 64, vials: 0.25, vialsN: 5 },
  },
  potionFx: { food: 20, heal: 20, energy: 40, staminaEnergy: 20, predator: 180, silence: 180, invis: 180, dread: 120, thickskin: 240, stamina: 120, regen: 240, regenEvery: 2, immune: 300, immortal: 300, immortalSkin: 300, nightvision: 300,
    sightMult: 0.6, noiseMult: 0.6, thickMult: 0.75, dinoSources: ["trex", "alio", "croc", "trike", "spino", "mother", "swspino", "baryonyx", "sarco", "edmonto", "deino", "yuty", "cryo"], notDino: ["pig", "chicken", "goat", "cow", "werewolf", "elisia", "bat", "beetle", "meganeura"],
    printEvery: 0.5, printStep: 0.9, printsPer: 40, printR: 120, printLife: 20, printSize: [0.45, 1.3], maxPrints: 2000 },
  // update 74: the volcano, ember leaf, the silver mine and the evil dagger
  volcano: { capD: 45, lavaR: 40, lavaDrop: 1.6, glowDay: 0.45, glowNight: 1.7, glowLightNight: 60, glowR: 220, plumeN: 14, plumeRise: 30, plumeH: 120, plumeSize0: 9, plumeSize1: 44, haloSize: 150, haloNight: 0.55, haloRange: 250,
    shelfN: 4, lowerN: 1, leaves: [1, 3], bareDmg: 10, emberW: 1.15, emberH: 0.95, glovesPrice: 20, glovesChest: 1 / 16,
    ores: [[6, -4.4], [18, 4.4], [27, -11], [40, 11], [55, -4.4], [68, 4.4], [79, -19], [90, 19], [101, -19], [110, 19], [126, -9], [137, 9]], tPlain: 6, tEternal: 3, breakChance: 0.15, smeltOres: 3, furnaceLight: 7,
    wolfMeats: ["cooked_pork", "cooked_chicken", "cooked_beef", "cooked_goat", "cooked_wolf", "cooked_meganeura"] },
  // update 75: THE HIDDEN FOREST - the blob east of the witch's hut, its lake and bridge, the Monial village, what grows there at night
  hidden: {
    poly: [[470, -420], [500, -500], [560, -560], [640, -600], [730, -625], [820, -610], [900, -580], [960, -520], [970, -430], [940, -330], [880, -260], [790, -235], [700, -250], [620, -290], [560, -300], [500, -340]],
    window: 2, slow: 0.5, extraTrees: 320,
    lake: { x: 590, z: -400, rx: 20, rz: 32.5, wade: 2.5, depth: 2.4 },   // update 76: an oval the lighthouse lake's size (40 x 65 m)
    bridge: { len: 52, w: 2.8, rise: 1.9, yaw: 0 },   // update 76: across the narrow side, landing on both shores
    village: { x: 840, z: -520, plazaR: 17, hutR: 20, hutSize: 5.6, wallH: 2.7, roofH: 2.6, waterY: 1.0, lampposts: 6 },
    field: { dx: 15, w: 9, d: 7 },
    spawn: { starflower: 180, magic_mushroom: 60, void_bloom: [3, 4], moonstone: 10 },   // update 76: three or four void blooms a night, all pickable
    lanternsPerTree: [4, 5], carveEvery: 3, fireflyClusters: 10,
    glow: { starflower: 0x6a80ff, magic_mushroom: 0x4a70ff, void_bloom: 0xb040ff, infial: 0xff3a3a, moonstone: 0x9fb4ff, lantern: 0x7a8cff, lamppost: 0x8fa0ff, hut: 0x9aa8ff, mystic: 0x4a70ff },   // update 76: every glowing thing's light
    // update 77: which part of each plant glows (mask = the texture colours that glow; top = only above this fraction of the height; blackBelow = the rest goes black) and where its light sits
    plantGlow: { starflower: { ei: 0.55, lightAt: 0.65 }, magic_mushroom: { mask: "blue", ei: 1.4, lightAt: 0.7 }, void_bloom: { top: 0.5, blackBelow: true, ei: 0.8, lightAt: 0.75 }, infial: { mask: "red", ei: 1.3, lightAt: 0.7 }, moonstone: { ei: 0.55, lightAt: 0.6 } },   // update 78: the starflower and the moonstone as in update 76
    moon: { dir: [0.45, 0.5, -0.74], size: 95 },
    battle: { hp: 300, fistDmg: 10, meleeDmg: 14, meleeEvery: 2.0, laserEvery: 6, laserDmg: 22, laserSpeed: 15, reach: 3.0, leaveR: 16 },
    tint: { color: [0.6, 0.68, 1.25], emissive: 0x3448ff, emissiveI: 0.34, leafI: 0.95, waterEmissive: 0x4060ff, waterI: 0.4 },
    npcs: { farmer: { model: "hf_farmer", h: 1.78 }, wife: { model: "hf_wife", h: 1.68 }, explorer: { model: "hf_explorer", h: 1.8 }, witch: { model: "hf_witch", h: 2.05 }, warrior: { model: "hf_warrior", h: 2.1 }, historian: { model: "hf_historian", h: 1.7 }, lady: { model: "hf_lady", h: 1.75 } },
  },
  potions: [   // every one: a vial of water + these, crushed with the pestle and mortar (update 2 makes them)
    { id: "potion_starvation", needs: [["rosemary", 1], ["bat_wing", 1]] }, { id: "potion_healing", needs: [["rosemary", 1], ["crushed_mushroom", 2]] },
    { id: "potion_energy", needs: [["rosemary", 1], ["energy_drink", 1]] }, { id: "potion_antidote", needs: [["rosemary", 1], ["crushed_shell", 1]] },
    { id: "potion_predator", needs: [["belladonna", 1], ["yellow_flower", 1]] }, { id: "potion_dread", needs: [["belladonna", 1], ["crushed_horn", 1]] },
    { id: "potion_thickskin", needs: [["belladonna", 1], ["crushed_mushroom", 3]] }, { id: "potion_silence", needs: [["belladonna", 1], ["white_flower", 1]] },
    { id: "potion_stamina", needs: [["aloe_vera", 1], ["energy_drink", 1]] }, { id: "potion_regen", needs: [["aloe_vera", 1], ["crushed_mushroom", 4]] },
    { id: "potion_superantidote", needs: [["aloe_vera", 1], ["crushed_shell", 2]] }, { id: "potion_immortal", needs: [["emberleaf", 1], ["wolf_tooth", 1]] },
    { id: "monial_potion", needs: [["starflower", 3], ["belladonna", 1]], noDrink: true },   // update 75: for the staff, never for drinking
    { id: "potion_nightvision", needs: [["emberleaf", 1], ["werewolf_eye", 1]] }, { id: "potion_invis", needs: [["voidbloom", 1], ["potion_predator", 1], ["potion_silence", 1]] },
  ],

  snakeDmg: 10,

  // ---- the new area (everything beyond the old 150m boundary) ----
  newArea: {
    treeMinR: 153, treeMaxR: 250, treeCount: 780, grassCount: 2600, twigCount: 60,
    // 15 new chests scattered through the expansion [x, z]
    chests: [
      [175, -60], [238, 8], [-190, 90], [-160, -140], [60, 210],
      [-80, 195], [200, -130], [-230, -40], [120, 190], [-120, -190],
      [246, 112], [-210, 130], [30, -230], [160, -190], [-40, 235],
    ],
  },
  // ---- the deep-jungle ring (update 8): +25% map, denser and darker ----
  ring2: {
    treeMinR: 252, treeMaxR: 316, treeCount: 520, grassCount: 1300, twigCount: 40,
    chests: [[280, 30], [-270, -80], [90, 275], [-150, 250], [240, -180], [-290, 60]],
  },
  // a rusted sea container, very deep in the jungle — a safe room with a door
  container: { x: -218, z: 205, yaw: 0.55, w: 6.2, d: 2.55, h: 2.6 },

  // ---- update 10: the frontier ring — pure wild forest for future content ----
  ring3: {
    treeMinR: 318, treeMaxR: 396, treeCount: 640, grassCount: 1500, twigCount: 40,
  },
  // ---- update 23: the expansion band — the square grew 10%, forest follows
  // (the mountain corner grows MOUNTAIN instead, by its own radial profile)
  ring4: {
    treeMinR: 396, treeMaxR: 436, treeCount: 300, grassCount: 600,
  },
  // ---- update 27: +20% more — same recipe, one ring further out ----
  ring5: {
    // update 28: a tenth more wood out here, and fewer grass tufts — the
    // frontier floor reads brown (forest-floor patches), not lawn
    treeMinR: 436, treeMaxR: 524, treeCount: 682, grassCount: 700,
  },
  // ---- update 29: the third expansion band — ring5's density, one ring further out ----
  ring6: {
    treeMinR: 524, treeMaxR: 630, treeCount: 990, grassCount: 1000,
  },
  // ---- update 36: the fourth expansion band — one ring further out again ----
  ring7: {
    treeMinR: 630, treeMaxR: 757, treeCount: 1200, grassCount: 1000,
  },
  // ---- update 37: the fifth expansion band — 30 apple trees and 40 chests are
  // scattered over it at build time (seeded), clear of every landmark ----
  ring8: {
    treeMinR: 757, treeMaxR: 910, treeCount: 1500, grassCount: 1100,
    chestCount: 40, appleCount: 30,
  },
  // ---- update 38: the sixth expansion band (+10%) — forest only ----
  ring9: {
    treeMinR: 910, treeMaxR: 1002, treeCount: 1100, grassCount: 800,
  },
  // ---- update 80: the square grew a fifth (1109 -> 1331 m) - the seventh expansion band, forest to the new edge ----
  ring10: {
    treeMinR: 1002, treeMaxR: 1200, treeCount: 1400, grassCount: 900, chestCount: 12,
  },
  // 15 extra treasure chests scattered across the WHOLE map [x, z]
  extraChests: [
    [350, 40], [-340, 120], [180, -320], [-260, -270], [60, 370],
    [-370, -60], [300, 210], [-150, 350], [250, -250], [-330, 240],
    [130, 320], [370, -120], [-80, -360], [-300, -180], [40, -150],
    // update 33: 20 more, spread over the expansion forest (beyond the original
    // 150 m map, out to the square's edge), clear of every landmark and of each
    // other. Picked once at random and fixed, like every chest above.
    [601, 54], [-34, -264], [256, -328], [433, 113], [338, -59],
    [291, -82], [-73, -331], [491, 46], [-378, 190], [73, 347],
    [256, 538], [423, 345], [-402, 483], [48, 190], [194, 463],
    [497, 197], [-330, -29], [123, 265], [424, 220], [-214, 466],
  ],
  // 15 hidden apple trees far from the beaten paths — one near the camp
  appleTrees2: [
    [-262, 30], [80, 120], [-140, 60], [200, -60], [-60, 180],
    [160, 240], [-220, -120], [290, 90], [-310, -30], [110, -240],
    [-180, 290], [340, -40], [-40, 330], [240, 300], [-350, 160],
    // update 33: 20 more, same rule as the chests above — expansion forest only
    [-612, -140], [8, -524], [-70, -378], [-283, 78], [22, 303],
    [-5, 323], [-106, 523], [-26, 231], [424, -62], [-167, -52],
    [334, -141], [119, 377], [-349, -94], [-139, 375], [-189, 63],
    [243, -67], [546, -9], [-38, -512], [226, -103], [-615, -78],
  ],

  // ---- update 9: the camping (west) and the ruined village (north-east) ----
  camp: {
    x: -252, z: 12, r: 11.5,        // fence ring radius
    gateA: 1.35, gateHalf: 0.3,     // gate arc faces the forest (east side)
    tentDist: 6.6,
    tents: [                        // red sleeps (after the rescue), rest decor
      { a: 3.55, color: 0xd8503a, id: "red" },
      { a: 4.75, color: 0xe0c052, id: "yellow" },
      { a: 2.35, color: 0x4a78c8, id: "blue" },
    ],
  },
  ruins: {
    x: 212, z: -182,
    patrolR: 33,                    // the spinosaurus circles the village here
  },
  spino: {
    height: 6.2, speed: 2.8, chaseSpeed: 10.5,  // 25% faster than a T-Rex
    investigateSpeed: 4.6, investigateTime: 3.5,
    sightR: 26, noiseMult: 2,       // spots you TWICE as easily
    twigNoiseR: 80,
    loseDist: 46, loseTime: 5,
    biteRange: 3.6, biteDmg: 45, biteCd: 1.6,   // damage equal to a T-Rex
    stepInterval: 0.8, roarCd: 7,
    babyScreamR: 6,                 // closer than this, the hatchlings shriek
  },
  spinobaby: { height: 1.15, speed: 0.8, hp: Infinity },
  wine: { hp: 20, hu: 20, drunkTime: 60, speedMult: 0.75, drainMult: 2 },
  escortSightMult: 1.5,             // walking with Timo, hunters notice you easier

  // the lake, doubled and organically shaped: a main body with two lobes.
  // You can wade in 2-3 steps (2.4m) — deeper water turns you back.
  lake: {
    x: 195, z: 42, r: 42, wade: 2.4,
    lobes: [{ x: 232, z: 68, r: 30 }, { x: 185, z: 95, r: 26 }],
    beach: 5,
  },
  croc: {
    count: 1, height: 0.72, speed: 1.4, chaseSpeed: 4.4, hp: 150, dmg: 20,
    atkRange: 1.8, atkCd: 1.4, aggroR: 18, retreatAfter: 45, giveUpDist: 52,
    // silent ambush rules: stepping into the water rolls a 20% strike;
    // wading past 30 seconds makes it certain. No timers, no warnings.
    entryChance: 0.2, guaranteedAfter: 30, nearShore: 14,
    // blows to the kill: fists 10, knife 5, machete 3 — a thrown spear 3
    hitDmg: { fists: 15, knife: 30, silver_dagger: 30, trex_dagger: 40, imp_dagger: 40, machete: 50, axe: 50, spear: 50, arrow: 30, silver_arrow: 38 },
    drops: [["croc_skin", 1], ["raw_fish", 2]],
  },
  lighthouse: { x: 143, z: 78, r: 4.3, top: 26, revs: 6, doorYaw: Math.PI },
  torch: { intensity: 10, dist: 17 },
  coffee: { regenTime: 3 },   // Bill's free daily coffee: energy to 100%
  nest: { x: 170, z: 165, r: 5, eggRespawn: 600 }, // a stolen egg regrows in 10 min
  mother: {
    height: 17.5, speed: 3.4, chaseSpeed: 9.5, sightR: 7.5,
    smellRepath: 4,            // she re-scents your position this often (s)
    biteRange: 7.5, biteDmg: 999, biteCd: 2,
    // open-field rule: if NEITHER of you is near cover, she sees you — period.
    fieldSightR: 95,           // …as long as you are in the same field (m)
    coverR: 6.5,               // a tree/boulder this close counts as cover
    grabTime: 1.7,             // the mouth-grab kill animation length (s)
  },
  fishing: { min: 4, max: 9 },       // seconds per catch
  tempFire: { ttl: 60, light: 11, dist: 9 },
  deathBagTtl: 900,                  // 15 minutes to recover your items
  branchChance: 0.65,                // knife vs tree

  // three-floor roman ruin at the origin (north = -Z, door faces north)
  ruin: {
    halfX: 12, halfZ: 7,
    floor2: 3.7, floor3: 7.4,
    wallT: 0.35,
    atrium: { x0: -3, x1: 3, z0: -2.5, z1: 2.5 },   // open light-well in floor-2 plate
    // safe alcove (sleeping bag + campfire); the WHOLE ground floor is safe now
    alcove: { x0: 6.2, x1: 11.65, z0: 2.2, z1: 6.65 },
    sleepBag: [9.6, 5.4],
    campfire: [7.6, 3.4],
    spawn: [8.6, 4.6],
    storageChest: [10.8, 3.0],       // personal storage, by the sleeping bag
    craftTable: [1.5, -5.3],         // floor 2 — dangerously near the holes
  },

  storageSlots: 24,
  // crafting recipes. `scroll` = the skill that must be LEARNED first (u27);
  // `count` = how many the craft yields (default 1)
  recipes: [
    { id: "fishing_rod", cost: { branch: 2, rope: 1 }, needs: "knife" },
    { id: "sleeping_bag", cost: { deino_feather: 6, thread: 2 } },   /* update 106: sleep in any safe place */
    { id: "ember_flask", cost: { emberleaf: 1, vial_water: 1 } },   /* update 107: warmth to carry into the snow */
    { id: "fur_cloak", cost: { wolf_fur: 4 } },
    { id: "spear", cost: { knife: 1, branch: 2, rope: 1 }, scroll: "spear" },
    { id: "thread", cost: { rope: 1 } },
    { id: "wolf_bag", cost: { thread: 1, wolf_fur: 3 }, needs: "needle" },
    { id: "arrow", count: 10, cost: { knife: 2, branch: 2, feather: 3 }, scroll: "arrows" },
    { id: "silver_arrow", count: 10, cost: { silver_dust: 1, knife: 2, branch: 2, feather: 3 }, scroll: "silver_arrows" },
    { id: "bowl", cost: { branch: 2 }, needs: "knife" },
    { id: "spade", cost: { knife: 1, branch: 1, rope: 1 } },   // update 81: a blade lashed flat to a branch
    { id: "amber_amulet", cost: { amber: 1, rope: 1 } },   // update 82: amber from the Bone Mentor's mine
    { id: "amber_lantern", cost: { amber: 1, silver_bar: 1 } },
    { id: "amber_spear", cost: { bone_spear: 1, amber: 1 } },   // update 29: two branches whittled into a bowl (the knife stays)
    { id: "trex_dagger", cost: { trex_tooth: 1, branch: 1 } },   // update 38: a tooth lashed to a branch
    { id: "imp_dagger", cost: { imp_tooth: 1, branch: 1 } },
    { id: "wooden_staff", cost: { branch: 4 }, needs: "knife" },   // update 75: the Monial staff's three parts
    { id: "monial_emblem", cost: { moonstone: 1 }, needs: "knife" },
    { id: "monial_staff_raw", cost: { wooden_staff: 1, monial_emblem: 1, monial_potion: 1 } },
  ],
  needleBreakChance: 0.2,       // sewing gambles the needle — 20% it snaps
  wolfBagStackMax: 20,          // wearing the bag doubles every inventory slot
  storageStackMax: 100,         // storage chests hold DEEP stacks

  // ---- update 11: the T-Rex hunt ----
  // The spear is the ONLY thing that wounds a T-Rex. Thrown, not swung.
  spear: {
    holdToThrow: 0.45,                    // update 79: hold the button this long and the spear flies; a tap stabs
    throwSpeed: 28, gravity: 9, cooldown: 0.7,   // a flatter arc than a stone — it's MADE to fly
    dmg: 120, headMult: 3, headR: 1.15,   // a skull hit does TRIPLE damage
    bleedDps: 4, bleedTime: 20,           // a stuck spear keeps cutting
    recoverChance: 0.5,                   // spears pulled whole from the carcass
  },
  trexHunt: {
    hp: 800,                              // ~7 body hits, or 3 clean skull throws
    enrageFrac: 0.3, enrageSpeedMult: 1.25,
    respawn: 180,                         // update 38: a slain hunter is back 3 REAL minutes later
    stuckTime: 180,                       // update 79: three minutes on one spot (stuck at a lake) and the hunter is set down somewhere new
    blockedRetarget: 2,                   // update 80: a wanderer that cannot move for two seconds (the volcano's foot, a trunk) picks another way
    drops: [],                            // update 38: Elisia eats what she kills — only a tooth may be left...
    toothChance: 0.1,                     // ...one time in ten
  },
  silverChestChance: 1 / 128,        // the silver dagger — werewolf slayer
  chestMaxSlots: 3,                  // update 98: one chest never gives more than three kinds of item (a stack counts once)
  axeChestChance: 1 / 64,            // the axe — lumberjack's luck

  // ---- update 27: the crossbow, scrolls and the canopy ----
  crossbow: {
    chestChance: 1 / 256,            // the weapon itself — a real find
    arrowsChestChance: 1 / 32, arrowsPer: 10,
    mag: 100,                        // arrows stored INSIDE the crossbow
    dmg: 30, silverMult: 1.25,       // silver bolts bite 25% harder
    speed: 34, gravity: 6, cooldown: 0.9,
    loseChance: 0.1,                 // a landed arrow is lost 1 time in 10
  },
  featherChance: 0.25,               // chickens: feather ALONGSIDE the normal drop
  pestleChestChance: 1 / 32,
  // learning scrolls: each exists ONCE per run — found, used, gone, learned
  scrollChest: {
    scroll_spear: 1 / 64, scroll_pestle: 1 / 64,
    scroll_arrows: 1 / 128, scroll_climb: 1 / 128,
  },
  scrollSilverWolfChance: 1 / 128,   // the silver-arrows scroll: werewolf drop
  // the canopy: climbable with the scroll + two anchors
  treeClimb: {
    topY: 7.5, itemChance: 0.2, fallDmg: 20, wolfGiveup: 10,
    // the user's drop table — weights are exact 128ths (they sum to 128)
    loot: [
      ["apple", 8, 3], ["branch", 8, 6], ["axe", 8, 1], ["wine", 8, 1],
      ["energy_drink", 8, 2], ["super_energy_drink", 8, 1], ["chocolate", 8, 1],
      ["feather", 8, 6], ["tinderbox", 8, 1], ["egg", 8, 1], ["arrow", 8, 4],
      ["torch", 8, 1], ["knife", 8, 1], ["bandage", 8, 3], ["hammer", 8, 1],
      ["silver_dust", 2, 3], ["machete", 2, 1], ["silver_arrow", 2, 4],
      ["silver_dagger", 1, 1], ["death_compass", 1, 1],
    ],
  },

  bill: { height: 1.75, sitForward: 0.17 }, // sit offset keeps him OFF the backrest
  eggTrade: { eggs: 10, gives: "bandage" },
  billChestEggs: 3,                  // T-Rex eggs given to Bill unlock his chest
  hutStorageSlots: 24,

  losHideTime: 1.2,                  // hidden this long behind cover -> T-Rex loses you
  boulderCount: 22,

  time: {
    dayLen: 480, nightLen: 240,   // doubled — real time to explore, real nights to survive
    duskFrac: 0.08, dawnFrac: 0.08,
    winDay: 3,
  },

  player: {
    height: 1.65, radius: 0.35,
    walk: 4.0, sprint: 7.0, sneak: 2.0,
    accel: 30, airControl: 0.35,
    jumpVel: 4.6, gravity: 12.5,
    noiseR: { sneak: 7, walk: 14, sprint: 40 },   // running is LOUD now
    hp: 100, en: 100, hu: 100,
    hungerDrain: 100 / 480,
    hungerRunMult: 1.6,       // running makes you hungry faster
    starveHpDrain: 1.0,
    hungerWarn: 25,
    sprintDrain: 8.5, jumpCost: 5, sprintMin: 5,
    regenIdle: 5, regenMove: 3, regenSneak: 2,
    respawn: { hp: 100, en: 100, hu: 50 },
    fists: { dmg: 15, range: 1.9, arcCos: 0.45, cooldown: 0.6 },
    knife: { dmg: 25, range: 2.3, arcCos: 0.45, cooldown: 0.5 },
    silver_dagger: { dmg: 30, range: 2.2, arcCos: 0.45, cooldown: 0.45 },
    silver_dagger_plain: { dmg: 25, range: 2.3, arcCos: 0.45, cooldown: 0.5 },   // update 74: swings like the knife until the witch blesses it
    spear: { dmg: 35, range: 2.9, arcCos: 0.5, cooldown: 0.6 }, et_spear: { dmg: 50, range: 2.9, arcCos: 0.5, cooldown: 0.55 },   // update 79: a spear STABS on a click; held, it is thrown
    evil_dagger:   { dmg: 30, range: 2.2, arcCos: 0.45, cooldown: 0.45 },   // update 74: as strong as silver; werewolves are its friends
    monial_dagger: { dmg: 45, range: 2.3, arcCos: 0.45, cooldown: 0.45 },   // update 75: the warrior's prize - an Eternial dagger's bite, and silver's on werewolves
    trex_dagger:   { dmg: 35, range: 2.3, arcCos: 0.45, cooldown: 0.45 },   // update 35: Elisia's gift — a blade ground from a T-Rex tooth
    et_dagger:     { dmg: 45, range: 2.3, arcCos: 0.45, cooldown: 0.45 },   // update 39: the Eternial blades — gold and green stone, sharper than iron and silver
    et_sword:      { dmg: 65, range: 2.6, arcCos: 0.40, cooldown: 0.6 },
    imp_dagger:    { dmg: 35, range: 2.3, arcCos: 0.45, cooldown: 0.45 },   // update 38: the same blade from an Imperator tooth (double on Elisia)
    machete: { dmg: 40, range: 2.5, arcCos: 0.45, cooldown: 0.55 },
    axe: { dmg: 50, range: 2.9, arcCos: 0.36, cooldown: 0.6 }, // double the knife, longer AND wider swing
    interactR: 2.6,
    stackMax: 10, slots: 8,
  },

  food: {
    apple:         { hu: 10, special: "appleEnergy" },
    green_apple:   { hu: 10, special: "appleEnergy" },
    cooked_meganeura: { hu: 15 },
    mystic_apple:  { hu: 10, special: "appleEnergy" },   // update 77: the hidden forest's blue apple - a normal apple for now; Veyrin trades it for infial belladonna
    cooked_moonfish: { hu: 20 },   // update 75: the hidden lake's fish, cooked first   // update 69   // update 65: the deep trees' apple - its own item, the same meal for now
    cooked_pork:   { hu: 10 },
    cooked_chicken:{ hu: 10 },
    cooked_eggs:   { hu: 10, en: 5 },
    cooked_wolf:   { hu: 25 },   // update 27: the hunter's reward, buffed
    cooked_fish:   { hu: 10 },
    cooked_trex:   { hu: 25, en: 10 },   // meat of the king — the biggest meal there is
    cooked_goat:   { hu: 20 },           // mountain fare — twice the meal of common meat
    chocolate:     { hu: 15 },           // a survivor's sweet ration (update 27)
    // update 29: Dirk's farm
    cooked_beef:   { hu: 20 },           // update 30: cooked from raw_beef at a furnace or campfire
    cooked_pachy:  { hu: 24, hp: 6 },    // update 81: the dome-head's meat, cooked
    cooked_bary:   { hu: 22 },           // update 99: the Baryonyx, cooked
    cooked_lepidotes: { hu: 12 },        // update 99: the swamp's heavy-scaled fish, cooked
    cooked_char: { hu: 14 },             // update 104: the mountain lake's fish, cooked
    horsetail_shoots: { hu: 4 },         // update 99: young horsetail - barely a meal (the Edmontosaurus think otherwise)
    pinanga:       { hu: 10 },           // update 93: the oversized palm fruit of the deep under the Great Skull
    garlic_bread:  { hu: 40 },           // update 82: the Bone Mentor's giant garlic bread
    blueberries:   { hu: 5 },            // a snack on their own — five of them crown a bowl of yogurt
    bowl_yogurt_blueberries: { hu: 20, hp: 20, special: "appleEnergy", returns: "bowl" }, // the bowl comes back
  },
  bandageHeal: 10,
  energyDrink: 20,        // rare enough to earn a real jolt
  superEnergyDrink: 40,   // the blue can — rarer, twice the kick
  axeBranches: 3,         // an axe strips three branches where a knife takes one
  cookTime: 2.5,
  cookMap: { moonfish: "cooked_moonfish", raw_meganeura: "cooked_meganeura", raw_pork: "cooked_pork", raw_chicken: "cooked_chicken", egg: "cooked_eggs", raw_wolf: "cooked_wolf", raw_fish: "cooked_fish", raw_trex: "cooked_trex", raw_goat: "cooked_goat",
    bowl_milk: "bowl_yogurt",            // update 29: milk sets into yogurt (needs a lemon + the scroll, see cookExtra)
    raw_beef: "cooked_beef",           // update 30: a cow's meat comes raw
    raw_pachy: "cooked_pachy",         // update 81: Pachy meat
    raw_bary: "cooked_bary", raw_lepidotes: "cooked_lepidotes", edmonto_egg: "cooked_eggs", raw_char: "cooked_char" },   // update 99: the swamp
  // the campfire has no pan — meat only, no eggs
  cookedMeat: ["cooked_pork", "cooked_chicken", "cooked_wolf", "cooked_fish", "cooked_trex", "cooked_goat", "cooked_beef", "cooked_pachy", "cooked_bary", "cooked_lepidotes", "cooked_char"],   // update 36: what an altai steals
  campfireCooks: ["raw_pork", "raw_chicken", "raw_wolf", "raw_fish", "raw_trex", "raw_goat", "bowl_milk", "raw_beef", "raw_pachy", "raw_bary", "raw_lepidotes", "raw_char"],
  // update 29: two-ingredient cooks — the raw item plus a SECOND item from the
  // pack, and only once the matching scroll has been studied
  cookExtra: { bowl_milk: { needs: "lemon", scroll: "yogurt" } },

  chestLoot: [
    ["bandage", 22, 1], ["energy_drink", 19, 1], ["apple", 13, 1],
    ["egg", 9, 1], ["cooked_pork", 7, 1], ["raw_pork", 6, 1],
    ["knife", 7, 1], ["wolf_fur", 4, 1],
    ["rope", 9, 1], ["tinderbox", 7, 1], ["branch", 6, 2], ["torch", 6, 1],
    ["super_energy_drink", 4, 1], ["needle", 5, 1], ["climbing_anchor", 4, 1],
    ["hammer", 3, 1], ["chocolate", 9, 1],
  ],
  // Jabb's anvil: metal work only — the smithy makes what the forest can't
  anvilRecipes: [
    { id: "climbing_anchor", cost: { broken_hook: 1 }, needs: "hammer" },
    { id: "climbing_anchor", cost: { knife: 1, rope: 1 } },
    { id: "silver_dagger_plain", cost: { silver_bar: 1 }, needs: "hammer" },   // update 74
  ],

  trex: {
    count: 3, height: 5.4, speed: 2.6, chaseSpeed: 8.4, investigateSpeed: 4.2,
    sightR: 13,               // sees you this close regardless of stance
    twigNoiseR: 55,           // hears a twig crack from this far
    investigateTime: 3.5,     // sniffing around the noise spot
    loseDist: 30, loseTime: 4,
    biteRange: 3.2, biteDmg: 45, biteCd: 1.6,
    windowReach: 3.5, windowDmg: 35, windowCd: 2.2, windowTrigger: 9,
    windowStandoff: 4.0,      // stands off the wall, pushes its NECK through
    neckReachY: 6.4,          // its head reaches holes up to floor two
    elevatedGiveUp: 7,        // paces this long under an unreachable player
    stepInterval: 0.85,
    roarCd: 6,
    // hunters prowl the WHOLE map now — one can find you anywhere
    spawns: [[24, 18], [-28, -6], [2, -70], [150, -40], [-150, -150], [70, 195], [-210, 90]],
    wanderR: [14, 380],
    legR: 260,   /* update 95: a wandering T-Rex picks its next spot within this of where it stands, anywhere in the forest */
    // update 28: the FRONTIER hunters — three more that live on the expanded
    // outer ring and pick their wander targets along it (never the mountain);
    // update 29 moved them out to the ring6 band
    // update 36: the band moved out with the map; the south-west corner is desert now and a T-Rex never enters it
    centreR: 220,   /* update 97: those three stay within this of the temple */
    centreSpawns: [[0, 150], [113, -65], [-110, 0]],   // update 96: three more, round the temple (north, south-east, west)
    outerSpawns: [[935, 79], [-79, -935], [924, -924]],   // update 38: out with the map again
    outerBand: [869, 990],
    // update 38: ten more hunters, born and wandering OUTSIDE the old circle (r > boundaryR)
    // so the middle of the map is no busier than before; 20 T-Rexes in all
    extraCount: 20, extraMinR: 440,          // update 39: twenty outside the circle — thirty in all
    imperatorCount: 2,                       // update 39: two of the thirty, random among all
    roarRate: 1,
  },
  // ---- update 38: TYRANNOSAURUS IMPERATOR — one of the twenty hunters, chosen at random.
  // A T-Rex in every rule (type "trex", creature.imperator = true) with these differences:
  imperator: {
    biteDmgMult: 1.2,      // 20% more damage
    sizeMult: 1.1,         // 10% larger
    noiseMult: 1.25,       // hears you a little easier (the Spinosaurus is 2.0)
    twigNoiseR: 62, sightR: 15,
    roarRate: 0.8,         // a deeper roar
    toothChance: 0.2,      // one in five leaves an Imperator tooth
  },
  // update 35: Elisia — the angel of the forest. Once per full day, while you walk the
  // forest, she is put down 40-70 m away out of your sight. Within 18 m (line of sight)
  // she sees you: 50/50 she kisses you (every bar to 100%, a T-Rex dagger and holy water)
  // and rises away, or the mist turns grey and she becomes her 9-ft dark form.
  elisia: {
    height: 2.13, evilHeight: 2.74,
    speed: 1.6,            // the good form walking to you
    chaseSpeed: 5.4,       // the dark form
    hp: 600,
    seeR: 18,              // she sees you inside this, any side, with line of sight
    mistR: 90,             // update 37: doubled — the mist starts faint twice as far out and thickens toward her
    firstSpot: [-12, 275], // update 37: the first spawn of every new game (the user's X, south of the temple)
    laughEvery: [8, 20],   // update 37: seconds between her laughs while you stand in the mist
    claw: { range: 3.0, dmg: 20, cd: 1.5 },
    fire: { dmg: 25, speed: 14, cd: 3.0, minR: 6, maxR: 40, gravity: 2.0, r: 0.35 },
    daggerDmg: 50,         // a T-Rex dagger hit on her (against anything else the dagger does player.trex_dagger.dmg)
    daggerDmgImp: 100,     // update 38: the Imperator dagger hits her twice as hard
    mistFadeOut: 10,       // update 38: seconds for her mist to fade once she is gone
    // update 38: the fight is a matter of luck, decided when a hunter closes in. She wins one
    // T-Rex fight in two, one Imperator fight in four; never a fourth T-Rex, never a second Imperator.
    fight: { winRex: 0.5, winRex2: 0.35, maxKills: 2, regenTime: 300, eatTime: 5, eatGrow: 2.0, eatGrow2: 1.5 },   // update 80: the first meal doubles her, the second adds half; she can beat a second hunter one time in three, never a third (an Imperator counts the same)
    trexBite: 60,          // a T-Rex bite on her
    clawTrex: 45,          // her claws on a T-Rex
    trexHelpR: 45,         // a T-Rex this close to the dark form turns on her
    placeR: [40, 70],      // how far from you she is put down
    placeMeanWait: 90,     // seconds of forest walking, on average, before she is put down
    drops: [["unholy_water", 1]], tiaraChance: 1 / 64,
  },
  // ---- update 36: THE DESERT (south-west), its river, and everything in it ----
  desert: {
    bounds: { x1: 400, z0: 150 },          // the sand heightfield's box: west edge..x1, z0..south edge (update 38: ×1.1)
    hunters101: { seed: 101822, n: 22, homeR: 120 },   /* update 101: 22 hunters (18 + 20%), each with a home ground; the homes are spread evenly over the whole desert */
    edgePad: 330, padX1: 700, eastDunesZ: 1502, oldSquare: 763,          // update 38: the sand runs 260 m past the edge into the mist (no 'ocean'); the desert's u36 extent for the chest split
    // the river, traced from the user's sketch and scaled to the bigger map: it enters at the
    // west edge (z ~ +355) and leaves at the south edge (x ~ -45); the desert is its south-west bank
    river: { halfW: 11, beach: 5, waterY: -0.32, bedY: -1.3,
      // update 37: the same course scaled ×1.2 with the map
      // update 38: ×1.1 again with the map
      // update 39: the user's red line — the same course ×1.353 (longer, same shape), entering the west
      // edge at z ~276 and leaving the south edge at x ~248; the ends run on past the edge into the mist
      points: [[-1180, 153], [-1128, 190], [-894, 358], [-786, 416], [-643, 464], [-556, 493], [-481, 543], [-410, 587], [-364, 620],
        [-266, 657], [-194, 692], [-122, 763], [-24, 817], [68, 861], [90, 975], [185, 1120], [250, 1240], [290, 1340], [297, 1400], [300, 1500], [300, 1650]] },   /* update 91: on through the gorge to the horizon */   // update 81: the tail bends south along the user's blue line - Skull Valley lies east of it
    bridges: [[-834, 405], [-364, 620], [68, 861], [185, 1120]],   // update 39: moved with the river; update 81: the fourth is the BONE BRIDGE into Skull Valley
    // update 37: arched decks (arch = the rise in the middle) with solid rails railT thick — enter only from the ends
    bridge: { halfWidth: 1.8, overhang: 7, deckY: 0.6, arch: 1.3, railT: 0.5, endY: 0.03 },   // update 38: endY — both ends meet the ground
    tent: { fromBridge: 32, along: 6, zoneR: 5 },        // Idris's tent: on the desert bank of the MIDDLE bridge
    oasis: { x: -352, z: 924, r: 9, palmX: -338, palmZ: 912, shadeR: 5, depth: 1.5 },   // update 40: the farthest sand from river, city and tent (the castle lake is an oasis too)   // update 39: shifted with the tent (+170, -98)   // update 38: 150 m deeper into the corner
    dune: { base: 0.35, fadeIn: 30, a1: 0.9, a2: 0.8, a3: 0.9, a4: 1.4, a5: 1.3 },   // rolling ridges, 2-5 m; a4/a5 are the crests you hide behind
    cactusCount: 60, cactusSpacing: 30, cactusFailChance: 0.2, cactusDmg: 10,   // update 37: same density over the bigger sand
    chestCount: 8, chestCountNew: 10, chestSpacing: 60,   // update 37: six more, all in the desert's new outer part
    thirst: { drainTime: 360, bottleTime: 360, drinkRate: 20 },   // 100 -> 0 in six minutes; a full bottle is six minutes of water
    thirstHungerMult: 2,                    // thirst at zero: hunger drains twice as fast
  },
  // the two Alioramus of the desert (update 36): smaller than a T-Rex, faster, and unkillable.
  // remotus hunts by EAR along the river; altai hunts by EYE deeper in and steals cooked meat.
  remotus: {
    height: 1.8, speed: 2.4, chaseSpeed: 10, biteRange: 2.6, biteDmg: 25, biteCd: 1.4, hp: Infinity,
    hear: { sneak: 5, walk: 10, run: 60, event: 45 },   // a weapon swing or eating carries 45 m
    packR: 40, loseDist: 80, loseTime: 4, riverBand: 80, count: 6, drops: [],
    extra: 3, extraSeed: 9801,   // update 98: half as many again, set where the desert had none (the first six stand where they always stood)
  },
  altai: {
    height: 1.8, speed: 2.4, chaseSpeed: 10, biteRange: 2.6, biteDmg: 25, biteCd: 1.4, hp: Infinity,
    sightR: 40, fovCos: 0.5, turnRate: 0.52, loseTime: 5,   // a 120-degree cone, 30 deg/s of turning
    stealTime: 5, stealFreeDist: 20, satedTime: 25, riverMin: 100, count: 6, drops: [],   // sated: 25 s of not caring about you
    extra: 3, extraSeed: 9802,   // update 98: half as many again, spread over the empty parts of the grown desert
  },
  werewolf: {
    count: 2, height: 1.9, stalkSpeed: 3.2, chaseSpeed: 5.2,
    aggroR: 22, atkRange: 1.7, dmg: 7.5, atkCd: 1.2, hp: 75,  // update 27: bite halved
    silverKnockback: 2.4,   // a silver hit shoves the wolf back — room to re-aim
    drops: [["raw_wolf", 1], ["wolf_fur", 1]],
  },
  pig: {
    count: 24, height: 0.85, speed: 1.2, fleeSpeed: 4.4, fleeR: 8, hp: 40,
    drops: [["raw_pork", 1]],
    // huntable game everywhere — DOUBLED in update 16: food should find you
    spawns: [[-36, -30], [30, -48], [-16, -88], [26, -110],
      [90, 40], [-80, -70], [110, -90], [-110, 60],
      [190, -40], [-180, -100], [80, 190], [-150, 170],
      [60, 90], [-60, 120], [150, 60], [-200, -40],
      [230, -120], [-120, 230], [280, 160], [-280, 100],
      [40, -180], [-40, 250], [170, -220], [300, -60]],
  },
  // ---- update 16: the ROCKY MOUNTAIN (north-west corner) ----
  mountain: {
    cx: -402, cz: -402,      // the peak lives in the very corner of the world
    r: 300,                  // biome radius from the corner
    walkTop: 10,             // slope height you can WALK to (halfway point)
    cliffLo: 210, cliffHi: 170, // the sheer band (distance from corner): anchors only
    plateauH: 24,            // the high shelf with the goats and the cave
    wallD: 100,              // beyond this the peak is world's-end — hard stop
    hut: { x: -240, z: -240 },   // Jabb's hut on the free lower slope
    deadTrees: 184,           // update 74: four times the old quarter's 46, round the whole circle
    // update 22: the cave MOUTH on the high shelf — the dungeon tunnels bore
    // from here diagonally INTO the mountain's heart (see world.buildDungeon)
    cave: { x: -323, z: -323, r: 10 },
    caveWolves: 10,
    // update 28: going DOWN the sheer band without anchors — a controlled
    // fall. Press F at the edge, ride the scree, pay 30% health at the bottom.
    slideDmg: 30, slideSpeed: 13,
  },
  // the TRICERATOPS: an unkillable golden-brown battering ram. It charges
  // STRAIGHT — sidestep and it thunders past, then slowly wheels around.
  trike: {
    count: 20, height: 4.4, speed: 1.4, hp: Infinity, // update 74: four times as many, round the whole volcano   // nearly T-Rex-sized — the research holds up
    sightR: 26, chargeSpeed: 11.5, chargePast: 9,  // keeps going this far past the mark
    turnTime: 4.4,                                  // the slow wheel-around (+2s of breathing room)
    dmg: 42, knockback: 9, hitR: 3.1, hitCd: 1.2,
    stuckTime: 15,                                  // horns buried in dead wood — a full 15s escape window (update 24), then it ALWAYS tears free
  },
  trikeRocks: {
    count: 15, r: 2.25, respawn: 300,   // half again bigger since update 22
    chestChance: 0.2, hookChance: 0.05, pickChance: 0.1,   // update 78: one rock in ten hides a pickaxe
  },
  goat: {
    count: 12, height: 0.95, speed: 1.1, fleeSpeed: 5.2, fleeR: 9, hp: 40,
    respawn: 9,              // a few seconds — the herd never thins for long
    drops: [["raw_goat", 1]],
    hornChance: 0.05,
  },
  // ---- update 29: the farm animals ----
  // cows: placid, fenced, milkable — and they hit back when you start it
  cow: {
    count: 6, height: 1.45, speed: 0.65, chaseSpeed: 3.4, hp: 120,
    dmg: 18, atkRange: 2.2, atkCd: 1.5, calmTime: 5,
    // update 32: a cow has a body. This is the half-width you cannot walk
    // through, and the rate it gives ground when you lean on it.
    radius: 0.8, shoveSpeed: 1.5,
    drops: [["raw_beef", 1]],              // update 30: raw — it has to be cooked first
  },
  // Duco the Malinois: an NPC body, never a target
  dog: { height: 0.62, speed: 1.6, followSpeed: 2.7, followDist: 2.4, leash: 16 },
  climbFallDmg: 0.15,   // update 80: letting go of the anchors in the cliff band drops you to its foot for 15% of your health
  climbAnchorsNeeded: 2,     // hold two, select them, and the cliff opens
  wildChickens: {  // roaming chickens outside the pen, all across the map
    count: 6,
    spawns: [[60, -60], [-70, 40], [130, 100], [-120, -120], [200, 120], [-200, 20]],
  },
  chicken: {
    count: 7, height: 0.42, speed: 0.8, fleeSpeed: 2.4, fleeR: 4, hp: 1,
    layMin: 70, layMax: 190,     // at least a minute between eggs per chicken
  },
  maxLooseEggs: 6,
  eggPickupCap: { max: 5, windowS: 60 },  // silent mechanic — no UI text
  pen: { x0: -3, x1: 3, z0: -8.7, z1: -3.7 },  // relative to hutPos
  hut: { w: 9, d: 7, wallH: 2.6, ridge: 1.5 }, // the bigger hut
  sit: { regen: 14, cap: 100 },                 // dinner-table chair: quick refill all the way (update 24)
  fireflies: { clusters: 9, per: 11, litClusters: 5 },
  respawnTime: 60,

  modelScale: { quetz_l: 3.0, quetz_n: 8.0, quetz_l_fly: 0.72, quetz_n_fly: 1.94,   /* update 100: the Quetzalcoatlus - 3 m and 8 m tall standing; 6.5 m and 16 m across on the wing */
    deino: 2.0, leaelly: 0.9,   /* update 106: the green mountains' animals (1.7 m and 1.1 m long) */
    yuty: 3.4, cryo: 2.4,   /* update 107: the snow's two hunters */
    baryonyx: 3.4, edmonto: 4.2, sarco: 1.25, ptera: 0.95,   // update 99: the swamp's animals (heights: ~10 m, ~11 m, ~10 m long; a 6.5 m wingspan)
    sw_cypress: 13, sw_araucaria: 13, sw_ginkgo: 12, sw_scaletree: 13, sw_treefern: 4.0, sw_cycad: 1.6, sw_horsetail: 1.8,   // update 99: its trees at the forest tree's height (13 m x each spot's own scale)
    hl_woman: 1.7, hl_man: 1.78,   /* update 108: Sanne, her father, the Frozen Ones */
    lab_bed: 0.75, lab_chest: 0.8, lab_fridge: 1.85, lab_desk: 1.3, lab_tank: 2.0, sample_case: 0.42, generator: 1.4,   // update 99: the lab
    et_door: 4.0, et_fence: 1.8, et_collar: 1.0, et_vaultdoor: 6.0, et_censer: 1.4, et_bench: 2.4, et_altar: 13.5,   // update 43: fences a third taller, the giants' bench, the altar   // update 42 (Higgsfield text-to-3D)
    et_bed: 2.0, et_lamppost: 4.6, et_torchbearer: 5.2, et_chainpost: 3.6, et_ceilinglamp: 1.8, et_throne: 4.2, et_gate: 10,   // update 40
    etdagger3d: 0.95, etsword3d: 1.6, etspear3d: 2.6,   // update 40: the generated weapons (upright scans; turned to lie along -x in buildEternialWeapons)
    knightstatue: 3.0, koreano: 2.5, ricanda: 7.0, pinanga: 3.2,   /* update 93 */ trex: 5.4, trexgreen: 5.4, werewolf: 1.9, majunga: 5.4, theri: 7.0, pachy: 2.6, hendrik: 1.75, sv_tent: 4.2, sv_chest: 1.0, sv_skull: 28, sv_skull_lo: 28, sv_spine_lo: 9, sv_ribcage: 24, sv_ribcage_lo: 24, sv_skullmouth: 34, sv_boneportal: 30, sv_spine: 9, sv_skeleton: 12, bonementor: 6.0, prisoner_m1: 5.5, prisoner_m2: 5.4, prisoner_f1: 6.3, prisoner_f2: 5.1, sv_mouthcave: 16, sv_skullcliff: 34, sv_bonearch: 18, sv_amberlantern: 0.5, sv_bonespear: 2.4, sv_garlic: 1.6, /* update 81: Skull Valley */ pig: 0.85, chicken: 0.42, tree: 13, appletree: 6.5, chest: 0.75, statue: 2.7,
    bedroll: 0.45, hutbed: 0.95, kitchen: 1.5, bill: 1.75, storagechest: 0.8, boulder: 1.9,
    door: 2.05, table: 0.9, chair: 1.05, lantern: 0.5, croc: 0.72, dinoegg: 1.15,
    metaldoor: 2.3, beaconlamp: 2.4,
    nest: 2.4, barrel: 1.05, closet: 2.25, woodchest: 0.8, trapdoor: 0.3,
    knife3d: 0.36, machete3d: 0.72, torch3d: 0.8,
    spino: 6.2, tent: 2.0, fountain: 2.6, trexskel: 2.3, humanskel: 0.4,
    altar: 1.3, fridge: 1.75, hans: 1.78, emily: 1.68, timo: 1.75,
    fence: 1.05, campfire: 0.85, coolbox: 0.55, crafttable: 1.05, axe3d: 0.6,
    goat: 0.95, jabb: 1.35, wolfstatue: 2.1, deadtree: 6.5, anvil: 1.0, trike: 4.4,
    dagger3d: 0.48, cavearch: 11, crossbow3d: 0.62,
    // update 29: the farm
    cow: 1.45, dirk: 1.78, sofa: 1.06, sidetable: 0.62, tvset: 1.05, clock: 2.15,   // update 32: the sofa was tiny for the room, +15%
    bathtub: 0.72, toilet: 0.78, singlebed: 0.95, dresser: 1.2,
    dinetable: 0.82, dinechair: 1.0, trunk: 0.72, bush: 1.1, bench: 0.95, bcrate: 0.62,
    haybale: 0.75,
    // update 30: the farm's second pass — heights in metres (the width-critical ones are
    // re-fitted by width in farm.js); Duco grew 50% (0.62 -> 0.93); the toilet shrank to life size
    duco: 0.93, fountain2: 2.6, kingbed2: 1.35,
    k_range: 1.55, k_sink: 1.15, k_counter: 0.9, k_table: 0.78, k_chair: 1.0,
    // update 31: whole door leaves (mounted by width, so this height is only a hint),
    // the monitor-top refrigerator, the loft ladder, the attic's stores, and Dirk again
    leaf_front: 2.12, leaf_back: 2.12, leaf_balc: 2.12,
    fridge2: 1.72, ladder: 2.9, a_crates: 1.05, a_sacks: 0.6,
    // update 32: Dirk rebuilt on a real humanoid skeleton, the armchair beside
    // the sofa, Duco's proper bolster bed, and his blueberry
    armchair: 1.02, dogmat2: 0.24, bplush: 0.26,
    // update 33c: Dirk, built new — a plain farmer on Meshy's own skeleton
    dirk6: 1.78,
    elisia: 2.13, elisia_evil: 2.74,   // update 35: seven feet, and nine
    remotus: 1.8, altai: 1.8, cactus: 4.0, palm: 9.0, nomad: 1.75,   // update 36: the desert (the Alioramus stand 1.8 m, 5.5 m long)
    portal: 5.2,   // update 37: the stone portals
    imperator: 5.94, trexdagger3d: 0.4, impdagger3d: 0.4,   // update 38
    et_male: 3.1, et_female: 2.8, et_guardspear: 3.1, et_guardsword: 3.1, et_king: 3.2, et_statue: 9, et_magician: 3.1,
    et_fountain: 11, et_bigtree: 34, et_boat: 2.4, et_prisoner: 3.5, et_minecart: 1.7, et_emerald: 1.6,   // update 50: floor -1
    et_planter: 1.25, et_miner: 3.1, et_doctor: 3.1, et_hospbed: 1.5,   // update 55
    et_medcab: 2.5, et_goldchest: 1.0, et_counter: 1.2, et_pickrack: 1.7, et_emstatue: 1.5, et_gemcase: 1.45,   // update 57
    et_pickaxe: 0.24,
    et_witch: 1.72, et_hadro: 4.6, et_fishcrate: 1.0, et_woodpile: 1.5, et_herbstall: 3.8, et_barrel: 1.1, et_furnace: 1.35, et_silverore: 1.2, hf_farmer: 1.78, hf_wife: 1.68, hf_explorer: 1.8, hf_witch: 2.05, hf_warrior: 2.1, hf_historian: 1.7, hf_lady: 1.75, hf_fountain: 4.2, hf_fountain2: 4.2, hf_lantern: 0.55, hf_starflower: 0.95, hf_magicmush: 0.85, hf_voidbloom: 0.75, hf_infial: 1.1, hf_moonrock: 1.3, hf_lamppost: 3.2, hf_interior: 1.5, hf_pedestal: 1.7, hf_rottenbasket: 0.3, hf_rottencrate: 0.62, hf_minelantern: 0.62, hf_emberleaf: 0.8, hf_evildagger: 0.5, hf_holydagger: 0.5, hf_spear: 1.7, duco2: 0.93, hf_staff: 1.75, hf_dagger: 0.5, et_rock1: 1.3, et_rock2: 1.3, et_rock3: 0.35, et_vein1: 1.0, et_vein2: 0.4, et_vein3: 1.2,   // update 59: the mine's stones and its three vein shapes   // update 58: the hospital's cabinet, the house's chest, the mine shop   // update 39: the Eternials (3.10 m men, 2.80 m women) and the legend's statue
    k_potrack: 1.1, k_hutch: 2.0, k_basket: 0.3, k_shelf: 0.6, k_herbs: 0.7,
    b_basin: 0.88, b_towel: 0.45, b_cabinet: 0.75, b_mirror: 0.9, hall_lamp: 0.8 },
  modelYaw: { lab_fridge: -Math.PI / 2, lab_desk: -Math.PI / 2, lab_chest: -Math.PI / 2, sample_case: -Math.PI / 2,   // update 99: their fronts were on +x - now on +z like every model
    et_door: Math.PI / 2, et_fence: Math.PI / 2, et_vaultdoor: Math.PI / 2,   // update 42: these scans are thin along x — turned so the face looks along z
    et_bed: Math.PI,   // update 40: the bed scan has its headboard at -z; the city puts the head at +z
    trex: 0, werewolf: 0, pig: 0, chicken: 0, tree: 0, appletree: 0, chest: 0, statue: 0,
    bedroll: 0, hutbed: 0, kitchen: 0, bill: 0, storagechest: 0, boulder: 0,
    door: 0, table: 0, chair: 0, lantern: 0, croc: 0, dinoegg: 0,
    spino: Math.PI,    // the image_to_3d rebuild came out tail-first
    majunga: Math.PI,   /* update 93: back to the v90 value, so the walk rig grabs the same parts of the body it always did (at 0 the leg bones took the belly, which swelled and shrank with every step). The animal is turned to face its heading at run time instead (entities.js, majunga + PI) */ theri: Math.PI, pachy: Math.PI, hendrik: 0, sv_tent: 0, sv_chest: 0, sv_skull: 0, sv_skull_lo: 0, sv_spine_lo: 0, sv_ribcage: 0, sv_spine: 0, sv_skeleton: 0,   // update 81
    hl_woman: 0, hl_man: 0, knightstatue: 0, koreano: 0, ricanda: 0, pinanga: 0,   /* update 93 */ bonementor: 0, prisoner_m1: 0, prisoner_m2: 0, prisoner_f1: 0, prisoner_f2: 0, sv_mouthcave: 0, sv_skullcliff: 0, sv_ribcage_lo: 0, sv_skullmouth: 0, sv_boneportal: 0, sv_bonearch: 0, sv_amberlantern: 0, sv_bonespear: 0, sv_garlic: 0,   // update 82
    goat: Math.PI,     // same flip, same cure
    trike: Math.PI,    // image_to_3d flips them all
    cow: 0, dog: 0, dirk: 0,    // update 29 (sam_3_3d lifts keep the photo's facing)
    // update 30: Tripo lifts face +x in their own frame and carry the photo's camera azimuth as a
    // node rotation; each yaw here undoes that azimuth and turns +x into the game's +z front.
    // Duco was lifted from a side photo, so his yaw comes from the measured head direction.
    // update 34: mesh straightened by tools/glb_straighten_head.py -- the raw file now faces exactly -z,
    // so only the node matrix's -9.08 deg azimuth is left to undo on the way to +z: 180 + 9.08
    duco: -170.9 * DEG, duco2: 0, fountain2: -90 * DEG,   // update 79: the new Duco already walks along +z   // update 37: the update-30 Duco again (body along -z in the file, node yaw -9.1) — turned onto +z
    // update 31 (same rule: the lift's own azimuth, undone, then +x turned into +z)
    leaf_front: -96.1 * DEG, leaf_back: -89 * DEG, leaf_balc: -92.4 * DEG,
    fridge2: -112.6 * DEG, ladder: -80.2 * DEG, a_crates: -121.1 * DEG, a_sacks: -94.6 * DEG,
    kingbed2: -131.6 * DEG, k_range: -125.6 * DEG, k_icebox: -112.2 * DEG, k_sink: -122.1 * DEG,
    k_counter: -118.4 * DEG, k_table: -123.8 * DEG, k_chair: -58.2 * DEG, k_potrack: -86.4 * DEG,
    k_hutch: -100.6 * DEG, k_basket: -104.4 * DEG, k_shelf: -89.3 * DEG, k_herbs: -89.4 * DEG,
    b_basin: -57.5 * DEG, b_towel: -90 * DEG, b_cabinet: -90.7 * DEG, b_mirror: -79.2 * DEG, hall_lamp: -90 * DEG,
    // update 32: Tripo is gone from the catalogue, so these four come from Meshy
    // instead. Meshy hands back an IDENTITY node matrix and builds the subject
    // already facing +z — the game's own front — so unlike every Tripo asset
    // above there is no photo azimuth to undo. Confirmed model by model in the
    // QA viewer's "+z toward you" pane before it was written down.
    armchair: 0, dogmat2: 0, bplush: 0,
    // update 33c: dirk6 is Meshy-built from a photo, so like the other Meshy
    // assets his shoulders run along x and he already faces +z
    dirk6: 0,
    elisia: 0, elisia_evil: 0,   // update 35: Meshy-built, already facing +z
    // update 36: Duco built new from his two photos (front + side), and the desert's models
    leaelly: -Math.PI / 2,   /* update 106: its scan faces +x */
    yuty: Math.PI, cryo: -Math.PI / 2,   /* update 107: their scans face -z and +x */
    remotus: 0, altai: 0, cactus: 0, palm: 0, nomad: 0, portal: 0,   // the portal's medallion face is the model's +z
    imperator: 0, trexdagger3d: 0, impdagger3d: 0,
    et_male: 0, et_female: 0, et_guardspear: 0, et_guardsword: 0, et_king: 0, et_statue: 0, et_magician: 0, et_fountain: 0, et_bigtree: 0, et_boat: 0, et_prisoner: 0, et_minecart: 0, et_emerald: 0, et_planter: 0, et_miner: 0, et_doctor: 0, et_hospbed: 0, et_medcab: 0, et_goldchest: 0, et_counter: 0, et_pickrack: 0, et_emstatue: 0, et_gemcase: 0, et_pickaxe: 0, et_rock1: 0, et_rock2: 0, et_rock3: 0, et_vein1: 0, et_vein2: 0, et_vein3: 0 },   // update 39/49/50/55
  // animation clip speed: clip cycles per meter moved (tuned per creature)
  animGait: { trex: 0.22, werewolf: 0.55, chicken: 1.6, croc: 0.9, cow: 0.5, dog: 0.9, elisia: 0.9 },

  // held-item viewmodels (generated GLBs): scale + mount transform per item
  held: {
    knife3d:   { s: 0.40, pos: [0.30, -0.30, -0.62], rot: [0.12, -0.3, 0] },
    hf_dagger: { s: 0.48, pos: [0.30, -0.30, -0.62], rot: [0.12, -0.3, 0] },   // update 75
    hf_evildagger: { s: 0.48, pos: [0.30, -0.30, -0.62], rot: [0.12, -0.3, 0] }, hf_holydagger: { s: 0.48, pos: [0.30, -0.30, -0.62], rot: [0.12, -0.3, 0] },   // update 79: the evil dagger as its icon
    hf_spear:  { s: 1.7, pos: [0.30, -0.26, -0.72], rot: [0.35, -1.75, 0.25] },   // update 79: the bound spear, wood and iron
    sv_bonespear: { s: 1.8, pos: [0.30, -0.26, -0.72], rot: [0.35, -1.75, 0.25] }, sv_amberlantern: { s: 0.34, pos: [-0.32, -0.30, -0.6], rot: [0.05, 0.3, 0] },   // update 82
    hf_staff:  { s: 1.5, pos: [0.36, -0.62, -0.72], rot: [0.08, -0.2, 0.12] },
    machete3d: { s: 0.85, pos: [0.32, -0.32, -0.72], rot: [0.12, -0.3, 0] },
    torch3d:   { s: 0.68, pos: [-0.3, -0.30, -0.55], rot: [0.28, 0, 0] },
    axe3d:     { s: 0.70, pos: [0.32, -0.32, -0.70], rot: [0.12, -0.3, 0] },
    dagger3d:  { s: 0.48, pos: [0.30, -0.30, -0.62], rot: [-1.25, -0.3, 0.15] },
    trexdagger3d: { s: 0.46, pos: [0.28, -0.28, -0.60], rot: [0.35, -1.75, 0.25] },   // update 38: the real tooth daggers (their long axis is x, tip at -x)
    impdagger3d:  { s: 0.46, pos: [0.28, -0.28, -0.60], rot: [0.35, -1.75, 0.25] },
    crossbow3d:{ s: 0.62, pos: [0.28, -0.30, -0.66], rot: [0.05, -1.62, 0.02] },
    // update 39: the Eternial weapons (built in code: long axis x, tip at -x)
    etdagger3d: { s: 0.5, pos: [0.28, -0.28, -0.60], rot: [0.35, -1.75, 0.25] },
    etsword3d:  { s: 1.05, pos: [0.30, -0.30, -0.66], rot: [0.35, -1.75, 0.25] },
    etspear3d:  { s: 1.7, pos: [0.30, -0.26, -0.72], rot: [0.35, -1.75, 0.25] },
  },

  // ---- update 39: ETERNIUS CITY — the Eternials' golden city in the desert's south-west corner (see eternius.js) ----
  eternius: {
    cx: -1400, cz: 1400,                                 // the mountain's heart (update 101: the whole city stands 728 m deeper in the desert - it stood at -885, 885)
    cx0: -885, cz0: 885,                                 /* where it stood: the desert's seeded scatter still tests THAT spot, so no cactus, chest or aloe anywhere moves */
    ux: 0.70710678, uz: -0.70710678, vx: -0.70710678, vz: -0.70710678, grpYaw: 2.35619449,   // a: toward the north-east, b: toward the north-west
    mountainR: 205, cliffW: 4, cliffH: 34, peakR: 40, peakH: 150,   // update 40: cliffW 4 — still far too steep to climb (8.5 m per metre)
    wallR: 118, terraceR: 92, cavernH: 46, wallTop: 22, shaftR: 14,
    // update 40: the mountain is a craggy ridge cluster now (see eternius_build.js), the shaft mouth is ragged
    peaks: [[0, 0, 150], [-48, 30, 118], [38, -52, 108], [62, 40, 92], [-70, -44, 96], [12, 78, 84]],   // [a, b, height]
    /* update 103: the mountain stair on the back of the mountain and the ledge the turquoise portal stands on (eternius_stairplan.js lays it out, eternius_stair.js draws it):
       along the cliff's foot from bearing th0 to th1 (off m outside the edge), then the inland points [radius, bearing], to the ledge */
    summit: { th0: 138, th1: 165, off: 1.7, inland: [[199, 167.2], [190, 169], [176, 170.5], [162, 169.5], [148, 167.5], [134.5, 168]], hw: 2.6, hwVar: 0.35, inExt: 3.5,
      slope: 0.55, rise: 0.3, lift: 0.2, ds: 0.5, ledge: { r: 128, th: 168, R: 8.5 }, ledgeSink: 1.2, kerbDrop: -100, batter: 0.3, ledgeBatter: 0.95 },   // kerbDrop: a rough kerb of stones wherever the ground beside the stair lies this much lower (-100: everywhere - the stair and its ledge are the only way on the mountain's skin)
    entryA: 68, entryRampA: 56, entryTh: 60,
    // update 40: real staircases — 0.3 m risers, the floor is quantized to the treads
    stairRise: 0.3,
    stairs: { up: { r0: 64, r1: 92, hw: 6 }, down: { r0: 68, r1: 92, hw: 6 } },   // update 42: the top tread meets the terrace edge (the floor used to run on over the last four treads)
    // the upper terrace runs on past the throne door to -150 deg; a grand stair drops to the lower gallery by -125 deg
    split: { stairTh0: -150, stairTh1: -125, landing: 3 },
    // update 50: FLOOR -1, 200 m down (see eternius_lower.js): its levels, the river band on the west (theta +90 is the
    // map's left), the gallery on the east, the rooms carved into the walls, the trees, the spiral the boat takes down
    lower: {
      y: { park: -204, walk: -192, low: -214, riverBed: -195.5, water: -192.5 },   // update 53: the river lies half a metre under its walkway
      west: { th0: 28, th1: 139 }, east: { th0: -168, th1: -33 },
      riverR0: 100, riverR1: 108, bridgeTh: 83, jettyTh: 36, shaftR: 22.5, shaftR2: 80, glassR0: 14.5, glassR1: 22.5,   // update 58: the shaft is a funnel - shaftR at the glass, shaftR2 where it opens into the park's ceiling
      jail: { th0: -76, th1: -58, cells: 5 }, mineTh: -152, mine: { len: 70, hw: 4.5, h: 8, deep: 60, bend: 34 }, storeTh: -138, stairETh: -116,   // update 55: the cells side by side, the east stair where the map has it
      culvertN: 70, culvertS: 85,   // update 60: as long as the rock allows - the north one stops short of the house for sale (-18 deg), the south one short of the east gallery (-168 deg)   // update 59: long enough to curve out of sight - the north one climbs, the south one falls (grade 1:30)   // update 55: the river's two tunnels (the boat's spiral joins the north one)
      hospitalTh: 122, houseTh: -18, fountainR: 12, planterR: 45,
      planters: [[-52, -8], [72, 112], [-166, -122]],
      beds: [[27, 79, 43, 76], [-108, -48, 43, 76], [131, 191, 43, 76]],   // update 55: every tree stands wholly on its soil
      trees: [[33, 56], [43, 66], [52, 54], [61, 67], [71, 57], [38, 50], [57, 50], [66, 50], [48, 62],
              [-55, 56], [-64, 66], [-73, 54], [-82, 67], [-91, 57], [-100, 64], [-60, 50], [-78, 50], [-95, 50],
              [138, 56], [148, 66], [157, 54], [166, 67], [175, 58], [184, 52], [143, 50], [161, 50]],   // update 53: none within 22 m of the walkway's edge - no crown over the paths
      helix: { ca: 142, cb: 60, r: 30, turns: 4.75, yTop: -30, yBot: -190.5 },
      ride: { speed: 8, sail: 2.2, fade: 0.8, arrive: 1.4 },
      pick: { pos: [0, 0, 0], rot: [0, 0, 0] },   // update 58: the pickaxe's seat in the animated miner's hand (tuned by eye)   // update 53: two seconds of sailing, a fade, and you are there
    },
    riverTh: { th0: -133, th1: -60.6 },   // update 44: the river runs right up to the radial wall, the culvert's face is flush with it                    // update 43: the river now runs OUT of the grand stair (an open channel through its lowest steps, then a lit arch) to one culvert
    culvert: { depth: 90, w: 8, h: 6.2, wallUp: 5.2, lit: 18 },   // update 46: 90 m round the bend — nothing to see at the end   // update 45: 60 m, curving with the river — no end in sight   // update 44: 30 m of sandstone tunnel, lamps for the first 18 m, then the dark   // update 43: the arch springs from the water, the wall stands 5 m above the gallery; lights inside
    // enterable homes carved into the cavern wall (theta in degrees; level = the terrace they open onto)
    rooms: [{ th: 100, level: "terrace", kind: "female" }, { th: 162, level: "terrace", kind: "male" },
            { th: -108, level: "lower", kind: "male" }, { th: 38, level: "court", kind: "female" }],
    room: { depth: 9, hw: 4.5, h: 5, doorHw: 1.4 },
    facadeStep: 9, facadeH: 8,                            // house fronts every 9 m along the cavern wall
    riverR0: 104, riverR1: 112, riverBridgeHw: 3, riverBridgeArch: 2.8, riverBridgeExt: 3, riverBridgeExtOut: 0.6, riverBridgeTh: -84,   // update 43: shorter, and off the vault's axis
    riverChanDeg: 7.8,   // update 44: the open channel runs up the stair until the steps clear the tunnel's vault, the arch sits there                                   // update 43: the open channel through the grand stair's lowest steps spans this many degrees before the arch
    levels: { court: 2, plaza: -4, dais: -2.2, terrace: 8, lower: -14, riverBed: -19, water: -15.2 },   // update 40: the water within reach of the bank
    tunnel: { a0: 118, a1: 206, hw: 5, h: 9 },
    castle: { a0: 205, a1: 250, hw: 60, wallH: 14 },
    gate: { hw: 5, h: 10, openR: 16 },                   // update 40: the mountain gate's golden doors swing open within openR
    lake: { a: 280, rFar: 50, rNear: 34, rSide: 84, aFront: 246, depth: 3 },   // update 41: one organic lake hugging the castle front (see lakeR in eternius_frame.js) — still no way round the bridge
    bridge: { a0: 250, a1: 344, hw: 3, arch: 1.2 },      // update 40: the deck starts ON the castle sill
    flatA: 280, flatR: 140,                              // the dunes go flat this far around the castle
    statue: { a: 226, b: 0 },
    chainRex: { a: 227, b: -34, reach: 25.5, roam: 8, collarTilt: 0, collarPitch: 40 },   // update 44: the cuff's axis runs up the neck, 40 degrees off the facing   // update 43: the collar leans back along the neck
    altar: { r: 10 },
    throne: { a0: -152, a1: -116, hw: 20, doorHw: 4 },
    vault: { b0: 118, b1: 142, hw: 18, doorHw: 2.2 },
    inn: { r: 104, th: 135 }, keeper: { r: 100, th: -112 },   // update 40: the keeper moved off the grand stair
    advisor: { a: -134, b: 8.5 },   // update 43: beside the dais, not in it
    innPrice: 5, fishTime: 4, vaultTasks: 3,
    // update 63: stealing and the cells, the mine store, mining, the house for sale, the hadrosaurus line
    theft: { seen0: 0.3, seenStep: 0.1, seenMax: 0.9, forget: 240, chaseR: 60, bailSteal: 25, bailGuard: 50, jailHp: 10, nightIn: 180, hpAfter: 70 },   // update 64: seventy percent of your blood back in the cell, however you got there
    mineStall: { id: "mine", name: "Bakenre, mine store", sells: ["emerald", "pickaxe", "et_pickaxe"], limits: { emerald: 2 }, buys: {}, blurb: "mineBlurb" },
    mining: { tPlain: 6, tEternal: 2, perVein: 3, regrow: 300, plainUses: 15, plainHurt: 0.2, hurtHp: 10 },   // update 66: a plain pick has a 20% chance a stone bites back for 10% of your health instead of an emerald
    house: { price: 3500 },   // update 66: dearer
    // update 64: the castle stop stands in the courtyard by the palms, on the right
    dino: { ride: 2, ticket: 10, walk: 2.2, walkFor: 2.8, fade: 0.8, arrive: 0.6, saddle: 2.55, stops: [{ id: "castle", a: 214, b: 36, face: 0 }, { id: "throne", r: 105, th: 170, y: 8, face: 80 }, { id: "market", r: 44, th: 120, y: -4, face: 30, tickets: true }, { id: "park", r: 38, th: -130, y: -204, face: -40 }] },
    stride: { price: 35, drain: 0.5, r: 48, th: 150 },   // update 49: the sorcerer's Long Stride — run energy drains at `drain` inside the mountain, hallway and castle; he stands at (r, theta) on the plaza
    guard: { hp: 450, dmg: 14, warnDmg: 10, speed: 3.4, hitEvery: 1.3, reach: 2.6, chaseR: 45, coins: [8, 15], respawn: 20, atkDur: 0.8, beastHits: 3 },   // update 44: ten Eternal-dagger blows, back on duty after 20 s, three strikes fell a desert hunter   // update 42: strike a guard once and he warns you, twice and it is a fight
    stalls: [
      { id: "food", name: "Neferu's kitchen", kind: "female", r: 44, th: -50, limit: 5,   // update 42: five of each a day color: 0x2f7a3a, wares: 0xb0402a, blurb: "foodBlurb", lines: "foodLines",
        sells: ["apple", "egg", "blueberries", "cooked_pork", "cooked_chicken", "chocolate", "energy_drink", "fill_water"],   // update 63: the fish and the rod moved to the fishing stall
        buys: { magic_mushroom: 3, apple: 1, green_apple: 1, egg: 1, blueberries: 1, lemon: 1, raw_pork: 1, raw_chicken: 1, raw_fish: 1, raw_beef: 1, raw_goat: 1, raw_wolf: 1, cooked_pork: 2, cooked_chicken: 2, cooked_fish: 2, cooked_eggs: 2, cooked_beef: 3, cooked_goat: 3, cooked_wolf: 3, cooked_trex: 5, chocolate: 2, bowl_yogurt: 3, bowl_yogurt_blueberries: 5 } },
      { id: "tools", name: "Khamet's tools", kind: "male", r: 44, th: -18, color: 0x8a5a2a, wares: 0x555a60, blurb: "toolsBlurb", lines: "toolsLines",
        sells: ["hammer", "rope", "torch", "tinderbox", "bandage", "needle", "thread", "arrow", "leather_gloves"],   // update 63: the knife, the axe and the bowl moved to the resource stall   // update 40: no climbing anchor
        buys: { knife: 3, hammer: 4, axe: 10, rope: 1, torch: 1, tinderbox: 2, bandage: 1, needle: 1, thread: 1, arrow: 1, pestle: 4, spear: 6, bowl: 1, crossbow: 40 } },
      { id: "rare", name: "Sethra's rarities", kind: "female", r: 44, th: 18, color: 0x3a2a6a, wares: 0xc9a227, blurb: "rareBlurb", lines: "rareLines", rare: true, sells: [],
        buys: { emerald: 30, golden_apple: 100, silver_dagger: 100, silver_dagger_plain: 40, holy_water: 250, unholy_water: 250, trex_dagger: 25, imp_dagger: 500, fossil: 750, fossil_dickinsonia: 750, fossil_trilobite: 750, fossil_anomalocaris: 750, fossil_eurypterid: 750, fossil_dunkleosteus: 750, fossil_ammonite: 750, fossil_eoraptor: 750, fossil_archaeopteryx: 750, fossil_velociraptor: 750, fossil_megalodon: 750, pachy_skull: 400, majunga_tooth: 20, amber: 120, gold_statuette: 2500, trex_tooth: 15, imp_tooth: 60, unholy_tiara: 300, silver_bar: 40, croc_skin: 20, wolf_fur: 8, goat_horn: 6, wolf_tooth: 6 } },
      { id: "smith", name: "Ankhu the smith", kind: "male", r: 44, th: 52, color: 0x6a2a1a, wares: 0xd9ad2e, blurb: "smithBlurb", lines: "smithLines",
        sells: ["et_dagger", "et_sword", "et_spear"], buys: { et_dagger: 75, et_sword: 250, et_spear: 175 } },   // update 40: dearer
      // update 63: the fishing stall (five fish of each kind a day; bait and the rod always) and the resource stall (wood, the axe, the bowl, the knife)
      { id: "fish", name: "Ipuy's catch", kind: "male", r: 44, th: -84, limit: 5, noLimit: ["bait", "fishing_rod"], color: 0x2a5a7a, wares: 0x7a97a0, blurb: "fishBlurb", lines: "fishLines",
        sells: ["raw_fish", "cooked_fish", "bait", "fishing_rod"], buys: { raw_fish: 1, cooked_fish: 2, moonfish: 4, cooked_moonfish: 8 } },
      { id: "wood", name: "Hori's timber", kind: "male", r: 44, th: 86, color: 0x5a3a1a, wares: 0x8a6a3a, blurb: "woodBlurb", lines: "woodLines",
        sells: ["branch", "axe", "bowl", "knife"], buys: { branch: 1, axe: 10, bowl: 1, knife: 3 } },
      // update 73: the herb stall at -118 deg (118 is the hadrosaur's market stop) - a Higgsfield stall with a water barrel; vials without end, one pestle a day, three herbs with a daily count; vials sell five at a time
      { id: "herb", name: "Meresankh's herbs", kind: "female", r: 44, th: -118, model: "et_herbstall", modelYaw: 0, barrel: "et_barrel", limits: { pestle: 1, rosemary: 10, belladonna: 5, aloe_vera: 10 }, color: 0x3a6a3a, wares: 0x6a8a4a, blurb: "herbBlurb", lines: "herbLines",
        sells: ["vial", "pestle", "rosemary", "belladonna", "aloe_vera"], lots: { vial: 5, vial_water: 5 },
        buys: { pestle: 8, vial: 4, vial_water: 4, rosemary: 4, belladonna: 8, aloe_vera: 20, valerian: 30, emberleaf: 45, voidbloom: 60 } },
    ],
    prices: { raw_fish: 2, bait: 3, branch: 2, emerald: 60, pickaxe: 30, et_pickaxe: 500, apple: 1, egg: 1, blueberries: 2, cooked_pork: 3, cooked_chicken: 3, cooked_fish: 3, chocolate: 4, energy_drink: 3, fishing_rod: 12, fill_water: 2,
      knife: 8, hammer: 10, axe: 25, rope: 4, torch: 3, tinderbox: 5, bandage: 4, needle: 3, thread: 2, arrow: 6, bowl: 3,
      et_dagger: 150, et_sword: 500, et_spear: 350,
      vial: 1, pestle: 25, rosemary: 5, belladonna: 10, aloe_vera: 25, leather_gloves: 20 },   // update 73: the herb stall   // update 40: the weapons take work to earn
    bundles: { arrow: 5, bait: 5 },
    tasks: [
      { need: [["apple", 5]], reward: 15 }, { need: [["cookedMeat", 3]], reward: 18 }, { need: [["branch", 8]], reward: 10 },
      { need: [["egg", 4]], reward: 10 }, { need: [["blueberries", 6]], reward: 12 }, { need: [["wolf_fur", 1]], reward: 30 },
      { need: [["trex_tooth", 1]], reward: 60 }, { need: [["rope", 2], ["torch", 1]], reward: 14 },
    ],
    coinsPerChest: [3, 5], fossilChance: 1 / 256, statuetteChance: 1 / 512,
  },
  etSpear: { dmgMult: 1.5 },   // update 39: the Eternial spear flies like yours and cuts half as deep again

  // named places: labeled on the map only after you have STOOD there
  // ---- update 37: THE PORTALS — see portals.js for the rules ----
  highlands: HIGHLANDS,   // update 104: the green mountains in the north-west corner (highlands_cfg.js)

  portals: {
    spots: { red: [12, -834], green: [1, 795], yellow: [820, -20], blue: [-781, -5], chartreuse: [1465, 1496], orange: [1372, -1456] },   // update 103: the user's stars - the four a little further out (green and blue changed sides), two new ones; the turquoise one stands on the Eternius summit (eternius_stair.js)
    spots0: { red: [15, -640], green: [-625, -5], yellow: [626, -10], blue: [5, 680] },   // where the four stood until update 103: the forest's and the desert's dice still ask about THESE, so no tree, cactus or chest stands anywhere else
    need: { chartreuse: ["green", "yellow"], turquoise: ["blue", "green"], orange: ["red", "yellow"], purple: ["blue", "red"] },   // update 103: these three wake only after two of the first four
    fossils: 5, rares: 3, crystals: 5,   /* update 104: purple - Ectrecial crystals mined */                      // chartreuse: different fossils found; turquoise: different rare things sold to Sethra
    colors: { red: 0xff3b2a, green: 0x6cff3a, yellow: 0xffd23a, blue: 0x3a8cff, white: 0xf4f6ff, chartreuse: 0xc8f000, turquoise: 0x1fe0c8, orange: 0xff8a1e, purple: 0xa646ff },
    clearR: 9,                                   // no trees this close to one
    apples: 30, appleDecay: 5, hungerDays: 5, chests: 5, beds: 5,
    useR: 4,                                     // stand this close to investigate / use one
    whiteScale: 0.78,                            // the cellar is low
    // the model's frame after normalizeModel (5.2 m tall, feet at 0, medallion face toward +z)
    geo: { ringY: 2.86, ringR: 1.26, medY: 4.7, medR: 0.37, medZF: -0.25, medZB: -1.29, bowlX: 2.48, bowlY: 2.18, bowlZ: 0.27, swirlZ: -0.77 },   // update 38: measured — the ring's top sits BEHIND the pillars (z -1.29..-0.25), the bowls' rims at y 2.18
    // the temple's cellar: the room under the ground floor, the stairs in the north-west corner
    // (top at x1, y 0 — dropping westward to x0, y), the white portal facing the stairs
    basement: { x0: -11.5, x1: 11.5, z0: -6.6, z1: 6.6, y: -4.4, stairs: { x0: -11.3, x1: -4.4, z0: -6.4, z1: -4.5 },
      portal: [3.0, 0.5], portalYaw: -Math.PI / 2 },
    // fixed landing spots for places whose marker is not a place to stand (the rest are searched)
    arrivals: { temple: [0, -12], hut: [-22, -116], witch: [379.7, -445.3] },   // update 70: you arrive before the witch's door
  },

  // ---- update 81 (prompt 40): SKULL VALLEY ----
  // The south-east corner beyond the river's last bend. poly = the valley floor (the user's red line is its north-west
  // edge, edgeN segments of it carry the cliff ridge; the rest follows the river). World z grows south.
  skull: {
    poly: [[82, 868], [215, 1012], [420, 800], [800, 592], [1100, 382], [1345, 200], [1345, 1345], [302, 1345], [262, 1240], [197, 1120], [104, 975]],
    edgeN: 5, edgeStart: 42, edgeRidge: { h: 26, w: 44 }, passes99: [[315, 908, 44, 46], [595, 704, 44, 70], [1059, 411, 44, 46]], passHw: 6, passNotch: 12, passEnd: 10, edgeWall: { h: 42, w: 80 },
    /* update 92: NO rock on the desert's side of the river (v91 ran the range across it as a mountain on the desert bank - the user: "why did you
       put a mountain here, I never asked"). The range ends on its OWN bank: west of the river's line everything is level (westClear), and on the
       valley's side the wall comes down to the water over 45 m (notch) instead of standing as a cut. The lattice still runs past the map's south edge. */
    southPad: 140,
    gorge: { pts: [[236, 1205], [250, 1240], [290, 1340], [297, 1400], [300, 1520]], hw: 19, notch: 45, westClear: true },   // the cliff along the red line; the mountain wall along the map's edge
    ridges: [[[470, 1240], [640, 1180], [760, 1090]], [[980, 1180], [1120, 1030], [1210, 880]], [[560, 760], [690, 700], [840, 690]], [[1000, 520], [1180, 560], [1290, 660]], [[520, 980], [600, 900]]],
    ridgeH: 24, ridgeW: 36,
    // the rocky hills between the ridges (seeded in skull_shape.js), the biggest bored through with tunnels
    hillSeed: 48151, hillCount: 78, hillTries: 6000, hillR: [22, 52], hillH: [12, 34], hillTunnels: 0, hillGap: 0.78,
    // level ground: the camp, the three dens, the great skull, the bridge landing
    flats: [[450, 900, 52], [300, 1110, 30], [970, 1236, 16], [1186, 491, 16], [649, 870, 16], [882, 986, 15], [215, 1120, 40], [640, 1252, 24], [690, 772, 24], [1139, 905, 24], [763, 625, 24], [1262, 760, 26]],
    fixedHills: [[950, 1266, 34, 22, 2.6], [1215, 465, 34, 22, -2.2], [629, 847, 34, 22, 0.8], [1300, 760, 38, 55, 1.5708], [1300, 700, 38, 50, 1.5708], [1300, 820, 38, 50, 1.5708], [919, 932, 46, 52, 0.6]],   /* update 91: the mountain the Great Skull is set in (its back half inside the rock) */   /* update 86: the hill at the Great Skull's back */   /* update 86: the sheer rise the tunnel's portal is set in */   // the hills the three dens are carved into (behind each mouth)   // + the herds' grazing grounds, + the Bone Mentor's mouth
    // the bones: giant pieces on the rock and in the sand, smaller ones between, and the boulders
    bones: { giant: 44, medium: 110, rocks: 220 }, fogMult: 1.9,   // the valley is seen further than the forest
    tunnels: [[[640, 1215], [640, 1145]], [[1085, 1055], [1155, 1005]], [[690, 735], [690, 665]], [[1180, 595], [1180, 525]],
      [[682, 1101], [718, 1149]], [[1139, 940], [1191, 970]], [[763, 660], [767, 730]], [[1255, 588], [1215, 632]]],   // eight bores through the ridges
    tunnelHw: 4, tunnelH: 6.5, tunnelNotch: 9,
    floorColor: 0xe9e4d6,
    skullCave: { x: 900, z: 960, yaw: -0.6, clearR: 70, climbR: 9, sink: 0.9 },   /* update 91: sunk 0.9 m - it stood a hand above the sand */
    /* update 91: THE DUNGEON in the mountain behind the Great Skull. Skull-local metres (x across, z out of the mouth, y up from the sand).
       Rects are rasterised on a 1 m grid, later ones over earlier ones; y: a number, or [yAtZ0, yAtZ1] for a stair along z.
       You come in between the two front teeth (x 0.3..1.7), cross the mouth, and the door is in the rock face at z = 9. */
    dungeon: {
      /* update 93. cut: level sand in the mouth. top: the scan's own height seen from above on a 2 m grid (x0/z0 = the first cell's centre,
         0 = no skull there) - under the skull the mountain is capped a little below it, so the rock closes on the skull all round with no pit
         and no room standing bare (v91 cleared an ellipse and the ground round three rooms: holes in the mountain beside the skull). */
      cut: [-12, 12, 2, 21], top: { x0: -19, z0: -19, step: 2, rows: [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,2,5,20,20,20,19,6,6,6,0,0,0,0,0],[0,0,0,0,0,10,21,29,29,28,28,24,19,8,7,7,5,0,0,0],[0,0,0,10,13,29,29,30,30,30,30,30,30,25,18,12,9,0,0,0],[0,0,0,12,25,29,31,31,30,30,31,31,30,31,24,20,12,0,0,0],[0,0,4,23,26,31,31,31,31,31,31,31,31,32,31,25,21,10,0,0],[0,0,15,25,27,31,31,31,31,31,31,31,31,32,32,28,26,13,0,0],[0,0,14,25,31,31,31,31,31,32,32,32,32,31,31,31,27,15,0,0],[0,0,5,29,32,31,32,32,32,31,31,32,32,31,31,31,26,8,0,0],[0,0,4,30,32,32,32,32,32,31,31,32,32,31,31,31,22,0,0,0],[0,0,0,26,32,32,32,32,32,32,32,32,32,32,32,29,5,0,0,0],[0,0,0,1,28,31,31,32,32,32,32,32,32,32,32,26,2,0,0,0],[0,0,0,0,13,30,31,32,32,32,32,32,32,32,30,13,0,0,0,0],[0,0,0,0,13,27,31,32,32,32,32,32,31,30,26,13,0,0,0,0],[0,0,0,0,0,20,27,29,31,32,30,29,29,26,21,0,0,0,0,0],[0,0,0,0,0,0,20,23,26,28,28,25,23,20,0,0,0,0,0,0],[0,0,0,0,0,0,0,1,8,14,14,8,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]] },
      face: { z: 9, x: [-7, 7], h: 12, door: [-1, 3], doorH: 3.6 },
      rects: [
        { id: "entry", x: [-1, 3], z: [-22, 9], y: 0.06, ceil: 4.2, open: "z1" },
        { id: "hall", x: [-10, 12], z: [-44, -22], y: 0.06, ceil: 7.5 },
        { id: "landing", x: [-16, -10], z: [-43, -39], y: 0.06, ceil: 4.2 },
        { id: "stairA", x: [-16, -13], z: [-39, -19], y: [0.06, 8], rel: 3.8 },
        { id: "landing2", x: [-16, -12], z: [-19, -15], y: 8, ceil: 11.8 },
        { id: "veins", x: [-12, -4], z: [-19, -3], y: 8, ceil: 13.9 },
        { id: "stairB", x: [-7, -4], z: [-17, -2], y: [8, 14.6], rel: 3.6 },
        { id: "eye", x: [-10, -1], z: [-2, 10], y: 14.6, ceil: 20, novis: true },   /* the shelter: its bone shell is built in skulldungeon.buildEye */
      ],
      wells: [[0, 3, -38, -31]],   /* the stairwell in the hall's floor, under the knight: [x0, x1, z0, z1] */
      knight: { kerb: 0.58, post: 1.3, plinth: 1.0, turn: 0, stone: [95, 99, 84] },   /* his stone base: wall thickness, height, and how much of the stair's mouth is open to the hall */
      /* wall torches (the lanterns are gone): [x, y, z, wall normal x, wall normal z] */
      torches: [[-0.95, 2.3, 2, 1, 0], [2.95, 2.3, -11, -1, 0], [-9.95, 3.2, -29, 1, 0], [11.95, 3.2, -27, -1, 0], [11.95, 3.2, -39, -1, 0], [-5, 3.2, -43.95, 0, 1], [8, 3.2, -43.95, 0, 1], [7, 3.2, -22.05, 0, -1], [-6, 3.2, -22.05, 0, -1],
        [-13, 2.5, -42.95, 0, 1], [-15.95, 6.3, -29, 1, 0], [-15.95, 10.3, -17, 1, 0], [-11.95, 10.4, -10, 1, 0], [-8, 10.4, -18.95, 0, 1], [-4.05, 13.6, -9, -1, 0]],
      chest: [-10.6, -5.2, 8], veins: [[-7.5, -41.5, 0.06], [9.5, -25, 0.06], [-10.9, -17.6, 8]], piles: [[9.5, -41], [-7.5, -24.5], [10, -31], [-10.9, -10.5, 8]],
      pick: [-9.5, -33, -Math.PI / 2],   /* update 94: the pickaxe of every morning leans on the hall's WEST wall, half way between the bone heap by the door and the opening to the stairs (the user's picture; it stood in the far east corner) */
      /* the shelter: an ellipsoid room of bone (centre x/z, floor y, the centre's height over the floor cy, half-axes r) behind the left socket,
         and its one round window bored through the back of the socket (centre height over the floor, radius, how far out the bore runs) */
      eye: { x: -5.5, z: 2.0, y: 14.6, cy: 1.8, r: [4.4, 3.2, 4.4], win: { y: 2.0, r: 2.0, zMax: 10.6,
        /* update 94: the socket's own outline, 72 radii round the window's centre (0 = east, counter-clockwise seen from inside the skull's own frame), read off the scan */
        shape: { k: 0.93, r: [2.9,2.9,2.85,2.85,2.85,2.9,2.85,2.8,2.75,2.7,2.6,2.5,2.45,2.4,2.4,2.35,2.35,2.35,2.35,2.35,2.4,2.45,2.45,2.55,2.55,2.55,2.55,2.55,2.55,2.55,2.55,2.55,2.55,2.45,2.4,2.35,2.35,2.3,2.25,2.2,2.2,2.2,2.3,2.2,2.25,2.3,2.35,2.4,2.5,2.6,2.65,2.45,2.3,2.2,2.15,2.1,2.05,2.1,2.05,2.05,2.1,2.1,2.1,2.15,2.15,2.25,2.3,2.4,2.55,2.7,2.85,2.85] } } },
    },
    /* update 93 (prompt 40d): THE DEEP under the Great Skull - see skullcave.js. All in the skull's own metres (x across, z out of the mouth), y up.
       rooms: [name, x, z, half-width, half-depth, floor height, roof height over the floor]; links: [room a, room b, half-width of the passage] */
    cave: {
      stair: { x: [0, 3], z0: -31, z1: -75, y0: 0.06, y1: -22, rel: 3.6 }, wellZ: -38,
      step: 1.5, noise: 0.2, dark: 0.58,   /* update 95: was 0.78 - torchlit dusk, not night */
      rooms: [["landing", 1.5, -89, 15, 14, -22, 11], ["lake", -30, -107, 22, 17, -24.2, 12], ["grove", 33, -103, 21, 16, -20.5, 11.5], ["hollow", 3, -133, 17, 14, -23, 12.5], ["shelf", 44, -133, 14, 12, -17.5, 9.5], ["nook", -43, -136, 13, 11, -26, 10]],
      links: [[0, 1, 5.5], [0, 2, 5.5], [0, 3, 5], [1, 3, 4.5], [1, 5, 4.5], [2, 4, 5], [3, 4, 4.5], [3, 5, 4]],
      lake: { room: 1, y: -24.9, dip: 1.6 },
      stalagmites: 34, stalactites: 70, boulders: 16,
      shafts: [[33, -103], [24, -96], [-22, -104], [44, -134], [3, -92]],   /* cracks in the roof: daylight by day */
      torches: [[1.5, -77], [-12, -92], [16, -84], [-30, -122], [-48, -108], [2, -146], [18, -126], [-43, -146], [52, -112], [56, -138],
        /* update 95: fourteen more, so every hollow is lit from two or three sides */ [-30, -91], [-46, -95], [-14, -118], [33, -88], [47, -93], [30, -118], [15, -108], [-13, -134], [-8, -122], [44, -122], [42, -144], [-55, -134], [-40, -126], [1.5, -102]],
      chestRooms: [5, 4, 1, 3],   /* one treasure chest in each of these hollows */
      palms: [[2, 7], [1, 3], [0, 2], [4, 2]],   /* pinanga palms: [room, how many] */
      herd: [[2, 2], [1, 2], [4, 1], [3, 1]],   /* six brown Koreanosaurus: [room, how many]; Rico (grey) starts in the first hollow */
      ricanda: { room: 3, dx: -6, dz: -4, fire: 4, meat: 5,   /* update 94: her fire is four times a camp fire; five pieces of meat and she heals you */
        home: { x: [-4.5, 4.5], d: 4.2, paint: { w: 9, y: [2, 6], du: -0.9 } } },   /* her straw bed: 9 m along the back wall behind her, 4.2 m deep; her drawings: 9 m wide on that wall, 2 to 6 m up */
      koro: { fleeR: 13, run: 6.5, walk: 1.25, ricoR: 20, roam: 28, /* update 95: body centre to you - where Rico stops, how near any of them lets you come, how far you feed from */ standoff: 5.0, keep: 4.3, feedR: 6.8, body: 3.7, bodyRun: 2.4 },   /* run within fleeR and it bolts; Rico comes to you inside ricoR */
      lickHeal: 20, giftMinWeight: 4,   /* a fed Koreanosaurus: +20 health and one roll on the chest table without its rarest entries */
    },
    ribHall: { x: 450, z: 900, yaw: 1.8, cages: 2, w: 36, poolR: [44, 26], shafts: 9 },   /* update 89: the drowned ribs between the camp and the Great Skull */
    // the way to the eye-socket shelter, as fractions of the skull's box (x across, y up, z along its length): the mouth,
    // up through the bone, to the eye. The last three stretches are the narrow ones no hunter fits through.
    eye: { path: [[0, 0.03, 0.46], [0, 0.07, 0.28], [-0.03, 0.17, 0.08], [-0.08, 0.3, -0.04], [-0.12, 0.4, 0.0], [-0.15, 0.45, 0.1], [-0.15, 0.46, 0.2], [-0.15, 0.465, 0.31]], hw: 3.2, narrowHw: 1.4, platR: 2.6 }   /* update 90: the socket itself is the shelter - the scan's own recess floor, a small door at its back, nothing built that shows from outside */   /* update 87: in through the mouth, a dungeon climb inside the rock, the room BEHIND the opened left eye socket (fx -0.15, fy 0.47, fz 0.2) */   /* update 86: through the mouth of the skull rock, up to its LEFT eye socket (measured on the scan: fx -0.15, fy 0.52, socket floor fz 0.22) */,   // no stretch steeper than ~25 degrees: you can walk it
    ribcage: { x: 560, z: 1080, yaw: 0.9 }, spine: { x: 1120, z: 740, yaw: 0.4 }, skeleton: { x: 800, z: 1230, yaw: 2.4 }, boneFlats: [[800, 1230, 27, 18]],
    /* update 101 (prompt 41c): the ground the valley gained is filled as the old ground is - hills, bones, boulders, chests, stones to mine,
       mounds to dig, dens with their keepers, herds, hunters - from its OWN dice (seed), at the old ground's density (per: old count per m2
       of old ground, counted in skull.js). dens/herds/zones/veins are written here; the rest is scattered. */
    boneFlats101: [[1120, 740, 25, 16]],
    fill101: { seed: 101331, hillSeed: 101057, hills: 62,
      dens: [{ x: 1590, z: 470, yaw: 1.9 }, { x: 1490, z: 1320, yaw: -0.9 }, { x: 1240, z: 1620, yaw: 0.4 }, { x: 470, z: 1640, yaw: 2.4 }],
      herds: [[1520, 262], [1600, 1130], [1690, 1500], [650, 1450], [1150, 1470]],
      zones: [{ x: 1570, z: 820, r: 195, n: 6 }, { x: 930, z: 1580, r: 165, n: 4 }],
      veins: [[1520, 760], [1640, 880], [1560, 930], [850, 1540], [1010, 1630]] },   /* update 98: the giant skeleton lay on a hilltop, ends in the air - the ground under it is levelled */
    camp: { x: 300, z: 1110, yaw: 2.2, r: 9 },
    dens: [{ x: 960, z: 1250, yaw: 2.6 }, { x: 1200, z: 480, yaw: -2.2 }, { x: 640, z: 860, yaw: 0.8 }], denScale: 0.3, denR: 14, denSafeR: 12,
    chestCount: 14, digCount: 14, stoneCount: 20, majungaCount: 8,
    /* update 95: every bone chest's place is WRITTEN here [x, z, yaw] - they were rolled on the valley's shared dice, so anything built before them moved them.
       Eleven stand exactly where they stood in v94. Three of the four round Hendrik's tent were moved out over the valley (4th, 10th and 12th line). */
    chestSpots: [[1229.6787522415066, 532.110287105716, 4.5921108072885595], [255.57704146838608, 1142.085196963551, 5.317434298615381], [957.5432084107508, 830.586248333839, 3.1263255015302343],
      [640, 970, 0.5923712491789407], [1242.136046353791, 435.06464790323037, 1.0206044941890295], [943.1766460375752, 616.0368808061056, 5.77836556502739], [1226.010965254163, 716.0884048957789, 2.990861066235399],
      [378.2450806089887, 923.4898554177441, 5.375319602963321], [1166.353408483953, 1072.621540833554, 1.5464556177181852], [500, 1180, 3.9646737160202172], [1113.168972733975, 950.6929293790333, 0.3441974256389123],
      [740, 1220, 3.425142412501712], [1136.2132880828406, 743.2865991738097, 4.957045436107735], [928.4398533471115, 801.1963596759347, 3.6599987661094615]],
    pachyHerds: [[640, 1252], [690, 772], [1139, 905], [763, 625]], pachyPerHerd: 3,   // update 82: the herds graze at the tunnel mouths
    majungaZone: { x: 1120, z: 740, r: 230 },   // update 82: the hunters keep to the spine ridge and the skull caves, where the veins are
    denTrees: 4, denModel: "sv_mouthcave",   // update 82: tall dead trees the keeper feeds on; the den is a mouth in the rock
    veinSpots: [[1060, 700], [1180, 790], [1150, 640], [1245, 740]],   // fossil veins at the spine ridge
    bumpChance: 1 / 3, bumpStun: 2, bumpPush: 9, bumpRecover: [2, 3],
    rattleChance: 0.2, rattleR: 60,
    veinChance: 0.35, fossilChance: 1 / 100, fossilChancePick: 1 / 50, mineTime: 2.4, digTime: 2.6,
    digLoot: [["bone", 10, 1], ["majunga_tooth", 3, 1], ["fossil_vein", 4, 1], ["rope", 2, 1]],
    giftRefillDays: 3, pickTradeVeins: 5, pickPerDay: 5, spadeVeins: 3,
    amuletHp: 5, amuletSources: ["trex", "mother", "spino", "spinobaby", "croc", "alio", "pachy", "theri", "trike", "swspino", "baryonyx", "sarco", "edmonto", "deino", "yuty", "cryo"],
    whistleCd: 20, whistleAhead: 30, whistleR: 60,
    howl: [40, 90],
  },
  // ---- update 82 (prompt 40b): THE BONE MENTOR'S TUNNEL ----
  bone: {
    litK: 0.78,   // the lantern-lit stretch: dim, not black
    path: [[1262, 760, 0], [1286, 760, 0], [1300, 760, -3], [1326, 778, -8], [1331, 830, -14], [1331, 910, -18], [1331, 1010, -18], [1331, 1110, -18], [1331, 1180, -18]],   // 450 m, under the east wall
    halfW: 10, height: 20, ribEvery: 18, faceS: 24, porchW: 35, darkLen: 110, lanternEvery: 18, portalH: 44,   /* update 86: 20 m high and wide, the stacked-vertebrae portal 30 m tall */ lanternColor: 0xffa040, alertColor: 0x40ff70,
    prisoners: [{ model: "prisoner_m1", s: 232, side: 1, h: 5.5 }, { model: "prisoner_f2", s: 262, side: -1, h: 5.1 }, { model: "prisoner_f1", s: 292, side: 1, h: 6.3 }, { model: "prisoner_m2", s: 322, side: -1, h: 5.4 }],
    chainR: 6, prisonerDmg: 45, prisonerCd: 2.2, prisonerTelegraph: 0.7,
    /* update 91: he can be hidden from and crept past. A cone of sight (cone = half-angle in radians; wider once he hunts), a sense up close, a second of doubt (grace) before he is sure, 3.5 s out of sight and he gives up; his blows hurt as before but come less often */
    mentor: { home: 275, walk: 1.5, chase: 4.6, sightR: 45, cone: 0.92, coneChase: 2.3, sense: 4.5, senseSneak: 2.2, shadowD: 12, crouchCover: 1.3, grace: 1.0, alertT: 1.4, loseT: 3.5, spearTel: 1.0, spearCd: 9, spearSpeed: 30, spearDmg: 30, handsTel: 1.2, handsCd: 14, holdT: 3, slamTel: 0.5, slamCd: 4, slamDmg: 55, wallCd: 22, wallT: 6 },
    safeS: 352, coverLat: 4.3, coverR: 2.1, covers: [[130, 1], [154, -1], [178, 1], [202, -1], [220, -1], [247, 1], [277, -1], [307, 1], [338, 1]],   /* the mine behind the bone gate is safe; the skull heaps to hide behind: [arc length, side] */
    amberNodes: 6, amberFrom: 372, amberTo: 428, amberTwoChance: 0.4, mineTime: 2.6, chestS: 442, breadS: 10,
    /* update 95: with two climbing anchors you climb out through the crack in the tunnel's end wall. You come out at the foot of the east mountain wall
       (land: where you stand on the sand; the crack is in the rock east of it, crackH metres up). One way: there is nothing to climb into from outside. */
    exit: { land: [1263, 1124], crackH: 6, reach: 5.5 },   /* open sand north of the giant skeleton that lies under the wall */
    // the great chest: two rolls on this table (the useful eighty, the rare twenty), plus three garlic breads
    loot: [["potion_healing", 6], ["potion_silence", 6], ["potion_predator", 6], ["potion_regen", 6], ["potion_thickskin", 6], ["potion_stamina", 6], ["cooked_trex", 6], ["super_energy_drink", 6], ["bandage", 6], ["silver_arrow", 6], ["potion_nightvision", 5], ["potion_superantidote", 5], ["potion_invis", 5], ["potion_immortal", 4],
      ["crossbow", 4], ["goggles", 4], ["death_compass", 4], ["bone_spear", 4], ["amber_lantern", 4], ["grey_cloak", 1]],
    bundles: { silver_arrow: 10, bandage: 2 },
  },
  boneSpear: { dmgMult: 1.5 },   // the bone spear: half again the wood spear's bite; enchanted with amber it returns to the hand and glows
  amberLantern: { intensityMult: 1.7, distMult: 1.6 },
  greyCloak: { sightMult: 0.3, noiseMult: 0.5 },   // worn at night: hunters barely see you, and only loud noise close by gives you away

  majunga: { height: 5.4, sightR: 30 },   /* update 91: open ground - it SEES you at 30 m (the forest T-Rex's 13 m read as a glitch out here) */
  pachy: {
    height: 2.6, speed: 2.2, chaseSpeed: 7.5, hp: 150, sightR: 24, loseDist: 45, loseTime: 4, homeR: 26,
    ram: { dmg: 25, knock: 9, dizzy: 3, cd: 3.5, chargeSpeed: 9, hitR: 2.6, flankD: 12, /* update 101: it really attacks */ closeD: 9, flankMax: 3.5, steer: 0.75, missCd: 1.3 },
    blockStand: 5.5, blockR: 18,
    weapons: ["et_dagger", "et_sword", "et_spear", "silver_dagger", "bone_spear", "amber_spear", "amber_spear_ench"],   // update 82: the bone spear bites too
    drops: [["raw_pachy", 2]], skullChance: 1 / 256, respawn: 420, fleeR: 0, fleeSpeed: 0,
  },
  theri: {
    height: 7, speed: 1.6, chaseSpeed: 6, hp: 400, chaseOut: 30,
    claw: { dmg: 20, cd: 2.2, range: 4.6, gap: 0.3 },
    feeds: ["apple", "green_apple", "blueberries", "branch", "aloe_vera", "golden_apple", "mystic_apple"],
    refuses: ["raw_pork", "raw_chicken", "raw_wolf", "raw_fish", "raw_trex", "raw_goat", "raw_beef", "raw_pachy", "cooked_pork", "cooked_chicken", "cooked_wolf", "cooked_fish", "cooked_trex", "cooked_goat", "cooked_beef", "cooked_pachy", "belladonna", "infial_belladonna"],
    drops: [], respawn: 600, fleeR: 0, fleeSpeed: 0,
  },

  // update 99: the Tethys Swamp's animals (swamp_life.js). Water and mud slow them exactly as they slow you (Swamp.slow).
  // leashOut: how far past the swamp's line a beast that is chasing you follows before it turns back. wadeMax: the deepest water it wades.
  swspino: { height: 6.2, leashOut: 40, wadeMax: 1.6, fishChance: 0.35, fishTime: [25, 50] },   // the two brown sail-backs: CFG.spino's ears, eyes and bite on top
  baryonyx: {
    height: 3.4, speed: 2.2, smellSpeed: 3.5, meatSpeed: 4.5, chaseSpeed: 8.5, hp: 600, smellR: 120, sightR: 24, noiseMult: 1.2,
    loseDist: 40, loseTime: 5, losLose: 3, biteRange: 2.6, biteDmg: 35, biteCd: 1.5, stepInterval: 0.7, roarCd: 8,
    eatTime: 6, eatR: 12, fullTime: 30, limpSpeed: 2.0, limpTime: 40, respawn: 480, leashOut: 40, wadeMax: 1.25,
    drops: [["bary_claw", 1], ["raw_bary", 2]],
  },
  // update 106: the green mountains' own animals (highlands_life.js)
  deino: {
    sleep: { thigh: 1.5, knee: -2.4, ankle: 0.9, drop: 0.38, head: 0.2, headYaw: 0, tail: 0.5, pitch: 0.15 },   /* the lying pose (radians; drop = part of its height) */
    height: 2.0, hp: 60, respawn: 600, count: 4,
    walk: 1.5, run: 6.2, dart: 9,                     /* m/s: at ease, circling you (you sprint at 7), the dart in for a bite */
    sightR: 34, sightSneak: 15, wakeWalk: 6.5, wakeRun: 15, wakeTouch: 1.0, pluckWake: 0.15,   /* what wakes a sleeping pack: your steps within these metres, bumping into one, a careless hand */
    circleR: 6.5, fireR: 13, biteRange: 1.8, biteDmg: 12, biteCd: 1.2, dartEvery: [3.0, 4.6],
    leash: 130, giveUp: 14, dayHunt: 70, roamR: 70,   /* how far from the den they follow; seconds without reaching you before they turn back; a pack woken by day lies down again after this; how far they wander at night */
    feathers: 2, drops: [["deino_feather", 2]],
  },
  // update 107: the snow's two hunters (highlands_snow.js)
  yuty: {
    height: 3.4, hp: 420, respawn: 900, drops: [],
    walk: 1.7, stalk: 3.3, charge: 6.3,               /* m/s: at ease, on your tracks (you walk at 4, sneak at 2), the rush (you sprint at 7) */
    sightR: 46, sightSneak: 24, stormSight: 0.3, chargeR: 15, crumb: 3,   /* how far it sees you; in a storm that far times this; it rushes inside chargeR; a track mark every crumb metres */
    biteRange: 3.2, biteDmg: 30, biteCd: 1.6, fireR: 11, giveUp: 22, calm: 25,   /* it stays this far from fire; seconds without a track or a way to you before it turns back; seconds it then leaves you alone */
  },
  /* update 108: the Frozen Ones. Slow, they keep following; fire holds them back; their stare can freeze you */
  frozen: {
    walk: 1.25, walkIn: 1.15,                           /* m/s: on the snow, in the lab (your walk is far faster: they never catch a walker who keeps moving) */
    see: 55, lose: 95,                                  /* m: they start to follow you this near, and give up this far */
    torchR: 5.5, torchIn: 4, fireR: 7.5,                /* m: how far a burning torch in your hand (on the snow, in the lab) and a fire keep them off */
    touchR: 1.5, touchDmg: 6, touchCold: 12, touchCd: 1.6,   /* a cold hand: this close, this much health and warmth, once per this many seconds */
    stareT: 2, stareChance: 0.25, stareFreeze: 3, stareR: 16, stareCone: 0.075,   /* look one in the eyes this long (within this many metres, this many radians off its face): 25% that you cannot move for 3 s */
    wakeR: 5.5,                                         /* the two in the test area turn to you when you come this close */
  },
  cryo: {
    height: 2.4, hp: 220, respawn: 900, drops: [],
    walk: 1.5, run: 7.6,                                /* m/s: on its round, and after you (faster than your sprint: hide, do not run) */
    sightR: 60, cone: 1.2, nightSight: 0.55, stormSight: 0.25, hearWalk: 4.5, hearRun: 10,   /* eyes: this far, this many radians to each side of its nose, less at night (not when you carry a torch) and in a storm; ears: only a walker or runner this close */
    alertT: 0.9, biteRange: 2.6, biteDmg: 24, biteCd: 1.4, lose: 3.5, searchT: 7, patrolR: 7, leash: 70, lookT: [2.5, 4.5],
  },
  leaelly: {
    height: 0.9, count: 3, walk: 1.0, trot: 3.3, flee: 5.2, shyR: 2.4, feedR: 3.6, waitR: 15, goR: 9, homeR: 26, follow: 40,
    eats: ["horsetail_shoots", "blueberries", "apple", "green_apple", "lemon", "pinanga", "rosemary", "yellow_flower", "white_flower", "aloe_vera", "mushroom"],
  },
  edmonto: {
    height: 4.2, speed: 1.5, gait: 0.6, chargeSpeed: 6.5, stampedeSpeed: 7.2, chargeTime: 14, stampedeTime: 9,
    trampleDmg: 30, trampleCd: 1.2, predatorR: 28, stampedeEvery: [300, 700], thunderChance: 0.5, homeR: 90, feedR: 4,
    leashOut: 40, wadeMax: 1.25,
  },
  sarco: {
    height: 1.25, speed: 1.2, stalkSpeed: 2.5, lungeSpeed: 11, lungeTime: 1.2, hp: 840, alertR: 16, lungeR: 9,
    biteRange: 2.6, biteDmg: 40, biteCd: 1.8, sink: 1.1, leash: 3, lungeLeash: 6, respawn: 600,
    fightR: 14, fightTime: [10, 15], fightCd: 60,
    // a blow by what is in your hand (a thrown spear is CFG.spear's, like the T-Rex hunt): it takes many
    hitDmg: { fists: 8, knife: 20, silver_dagger: 20, silver_dagger_plain: 20, trex_dagger: 30, imp_dagger: 30, evil_dagger: 30, monial_dagger: 30, et_dagger: 35,
      machete: 40, axe: 40, spear: 40, bone_spear: 45, amber_spear: 45, amber_spear_ench: 45, et_spear: 60, et_sword: 60, arrow: 25, silver_arrow: 30, default: 20 },
    drops: [["croc_skin", 2]],
  },
  // update 100 (prompt 41b): the Quetzalcoatlus (swamp_quetz.js). chance: how often it is the small one. minIn/rollEvery/rollP: after
  // minIn seconds on dry swamp ground, every rollEvery seconds a rollP chance that the mist closes in (once a game day at most).
  // grace: the seconds after it appears before what you do counts. Speeds in m/s (you walk 4.0, run 7.0).
  // update 101: the fixed items (four books, the Dinosaur Terminal) - see fixed.js
  fixed: {
    batteryChest: 1 / 16,            // a chest holds a battery this often, until the terminal runs
    cells: 3, dryTime: 4,            // batteries the terminal takes; seconds at a fire to dry it
    desk: { dx: -0.3, dz: 0.41, top: 0.765 },   // the day's battery on the lab's office table: offset from the table's middle, height over the lab floor
    scan: { r: 45, rAir: 95, cos: 0.85, hold: 1, every: 0.3, mist: 0.7 },   // the terminal records what stays in the middle of your view for a second: reach on the ground and in the air, the cone, the time, how deep into the mist (0 = where it starts, 1 = where it is solid), how often it looks
  },
  quetz: {
    chance: 0.66, minIn: 45, rollEvery: 5, rollP: 0.045, mistFar: 38, grace: 1,
    /* update 101: the mist is a bank of its own, not the whole swamp's: so many planes of the swamp's mist one behind the other, in
       within inT seconds, gone within fade seconds once the bird stands clear; k = how thick one plane is. "intro" a kind: how deep
       and wide its bank is, how fast it comes out of it, and the longest that may take. */
    bank: { planes: 16, inT: 0.9, fade: 7, k: 0.8, pale: 2.2, lift: 0.06, liftNight: 0.04 },
    l: { height: 3, appear: [16, 21], stillTime: 3, walk: 1.2, attack: 5.4, gait: 1.1, biteRange: 2.5, biteCd: 1.5, biteDmg: 45, sniffR: 3.2, sniffTime: 4.5, intro: { depth: 10, width: 15, tall: 3.4, speed: 5.4, maxT: 4 },
      loseDist: 30, loseTime: 2, gainTime: 6, gain: 5, tire: 14, tireDist: 9, leashOut: 40, wadeMax: 0.7, fly: 11, alt: 14, climb: 7, sink: 8, flap: 1.5, landR: 9 },
    n: { height: 8, appear: [24, 30], stillTime: 3, walk: 1.5, run: 9.5, gait: 0.55, biteRange: 4.4, biteCd: 1.2, touchR: 5.2, touchTime: 5, intro: { depth: 13, width: 24, tall: 2.9, speed: 7.5, maxT: 4.5 },
      fightTime: 14, sightR: 60, leashOut: 60, wadeMax: 1.7, fly: 13, alt: 17, climb: 9, sink: 10, flap: 0.95, landR: 10 },
  },
  swampLife: { spinos: 2, barys: 3, herds: 2, perHerd: 5, sarcos: 4, pteras: 3, flies: 6, nestEggs: 5, eggRegrow: 600, farR: 150 },

  // update 99 (prompt 41): THE TETHYS SWAMP - north-east, above the Hidden Forest with forest between. The outline is the owner's red
  // line (38 points, within 11 m of the drawn stroke). Its ground, water, plants, animals and the lab live in swamp_*.js.
  swamp: {
    poly: [[180, -1305], [210, -1330], [295, -1360], [350, -1370], [465, -1350], [655, -1395], [735, -1400], [865, -1385], [970, -1335], [1175, -1340], [1210, -1330], [1260, -1305], [1310, -1205], [1380, -1140], [1390, -1110], [1420, -1070], [1385, -930], [1390, -875], [1375, -855], [1295, -830], [1125, -815], [925, -940], [825, -920], [730, -940], [680, -915], [630, -855], [595, -835], [550, -840], [485, -885], [390, -870], [355, -890], [340, -955], [300, -1005], [350, -1080], [335, -1140], [305, -1155], [170, -1150], [130, -1170]],
    waterY: -1.0,              // the swamp's one water level: its beds are carved below it, its banks run down to it
    edgeKeep: 8, edgeFade: 30, // the outer 8 m keep the forest's own height exactly (no seam), the next 30 m turn into the swamp
    lowY: -0.62, lowNoise: 0.2, bank: 9,
    wade: 1.25,                // deeper water turns you back (the lake's rule)
    channels: [
      { pts: [[200, -1260], [260, -1230], [330, -1215], [420, -1205], [500, -1175], [590, -1165], [680, -1150], [760, -1150]], w: 9, depth: 0.8 },
      { pts: [[760, -1150], [860, -1135], [950, -1110], [1040, -1070], [1130, -1030], [1220, -1000], [1290, -985]], w: 9, depth: 0.8 },
      { pts: [[760, -1150], [740, -1080], [715, -1010], [700, -960]], w: 6, depth: 0.6 },
      { pts: [[760, -1150], [720, -1220], [690, -1290], [640, -1330]], w: 6, depth: 0.6 },
      { pts: [[420, -1205], [430, -1120], [470, -1040], [510, -960]], w: 5, depth: 0.5 },
    ],
    pools: [
      { id: "lagoon", x: 760, z: -1150, rx: 70, rz: 48, depth: 2.6 },
      { id: "bones", x: 250, z: -1250, rx: 45, rz: 32, depth: 0.7 },
      { id: "east", x: 1260, z: -990, rx: 40, rz: 30, depth: 1.0 },
      { id: "southeast", x: 1150, z: -880, rx: 35, rz: 22, depth: 0.6 },
      { id: "still", x: 560, z: -1300, rx: 26, rz: 18, depth: 1.6 },
    ],
    labHill: { x: 1325, z: -1125, r: 55, h: 13 },
    // the lab: its rooms under the hill (x0..x1, z0..z1), the floor, how far the hill lies over the roof, the cut before its door
    lab: { x0: 1290, x1: 1310, z0: -1135, z1: -1115, floor: -0.55, cover: 3.9, roof: 3.4, trench: { x0: 1270, x1: 1290, z0: -1130, z1: -1120 } },
    // the places it has (discovered by standing there; a fed Edmontosaurus and the portals take you to the ones you found)
    spots: [
      { id: "sw_gate", x: 590, z: -858, r: 16, arrive: [590, -872] },
      { id: "sw_lagoon", x: 760, z: -1088, r: 22, arrive: [775, -1084] },
      { id: "sw_docks", x: 745, z: -1092, r: 12, arrive: [735, -1084] },
      { id: "sw_dome", x: 905, z: -1235, r: 18, arrive: [905, -1212] },
      { id: "sw_cages", x: 460, z: -985, r: 16, arrive: [446, -975] },
      { id: "sw_bones", x: 245, z: -1215, r: 20, arrive: [262, -1205] },
      { id: "sw_rows", x: 1210, z: -905, r: 22, arrive: [1218, -925] },
      { id: "sw_lab", x: 1262, z: -1125, r: 14, arrive: [1258, -1125] },
      { id: "sw_pond", x: 560, z: -1325, r: 20, arrive: [585, -1322] },
    ],
  },
  locations: [
    { id: "temple", x: 0, z: 0, r: 26 },
    { id: "witch", x: 378, z: -450, r: 14 },   // update 70: the witch's hut (found by standing at it, teleportable like the rest)
    { id: "hut", x: -22, z: -128, r: 16 },
    { id: "lighthouse", x: 143, z: 78, r: 18 },
    { id: "lake", x: 195, z: 42, r: 50 },
    { id: "nest", x: 170, z: 165, r: 14 },
    { id: "container", x: -218, z: 205, r: 14 },
    { id: "camping", x: -252, z: 12, r: 18 },
    { id: "ruinsv", x: 212, z: -182, r: 34 },
    { id: "mountain", x: -262, z: -262, r: 46 },
    { id: "farm", x: 490, z: 490, r: 26 },       // update 29 (update 30: moved to the south-east corner)
    // update 36: Idris's tent and the oasis are appended by desert.js (their spots come from the river)
  ],

  // ---- update 29: DIRK'S FARM — update 30 moved it to the user's spot B, deep in the
  // south-east corner (the whole compound shifted by +259 / +266 from the update-29 site).
  // The whole compound is a safe zone. The house uses a LOCAL plan frame:
  // u = plan-right (world +z), v = plan-down/front (world -x):
  //   world x = house.x - v,  world z = house.z + u
  // so the porch faces WEST (toward the temple) and the backyard lies east.
  farm: {
    x: 490, z: 490, hw: 28, hd: 25,            // the safe rectangle: x 462..518, z 465..515
    house: { x: 474, z: 480, hw: 7.5, hd: 6, floor0: 0.45, floor1: 3.35, wallH: 2.7, T: 0.25 },
    porchDepth: 1.8, balconyDepth: 1.8,
    stairs: { u0: -1.7, u1: -0.2, vBot: -1.0, vTop: -5.0 },   // rises toward the back wall
    pasture: { x0: 473, x1: 505, z0: 492, z1: 513, gate: { x0: 487.6, x1: 490 } },
    shed: { x0: 474, x1: 480, z0: 493, z1: 497 },              // open to the south, inside the pasture
    field: { x0: 497, x1: 515, z0: 469, z1: 490, rows: 7, perRow: 8, rowX0: 498.5, rowDX: 2.4, bushZ0: 471.2, bushDZ: 2.4 },
    terrace: { x0: 481, x1: 488, z0: 478, z1: 488 },
    fountain: { x: 491.5, z: 478.5, r: 1.7 },
    hedge: { x: 495.7, z0: 469, z1: 490, gap0: 481.8, gap1: 484.6 },
    crate: { x: 497.6, z: 480.2, cap: 200 },
    dogMat: { u: -5.6, v: -3.9 },
    dirkArea: { u0: -1.5, u1: 2.6, v0: -0.6, v1: 4.4 },        // the open middle of the living room
    bushRegrow: 180,                             // a picked bush is heavy with berries again in 3 minutes
    ducoPickDelay: 2.5,                          // seconds until Duco's berry lands in the crate
    raidChance: 0.35, raidEatTime: 6,            // some nights a werewolf takes a cow
    // update 32: the herd always comes back to full. This is a floor under the
    // normal per-creature respawn, not a replacement for it — whatever took the
    // cow, and whatever went wrong with it, one is back 90 seconds later.
    cowRespawn: 90,
    tap: { energy: 10 },                         // update 30: a drink from the kitchen or bathroom tap
    shop: [                                      // give -> get, exactly the user's price list
      { id: "energy_drink", n: 1, cost: { branch: 4 } },
      { id: "cooked_beef", n: 3, cost: { knife: 1 } },
      { id: "lemon", n: 1, cost: { blueberries: 5 } },
      { id: "bowl", n: 1, cost: { hammer: 1 } },
      { id: "scroll_yogurt", n: 1, egg: true, once: true },   // one living T-Rex egg, carried in
    ],
  },

  env: {
    day:   { sky: 0x8d988c, fog: 0x8d988c, fogNear: 40, fogFar: 150,
             hemiSky: 0x9aa79b, hemiGnd: 0x3f4a3a, hemi: 0.85,
             sun: 0xc9c4b0, sunI: 0.75 },
    night: { sky: 0x0b101c, fog: 0x0b101c, fogNear: 12, fogFar: 72,
             hemiSky: 0x2c3a56, hemiGnd: 0x0c1018, hemi: 0.52,
             sun: 0x7d90b8, sunI: 0.32 },
    hidden: { sky: 0x070a2c, fog: 0x0a0e38, fogNear: 14, fogFar: 88, hemiSky: 0x3c4eff, hemiGnd: 0x12143c, hemi: 1.05, sun: 0x6070ff, sunI: 0.65 },   // update 75: the Monial night (update 76: lifted, it read too dark)
    // update 42: the mountain's own night — warm and a little dimmer, never the blue moonlight of the desert
    cave:  { sky: 0x0b101c, fog: 0x1a1410, fogNear: 30, fogFar: 150,
             hemiSky: 0x7a6c58, hemiGnd: 0x33291f, hemi: 0.66,
             sun: 0x9a8a70, sunI: 0.52 },
    // update 99: the swamp's warm green-orange mist (blended in by how far into the swamp you stand)
    /* update 104: the mountains' clear air - you see far */
    highDay: { sky: 0x9bb2c2, fog: 0x9bb2c2, fogNear: 70, fogFar: 300, hemiSky: 0xb4c4d0, hemiGnd: 0x4a5640, hemi: 0.95, sun: 0xe4dcc4, sunI: 0.95 },
    highNight: { sky: 0x0c1220, fog: 0x0c1220, fogNear: 16, fogFar: 120, hemiSky: 0x32425e, hemiGnd: 0x0e121a, hemi: 0.56, sun: 0x8a9ac0, sunI: 0.3 },
    swampDay: { sky: 0x7d7552, fog: 0x7d7552, fogNear: 12, fogFar: 88, hemiSky: 0xa89a6a, hemiGnd: 0x3a3520, hemi: 0.8, sun: 0xd8b878, sunI: 0.55 },
    swampNight: { sky: 0x141810, fog: 0x161a10, fogNear: 6, fogFar: 48, hemiSky: 0x2a3020, hemiGnd: 0x0c0e08, hemi: 0.45, sun: 0x6a7a58, sunI: 0.25 },
    accent: 0xb06a2c,
  },

  audio: {
    music: 0.14, sfx: 0.35, thudMaxDist: 60,
  },

  perf: { dprCap: 1.5, targetFps: 60, lightPool: 12 },   // update 41: real point lights in the scene at once — every other one is virtual (see main.js initLightPool)
};
