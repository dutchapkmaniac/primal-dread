// update 104: the GREEN MOUNTAINS in the north-west corner - every number of the biome (mountain_shape.js turns them into ground,
// highlands.js builds what stands on it). The line is the one the user drew on the map (26 Dec 2026), traced from his picture.
export const HIGHLANDS = {
  edge: 1802,            // the corner the line closes on: 40 m past the world's edge, so the range runs on behind the last step you can take
  step: 5,               // the forest's own ground grid - the two meshes share their nodes along the line (no seam)
  foot: 45,              // the rise grows from nothing over this many metres inside the line (the foothills)
  steep: 0.95, steepHigh: 0.5,   /* over 0.95 a slope is a rock face nobody walks up; on the bare high rock 0.5 already is */
            // a cell steeper than this is rock: nothing walks UP it
  line: [
    [-1272, -1802], [-1248, -1740], [-1215, -1727], [-1219, -1684], [-1209, -1636], [-1171, -1604], [-1117, -1582],
    [-1069, -1582], [-1022, -1574], [-975, -1562], [-937, -1533], [-921, -1495], [-936, -1452], [-970, -1419],
    [-998, -1378], [-995, -1329], [-952, -1304], [-914, -1273], [-897, -1235], [-913, -1195], [-944, -1159],
    [-960, -1123], [-966, -1074], [-952, -1025], [-952, -976], [-957, -931], [-981, -888], [-1022, -855],
    [-1069, -840], [-1117, -835], [-1165, -833], [-1211, -827], [-1250, -825], [-1290, -796], [-1330, -766],
    [-1360, -724], [-1383, -672], [-1395, -623], [-1409, -582], [-1432, -537], [-1453, -509], [-1487, -473],
    [-1517, -454], [-1563, -430], [-1612, -408], [-1653, -401], [-1704, -395], [-1744, -421], [-1802, -434]
  ],
  // the upland: the land climbs k metres per metre away from the line, up to a high plain; the peaks stand on it
  upland: { k: 0.15, max: 40 }, ridge: { size: 150, cut: 0.4, cut2: 0.14 }, swell: 13, trailGrade: 0.27, warp: 70,
  // the peaks: h = the height of the top, r = how wide, pow shapes the flank. snow lies above snowY
  peaks: [
    /* the west and north range: the giants */
    { id: "spire",  x: -1668, z: -1668, h: 255, r: 310, pow: 2.0 },
    { id: "nn",     x: -1500, z: -1700, h: 185, r: 210, pow: 1.8 },
    { id: "north",  x: -1335, z: -1630, h: 160, r: 200, pow: 1.7 },
    { id: "west",   x: -1705, z: -1335, h: 215, r: 255, pow: 1.9 },
    { id: "wmid",   x: -1640, z: -1490, h: 190, r: 190, pow: 1.8 },
    { id: "wlow",   x: -1560, z: -1250, h: 165, r: 175, pow: 1.7 },
    { id: "mine",   x: -1580, z: -1090, h: 195, r: 245, pow: 1.9 },
    { id: "wfar",   x: -1710, z: -1000, h: 175, r: 190, pow: 1.8 },
    { id: "sw",     x: -1690, z: -880, h: 170, r: 200, pow: 1.8 },
    { id: "tip",    x: -1620, z: -650, h: 130, r: 170, pow: 1.6 },
    { id: "stip",   x: -1560, z: -760, h: 140, r: 150, pow: 1.6 },
    { id: "south",  x: -1425, z: -850, h: 150, r: 195, pow: 1.7 },
    { id: "smid",   x: -1440, z: -1000, h: 135, r: 120, pow: 1.6 },
    /* the middle and the east: green mountains with a white top, round the valley, the lake and the two ways */
    { id: "portal", x: -1507, z: -1487, h: 92, r: 175, pow: 1.25, solid: true },
    { id: "lakeW",  x: -1385, z: -1235, h: 118, r: 115, pow: 1.5 },
    { id: "nlake",  x: -1230, z: -1380, h: 135, r: 150, pow: 1.6 },
    { id: "ne",     x: -1100, z: -1340, h: 120, r: 120, pow: 1.5 },
    { id: "ridgeN", x: -1140, z: -1470, h: 96, r: 90, pow: 1.0 },
    { id: "nne",    x: -1230, z: -1560, h: 125, r: 120, pow: 1.5 },
    { id: "nmid",   x: -1420, z: -1560, h: 150, r: 150, pow: 1.6 },
    { id: "se1",    x: -1040, z: -1085, h: 115, r: 120, pow: 1.5 },
    { id: "se2",    x: -1150, z: -1100, h: 130, r: 130, pow: 1.5 },
    { id: "ridgeS", x: -1185, z: -1005, h: 140, r: 160, pow: 1.6 },
    { id: "slake",  x: -1300, z: -1075, h: 135, r: 130, pow: 1.5 },
    { id: "s3",     x: -1330, z: -950, h: 145, r: 150, pow: 1.6 },
  ],
  // the valley: from the lake's outlet down to the gap in the line; its floor is level across, its sides rise away from it
  valley: { half: 40, side: 0.3, pts: [[-1222, -1215, 30.05], [-1172, -1231, 25], [-1108, -1211, 18.5], [-1042, -1231, 11.2], [-978, -1222, 4.8], [-940, -1229, 1.6], [-893, -1236, 0]] },
  lake: { x: -1262, z: -1215, r: 40, shore: 26, y: 30, depth: 5, ped: 150 },
  pond: { x: -942, z: -1229, r: 8, y: 1.45 },          // where the stream ends, before the forest
  // the cliff walls: between two of these heights the slope is cut into a bench and a riser (riserW metres wide: a rock face).
  // wobble moves the walls up and down along the mountain, so they do not ring it like the steps of a cake
  bands: { at: [] },   /* no cut benches: a big mountain is a horn - gentle at its foot, a rock face higher up (pow near 2) */
  pines: 2600,   /* pines planted on the mountain sides with the mountains' own dice, beside the ones that stand on the old forest's spots */
  mineTime: 2.6,   /* seconds of holding F on a crystal with a plain pickaxe */
  // where a climb starts (the nearest spot you can walk to) and the set place it reaches
  climbs: [{ id: "mine", flat: "mine", foot: [-1497.5, -1096] }, { id: "ledge", flat: "ledge", foot: [-1171, -1435] }],
  // chests: by the lake, in the valley, and on the ledge only the anchors reach
  chests: [{ x: -1232, z: -1253, yaw: 0.8 }, { x: -1085, z: -1195, yaw: 2.2 }, { x: -1140, z: -1470, yaw: 0.4, treasure: true }],
  // the mine's crystals: metres toward the mountain and to the right of the ledge's middle, size
  crystals: [[11.5, -6.5, 1], [10.2, -9.2, 0.85], [12.2, 6.4, 1.05], [10.4, 9.2, 0.9], [7.5, -11.2, 0.8], [7.0, 11.4, 0.95], [3.0, -12.2, 0.85], [2.2, 12.3, 0.8]],
  snowFrac: 0.81, snowMin: 100, treeFrac: 0.74, snowY: 112, rockY: 104,   /* a mountain is white over the top part of its height only (never under 98 m); pines climb to 0.74 of that line; a thin strip of grey rock lies between */
  trailW: 5, trailBlend: 9,
  // the ways up (x, z, height): levelled, the walls open round them
  trails: [
    { id: "mine",   pts: [[-1300, -1160, 33], [-1335, -1135, 38], [-1370, -1118, 45], [-1405, -1106, 53], [-1440, -1099, 62], [-1470, -1096, 70], [-1492, -1096, 72]] },
    { id: "portal", pts: [[-1305, -1268, 33], [-1336, -1310, 39], [-1372, -1346, 46], [-1400, -1390, 54], [-1428, -1426, 62], [-1456, -1456, 72], [-1486, -1452, 80], [-1482, -1478, 88], [-1500, -1488, 94.5]] },
  ],
  // set places: a level patch r wide, blended over `blend`; y null = the height the land has there
  flats: [
    { id: "camp1",  x: -1004, z: -1188, r: 12, blend: 12, y: null },
    { id: "apple1", x: -971.0, z: -1259.3, r: 4, blend: 8, y: null },
    { id: "apple2", x: -1293.1, z: -1323.9, r: 4, blend: 8, y: null },
    { id: "apple3", x: -1367.9, z: -711.8, r: 4, blend: 8, y: null },
    { id: "mineFoot", x: -1492, z: -1096, r: 6, blend: 6, y: null },
    { id: "mine",   x: -1536, z: -1094, r: 18, blend: 7, y: 138 },
    { id: "summit", x: -1507, z: -1487, r: 10, blend: 12, y: null },
    { id: "ledge",  x: -1140, z: -1470, r: 9, blend: 8, y: null },
  ],
  // update 106: set places cut into the baked ground AFTER the dice have planted everything (mountain_shape.js bake): nothing that stands moves
  flats106: [{ id: "camp2", x: -1545, z: -1672, r: 9, blend: 8, y: 125 },
    /* update 107: the Ice Shelf's three level places, each on a spot where no pine, rock or flower stood */
    { id: "ice_lab", x: -1745, z: -1596, r: 15, blend: 9, y: 141.5 }, { id: "ice_lake", x: -1704, z: -1594, r: 18, blend: 10, y: 144 }, { id: "camp3", x: -1646, z: -1560, r: 8, blend: 8, y: 127 }],
  /* update 107: the pass from Sanne's third camp up to the frozen lake - a way cut through the ridge, 9 m wide, climbing evenly */
  ways106: [{ id: "ice_pass", w: 9, blend: 8, pts: [[-1654, -1560, 127], [-1665, -1565, 131.7], [-1680, -1577, 139.1], [-1689, -1586, 144]] }],
  // update 107: the Ice Shelf - the saddle between the two highest mountains lies under snow (only the LOOK of the ground changes:
  // the snow line the dice planted by stays where it was). under: how far below the ground the snow line is pulled inside it
  icefield: { x: -1695, z: -1586, rx: 105, rz: 50, soft: 0.36, wobble: 0.3, under: 30 },
  // update 106: what lives and lies in the green mountains (highlands_life.js)
  // update 107: the Ice Shelf (highlands_snow.js). Every spot named here was searched first: no pine, rock or flower stands on it
  snow: {
    camp3: { x: -1646, z: -1560, yaw: 0.6, safeR: 8 },
    lake: { x: -1704, z: -1594, r: 14.5, rimW: 3, crackWalk: 1.5, crackRun: 0.4, dmg: 15, chill: 45, soak: 60, holeR: 1.7, chest: [1.5, -1.0] },   /* rimW: the thick white ice along the shore; seconds of walking / running before the thin ice breaks; soak: seconds you stay wet */
    lab: { x: -1745, z: -1596 }, cache: { x: -1755, z: -1595 }, yutyHome: { x: -1682, z: -1548 },
    markers: [[-1660.7, -1558.4], [-1672.1, -1565.3], [-1674.4, -1577.9], [-1689.7, -1580.8]],
    boulders: [[-1733, -1602, 1.9], [-1738, -1588, 1.7], [-1746, -1606, 2.2], [-1752, -1590, 1.8], [-1757, -1600, 2.0], [-1724, -1601, 1.6]],   /* x, z, size */
    cold: { day: 170, night: 110, storm: 2.2, soaked: 2.5, torch: 0.55, warmFire: 22, warmSafe: 8, warmFlask: 5, warmOut: 7, freezeDmg: 3, fireR: 6.5, lowAt: 30 },   /* day/night: seconds from warm to freezing; the storm, wet clothes and a torch in hand multiply the loss; warm*: what a fire, the camp, the flask and leaving the snow give back per second */
    flask: { time: 300, storm: 2, soaked: 1.5 },   /* seconds of heat; a storm and wet clothes use it up faster */
    storm: { first: 75, calm: [150, 260], blow: [55, 85], fogNear: 1.5, fogFar: 20 },
    avalanche: { sprintT: 1.0, reach: 13, rise: 5, dmg: 18, knock: 9, hitR: 9, fall: 1.0, cool: 22 },   /* seconds of sprinting under a wall (steep ground within reach metres that stands rise metres over you); seconds until the snow arrives */
  },
  life: {
    camp2: { x: -1545, z: -1672, yaw: 2.2, safeR: 11 },                         /* Sanne's second camp, on the high shelf past the last pines */
    island: { ang: 0.45, dist: 17, r: 5.5, deck: 2.3 },                          /* on the lake: the angle from its middle, how far out, how wide, how high over the water */
    bridge: { rope: 3, branch: 6, w: 1.3, sag: 0.35, inland: 3.5, stub: 4.5 },   /* what the repair costs; the deck's width and sag; where it starts on the shore; how much of a broken one still holds */
    cave: { x: -1076, z: -1444, yaw: Math.PI / 4, len: 7.5, w: 6.4, h: 3.7 },   /* a rock shelter at the foot of a rise, on a spot where no pine, rock or flower stood; yaw: the way its mouth looks */
    den: { x: -1040, z: -960 },                                                   /* where the Deinonychus pack sleeps, in the pine wood */
    leaHome: { x: -1015, z: -1250 },                                              /* where the Leaellynasaura graze, by the first camp */
  },
};
