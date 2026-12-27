// update 104: the green mountains as the WORLD sees them - one copy of the shape (mountain_shape.js), switched ON once everything
// that stood on the old ground has been carried up onto the new (highlands.js applyEdge104). The cells are the biome's from the
// start: the forest's hill mesh never draws them.
import { CFG } from "./config.js?v=109";
import { mountainShape } from "./mountain_shape.js?v=109";

let S = null, G = null, ON = false, BX = -Infinity, BZ = -Infinity, ST = 5;
const shape = () => { if (!S) { const M = CFG.highlands; S = mountainShape(M); ST = M.step; BX = S.bbox.x1 + ST; BZ = S.bbox.z1 + ST; } return S; };
export const highShape = () => shape();
export const highGrid = () => G;
export function initHighland(base) { G = shape().bake(base); return G; }
export const setHighOn = (v) => { ON = !!v && G !== null; };
export const highOn = () => ON;
export const highCell = (ix, iz) => !!CFG.highlands && shape().cell(ix, iz);
export const highCellAt = (x, z) => x < BX && z < BZ && S.cell(Math.floor(x / ST), Math.floor(z / ST));
export const inHighland = (x, z) => !!CFG.highlands && shape().inside(x, z);
export const highGround = (x, z) => G.at(x, z);
/* rock is solid: a step that ends higher on a rock face than it began is not taken (down is always allowed) */
export const highWall = (nx, nz, ox, oz, anchors) => ON && nx < BX && nz < BZ && G.wall(nx, nz, ox, oz, anchors);   /* update 109: anchors = the climber's higher limit */
