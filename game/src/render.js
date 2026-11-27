// Skyward Courier — everything the eye sees: sky, valley, river, runways, rings,
// stars, birds, storm cells and the aeroplane itself, all projected from one chase
// camera with a simple pinhole model. The HUD lives in hud.js; this file only draws
// the world and exposes projectPoint() so the HUD can mark objectives.

import { VIEW_WIDTH as W, VIEW_HEIGHT as H, TERRAIN_COLORS } from './config.js';
import { heightAt, terrainColor } from './world.js';

const FOCAL = 600;
const CELL = 70;
const DRAW_RADIUS = 1380;

const rgbCache = new Map();
function rgb(hex) {
  let v = rgbCache.get(hex);
  if (!v) {
    v = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    rgbCache.set(hex, v);
  }
  return v;
}
function mix(a, b, t) {
  const ca = rgb(a);
  const cb = rgb(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export class Renderer {
  constructor(palette) {
    this.palette = palette;
    this.camPos = { x: 0, y: 40, z: 300 };
    this.camRoll = 0;
    this.basis = null;
    this.clouds = [];
  }

  setClouds(rand, courseLength) {
    this.clouds = [];
    for (let i = 0; i < 26; i++) {
      this.clouds.push({
        x: (rand() - 0.5) * 2600,
        y: 150 + rand() * 130,
        z: 400 - rand() * (courseLength + 1600),
        s: 60 + rand() * 130,
        shade: rand(),
      });
    }
  }

  updateCamera(plane, dt) {
    const fx = Math.sin(plane.heading);
    const fz = -Math.cos(plane.heading);
    const dist = plane.onGround ? 23 : 30;
    const height = plane.onGround ? 6.5 : 10.5;
    const want = {
      x: plane.x - fx * dist,
      y: plane.y + height,
      z: plane.z - fz * dist,
    };
    const k = 1 - Math.exp(-dt * 4.2);
    this.camPos.x += (want.x - this.camPos.x) * k;
    this.camPos.y += (want.y - this.camPos.y) * k;
    this.camPos.z += (want.z - this.camPos.z) * k;
    const rollWant = plane.onGround ? 0 : plane.roll * 0.34;
    this.camRoll += (rollWant - this.camRoll) * Math.min(1, dt * 3);

    const look = {
      x: plane.x + fx * 170,
      y: plane.y + plane.pitch * 90 - 2,
      z: plane.z + fz * 170,
    };
    let fwd = norm(sub(look, this.camPos));
    let right = norm(cross(fwd, { x: 0, y: 1, z: 0 }));
    let up = cross(right, fwd);
    // Bank the camera a little with the plane so turns feel like leaning, not spinning.
    const cr = Math.cos(this.camRoll);
    const sr = Math.sin(this.camRoll);
    const r2 = add(scale(right, cr), scale(up, sr));
    const u2 = add(scale(up, cr), scale(right, -sr));
    right = r2;
    up = u2;
    if (plane.shake > 0.02) {
      const s = plane.shake * 0.012;
      right = norm(add(right, scale(up, (Math.random() - 0.5) * s)));
      up = cross(right, fwd);
    }
    this.basis = { fwd, right, up };
    this.lookPoint = look;
  }

  project(x, y, z) {
    const b = this.basis;
    const dx = x - this.camPos.x;
    const dy = y - this.camPos.y;
    const dz = z - this.camPos.z;
    const cz = dx * b.fwd.x + dy * b.fwd.y + dz * b.fwd.z;
    if (cz < 2.5) return null;
    const cx = dx * b.right.x + dy * b.right.y + dz * b.right.z;
    const cy = dx * b.up.x + dy * b.up.y + dz * b.up.z;
    return {
      sx: W / 2 + (cx / cz) * FOCAL,
      sy: H * 0.52 - (cy / cz) * FOCAL,
      scale: FOCAL / cz,
      depth: cz,
    };
  }

  projectPoint(p) {
    return this.project(p.x, p.y, p.z);
  }

  draw(ctx, game) {
    const { world, plane, course, palette } = game;
    this.palette = palette;
    this.drawSky(ctx, plane);
    this.drawClouds(ctx, plane, true);
    this.drawTerrain(ctx, world, plane);
    this.drawRunways(ctx, world);
    this.drawPlaneShadow(ctx, world, plane);
    for (const star of course.stars) if (!star.taken) this.drawStar(ctx, star, game.time);
    for (const ring of course.rings) this.drawRing(ctx, ring, game.time);
    for (const storm of course.storms) this.drawStorm(ctx, storm, game.time);
    for (const bird of course.birds) this.drawBird(ctx, bird);
    this.drawParticles(ctx, game.particles);
    this.drawClouds(ctx, plane, false);
    this.drawPlane(ctx, plane);
  }

  drawSky(ctx, plane) {
    const p = this.palette;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(0.55, p.skyMid);
    grad.addColorStop(0.78, p.skyHorizon);
    grad.addColorStop(1, p.fog);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // The sun rides with the heading a little, so turning feels like turning.
    const sunX = W * (p.sunX - Math.sin(plane.heading) * 0.16);
    const sunY = H * 0.2 - plane.pitch * 60;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, p.sun);
    glow.addColorStop(0.25, hexA(p.sun, 0.55));
    glow.addColorStop(1, hexA(p.sun, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = p.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();

    // Two far ridge silhouettes for parallax at the horizon.
    const horizon = this.project(plane.x + Math.sin(plane.heading) * 3000, 0, plane.z - Math.cos(plane.heading) * 3000);
    const hy = horizon ? horizon.sy : H * 0.52;
    for (const layer of [0, 1]) {
      const base = hy + layer * 16 - 8;
      const amp = layer === 0 ? 26 : 15;
      const off = plane.heading * (layer === 0 ? 130 : 220) + plane.x * 0.02;
      ctx.fillStyle = mix(p.fog, p.skyMid, layer === 0 ? 0.35 : 0.55);
      ctx.beginPath();
      ctx.moveTo(0, base + amp);
      for (let sx = 0; sx <= W; sx += 32) {
        const y = base - Math.abs(Math.sin((sx + off) * 0.011 + layer * 2.4)) * amp - Math.sin((sx + off) * 0.0037) * amp * 0.6;
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(W, base + amp + 4);
      ctx.lineTo(0, base + amp + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawClouds(ctx, plane, farLayer) {
    const p = this.palette;
    for (const c of this.clouds) {
      const pr = this.project(c.x, c.y, c.z);
      if (!pr || pr.depth > 2600) continue;
      const isFar = pr.depth > 700;
      if (isFar !== farLayer) continue;
      const s = c.s * pr.scale;
      if (s < 6) continue;
      const alpha = farLayer ? 0.5 : 0.85;
      ctx.save();
      ctx.globalAlpha = alpha * Math.min(1, 1400 / pr.depth + 0.35);
      blob(ctx, pr.sx, pr.sy, s, p.cloud, p.cloudShade, c.shade);
      ctx.restore();
    }
  }

  drawTerrain(ctx, world, plane) {
    const p = this.palette;
    const cx = this.camPos.x;
    const cz = this.camPos.z;
    const ix0 = Math.floor((cx - DRAW_RADIUS) / CELL);
    const ix1 = Math.floor((cx + DRAW_RADIUS) / CELL);
    const iz0 = Math.floor((cz - DRAW_RADIUS) / CELL);
    const iz1 = Math.floor((cz + DRAW_RADIUS) / CELL);
    const quads = [];
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const x0 = ix * CELL;
        const z0 = iz * CELL;
        const mx = x0 + CELL / 2 - cx;
        const mz = z0 + CELL / 2 - cz;
        if (mx * mx + mz * mz > DRAW_RADIUS * DRAW_RADIUS) continue;
        const h00 = heightAt(x0, z0, world);
        const h10 = heightAt(x0 + CELL, z0, world);
        const h01 = heightAt(x0, z0 + CELL, world);
        const h11 = heightAt(x0 + CELL, z0 + CELL, world);
        const p00 = this.project(x0, h00, z0);
        if (!p00) continue;
        const p10 = this.project(x0 + CELL, h10, z0);
        const p01 = this.project(x0, h01, z0 + CELL);
        const p11 = this.project(x0 + CELL, h11, z0 + CELL);
        if (!p10 || !p01 || !p11) continue;
        const hMid = (h00 + h10 + h01 + h11) / 4;
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / CELL;
        let color = terrainColor(hMid, slope, world.waterLevel, TERRAIN_COLORS);
        if (color === TERRAIN_COLORS.grass || color === TERRAIN_COLORS.meadow) {
          const hsh = hash2(ix, iz);
          color = hsh < 0.42 ? TERRAIN_COLORS.grass : hsh < 0.78 ? TERRAIN_COLORS.meadow : TERRAIN_COLORS.forest;
        } else if (color === TERRAIN_COLORS.water) {
          color = hash2(ix, iz) < 0.5 ? TERRAIN_COLORS.water : TERRAIN_COLORS.deepWater;
        }
        const depth = (p00.depth + p10.depth + p01.depth + p11.depth) / 4;
        quads.push({ pts: [p00, p10, p11, p01], color, depth });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
      const fogT = Math.min(1, Math.max(0, (q.depth - 480) / 1050));
      ctx.fillStyle = fogT > 0.02 ? mix(q.color, p.fog, fogT * 0.92) : q.color;
      ctx.beginPath();
      ctx.moveTo(q.pts[0].sx, q.pts[0].sy);
      for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].sx, q.pts[i].sy);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawRunways(ctx, world) {
    for (const rwy of world.runways) {
      const hl = rwy.length / 2;
      const hw = rwy.width / 2;
      const corners = [
        this.project(rwy.x - hw, rwy.alt + 0.15, rwy.z - hl),
        this.project(rwy.x + hw, rwy.alt + 0.15, rwy.z - hl),
        this.project(rwy.x + hw, rwy.alt + 0.15, rwy.z + hl),
        this.project(rwy.x - hw, rwy.alt + 0.15, rwy.z + hl),
      ];
      if (corners.some((c) => !c)) continue;
      ctx.fillStyle = '#3d3f45';
      ctx.beginPath();
      ctx.moveTo(corners[0].sx, corners[0].sy);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].sx, corners[i].sy);
      ctx.closePath();
      ctx.fill();
      // Centreline dashes and threshold bars.
      ctx.strokeStyle = 'rgba(245,245,240,0.9)';
      for (let u = -hl + 40; u < hl - 30; u += 56) {
        const a = this.project(rwy.x, rwy.alt + 0.2, rwy.z + u);
        const b = this.project(rwy.x, rwy.alt + 0.2, rwy.z + u + 26);
        if (!a || !b) continue;
        ctx.lineWidth = Math.max(1, a.scale * 0.9);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
      for (const endSign of [-1, 1]) {
        for (let i = -2; i <= 2; i++) {
          if (i === 0) continue;
          const a = this.project(rwy.x + i * 5.4, rwy.alt + 0.2, rwy.z + endSign * (hl - 16));
          const b = this.project(rwy.x + i * 5.4, rwy.alt + 0.2, rwy.z + endSign * (hl - 44));
          if (!a || !b) continue;
          ctx.lineWidth = Math.max(1, a.scale * 1.5);
          ctx.strokeStyle = 'rgba(245,245,240,0.85)';
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }
      // Edge lights, warm dots down both sides.
      ctx.fillStyle = '#ffd98a';
      for (let u = -hl; u <= hl; u += 62) {
        for (const side of [-1, 1]) {
          const pt = this.project(rwy.x + side * (hw + 2.5), rwy.alt + 0.6, rwy.z + u);
          if (!pt) continue;
          const r = Math.max(0.7, pt.scale * 0.55);
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawPlaneShadow(ctx, world, plane) {
    const ground = heightAt(plane.x, plane.z, world);
    const pr = this.project(plane.x, ground + 0.4, plane.z);
    if (!pr) return;
    const alt = plane.y - ground;
    const rx = Math.max(3, pr.scale * 6.4 * Math.max(0.25, 1 - alt / 260));
    const ry = rx * 0.32;
    ctx.fillStyle = `rgba(20,26,20,${Math.max(0.05, 0.34 - alt / 700)})`;
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawRing(ctx, ring, time) {
    const pr = this.project(ring.x, ring.y, ring.z);
    if (!pr || pr.depth > 2400) return;
    const pts = [];
    const SEG = 26;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const pt = this.project(ring.x + Math.cos(a) * ring.radius, ring.y + Math.sin(a) * ring.radius, ring.z);
      if (!pt) return;
      pts.push(pt);
    }
    let color = 'rgba(210,235,245,0.75)';
    let width = Math.max(1.2, pr.scale * 1.5);
    if (ring.state === 'next') {
      const pulse = 0.72 + Math.sin(time * 4 + ring.pulse) * 0.28;
      color = `rgba(255,196,64,${pulse})`;
      width = Math.max(2, pr.scale * 2.6);
      ctx.save();
      ctx.shadowColor = 'rgba(255,180,40,0.85)';
      ctx.shadowBlur = 18;
    } else if (ring.state === 'passed') {
      color = 'rgba(96,220,130,0.55)';
    } else if (ring.state === 'missed') {
      color = 'rgba(230,90,80,0.5)';
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
    ctx.stroke();
    if (ring.state === 'next') ctx.restore();
  }

  drawStar(ctx, star, time) {
    const bobY = star.y + Math.sin(time * 1.7 + star.spin) * 2.2;
    const pr = this.project(star.x, bobY, star.z);
    if (!pr || pr.depth > 1900) return;
    const r = Math.min(30, Math.max(2.5, pr.scale * 8));
    const rot = star.spin + time * 1.4;
    ctx.save();
    ctx.translate(pr.sx, pr.sy);
    ctx.rotate(rot);
    ctx.shadowColor = 'rgba(255,205,60,0.9)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffcf3f';
    starPath(ctx, 5, r, r * 0.48);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff3b0';
    starPath(ctx, 5, r * 0.45, r * 0.2);
    ctx.fill();
    ctx.restore();
  }

  drawBird(ctx, bird) {
    const pr = this.project(bird.x, bird.y, bird.z);
    if (!pr || pr.depth > 1500) return;
    const s = Math.min(20, Math.max(2, pr.scale * 5.2));
    const flap = Math.sin(bird.flap) * 0.55;
    ctx.strokeStyle = 'rgba(28,30,40,0.92)';
    ctx.lineWidth = Math.max(1, s * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pr.sx - s, pr.sy - s * flap);
    ctx.quadraticCurveTo(pr.sx - s * 0.4, pr.sy + s * 0.24, pr.sx, pr.sy);
    ctx.quadraticCurveTo(pr.sx + s * 0.4, pr.sy + s * 0.24, pr.sx + s, pr.sy - s * flap);
    ctx.stroke();
    ctx.fillStyle = 'rgba(28,30,40,0.92)';
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, s * 0.3, s * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawStorm(ctx, storm, time) {
    const pr = this.project(storm.x, storm.y, storm.z);
    if (!pr || pr.depth > 2400) return;
    const r = storm.radius * pr.scale;
    if (r < 8) return;
    ctx.save();
    const grad = ctx.createRadialGradient(pr.sx, pr.sy, r * 0.1, pr.sx, pr.sy, r * 1.15);
    grad.addColorStop(0, 'rgba(52,56,72,0.88)');
    grad.addColorStop(0.62, 'rgba(66,70,88,0.66)');
    grad.addColorStop(1, 'rgba(80,84,104,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(pr.sx, pr.sy, r * 1.25, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,43,58,0.30)';
    ctx.beginPath();
    ctx.ellipse(pr.sx + Math.sin(time * 0.6 + storm.seed) * r * 0.1, pr.sy + r * 0.2, r * 0.66, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    if (pr.depth < 900) {
      ctx.strokeStyle = 'rgba(170,190,220,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const rx = pr.sx + ((hash2(i, Math.floor(storm.seed * 10)) - 0.5) * r * 1.5);
        const ry = pr.sy + r * 0.42 + ((time * 160 + i * 37) % Math.max(20, r * 0.8));
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + 13);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx, particles) {
    for (const p of particles.items) {
      const pr = this.project(p.x, p.y, p.z);
      if (!pr) continue;
      const lifeT = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, lifeT * (p.fade ?? 1));
      ctx.fillStyle = p.color;
      const r = Math.max(0.6, p.size * pr.scale * 0.55);
      ctx.beginPath();
      ctx.arc(pr.sx, pr.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The aeroplane, drawn from behind and slightly above: a red-and-cream mail plane
  // with a spinning propeller, banking and pitching with the controls.
  drawPlane(ctx, plane) {
    const pr = this.project(plane.x, plane.y, plane.z);
    if (!pr) return;
    const unit = pr.scale; // pixels per metre at the plane
    const sx = pr.sx;
    const sy = pr.sy + unit * 0.4;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(plane.roll * 0.82);
    if (plane.shake > 0.03) {
      ctx.translate((Math.random() - 0.5) * plane.shake * 7, (Math.random() - 0.5) * plane.shake * 7);
    }
    const u = unit;
    // Main wing.
    ctx.fillStyle = '#b8332a';
    roundRect(ctx, -5.6 * u, -0.55 * u, 11.2 * u, 1.15 * u, 0.5 * u);
    ctx.fill();
    ctx.fillStyle = '#e8dcc3';
    roundRect(ctx, -5.6 * u, -0.55 * u, 11.2 * u, 0.42 * u, 0.2 * u);
    ctx.fill();
    // Tailplane and fin (nearest the camera, at the bottom of the sprite).
    ctx.fillStyle = '#b8332a';
    roundRect(ctx, -2.1 * u, 2.5 * u, 4.2 * u, 0.8 * u, 0.3 * u);
    ctx.fill();
    ctx.fillStyle = '#e8dcc3';
    ctx.beginPath();
    ctx.moveTo(0, 1.1 * u);
    ctx.lineTo(0.62 * u, 3.4 * u);
    ctx.lineTo(-0.62 * u, 3.4 * u);
    ctx.closePath();
    ctx.fill();
    // Fuselage, nose up-screen.
    const bodyGrad = ctx.createLinearGradient(0, -4.4 * u, 0, 3.2 * u);
    bodyGrad.addColorStop(0, '#f2e7cd');
    bodyGrad.addColorStop(0.55, '#e3d3ab');
    bodyGrad.addColorStop(1, '#c9b586');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -4.5 * u);
    ctx.bezierCurveTo(0.95 * u, -3.4 * u, 1.0 * u, -0.6 * u, 0.82 * u, 1.6 * u);
    ctx.bezierCurveTo(0.7 * u, 2.9 * u, 0.4 * u, 3.4 * u, 0, 3.4 * u);
    ctx.bezierCurveTo(-0.4 * u, 3.4 * u, -0.7 * u, 2.9 * u, -0.82 * u, 1.6 * u);
    ctx.bezierCurveTo(-1.0 * u, -0.6 * u, -0.95 * u, -3.4 * u, 0, -4.5 * u);
    ctx.fill();
    // Red cheatline.
    ctx.fillStyle = '#b8332a';
    ctx.fillRect(-0.86 * u, 0.5 * u, 1.72 * u, 0.34 * u);
    // Canopy with a sun glint.
    ctx.fillStyle = '#274b63';
    ctx.beginPath();
    ctx.ellipse(0, -1.5 * u, 0.52 * u, 0.95 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,240,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-0.16 * u, -1.85 * u, 0.2 * u, 0.42 * u, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Propeller blur at the nose.
    ctx.save();
    ctx.translate(0, -4.55 * u);
    ctx.rotate(plane.propPhase);
    ctx.fillStyle = 'rgba(40,36,32,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.7 * u, 0.3 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,36,32,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.7 * u, 0.09 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.arc(0, -4.55 * u, 0.22 * u, 0, Math.PI * 2);
    ctx.fill();
    // Wingtip navigation lights: port red, starboard green, plus a tail strobe.
    ctx.fillStyle = '#ff4444';
    ctx.beginPath();
    ctx.arc(-5.6 * u, -0.1 * u, 0.14 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#39e75f';
    ctx.beginPath();
    ctx.arc(5.6 * u, -0.1 * u, 0.14 * u, 0, Math.PI * 2);
    ctx.fill();
    if (Math.sin(plane.time * 6) > 0.86) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(0, 3.4 * u, 0.16 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    // Landing gear while low or on the ground.
    if (plane.onGround) {
      ctx.fillStyle = '#2c2c30';
      ctx.beginPath();
      ctx.arc(-0.95 * u, 1.15 * u, 0.34 * u, 0, Math.PI * 2);
      ctx.arc(0.95 * u, 1.15 * u, 0.34 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function blob(ctx, x, y, s, light, shade, seedMix) {
  ctx.fillStyle = light;
  const puffs = 5;
  for (let i = 0; i < puffs; i++) {
    const px = x + (hash2(i * 3 + 1, Math.floor(seedMix * 97)) - 0.5) * s * 1.15;
    const py = y + (hash2(i * 7 + 2, Math.floor(seedMix * 57)) - 0.5) * s * 0.34;
    const r = s * (0.34 + hash2(i, 9) * 0.22);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = shade;
  ctx.globalAlpha *= 0.32;
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.2, s * 0.62, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.32;
}

function starPath(ctx, points, outer, inner) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexA(hex, alpha) {
  const c = rgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
function scale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function norm(a) {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}
