// Skyward Courier — the valley the game flies over.
//
// Terrain is an analytic height field (no data files): rolling meadows in a valley,
// a winding river, and ridges that climb into rock and snow on both sides. Missions
// tune the ridge height and water level. Runways are flat strips blended into the
// field so a landing rollout sits level. heightAt() is the single source of truth —
// rendering, physics and collision all ask it.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The valley floor wanders east-west as you fly north (toward negative z).
export function valleyCenterAt(z, world) {
  return Math.sin(z * 0.00032 + world.seed * 0.7) * 300 + Math.sin(z * 0.0011) * 60;
}

export function riverCenterAt(z, world) {
  return valleyCenterAt(z, world) + Math.sin(z * 0.00083 + 2.1) * 150 - 90;
}

function baseHeight(x, z, world) {
  const dx = x - valleyCenterAt(z, world);
  const adx = Math.abs(dx);
  // Rolling meadow on the valley floor.
  let h = 7 + Math.sin(x * 0.011 + world.seed) * 2.4 + Math.cos(z * 0.009) * 2.2 + Math.sin((x + z) * 0.004) * 2.6;
  // Ridges climb away from the valley centre, sharper where the mission says so.
  const ridge = Math.max(0, adx - world.valleyHalfWidth);
  h += (ridge * ridge) / world.ridgeDivisor;
  h += Math.max(0, adx - world.valleyHalfWidth - 260) * 0.22;
  h += Math.sin(x * 0.0021 + z * 0.0017 + world.seed * 2.0) * 14 * Math.min(1, ridge / 300);
  // The river carves a shallow channel that holds the water plane.
  const riverDx = Math.abs(x - riverCenterAt(z, world));
  if (riverDx < 95) {
    const t = riverDx / 95;
    h = h * (t * t) + world.waterLevel * (1 - t * t) - 1.6 * (1 - t);
  }
  return h;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// A runway: a flat rectangle. local frame: u along the strip (heading north = -z),
// v across it. alt is the field elevation the strip sits at.
export function makeRunway(x, z, length, width = 34) {
  return { x, z, length, width, alt: 8 };
}

export function heightAt(x, z, world) {
  let h = baseHeight(x, z, world);
  for (const rwy of world.runways) {
    const u = rwy.z - z; // distance along the strip from its centre, + behind the centre
    const v = x - rwy.x;
    const halfL = rwy.length / 2;
    const halfW = rwy.width / 2;
    if (Math.abs(u) < halfL + 190 && Math.abs(v) < halfW + 190) {
      const edge = Math.max(Math.abs(u) - halfL, Math.abs(v) - halfW);
      const blend = 1 - smoothstep(0, 190, Math.max(0, edge));
      // Inside the strip the ground is the field elevation, whatever the hills say.
      const inside = Math.abs(u) <= halfL && Math.abs(v) <= halfW ? 1 : blend;
      h = h * (1 - inside) + rwy.alt * inside;
      if (Math.abs(u) <= halfL && Math.abs(v) <= halfW) return rwy.alt;
    }
  }
  return h;
}

// Which runway (if any) is under this point, and where along it.
export function runwayUnder(x, z, world) {
  for (const rwy of world.runways) {
    const u = rwy.z - z;
    const v = x - rwy.x;
    if (Math.abs(u) <= rwy.length / 2 && Math.abs(v) <= rwy.width / 2) {
      return { runway: rwy, along: u, across: v };
    }
  }
  return null;
}

// Ground colour for a terrain cell, by height and slope, from the config palette.
export function terrainColor(h, slope, waterLevel, colors) {
  if (h < waterLevel + 0.4) return colors.water;
  if (h < waterLevel + 1.6) return colors.shore;
  if (h > 150) return colors.snow;
  if (h > 95) return colors.highRock;
  if (h > 55 || slope > 0.55) return colors.rock;
  if (slope > 0.3) return colors.forest;
  return colors.grass;
}

export function buildWorld(mission) {
  const world = {
    seed: mission.seed,
    valleyHalfWidth: mission.valleyHalfWidth,
    ridgeDivisor: mission.ridgeDivisor,
    waterLevel: mission.waterLevel,
    runways: [],
  };
  const home = makeRunway(valleyCenterAt(0, world), 0, 620);
  const destZ = -mission.courseLength;
  const dest = makeRunway(valleyCenterAt(destZ, world) + mission.destOffsetX, destZ, 560);
  world.runways.push(home, dest);
  world.home = home;
  world.destination = dest;
  // Field elevation follows the flattened ground so strips sit in their clearings.
  home.alt = 8;
  dest.alt = 8;
  return world;
}
