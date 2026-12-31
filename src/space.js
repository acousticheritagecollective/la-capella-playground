// Plan of the chapel (metres). three.js axes: x across, y up, z along the nave (entrance -z, end wall +z).
export const NAVE = { x: 4.55, z: 18.965, spring: 5.25, rise: 5.45 };
const dz = 0.235;
const L = [[16.37,1.72],[11.94,2.05],[7.03,2.05],[2.17,2.02],[-2.55,2.05],[-7.3,2.05],[-12.08,2.05],[-16.6,1.75]];
const R = [[16.36,1.72],[11.91,2.04],[7.12,2.04],[2.35,2.0],[-2.385,2.0],[-7.15,2.04],[-11.97,2.04],[-16.5,1.75]];
// rectangles of air: [x0, x1, z0, z1, floor height]
export const AIR = [
  [-4.55, 4.55, -18.965, 18.965, 0],
  ...L.map(([c, r], i) => [-5.2, -4.55, c - r + dz, c + r + dz, (i === 3 || i === 4) ? 0.15 : 0]),
  ...R.map(([c, r]) => [4.55, 5.2, c - r + dz, c + r + dz, 0]),
  [-9.05, -5.2, 0.335, 4.515, 0.30],
  [-11.25, -9.05, 0.925, 3.605, 0.42],
  [-11.1, -5.2, -4.465, -0.065, 0.30],
];
export const PARTITION = [[-4.55, -1.2, -9.7, -9.05], [1.18, 4.55, -9.7, -9.05]];
export const state = { partition: false };
const inR = (r, x, z) => x >= r[0] - 1e-3 && x <= r[1] + 1e-3 && z >= r[2] - 1e-3 && z <= r[3] + 1e-3;
export function inside(x, z) {
  if (state.partition && PARTITION.some(r => inR(r, x, z))) return false;
  return AIR.some(r => inR(r, x, z));
}
export function fits(x, z, rad) {
  if (!inside(x, z)) return false;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (!inside(x + rad * Math.cos(a), z + rad * Math.sin(a))) return false; }
  return true;
}
export function floorAt(x, z) { let h = 0; for (const r of AIR) if (inR(r, x, z)) h = Math.max(h, r[4]); if (x < -4.98 && h === .15) h = .3; return h; }
// Share of the straight path between two points that runs through masonry (0 = line of sight)
export function blocked(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(d / 0.2)); let c = 0;
  for (let i = 1; i < n; i++) { const t = i / n; if (!inside(ax + (bx - ax) * t, az + (bz - az) * t)) c++; }
  return Math.min(1, c * (d / n) / 0.35);
}
// User-facing coordinates: X to the right and Y forward when facing the end wall, Z up. Origin: centre of the nave floor.
export const toUser = v => ({ x: -v.x, y: v.z, z: v.y });
export const fromUser = u => ({ x: -u.x, y: u.z, z: u.y });
