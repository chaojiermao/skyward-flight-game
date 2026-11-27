// Skyward Courier — the game itself: state machine, sortie flow and every rule that
// turns flying into a score. Owns the loop; asks Input for the pilot's hands, Plane
// for the physics, Renderer for the world and the HUD module for the cockpit.
//
// States: menu → flying ⇄ paused → delivered / crashed / forced (the end screens).

import { VIEW_WIDTH as W, VIEW_HEIGHT as H, PALETTES, SCORING } from './config.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { buildWorld, heightAt, runwayUnder, mulberry32 } from './world.js';
import { MISSIONS, buildCourse, spawnFlock } from './missions.js';
import { Plane } from './flight.js';
import { Particles } from './particles.js';
import { Renderer } from './render.js';
import { drawHud, drawMenu, drawPaused, drawEnd } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const BEST_KEY = 'skyward-courier-best-v1';

class Game {
  constructor() {
    this.input = new Input(canvas);
    this.sound = new Sound();
    this.particles = new Particles();
    this.missions = MISSIONS;
    this.menuIndex = 0;
    this.state = 'menu';
    this.time = 0;
    this.bestScores = loadBest();
    this.setupSortie(0, false);
    this.applyShotMode();
  }

  setupSortie(index, flying) {
    this.mission = this.missions[index];
    this.menuIndex = index;
    this.palette = PALETTES[this.mission.palette];
    this.world = buildWorld(this.mission);
    this.course = buildCourse(this.mission, this.world);
    this.plane = new Plane(this.world, this.mission);
    this.renderer = new Renderer(this.palette);
    this.renderer.setClouds(mulberry32(this.mission.seed * 31 + 7), this.mission.courseLength);
    this.renderer.camPos = { x: this.plane.x, y: this.plane.y + 8, z: this.plane.z + 30 };
    this.renderer.updateCamera(this.plane, 1);
    this.score = 0;
    this.ringsPassed = 0;
    this.starsTaken = 0;
    this.flightTime = 0;
    this.hintTime = 14;
    this.inStorm = false;
    this.groundBelow = 0;
    this.objective = null;
    this.endInfo = null;
    this.state = flying ? 'flying' : 'menu';
    this.birdRand = mulberry32(this.mission.seed * 131 + 5);
    this.updateObjective();
  }

  // Screenshot scenes: ?shot=cover|rings|storm|land puts the plane mid-sortie in a
  // composed moment (autopilot holds the course) so the maker's screenshots are real
  // renders of the game being played. ?mission=0|1|2 picks the sortie.
  applyShotMode() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (!shot) return;
    const missionIndex = Math.min(2, Math.max(0, Number(params.get('mission') ?? (shot === 'storm' ? 2 : 0))));
    this.setupSortie(missionIndex, true);
    const plane = this.plane;
    const world = this.world;
    const put = (x, z, y, heading, speed, throttle) => {
      plane.x = x;
      plane.z = z;
      plane.y = y;
      plane.heading = heading;
      plane.speed = speed;
      plane.throttle = throttle;
      plane.onGround = false;
      plane.pitch = 0.02;
    };
    if (shot === 'cover' || shot === 'rings') {
      const ring = this.course.rings[shot === 'cover' ? 1 : 2] ?? this.course.rings[0];
      put(ring.x - 14, ring.z + 330, ring.y + 3, 0.06, 46, 0.72);
      // The earlier rings are behind the plane in this scene; count them flown.
      for (const r of this.course.rings) {
        if (r.z > ring.z + 40 && r !== ring) { r.state = 'passed'; this.ringsPassed += 1; }
      }
      ring.state = 'next';
      this.score = this.ringsPassed * SCORING.ringPoints + 200;
      this.starsTaken = 2;
    } else if (shot === 'storm') {
      const storm = this.course.storms[1] ?? this.course.storms[0];
      const ring = nearestRingAhead(this.course, storm.z);
      put(storm.x + 20, storm.z + 300, storm.y - 6, -0.05, 52, 0.8);
      if (ring) ring.state = 'next';
      plane.damage = 24;
      this.score = 900;
    } else if (shot === 'land') {
      const dest = world.destination;
      put(dest.x + 6, dest.z + 640, dest.alt + 26, 0.01, 33, 0.3);
      for (const r of this.course.rings) r.state = 'passed';
      this.ringsPassed = this.course.rings.length - 1;
      const approach = this.course.rings[this.course.rings.length - 1];
      if (approach) approach.state = 'next';
      this.score = 2100;
      plane.fuel = this.mission.fuel * 0.34;
    }
    this.shotMode = shot;
    this.renderer.camPos = {
      x: plane.x - Math.sin(plane.heading) * 30,
      y: plane.y + 10.5,
      z: plane.z + Math.cos(plane.heading) * 30,
    };
    this.renderer.updateCamera(plane, 1);
    this.updateObjective();
  }

  updateObjective() {
    const next = this.course.rings.find((r) => r.state === 'next')
      ?? this.course.rings.find((r) => r.state === 'open');
    if (next) {
      const d = Math.round(dist(this.plane, next));
      const total = this.course.rings.length;
      const done = this.course.rings.filter((r) => r.state === 'passed').length;
      this.objective = {
        x: next.x, y: next.y, z: next.z,
        text: next.approach ? `FINAL RING — THEN LAND · ${d} m` : `RING ${done + 1} OF ${total} · ${d} m`,
      };
      this.objectiveRing = next;
    } else {
      const dest = this.world.destination;
      const d = Math.round(dist(this.plane, { x: dest.x, y: dest.alt, z: dest.z }));
      this.objective = {
        x: dest.x, y: dest.alt + 24, z: dest.z + 200,
        text: `LAND AT THE FAR STRIP · ${d} m`,
      };
      this.objectiveRing = null;
    }
  }

  startFlying() {
    this.sound.unlock();
    this.sound.click();
    if (this.state === 'menu') this.state = 'flying';
  }

  endSortie(kind, title, detail, bonuses) {
    this.state = 'ended';
    const score = Math.round(this.score + bonuses);
    const best = this.bestScores[this.mission.id] ?? 0;
    const isBest = score > best;
    if (isBest) {
      this.bestScores[this.mission.id] = score;
      saveBest(this.bestScores);
    }
    this.endInfo = {
      kind, title, detail,
      ringsPassed: this.ringsPassed,
      ringsTotal: this.course.rings.length,
      starsTaken: this.starsTaken,
      bonuses: Math.round(bonuses),
      damage: this.plane.damage,
      score,
      best: Math.max(best, score),
      isBest,
    };
    if (kind === 'delivered') this.sound.successJingle();
  }

  frame(dt) {
    this.time += dt;
    if (this.state === 'menu') this.frameMenu(dt);
    else if (this.state === 'flying') this.frameFlying(dt);
    else if (this.state === 'paused') this.framePaused(dt);
    else if (this.state === 'ended') this.frameEnded(dt);
    this.particles.update(dt);
  }

  frameMenu(dt) {
    // The parked plane on the home strip, camera drifting a slow arc around it.
    const plane = this.plane;
    plane.propPhase += dt * (2 + Math.sin(this.time * 0.7) * 0.6);
    const cam = this.renderer;
    const a = Math.sin(this.time * 0.11) * 0.5;
    cam.camPos = {
      x: plane.x + Math.sin(a) * 34,
      y: plane.y + 7.5,
      z: plane.z + Math.cos(a) * 34,
    };
    cam.basis = null;
    cam.updateCameraFromMenu(plane, a);
    this.renderer.draw(ctx, this);
    if (this.input.takePress('selectPrev')) {
      this.setupSortie((this.menuIndex + this.missions.length - 1) % this.missions.length, false);
      this.sound.click();
    }
    if (this.input.takePress('selectNext')) {
      this.setupSortie((this.menuIndex + 1) % this.missions.length, false);
      this.sound.click();
    }
    if (this.input.takePress('confirm')) this.startFlying();
    drawMenu(ctx, this);
  }

  framePaused() {
    this.renderer.draw(ctx, this);
    drawHud(ctx, this);
    if (this.input.takePress('pause')) this.state = 'flying';
    if (this.input.takePress('restart')) this.setupSortie(this.menuIndex, true);
    drawPaused(ctx);
  }

  frameEnded(dt) {
    // The world keeps breathing behind the end screen; a crashed plane smokes.
    this.renderer.updateCamera(this.plane, dt);
    if (this.endInfo?.kind === 'crashed' && Math.random() < 0.3) {
      this.particles.smoke(this.plane.x, this.plane.y, this.plane.z);
    }
    this.renderer.draw(ctx, this);
    if (this.input.takePress('confirm')) {
      this.setupSortie(this.menuIndex, true);
      this.sound.unlock();
    }
    if (this.input.takePress('pause')) this.setupSortie(this.menuIndex, false);
    drawEnd(ctx, this);
  }

  frameFlying(dt) {
    const { plane, world, course } = this;
    this.flightTime += dt;
    this.hintTime = Math.max(0, this.hintTime - dt);
    const stick = this.input.stick();
    const throttleDelta = this.input.throttleDelta();
    if (this.input.takePress('pause')) {
      this.state = 'paused';
      return;
    }
    if (this.input.takePress('restart')) {
      this.setupSortie(this.menuIndex, true);
      return;
    }

    const events = {};
    plane.update(dt, stick, throttleDelta, world, events);
    this.groundBelow = heightAt(plane.x, plane.z, world);
    this.sound.engine(plane.throttle, plane.speed / 78, true);
    if (plane.stalled) this.sound.warn();

    // Ring threading: crossing the hoop's plane inside its radius counts.
    const ring = this.objectiveRing;
    if (ring && !plane.onGround) {
      if (this.ringCrossed(ring)) {
        ring.state = 'passed';
        this.ringsPassed += 1;
        this.score += SCORING.ringPoints;
        this.particles.burst(ring.x, ring.y, ring.z, '#ffc440', 22, 11, 0.8, 3.6);
        this.sound.ringChime();
        const upcoming = course.rings.find((r) => r.state === 'open');
        if (upcoming) upcoming.state = 'next';
      } else if (plane.z < ring.z - 26 && ring.state !== 'passed') {
        ring.state = 'missed';
        const upcoming = course.rings.find((r) => r.state === 'open');
        if (upcoming) upcoming.state = 'next';
      }
    }

    // Stars: fly through one and it tops up the tank.
    for (const star of course.stars) {
      if (star.taken) continue;
      if (dist(plane, star) < 15) {
        star.taken = true;
        this.starsTaken += 1;
        this.score += SCORING.starPoints;
        plane.fuel = Math.min(this.mission.fuel, plane.fuel + SCORING.starFuel);
        if (plane.fuel > 0) plane.engineOut = false;
        this.particles.burst(star.x, star.y, star.z, '#ffe066', 14, 7, 0.6, 3);
        this.sound.starTwinkle();
      }
    }

    // Birds: spawn flocks on a timer, move them, and mind the collisions.
    course.birdTimer -= dt;
    if (course.birdTimer <= 0) {
      spawnFlock(course, plane, world, this.birdRand);
      course.birdTimer = 9 + this.birdRand() * 7;
    }
    for (let i = course.birds.length - 1; i >= 0; i--) {
      const b = course.birds[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.flap += dt * 9;
      if (!b.hit && !plane.onGround && dist(plane, b) < 9) {
        b.hit = true;
        plane.hurt(22);
        this.particles.burst(b.x, b.y, b.z, '#e8e4da', 12, 8, 0.7, 2.6);
        this.sound.thud();
        if (plane.damage >= 100) return this.crash('A bird strike took the engine apart.');
      }
      if (Math.abs(b.x - plane.x) > 1500 || Math.abs(b.z - plane.z) > 1500) course.birds.splice(i, 1);
    }

    // Storm cells drift slowly; inside one the plane is shaken and the view closes in.
    this.inStorm = false;
    for (const storm of course.storms) {
      storm.x += storm.drift * dt;
      if (!plane.onGround && dist(plane, storm) < storm.radius) {
        this.inStorm = true;
        plane.shake = Math.max(plane.shake, 0.5);
        plane.roll += (Math.random() - 0.5) * dt * 1.4;
        plane.pitch += (Math.random() - 0.5) * dt * 0.5;
        if (Math.random() < dt * 0.55) plane.hurt(1.2);
      }
    }
    if (plane.damage >= 100) return this.crash('The storm shook the airframe apart.');

    // Wingtip contrails in hard turns, engine smoke when the hull is hurt.
    if (!plane.onGround && Math.abs(plane.roll) > 0.62 && plane.speed > 34) {
      const back = { x: Math.sin(plane.heading), z: -Math.cos(plane.heading) };
      const side = { x: back.z, z: -back.x };
      for (const s of [-5.4, 5.4]) {
        this.particles.trail(
          plane.x + side.x * s - back.x * 1.5,
          plane.y - 0.4,
          plane.z + side.z * s - back.z * 1.5,
        );
      }
    }
    if (plane.damage > 55 && Math.random() < 0.4) {
      this.particles.smoke(plane.x, plane.y + 1, plane.z);
    }

    // Touchdown: the moment the sortie is won or lost.
    if (events.touchedDown) this.onTouchdown(events.touchedDown);
    if (this.state !== 'flying') return;
    if (events.tookOff) this.particles.dust(plane.x, plane.y - 1, plane.z, 5);

    // Rolling on the ground: dust, and running off the end of the world is a crash.
    if (plane.onGround && plane.speed > 12) {
      this.particles.dust(plane.x, plane.y - 1.4, plane.z, 1);
      const spot = runwayUnder(plane.x, plane.z, world);
      if (!spot && plane.speed > 30 && Math.abs(plane.pitch) < 0.02) {
        // Bouncing across rough country at speed shakes the gear loose.
        if (Math.random() < dt * 0.8) plane.hurt(2);
        if (plane.damage >= 100) return this.crash('The landing gear gave up on rough ground.');
      }
    }

    this.updateObjective();
    this.renderer.updateCamera(plane, dt);
    this.renderer.draw(ctx, this);
    drawHud(ctx, this);
    this.checkRollout();
  }

  ringCrossed(ring) {
    const plane = this.plane;
    const dz = plane.z - ring.z;
    if (Math.abs(dz) > 9) return false;
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    return dx * dx + dy * dy < ring.radius * ring.radius * 0.92;
  }

  onTouchdown(td) {
    const { plane, world } = this;
    const spot = runwayUnder(td.x, td.z, world);
    const sink = td.verticalSpeed;
    this.lastSink = sink;
    const kt = plane.speedKt();
    this.particles.dust(plane.x, plane.y - 1, plane.z, 8);
    if (sink < -7.5 || kt > 105) {
      return this.crash(sink < -7.5 ? 'It came down far too hard.' : 'It touched down far too fast to stop.');
    }
    if (sink < -4.6) {
      plane.hurt(34);
      this.sound.thud();
      if (plane.damage >= 100) return this.crash('The hard arrival finished the airframe.');
    }
    if (spot && spot.runway === world.destination) {
      // Rolling out on the destination strip: the delivery counts once stopped,
      // judged when the plane slows below taxi speed on the strip (see below).
      this.landingRoll = true;
    } else if (spot && spot.runway === world.home) {
      this.landingRoll = false; // back where it started: no delivery, keep flying or stop
    } else {
      // Off-field touchdown: a gentle one is a forced landing, a rough one a crash.
      if (sink > -3.4 && kt < 62) {
        const bonuses = Math.max(0, Math.round(plane.fuel)) * 0; // no bonuses off-field
        return this.endSortie(
          'forced', 'FORCED LANDING',
          'Down in one piece, but the mail sacks are in a field, not at the strip.',
          bonuses,
        );
      }
      return this.crash('It put down hard in rough country.');
    }
    void this.landingRoll;
  }

  crash(reason) {
    const plane = this.plane;
    plane.damage = 100;
    this.particles.burst(plane.x, plane.y, plane.z, '#ff8a5c', 30, 13, 1, 4);
    this.particles.burst(plane.x, plane.y, plane.z, '#5a564e', 20, 8, 1.3, 5);
    this.sound.thud();
    this.sound.engine(0, 0, false);
    this.endSortie('crashed', 'CRASHED', reason, 0);
  }

  // Called every frame while flying: a stopped plane on the destination strip is a
  // delivery; a stopped plane anywhere else ends the sortie where it stands.
  checkRollout() {
    const { plane, world } = this;
    if (this.state !== 'flying' || !plane.onGround || plane.speed > 2.2) return;
    if (this.flightTime < 4) return; // still parked at the start
    const spot = runwayUnder(plane.x, plane.z, world);
    if (spot && spot.runway === world.destination) {
      let bonuses = SCORING.landingBonus;
      if (this.lastSink !== undefined && this.lastSink > -2.6) bonuses += SCORING.smoothLandingBonus;
      bonuses += Math.max(0, (this.mission.parTime - this.flightTime)) * SCORING.secondBonus;
      bonuses += Math.round(plane.fuel) * 2;
      this.sound.engine(0, 0, false);
      this.endSortie(
        'delivered', 'DELIVERED!',
        `The mail is at ${'the far strip'} with ${Math.round(plane.fuel)} fuel to spare.`,
        bonuses,
      );
    } else if (!spot) {
      this.endSortie('forced', 'STOPPED IN THE COUNTRY', 'The sortie ends where the plane stopped.', 0);
    }
  }
}

// The renderer needs one menu-specific camera path; keep it beside the game so the
// renderer stays a pure drawing module.
Renderer.prototype.updateCameraFromMenu = function updateCameraFromMenu(plane, angle) {
  const look = { x: plane.x, y: plane.y + 2, z: plane.z - 60 };
  const fwd = norm3(sub3(look, this.camPos));
  const right = norm3(cross3(fwd, { x: 0, y: 1, z: 0 }));
  const up = cross3(right, fwd);
  this.basis = { fwd, right, up };
  this.camRoll = angle * 0.1;
};

function sub3(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function cross3(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function norm3(a) {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = (a.y ?? 0) - (b.y ?? 0);
  const dz = a.z - b.z;
  return Math.hypot(dx, dy, dz);
}

function nearestRingAhead(course, z) {
  let best = null;
  for (const ring of course.rings) {
    if (ring.z < z && (!best || ring.z > best.z)) best = ring;
  }
  return best;
}

function loadBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // A private window may refuse storage; the game plays on regardless.
  }
}

const game = new Game();

let lastStamp = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

export { game };
