// Skyward Courier — particles: star sparkles, ring bursts, wingtip contrails, dust on
// the rollout, smoke from a hurt engine and the sad confetti of a crash. Particles
// live in the world (they are projected like everything else) except the crash
// debris, which is happier in screen space; both kinds are pooled in one list with a
// space tag.

export class Particles {
  constructor() {
    this.items = [];
  }

  spawn(p) {
    if (this.items.length > 420) this.items.splice(0, this.items.length - 420);
    this.items.push(Object.assign({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      life: 1, age: 0, size: 3, color: '#ffffff', gravity: 0, drag: 0, space: 'world', fade: 1,
    }, p));
  }

  burst(x, y, z, color, count = 16, speed = 9, life = 0.7, size = 3.4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = (Math.random() - 0.5) * Math.PI;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.spawn({
        x, y, z,
        vx: Math.cos(a) * Math.cos(b) * s,
        vy: Math.sin(b) * s + 2,
        vz: Math.sin(a) * Math.cos(b) * s,
        life: life * (0.6 + Math.random() * 0.7),
        size: size * (0.6 + Math.random() * 0.8),
        color, gravity: -2.5, drag: 1.6,
      });
    }
  }

  trail(x, y, z, color = 'rgba(255,255,255,0.5)') {
    this.spawn({ x, y, z, life: 0.55, size: 2.6, color, drag: 0.4 });
  }

  smoke(x, y, z) {
    this.spawn({
      x: x + (Math.random() - 0.5) * 2, y: y + 1, z: z + (Math.random() - 0.5) * 2,
      vx: (Math.random() - 0.5) * 2, vy: 4.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 2,
      life: 1.3, size: 6.5, color: 'rgba(60,58,60,0.55)', drag: 0.5,
    });
  }

  dust(x, y, z, count = 3) {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + (Math.random() - 0.5) * 6, y: y + 0.5, z: z + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 5, vy: 1.6 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 5,
        life: 0.8, size: 4.6, color: 'rgba(196,178,140,0.6)', gravity: -1, drag: 1.4,
      });
    }
  }

  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.age += dt;
      if (p.age >= p.life) {
        items.splice(i, 1);
        continue;
      }
      const dragK = Math.max(0, 1 - p.drag * dt);
      p.vx *= dragK;
      p.vz *= dragK;
      p.vy = p.vy * dragK + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  clear() {
    this.items.length = 0;
  }
}
