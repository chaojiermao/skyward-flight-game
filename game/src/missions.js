// Skyward Courier — the three sorties and the courses they lay out.
//
// A mission is a mail run: take off from the home strip, thread the golden rings,
// gather any fuel stars you can reach without wasting the tank, and put the plane
// down gently on the destination runway. buildCourse() scatters the rings, stars,
// birds and storm cells for a mission from its seed, so a course is the same every
// time it is flown.

import { mulberry32, valleyCenterAt, heightAt } from './world.js';

export const MISSIONS = [
  {
    id: 'dawn-ring-run',
    name: 'Dawn Ring Run',
    brief: 'Six rings down the valley at first light, then land at North Field.',
    palette: 'dawn',
    seed: 11,
    courseLength: 5200,
    destOffsetX: -60,
    valleyHalfWidth: 330,
    ridgeDivisor: 900,
    waterLevel: 1.2,
    rings: 6,
    stars: 10,
    stormCells: 0,
    birdFlocks: 3,
    fuel: 100,
    parTime: 150,
  },
  {
    id: 'coastal-post',
    name: 'Coastal Post Run',
    brief: 'Midday mail along the river bends. Five rings, a shorter tank, land at Far Shore.',
    palette: 'day',
    seed: 47,
    courseLength: 5600,
    destOffsetX: 120,
    valleyHalfWidth: 300,
    ridgeDivisor: 780,
    waterLevel: 2.4,
    rings: 5,
    stars: 12,
    stormCells: 0,
    birdFlocks: 5,
    fuel: 84,
    parTime: 145,
  },
  {
    id: 'storm-pass',
    name: 'Storm Pass Delivery',
    brief: 'Dusk, a narrow pass and thunderheads on the course. Eight rings, land at Dusk Hollow.',
    palette: 'dusk',
    seed: 93,
    courseLength: 6400,
    destOffsetX: 40,
    valleyHalfWidth: 235,
    ridgeDivisor: 520,
    waterLevel: 1.0,
    rings: 8,
    stars: 12,
    stormCells: 9,
    birdFlocks: 4,
    fuel: 92,
    parTime: 190,
  },
];

// A ring is a vertical hoop standing on the course, facing the pilot (its plane is
// across the direction of travel). state: 'next' | 'open' | 'passed' | 'missed'.
export function buildCourse(mission, world) {
  const rand = mulberry32(mission.seed * 7919 + 13);
  const rings = [];
  const span = mission.courseLength - 900;
  for (let i = 0; i < mission.rings; i++) {
    const t = (i + 1) / (mission.rings + 1);
    const z = -500 - span * t;
    const weave = Math.sin(t * Math.PI * 2.2 + mission.seed) * 170;
    const x = valleyCenterAt(z, world) + weave;
    const ground = heightAt(x, z, world);
    const y = Math.max(ground + 42 + rand() * 26, 46);
    rings.push({ x, y, z, radius: 21, state: i === 0 ? 'next' : 'open', pulse: rand() * Math.PI * 2 });
  }
  // A final approach ring lines the pilot up with the destination strip.
  const dest = world.destination;
  rings.push({
    x: dest.x, y: dest.alt + 30, z: dest.z + 420, radius: 24,
    state: 'open', pulse: 0, approach: true,
  });

  const stars = [];
  for (let i = 0; i < mission.stars; i++) {
    const t = (i + 0.5) / mission.stars;
    const z = -350 - (mission.courseLength - 500) * t + (rand() - 0.5) * 260;
    const x = valleyCenterAt(z, world) + (rand() - 0.5) * 420;
    const ground = heightAt(x, z, world);
    const y = Math.max(ground + 26 + rand() * 46, 34);
    stars.push({ x, y, z, taken: false, spin: rand() * Math.PI * 2 });
  }

  const storms = [];
  for (let i = 0; i < mission.stormCells; i++) {
    const t = (i + 0.5) / Math.max(1, mission.stormCells);
    const z = -700 - (mission.courseLength - 1100) * t + (rand() - 0.5) * 300;
    const x = valleyCenterAt(z, world) + (rand() - 0.5) * 260;
    storms.push({ x, y: 88 + rand() * 55, z, radius: 62 + rand() * 30, drift: (rand() - 0.5) * 2.2, seed: rand() * 10 });
  }

  return { rings, stars, storms, birds: [], birdTimer: 2.5, flocksLeft: mission.birdFlocks };
}

// Birds cross the valley in loose flocks at flying altitude. They are the one hazard
// that moves, so they are spawned on a timer while the course is being flown.
export function spawnFlock(course, plane, world, rand) {
  if (course.flocksLeft <= 0) return;
  course.flocksLeft -= 1;
  const dir = rand() > 0.5 ? 1 : -1;
  const z = plane.z - 500 - rand() * 260;
  const y = Math.max(plane.y + (rand() - 0.5) * 26, heightAt(plane.x, z, world) + 30);
  const startX = valleyCenterAt(z, world) - dir * 620;
  const count = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    course.birds.push({
      x: startX - dir * i * 16,
      y: y + (rand() - 0.5) * 9,
      z: z + (rand() - 0.5) * 42,
      vx: dir * (13 + rand() * 4),
      vz: (rand() - 0.5) * 2,
      flap: rand() * Math.PI * 2,
      hit: false,
    });
  }
}
