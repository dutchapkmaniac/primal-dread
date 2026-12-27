// update 104: the GREEN MOUNTAINS in the north-west corner - every number of the biome (mountain_shape.js turns them into ground,
// highlands.js builds what stands on it). The line is the one the user drew on the map (26 Dec 2026), traced from his picture.
export const HIGHLANDS = {
  edge: 1802,            // the corner the line closes on: 40 m past the world's edge, so the range runs on behind the last step you can take
  step: 5,               // the forest's own ground grid - the two meshes share their nodes along the line (no seam)
  foot: 45,              // the rise grows from nothing over this many metres inside the line (the foothills)
  steep: 0.95, steepHigh: 0.5,   /* over 0.95 a slope is a rock face nobody walks up; on the bare high rock 0.5 already is */
  steepAnchor: 1.73,     /* update 109: with two climbing anchors in hand you climb every green side (to 60 degrees, where the ground turns to bare rock); the high rock and the snow stop you as before */
  /* update 109: nobody may be able to walk INTO a place and not OUT of it (down a steep side is allowed, up is not: the user was caught in a bowl at the west edge). These are the steep triangles the PLAYER may walk up after all - every steep side inside the seven such places (the bowl at the west edge and six strips along the world's west and south edge) (cell i, cell j, bits; work/u109/pg_open.js works the list out and proves none is left). Only the walking rule reads it (the player's and the animals', so a dinosaur gets out too); everything planted or spawned reads the steep ground as before. */
  open109: { walk: [-353,-353,2,-352,-353,3,-351,-353,3,-350,-353,3,-349,-353,3,-348,-353,3,-347,-353,1,-346,-353,2,-345,-353,1,-344,-353,2,-343,-353,3,-342,-353,1,-329,-353,3,-328,-353,3,-327,-353,3,-326,-353,3,-325,-353,3,-324,-353,3,-323,-353,3,-322,-353,3,-321,-353,3,-320,-353,3,-319,-353,3,-318,-353,3,-317,-353,3,-316,-353,3,-315,-353,1,-353,-352,3,-352,-352,3,-351,-352,3,-350,-352,3,-349,-352,3,-348,-352,3,-345,-352,2,-344,-352,1,-329,-352,2,-328,-352,3,-327,-352,3,-326,-352,3,-325,-352,3,-324,-352,3,-323,-352,3,-322,-352,3,-321,-352,3,-320,-352,3,-319,-352,3,-318,-352,3,-317,-352,1,-316,-352,1,-353,-351,3,-352,-351,3,-351,-351,3,-350,-351,3,-349,-351,3,-325,-351,1,-324,-351,1,-323,-351,1,-322,-351,1,-321,-351,1,-320,-351,1,-319,-351,1,-318,-351,1,-353,-350,3,-352,-350,3,-351,-350,3,-350,-350,3,-353,-349,3,-352,-349,3,-351,-349,3,-350,-349,1,-353,-348,3,-352,-348,2,-353,-347,3,-352,-347,3,-351,-347,2,-353,-346,3,-352,-346,3,-351,-346,3,-353,-345,3,-352,-345,3,-351,-345,1,-353,-344,1,-352,-344,3,-353,-343,1,-352,-343,3,-352,-342,3,-351,-342,2,-353,-341,2,-352,-341,3,-351,-341,3,-353,-340,3,-352,-340,3,-351,-340,3,-353,-339,3,-352,-339,3,-351,-339,3,-353,-338,3,-352,-338,3,-351,-338,1,-353,-337,3,-352,-337,3,-351,-337,1,-353,-336,3,-352,-336,3,-353,-335,3,-352,-335,3,-353,-334,3,-352,-334,3,-353,-333,3,-352,-333,3,-351,-333,1,-353,-332,3,-352,-332,3,-351,-332,1,-353,-331,3,-352,-331,3,-351,-331,3,-353,-330,3,-352,-330,3,-351,-330,3,-353,-329,3,-352,-329,3,-351,-329,3,-353,-328,3,-352,-328,3,-351,-328,3,-350,-328,1,-353,-327,3,-352,-327,3,-351,-327,3,-353,-326,1,-352,-326,3,-351,-326,3,-352,-325,3,-351,-325,3,-353,-324,2,-352,-324,3,-351,-324,3,-353,-323,3,-352,-323,3,-351,-323,1,-353,-322,3,-352,-322,1,-353,-321,3,-353,-320,1,-353,-312,3,-352,-312,3,-353,-311,3,-352,-311,3,-351,-311,1,-353,-310,3,-352,-310,3,-351,-310,3,-353,-309,3,-352,-309,3,-351,-309,3,-350,-309,3,-353,-308,3,-352,-308,3,-351,-308,3,-350,-308,3,-349,-308,3,-348,-308,2,-353,-307,3,-352,-307,3,-351,-307,3,-350,-307,3,-349,-307,3,-348,-307,3,-347,-307,3,-353,-306,3,-352,-306,3,-351,-306,3,-350,-306,3,-349,-306,3,-348,-306,3,-347,-306,3,-353,-305,3,-352,-305,3,-349,-305,3,-348,-305,3,-347,-305,3,-347,-304,3,-346,-304,2,-349,-303,2,-348,-303,2,-347,-303,3,-346,-303,1,-350,-302,2,-349,-302,3,-348,-302,3,-347,-302,3,-351,-301,2,-350,-301,3,-349,-301,3,-348,-301,3,-347,-301,3,-352,-300,2,-351,-300,3,-350,-300,3,-349,-300,3,-348,-300,3,-347,-300,3,-346,-300,1,-352,-299,2,-351,-299,3,-350,-299,3,-349,-299,3,-348,-299,3,-347,-299,3,-346,-299,1,-352,-298,3,-351,-298,3,-350,-298,3,-349,-298,3,-348,-298,3,-347,-298,3,-346,-298,3,-352,-297,3,-351,-297,3,-350,-297,3,-349,-297,3,-348,-297,3,-347,-297,3,-346,-297,3,-345,-297,1,-352,-296,1,-351,-296,3,-350,-296,3,-349,-296,3,-348,-296,1,-347,-296,1,-346,-296,3,-345,-296,3,-344,-296,3,-352,-295,3,-351,-295,3,-350,-295,3,-349,-295,1,-345,-295,3,-344,-295,3,-343,-295,1,-353,-294,2,-352,-294,3,-351,-294,3,-350,-294,3,-345,-294,3,-344,-294,3,-343,-294,1,-353,-293,2,-352,-293,3,-351,-293,3,-350,-293,3,-345,-293,3,-344,-293,3,-353,-292,3,-352,-292,3,-351,-292,3,-350,-292,3,-347,-292,2,-346,-292,3,-345,-292,3,-344,-292,3,-353,-291,1,-352,-291,3,-351,-291,3,-350,-291,3,-349,-291,3,-348,-291,2,-347,-291,3,-346,-291,3,-345,-291,1,-344,-291,1,-353,-290,3,-352,-290,3,-351,-290,3,-350,-290,3,-349,-290,3,-348,-290,3,-347,-290,3,-346,-290,3,-345,-290,1,-353,-289,3,-352,-289,3,-351,-289,3,-350,-289,3,-349,-289,3,-348,-289,3,-353,-288,3,-352,-288,3,-351,-288,3,-350,-288,3,-349,-288,1,-353,-287,3,-352,-287,3,-351,-287,3,-350,-287,3,-349,-287,1,-353,-286,3,-352,-286,3,-351,-286,3,-350,-286,3,-353,-285,3,-352,-285,3,-351,-285,1,-353,-284,3,-352,-284,1,-353,-283,1,-353,-271,2,-353,-270,3,-352,-270,1,-353,-269,1,-353,-203,2,-353,-202,1,-352,-199,2,-353,-198,2,-352,-198,3,-353,-197,3,-352,-197,3,-353,-196,3,-352,-196,3,-351,-196,3,-350,-196,1,-353,-195,3,-352,-195,3,-351,-195,3,-350,-195,3,-353,-194,3,-352,-194,3,-351,-194,3,-350,-194,3,-349,-194,3,-353,-193,3,-352,-193,3,-351,-193,3,-350,-193,3,-349,-193,3,-348,-193,1,-353,-192,3,-352,-192,3,-351,-192,3,-349,-192,3,-348,-192,3,-347,-192,1,-353,-191,3,-352,-191,3,-351,-191,3,-349,-191,2,-348,-191,1,-353,-190,3,-352,-190,3,-351,-190,3,-350,-190,2,-349,-190,3,-348,-190,1,-353,-189,3,-352,-189,3,-351,-189,3,-350,-189,3,-349,-189,3,-353,-188,3,-352,-188,3,-351,-188,3,-350,-188,3,-349,-188,3,-353,-187,1,-352,-187,3,-351,-187,3,-350,-187,3,-349,-187,3,-352,-186,3,-351,-186,3,-350,-186,3,-349,-186,1,-352,-185,3,-351,-185,3,-350,-185,3,-349,-185,1,-352,-184,3,-351,-184,3,-350,-184,3,-349,-184,1,-352,-183,3,-351,-183,3,-350,-183,3,-349,-183,1,-353,-182,2,-352,-182,3,-351,-182,3,-350,-182,3,-353,-181,3,-352,-181,3,-351,-181,3,-353,-180,3,-352,-180,3,-351,-180,3,-353,-179,3,-352,-179,3,-351,-179,1,-353,-178,3,-352,-178,3,-353,-177,3,-352,-177,3,-353,-176,3,-352,-176,3,-353,-175,3,-352,-175,3,-353,-174,1], anchor: [-352,-205,3,-352,-204,3,-351,-204,2,-353,-203,2,-352,-203,1,-351,-203,1,-353,-202,3,-353,-201,1] },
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
    { id: "ice_lab", x: -1745, z: -1596, r: 15, blend: 9, y: 141.5 }, { id: "ice_lake", x: -1704, z: -1594, r: 18, blend: 10, y: 144 }, { id: "camp3", x: -1646, z: -1560, r: 8, blend: 8, y: 127 },
    /* update 110: three snow camps and three frozen lakes on other mountains - small shelves cut into the slope, each on a spot where no pine, rock or flower stands inside r + blend */
    { id: "camp4", x: -1706, z: -1430, r: 7, blend: 6.5, y: 105.1 }, { id: "camp5", x: -1490, z: -1026, r: 6.5, blend: 6, y: 69.1 }, { id: "camp6", x: -1586, z: -1202, r: 7, blend: 5.9, y: 102.6 },
    { id: "lake2", x: -1682, z: -1066, r: 15, blend: 9.5, y: 88.2 }, { id: "lake3", x: -1158, z: -1034, r: 18, blend: 10, y: 86.2 }, { id: "lake4", x: -1598, z: -694, r: 16, blend: 10.5, y: 77.3 }],
  /* update 107: the pass from Sanne's third camp up to the frozen lake - a way cut through the ridge, 9 m wide, climbing evenly */
  ways106: [{ id: "ice_pass", w: 9, blend: 8, pts: [[-1654, -1560, 127], [-1665, -1565, 131.7], [-1680, -1577, 139.1], [-1689, -1586, 144]] }],
  // update 107: the Ice Shelf - the saddle between the two highest mountains lies under snow (only the LOOK of the ground changes:
  // the snow line the dice planted by stays where it was). under: how far below the ground the snow line is pulled inside it
  icefield: { x: -1695, z: -1586, rx: 105, rz: 50, soft: 0.36, wobble: 0.3, under: 30 },
  /* update 110: six more snowfields (white for about 75 m around), each laid where the most ground can be walked near its camp or lake, none nearer than 100 m to a place that was green */
  icefields110: [{ x: -1678, z: -1434, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 }, { x: -1498, z: -994, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 }, { x: -1610, z: -1226, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 },
    { x: -1690, z: -1098, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 }, { x: -1126, z: -1026, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 }, { x: -1626, z: -710, rx: 88, rz: 88, soft: 0.36, wobble: 0.3 }],
  // update 106: what lives and lies in the green mountains (highlands_life.js)
  // update 107: the Ice Shelf (highlands_snow.js). Every spot named here was searched first: no pine, rock or flower stands on it
  snow: {
    camp3: { x: -1646, z: -1560, yaw: 0.6, safeR: 8 },
    lake: { x: -1704, z: -1594, r: 14.5, rimW: 3, crackWalk: 1.5, crackRun: 0.4, dmg: 15, chill: 45, soak: 60, holeR: 1.7, chest: [1.5, -1.0] },   /* rimW: the thick white ice along the shore; seconds of walking / running before the thin ice breaks; soak: seconds you stay wet */
    lab: { x: -1745, z: -1596 }, cache: { x: -1755, z: -1595 }, yutyHome: { x: -1682, z: -1548 },
    /* update 110: six more snowfields on other mountains. Three more camps (safe, a fire, a bed) and three more frozen lakes (thin in the middle, a chest frozen in), each on its own shelf (flats106); and where the eight new animals live (each settles on the nearest ground with room to walk) */
    camps110: [{ id: "snow_camp4", x: -1706, z: -1430, yaw: 2.1, safeR: 6.5 }, { id: "snow_camp5", x: -1490, z: -1026, yaw: 4.2, safeR: 6 }, { id: "snow_camp6", x: -1586, z: -1202, yaw: 0.9, safeR: 6.5 }],
    lakes110: [{ id: "frozen_lake2", x: -1682, z: -1066, r: 11.5, chest: [1.2, -0.8, 0.7] }, { id: "frozen_lake3", x: -1158, z: -1034, r: 14.5, chest: [-1.4, 1.0, 2.2] }, { id: "frozen_lake4", x: -1598, z: -694, r: 12.5, chest: [0.9, 1.3, 4.0] }],
    beasts110: [["yuty", -1661, -1436], ["yuty", -1520, -975], ["cryo", -1476, -990], ["yuty", -1640, -1222], ["cryo", -1606, -1256], ["cryo", -1695, -1125], ["cryo", -1100, -1020], ["cryo", -1650, -722]],   /* a tracker on each camp's field, a crested hunter on each lake's, and one more of those on the two widest camp fields */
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
