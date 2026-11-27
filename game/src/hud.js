// Skyward Courier — the cockpit the pilot reads: airspeed, altitude, a heading
// compass, an artificial horizon, throttle / fuel / hull bars, the objective line
// with its steering diamond, and the warning captions. The menu, pause and end
// screens are drawn here too, over the world the renderer paints.

import { VIEW_WIDTH as W, VIEW_HEIGHT as H } from './config.js';

const INK = 'rgba(10,16,22,0.62)';
const PAPER = '#f4f7f2';
const AMBER = '#ffc440';
const RED = '#ff5a4e';
const GREEN = '#69e58a';

export function drawHud(ctx, game) {
  const { plane, world } = game;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Airspeed, top left.
  panel(ctx, 18, 16, 168, 64);
  label(ctx, 'AIRSPEED', 32, 30, 11, 'rgba(244,247,242,0.7)');
  value(ctx, `${Math.round(plane.speedKt())}`, 32, 58, 30);
  unit(ctx, 'kt', 118, 62);
  label(ctx, `V/S ${plane.verticalSpeed >= 0 ? '+' : ''}${Math.round(plane.verticalSpeed * 196.85)} ft/min`, 32, 92, 11, 'rgba(244,247,242,0.75)');

  // Altitude and score, top right.
  panel(ctx, W - 186, 16, 168, 64);
  label(ctx, 'ALTITUDE', W - 172, 30, 11, 'rgba(244,247,242,0.7)');
  value(ctx, `${Math.round(plane.altitudeFt(world))}`, W - 172, 58, 30);
  unit(ctx, 'ft', W - 62, 62);
  label(ctx, `SCORE ${game.score}`, W - 172, 92, 12, PAPER);

  drawCompass(ctx, plane.heading);
  drawObjective(ctx, game);
  drawHorizonGauge(ctx, plane);
  drawBars(ctx, game);
  drawWarnings(ctx, game);
  if (game.inStorm) drawStormOverlay(ctx, game.time);
  if (game.hintTime > 0) {
    ctx.globalAlpha = Math.min(1, game.hintTime / 2);
    label(ctx, 'Arrows / WASD steer · Shift & Ctrl throttle · P pause', W / 2, H - 22, 13, 'rgba(244,247,242,0.85)', 'center');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawCompass(ctx, heading) {
  const cx = W / 2;
  panel(ctx, cx - 170, 16, 340, 40);
  const deg = ((heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 162, 18, 324, 36);
  ctx.clip();
  ctx.fillStyle = PAPER;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const worldDeg = Math.round((deg + d) / 5) * 5;
    const x = cx + (worldDeg - deg) * 4.4;
    const norm = ((worldDeg % 360) + 360) % 360;
    if (norm % 45 === 0) {
      ctx.fillText(names[norm], x, 40);
    } else {
      ctx.fillRect(x - 0.5, 40, 1, 8);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 6, 58);
  ctx.lineTo(cx + 6, 58);
  ctx.lineTo(cx, 66);
  ctx.closePath();
  ctx.fill();
}

function drawObjective(ctx, game) {
  const obj = game.objective;
  if (!obj) return;
  label(ctx, obj.text, W / 2, 84, 15, PAPER, 'center', true);
  // Steering diamond on the objective itself, clamped to the screen edge.
  const pr = game.renderer.projectPoint(obj);
  ctx.save();
  if (pr && pr.sx > 30 && pr.sx < W - 30 && pr.sy > 90 && pr.sy < H - 40) {
    diamond(ctx, pr.sx, pr.sy, 11, AMBER);
  } else {
    // Off-screen: point the pilot with a diamond on the compass line side.
    const ahead = pr !== null;
    const x = !ahead ? W / 2 : (pr.sx <= 30 ? 34 : W - 34);
    diamond(ctx, x, 120, 9, 'rgba(255,196,64,0.75)');
  }
  ctx.restore();
}

function drawHorizonGauge(ctx, plane) {
  const cx = 92;
  const cy = H - 100;
  const r = 56;
  ctx.save();
  panel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 150;
  ctx.fillStyle = '#5f97c4';
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#77683f';
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  for (const deg of [-20, -10, 10, 20]) {
    const y = pitchPx - deg * 2.6;
    const wdt = deg % 20 === 0 ? 22 : 14;
    ctx.beginPath();
    ctx.moveTo(-wdt / 2, y);
    ctx.lineTo(wdt / 2, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.5, pitchPx);
  ctx.lineTo(r * 1.5, pitchPx);
  ctx.stroke();
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy + r + 20, 10, 'rgba(244,247,242,0.7)', 'center');
}

function drawBars(ctx, game) {
  const { plane } = game;
  const x = W - 196;
  let y = H - 128;
  bar(ctx, 'THROTTLE', x, y, plane.throttle, '#e8b23a');
  y += 30;
  const fuelT = plane.fuel / game.mission.fuel;
  bar(ctx, 'FUEL', x, y, fuelT, plane.fuel < 18 ? RED : '#58c96b');
  y += 30;
  bar(ctx, 'HULL', x, y, 1 - plane.damage / 100, plane.damage > 70 ? RED : '#7fb2e0');
}

function bar(ctx, name, x, y, t, color) {
  label(ctx, name, x, y + 7, 11, 'rgba(244,247,242,0.75)');
  ctx.fillStyle = 'rgba(8,12,16,0.55)';
  ctx.fillRect(x + 62, y, 116, 13);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y, Math.max(0, Math.min(1, t)) * 116, 13);
  ctx.strokeStyle = 'rgba(244,247,242,0.35)';
  ctx.strokeRect(x + 62, y, 116, 13);
}

function drawWarnings(ctx, game) {
  const { plane, world } = game;
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL', RED]);
  if (plane.engineOut) warnings.push(['ENGINE OUT — GLIDE TO A FIELD', RED]);
  else if (plane.fuel < 18 && !plane.onGround) warnings.push(['LOW FUEL', AMBER]);
  const clearance = plane.y - (game.groundBelow ?? 0);
  if (!plane.onGround && clearance < 26 && plane.verticalSpeed < -2) warnings.push(['PULL UP', RED]);
  if (plane.damage > 70) warnings.push(['HULL CRITICAL', RED]);
  if (game.inStorm) warnings.push(['TURBULENCE', AMBER]);
  const blink = Math.sin(game.time * 7) > -0.2;
  warnings.slice(0, 2).forEach(([text, color], i) => {
    if (!blink && color === RED) return;
    label(ctx, text, W / 2, 128 + i * 26, 19, color, 'center', true);
  });
  void world;
}

function drawStormOverlay(ctx, time) {
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
  grad.addColorStop(0, 'rgba(24,28,40,0)');
  grad.addColorStop(1, 'rgba(24,28,40,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(180,200,230,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173.3 + time * 620) % (W + 80)) - 40;
    const y = ((i * 97.7 + time * 880) % (H + 60)) - 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 26);
  }
  ctx.stroke();
}

// ---------- screens ----------

export function drawMenu(ctx, game) {
  ctx.save();
  shade(ctx, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 64px Georgia, serif';
  ctx.fillText('SKYWARD COURIER', W / 2, 128);
  ctx.fillStyle = PAPER;
  ctx.font = '400 19px system-ui, sans-serif';
  ctx.fillText('A little mail plane, a long valley, and weather with opinions.', W / 2, 164);
  ctx.fillText('Take off, thread the golden rings, gather fuel stars, and land gently at the far strip.', W / 2, 192);

  game.missions.forEach((m, i) => {
    const x = W / 2 - 330 + i * 340;
    const y = 236;
    const selected = i === game.menuIndex;
    ctx.fillStyle = selected ? 'rgba(255,217,138,0.92)' : 'rgba(12,20,28,0.72)';
    roundPanel(ctx, x - 155, y, 310, 168, 12);
    ctx.fillStyle = selected ? '#221a08' : PAPER;
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillText(m.name, x, y + 36);
    ctx.font = '400 14px system-ui, sans-serif';
    wrapText(ctx, m.brief, x, y + 66, 280, 20);
    ctx.font = '600 13px system-ui, sans-serif';
    const best = game.bestScores[m.id];
    ctx.fillText(best ? `Best: ${best}` : 'Not flown yet', x, y + 140);
  });

  ctx.fillStyle = PAPER;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Press ENTER or tap to fly', W / 2, 470);
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,247,242,0.85)';
  const lines = [
    'Steer: Arrow keys or WASD (or move the mouse, or drag on touch screens)',
    'Throttle: Shift / Ctrl, mouse wheel, or E / Q — take off past 52 kt, land under 48 kt',
    'Rings score 300 · stars score 100 and refill the tank · birds and mountains are not your friends',
    'P pauses · R restarts · a gentle touchdown on the far runway pays the landing bonus',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 512 + i * 24));
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  shade(ctx, 0.5);
  ctx.fillStyle = PAPER;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.font = '400 17px system-ui, sans-serif';
  ctx.fillText('P to fly on · R to restart the sortie', W / 2, H / 2 + 30);
  ctx.restore();
}

export function drawEnd(ctx, game) {
  const end = game.endInfo;
  ctx.save();
  shade(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = end.kind === 'delivered' ? GREEN : end.kind === 'forced' ? AMBER : RED;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(end.title, W / 2, 190);
  ctx.fillStyle = PAPER;
  ctx.font = '400 19px system-ui, sans-serif';
  ctx.fillText(end.detail, W / 2, 232);
  ctx.font = '400 17px system-ui, sans-serif';
  const rows = [
    `Rings threaded: ${end.ringsPassed} / ${end.ringsTotal}  (+${end.ringsPassed * 300})`,
    `Fuel stars gathered: ${end.starsTaken}  (+${end.starsTaken * 100})`,
    `Landing and time bonuses: +${end.bonuses}`,
    `Hull damage: ${Math.round(end.damage)}%`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2, 292 + i * 30));
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`SCORE  ${end.score}`, W / 2, 448);
  ctx.font = '400 15px system-ui, sans-serif';
  ctx.fillStyle = PAPER;
  ctx.fillText(end.isBest ? 'A new best for this sortie!' : `Best on this sortie: ${end.best}`, W / 2, 482);
  ctx.fillText('ENTER — fly it again · ESC — back to the mission board', W / 2, 540);
  ctx.restore();
}

// ---------- small helpers ----------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
}

function roundPanel(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function label(ctx, text, x, y, size, color, align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700' : '600'} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, size) {
  ctx.fillStyle = PAPER;
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y);
}

function unit(ctx, text, x, y) {
  label(ctx, text, x, y, 13, 'rgba(244,247,242,0.7)');
}

function diamond(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(10,16,22,0.8)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function shade(ctx, alpha) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, `rgba(8,12,20,${alpha})`);
  grad.addColorStop(1, `rgba(8,12,20,${alpha + 0.14})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}
