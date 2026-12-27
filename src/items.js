import { CFG, ASSET_V } from "./config.js?v=111";
import { STR } from "../strings.js?v=111";

// Icon sheet: 4x4 grid, 13 icons, generated on a blue key background.
// Sliced + chroma-keyed at load time into per-item canvases.
export const ICON_ORDER = [
  "bandage", "energy_drink", "apple", "raw_pork",
  "cooked_pork", "raw_chicken", "cooked_chicken", "egg",
  "cooked_eggs", "raw_wolf", "cooked_wolf", "wolf_fur",
  "knife",
];

export const icons = {}; // id -> canvas (or null)

// versioned + one retry: icon sheets must survive a network blip
function loadImage(src) {
  return new Promise((res) => {
    const im = new Image();
    let retried = false;
    im.onload = () => res(im);
    im.onerror = () => {
      if (!retried) { retried = true; setTimeout(() => { im.src = src + ASSET_V + "&r=1"; }, 400); }
      else res(null);
    };
    im.src = src + ASSET_V;
  });
}

export async function loadIcons() {
  const img = await loadImage("./assets/ui_icons.png");
  const loaded = !!img;
  for (let i = 0; i < ICON_ORDER.length; i++) {
    const id = ICON_ORDER[i];
    if (!loaded) { icons[id] = fallbackIcon(id); continue; }
    const cell = img.width / 4;
    const cnv = document.createElement("canvas");
    cnv.width = cnv.height = 128;
    const ctx = cnv.getContext("2d");
    ctx.drawImage(img, (i % 4) * cell, Math.floor(i / 4) * cell, cell, cell, 0, 0, 128, 128);
    chromaKey(ctx, 128, 128);
    icons[id] = cnv;
  }
  // second generated sheet: expansion items (4x2 grid, 7 icons)
  const ORDER2 = ["rope", "branch", "tinderbox", "fishing_rod", "raw_fish", "cooked_fish", "machete"];
  const im2 = await loadImage("./assets/ui_icons2.png");
  if (im2) {
    const cell = im2.width / 4;
    for (let i = 0; i < ORDER2.length; i++) {
      const cnv = document.createElement("canvas");
      cnv.width = cnv.height = 128;
      const ctx = cnv.getContext("2d");
      ctx.drawImage(im2, (i % 4) * cell, Math.floor(i / 4) * cell, cell, cell, 0, 0, 128, 128);
      chromaKey(ctx, 128, 128);
      icons[ORDER2[i]] = cnv;
    }
  } else {
    for (const id of ORDER2) icons[id] = fallbackIcon(id);
  }
  // standalone generated icons (added after the original sheet)
  await Promise.all([
    ["silver_dagger", "./assets/ui_holydagger.png"], ["torch", "./assets/ui_torch.png"], ["wine", "./assets/ui_wine.png"],
    ["croc_skin", "./assets/ui_crocskin.png"], ["spear", "./assets/ui_spear.png"],
    ["raw_trex", "./assets/ui_rawtrex.png"], ["cooked_trex", "./assets/ui_cookedtrex.png"],
    ["trex_tooth", "./assets/ui_tooth.png"], ["fur_cloak", "./assets/ui_furcloak.png"],
    ["super_energy_drink", "./assets/ui_superdrink.png"], ["axe", "./assets/ui_axe.png"],
    ["needle", "./assets/ui_needle.png"], ["thread", "./assets/ui_thread.png"],
    ["wolf_bag", "./assets/ui_wolfbag.png"], ["goggles", "./assets/ui_goggles.png"],
    ["raw_goat", "./assets/ui_rawgoat.png"], ["cooked_goat", "./assets/ui_cookedgoat.png"],
    ["goat_horn", "./assets/ui_goathorn.png"], ["climbing_anchor", "./assets/ui_anchor.png"],
    ["silver_bar", "./assets/ui_silverbar.png"], ["silver_ore", "./assets/ui_silverore.png"], ["leather_gloves", "./assets/ui_gloves.png"], ["silver_dagger_plain", "./assets/ui_silverdagger_plain.png"], ["evil_dagger", "./assets/ui_evildagger.png"],   // update 74
    ["mystic_apple", "./assets/ui_mysticapple.png"], ["monial_map", "./assets/ui_monialmap.png"], ["starflower", "./assets/ui_starflower.png"], ["magic_mushroom", "./assets/ui_magicmushroom.png"], ["void_bloom", "./assets/ui_voidbloom.png"], ["moonstone", "./assets/ui_moonstone.png"], ["infial_belladonna", "./assets/ui_infialbelladonna.png"], ["moonfish", "./assets/ui_moonfish.png"], ["cooked_moonfish", "./assets/ui_cookedmoonfish.png"], ["wooden_staff", "./assets/ui_woodenstaff.png"], ["monial_emblem", "./assets/ui_monialemblem.png"], ["monial_potion", "./assets/ui_monialpotion.png"], ["monial_staff_raw", "./assets/ui_woodenstaff.png"], ["monial_staff", "./assets/ui_monialstaff.png"], ["monial_dagger", "./assets/ui_monialdagger.png"], ["monial_book", "./assets/ui_monialbook.png"],   // update 75
    ["hammer", "./assets/ui_hammer.png"], ["broken_hook", "./assets/ui_brokenhook.png"],
    ["lit_torch", "./assets/ui_torch.png"], ["wolf_tooth", "./assets/ui_wolftooth.png"],
    ["crossbow", "./assets/ui_crossbow.png"], ["arrow", "./assets/ui_arrow.png"],
    ["silver_arrow", "./assets/ui_silverarrow.png"], ["feather", "./assets/ui_feather.png"],
    ["pestle", "./assets/ui_pestle.png"], ["silver_dust", "./assets/ui_silverdust.png"],
    ["chocolate", "./assets/ui_chocolate.png"], ["death_compass", "./assets/ui_deathcompass.png"],
    ["scroll_spear", "./assets/ui_scroll_spear.png"], ["scroll_arrows", "./assets/ui_scroll_arrows.png"],
    ["scroll_silver_arrows", "./assets/ui_scroll_silver.png"], ["scroll_pestle", "./assets/ui_scroll_pestle.png"],
    ["scroll_climb", "./assets/ui_scroll_climb.png"], ["scroll_crossbow_use", "./assets/ui_scroll_crossbow.png"],
    // update 29: Dirk's farm
    ["cooked_beef", "./assets/ui_cookedbeef.png"], ["blueberries", "./assets/ui_blueberries.png"],
    ["raw_beef", "./assets/ui_rawbeef.png"],   // update 30
    ["lemon", "./assets/ui_lemon.png"], ["bowl", "./assets/ui_bowl.png"],
    ["bowl_milk", "./assets/ui_bowlmilk.png"], ["bowl_yogurt", "./assets/ui_bowlyogurt.png"],
    ["bowl_yogurt_blueberries", "./assets/ui_bowlyogurtberries.png"], ["scroll_yogurt", "./assets/ui_scroll_yogurt.png"],
    // update 35: Elisia
    ["trex_dagger", "./assets/ui_trexdagger.png"], ["holy_water", "./assets/ui_holywater.png"],
    ["unholy_water", "./assets/ui_unholywater.png"], ["unholy_tiara", "./assets/ui_unholytiara.png"],
    ["water_bottle", "./assets/ui_waterbottle.png"],   // update 36
    ["imp_tooth", "./assets/ui_imptooth.png"], ["imp_dagger", "./assets/ui_impdagger.png"],   // update 38
    // update 39: Eternius City
    ["fossil", "./assets/ui_fossil.png"], ["gold_statuette", "./assets/ui_statuette.png"], ["vault_key", "./assets/ui_vaultkey.png"],
    // update 81: Skull Valley
    ["raw_pachy", "./assets/ui_rawpachy.png"], ["cooked_pachy", "./assets/ui_cookedpachy.png"], ["pachy_skull", "./assets/ui_pachyskull.png"], ["fossil_vein", "./assets/ui_fossilvein.png"], ["bone", "./assets/ui_bone.png"], ["majunga_tooth", "./assets/ui_majungatooth.png"],
    ["amber_amulet", "./assets/ui_amberamulet.png"], ["bone_whistle", "./assets/ui_bonewhistle.png"], ["fossil_pickaxe", "./assets/ui_fossilpickaxe.png"], ["collector_box", "./assets/ui_collectorbox.png"], ["spade", "./assets/ui_spade.png"],
    ["amber", "./assets/ui_amber.png"], ["bone_spear", "./assets/ui_bonespear.png"], ["amber_spear", "./assets/ui_amberspear.png"], ["amber_spear_ench", "./assets/ui_amberspear_ench.png"], ["amber_lantern", "./assets/ui_amberlantern.png"], ["grey_cloak", "./assets/ui_greycloak.png"], ["garlic_bread", "./assets/ui_garlicbread.png"], ["pinanga", "./assets/ui_pinanga.png"],   // update 82
    ["fossil_dickinsonia", "./assets/ui_f_dickinsonia.png"], ["fossil_trilobite", "./assets/ui_f_trilobite.png"], ["fossil_anomalocaris", "./assets/ui_f_anomalocaris.png"], ["fossil_eurypterid", "./assets/ui_f_eurypterid.png"], ["fossil_dunkleosteus", "./assets/ui_f_dunkleosteus.png"],
    ["fossil_ammonite", "./assets/ui_f_ammonite.png"], ["fossil_eoraptor", "./assets/ui_f_eoraptor.png"], ["fossil_archaeopteryx", "./assets/ui_f_archaeopteryx.png"], ["fossil_velociraptor", "./assets/ui_f_velociraptor.png"], ["fossil_megalodon", "./assets/ui_f_megalodon.png"],
    ["et_dagger", "./assets/ui_etdagger.png"], ["et_sword", "./assets/ui_etsword.png"], ["et_spear", "./assets/ui_etspear.png"],
    // update 99: the Tethys Swamp
    ["horsetail_shoots", "./assets/ui_horsetail.png"], ["bary_claw", "./assets/ui_baryclaw.png"], ["raw_bary", "./assets/ui_rawbary.png"], ["cooked_bary", "./assets/ui_cookedbary.png"],
    ["raw_char", "./assets/ui_rawchar.png"], ["cooked_char", "./assets/ui_cookedchar.png"], ["ectrecial_crystal", "./assets/ui_ectrecial.png"], ["deino_feather", "./assets/ui_deinofeather.png"], ["sleeping_bag", "./assets/ui_sleepingbag.png"], ["ember_flask", "./assets/ui_emberflask.png"], ["raw_lepidotes", "./assets/ui_rawlepidotes.png"], ["cooked_lepidotes", "./assets/ui_cookedlepidotes.png"], ["edmonto_egg", "./assets/ui_edmontoegg.png"],
    ["data_drive_1", "./assets/ui_datadrive.png"], ["data_drive_2", "./assets/ui_datadrive.png"], ["data_drive_3", "./assets/ui_datadrive.png"], ["data_drive_4", "./assets/ui_datadrive.png"], ["data_drive_5", "./assets/ui_datadrive.png"],
    // update 63: the mine, the fishing stall, the deep trees
    ["pickaxe", "./assets/ui_pickaxe.png"], ["et_pickaxe", "./assets/ui_etpickaxe.png"], ["emerald", "./assets/ui_emerald.png"], ["bait", "./assets/ui_bait.png"], ["golden_apple", "./assets/ui_goldenapple.png"], ["green_apple", "./assets/ui_greenapple.png"],
    // update 69: the forest, the witch, the potions
    ["mushroom", "./assets/ui_mushroom.png"], ["yellow_flower", "./assets/ui_yellowflower.png"], ["white_flower", "./assets/ui_whiteflower.png"], ["rosemary", "./assets/ui_rosemary.png"], ["belladonna", "./assets/ui_belladonna.png"], ["aloe_vera", "./assets/ui_aloe.png"], ["valerian", "./assets/ui_valerian.png"], ["emberleaf", "./assets/ui_emberleaf.png"], ["voidbloom", "./assets/ui_voidbloom.png"],
    ["beetle_shell", "./assets/ui_beetleshell.png"], ["crushed_shell", "./assets/ui_crushedshell.png"], ["bat_wing", "./assets/ui_batwing.png"], ["crushed_mushroom", "./assets/ui_crushedmushroom.png"], ["crushed_horn", "./assets/ui_crushedhorn.png"], ["raw_meganeura", "./assets/ui_rawmeganeura.png"], ["cooked_meganeura", "./assets/ui_cookedmeganeura.png"], ["poison_sac", "./assets/ui_poisonsac.png"], ["werewolf_eye", "./assets/ui_werewolfeye.png"],
    ["vial", "./assets/ui_vial.png"], ["vial_water", "./assets/ui_vial_water.png"], ["potion_starvation", "./assets/ui_potion_starvation.png"], ["potion_healing", "./assets/ui_potion_healing.png"], ["potion_energy", "./assets/ui_potion_energy.png"], ["potion_antidote", "./assets/ui_potion_antidote.png"], ["potion_predator", "./assets/ui_potion_predator.png"], ["potion_dread", "./assets/ui_potion_dread.png"], ["potion_thickskin", "./assets/ui_potion_thickskin.png"],
    ["potion_silence", "./assets/ui_potion_silence.png"], ["potion_stamina", "./assets/ui_potion_stamina.png"], ["potion_regen", "./assets/ui_potion_regen.png"], ["potion_superantidote", "./assets/ui_potion_superantidote.png"], ["potion_immortal", "./assets/ui_potion_immortal.png"], ["potion_nightvision", "./assets/ui_potion_nightvision.png"], ["potion_invis", "./assets/ui_potion_invis.png"],
    ["battery", "./assets/ui_battery.png"], ["terminal_wet", "./assets/ui_terminal_wet.png"], ["terminal_dry", "./assets/ui_terminal.png"],   // update 101: the Dinosaur Terminal and its batteries
  ].map(async ([id, url]) => {
    const im = await loadImage(url);
    if (!im) { icons[id] = fallbackIcon(id); return; }
    const cnv = document.createElement("canvas");
    cnv.width = cnv.height = 128;
    const ctx = cnv.getContext("2d");
    ctx.drawImage(im, 0, 0, 128, 128);
    // icons keyed OFFLINE ship with transparent corners — re-keying them
    // would eat any blue in the art itself (ask the super energy drink)
    const c = ctx.getImageData(0, 0, 1, 1).data[3] + ctx.getImageData(127, 0, 1, 1).data[3]
      + ctx.getImageData(0, 127, 1, 1).data[3] + ctx.getImageData(127, 127, 1, 1).data[3];
    if (c > 0) chromaKey(ctx, 128, 128);
    icons[id] = cnv;
  }));
  // the BURNING torch shares the torch art — plus a live flame glow, so the
  // two torches never look like the same item in a slot
  if (icons.lit_torch) {
    const ctx = icons.lit_torch.getContext("2d");
    const gr = ctx.createRadialGradient(70, 26, 4, 70, 26, 44);
    gr.addColorStop(0, "rgba(255,225,130,.95)");
    gr.addColorStop(0.4, "rgba(255,155,45,.55)");
    gr.addColorStop(1, "rgba(255,120,20,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 128, 128);
  }
}

// Remove the blue key background (including anti-aliased edges).
function chromaKey(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const blueness = b - Math.max(r, g);
    if (blueness > 60) p[i + 3] = 0;
    else if (blueness > 25) p[i + 3] = Math.round(255 * (1 - (blueness - 25) / 35));
  }
  ctx.putImageData(d, 0, 0);
}

function fallbackIcon(id) {
  const colors = {
    bandage: "#d8d4c8", energy_drink: "#b06a2c", apple: "#a8422d",
    raw_pork: "#c4838a", cooked_pork: "#8a5a34", raw_chicken: "#d9c3ad",
    cooked_chicken: "#a3702f", egg: "#e0d6b8", cooked_eggs: "#d8b04c",
    raw_wolf: "#7a3d42", cooked_wolf: "#5c3a26", wolf_fur: "#8a8d90", wolf_tooth: "#e8e2d2", knife: "#9aa0a6",
    silver_dagger: "#c9ced4", fur_cloak: "#6e7173", spear: "#8a6f4a",
    rope: "#a08a5c", branch: "#6e5636", tinderbox: "#7a7d80", fishing_rod: "#8a6f4a",
    raw_fish: "#7a97a0", cooked_fish: "#a3702f", machete: "#aab0b6", torch: "#c98a3a",
    wine: "#5c2431", croc_skin: "#5a6b42",
    raw_trex: "#a85a4e", cooked_trex: "#7a4a26", trex_tooth: "#ded8c4",
    super_energy_drink: "#3a6ac8", axe: "#8a8f96", needle: "#c9ced4",
    thread: "#8a6f4a", wolf_bag: "#7d8083", goggles: "#4a7a3a", lit_torch: "#e8a040",
    raw_goat: "#b06a5e", cooked_goat: "#96662e", goat_horn: "#a89880",
    ectrecial_crystal: "#a646ff", raw_char: "#e8a0a8", cooked_char: "#a8622e", climbing_anchor: "#9aa0a6", silver_bar: "#d4d9de", silver_ore: "#8a8f94", leather_gloves: "#8a5a2a", silver_dagger_plain: "#a8adb2", evil_dagger: "#2a1c22", mystic_apple: "#3a60ff", monial_map: "#c8b080", starflower: "#8fb0ff", magic_mushroom: "#7a8cff", void_bloom: "#8a40c0", moonstone: "#d8e0ff", infial_belladonna: "#c03040", moonfish: "#c8d4e8", cooked_moonfish: "#b08a50", wooden_staff: "#6a4a2a", monial_emblem: "#cfd6ff", monial_potion: "#6a70ff", monial_staff_raw: "#7a5a3a", monial_staff: "#8fa0ff", monial_dagger: "#b0c0ff", monial_book: "#6a4a30",
    hammer: "#7a7d80", broken_hook: "#8a6f5a",
    crossbow: "#5a4a36", arrow: "#8a6f4a", silver_arrow: "#c9ced4",
    feather: "#e0dcd0", deino_feather: "#a8622e", sleeping_bag: "#5a7a4a", ember_flask: "#e8742a", pestle: "#8a8d86", silver_dust: "#d4d9de",
    chocolate: "#5c3a26", death_compass: "#7a6a4a",
    scroll_spear: "#c9b98a", scroll_arrows: "#c9b98a", scroll_silver_arrows: "#c9ced4",
    scroll_pestle: "#c9b98a", scroll_climb: "#9ab06a", scroll_crossbow_use: "#c9a06a",
    cooked_beef: "#7a4a26", raw_beef: "#a8303a", blueberries: "#3a4a8c", lemon: "#d8c23a", bowl: "#a08a5c",
    bowl_milk: "#e8e4d8", bowl_yogurt: "#ece6d4", bowl_yogurt_blueberries: "#8a7aa8", scroll_yogurt: "#e0d8b0", pickaxe: "#6a6a70", et_pickaxe: "#d9ad2e", emerald: "#2fd27a", bait: "#8a6a4a", golden_apple: "#e8b830", green_apple: "#7cc43a", mushroom: "#c8743a", yellow_flower: "#e8d040", white_flower: "#eeeeee", rosemary: "#6a8a6a", belladonna: "#3a4a2a", aloe_vera: "#5aa84a", valerian: "#9aa86a", emberleaf: "#e86a2a", voidbloom: "#4a2a6a", beetle_shell: "#3a2a1a", crushed_shell: "#4a3a2a", bat_wing: "#5a4a40", crushed_mushroom: "#c8b090", crushed_horn: "#d8d0c0", raw_meganeura: "#c8d8c0", cooked_meganeura: "#b88a4a", poison_sac: "#7ab84a", werewolf_eye: "#e8c040", vial: "#c8d8e8", vial_water: "#b8d8f0",
    trex_dagger: "#e8dcc4", holy_water: "#f0e2b0", unholy_water: "#4a1018", unholy_tiara: "#3a3438",
    imp_tooth: "#3a3a3c", imp_dagger: "#2c2c30",
    fossil: "#b09a78", gold_statuette: "#e0b230", vault_key: "#d9ad2e", et_dagger: "#e0b230", et_sword: "#e0b230", et_spear: "#e0b230",   // update 39
    water_bottle: "#5a3a22",
    raw_pachy: "#8a2a34", cooked_pachy: "#6a4026", pachy_skull: "#d8d0bc", fossil_vein: "#9a8c74", bone: "#e4ddc8", majunga_tooth: "#d2c8a8", amber_amulet: "#d89020", bone_whistle: "#e8e2d0", fossil_pickaxe: "#b0a080", collector_box: "#7a5a38", spade: "#6a6a70",   // update 81
    amber: "#e89a30", bone_spear: "#d8d0b8", amber_spear: "#e0b060", amber_spear_ench: "#ffc060", amber_lantern: "#f0a040", grey_cloak: "#7a7a80", garlic_bread: "#d8a850", pinanga: "#e2501c",   // update 82
  };
  const cnv = document.createElement("canvas");
  cnv.width = cnv.height = 128;
  const ctx = cnv.getContext("2d");
  ctx.fillStyle = colors[id] || "#888";
  ctx.beginPath(); ctx.roundRect(20, 20, 88, 88, 16); ctx.fill();
  ctx.fillStyle = "#0d0f0a"; ctx.font = "bold 52px sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText((STR.items[id]?.name || id)[0].toUpperCase(), 64, 68);
  return cnv;
}

export function iconUrl(id) {
  const c = icons[id];
  return c ? c.toDataURL() : "";
}

// ---- inventory (also used for the personal storage chest) ----
export class Inventory {
  // stackMax is PER inventory: your pack holds 10 a slot (20 with the wolf
  // bag on your back), a storage chest swallows 100
  constructor(size = CFG.player.slots, stackMax = CFG.player.stackMax) {
    this.slots = new Array(size).fill(null); // {id, count}
    this.sel = 0;
    this.stackMax = stackMax;
  }
  add(id, count = 1) {
    // stack first
    for (const s of this.slots) {
      if (s && s.id === id && s.count < this.stackMax) {
        const take = Math.min(count, this.stackMax - s.count);
        s.count += take; count -= take;
        if (count <= 0) return true;
      }
    }
    for (let i = 0; i < this.slots.length; i++) {
      if (!this.slots[i]) {
        const take = Math.min(count, this.stackMax);
        this.slots[i] = { id, count: take }; count -= take;
        if (count <= 0) return true;
      }
    }
    return count <= 0;
  }
  has(id) { return this.slots.some((s) => s && s.id === id); }
  count(id) { return this.slots.reduce((n, s) => n + (s && s.id === id ? s.count : 0), 0); }   // update 39
  remove(id, n = 1) { while (n-- > 0 && this.removeOne(id)) { /* one at a time */ } }
  removeOne(id) {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s && s.id === id) {
        s.count--; if (s.count <= 0) this.slots[i] = null;
        return true;
      }
    }
    return false;
  }
  selected() { return this.slots[this.sel]; }
  // move slot a onto slot b: same item merges (up to a full stack), else swap
  move(a, b) {
    if (a === b) return;
    const A = this.slots[a], B = this.slots[b];
    if (A && B && A.id === B.id) {
      const take = Math.min(this.stackMax - B.count, A.count);
      B.count += take; A.count -= take;
      if (A.count <= 0) this.slots[a] = null;
    } else {
      this.slots[a] = B;
      this.slots[b] = A;
    }
  }
  consumeSelected() {
    const s = this.slots[this.sel];
    if (!s) return null;
    const id = s.id;
    s.count--; if (s.count <= 0) this.slots[this.sel] = null;
    return id;
  }
  firstRaw() {
    for (const s of this.slots) if (s && CFG.cookMap[s.id]) return s.id;
    return null;
  }
}
