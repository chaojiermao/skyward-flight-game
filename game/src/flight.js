// Skyward Courier — the aeroplane and how it flies.
//
// A forgiving but honest little flight model: throttle sets a target speed, the
// elevator trades speed for climb, bank turns the nose (tighter when slow, wallowing
// when fast), and below the stall speed the wing gives up and the nose drops. Fuel
// burns with the throttle; the hull takes damage elsewhere and is read from here.

import { FLIGHT } from './config.js';
import { heightAt } from './world.js';

export class Plane {
  constructor(world, mission) {
    const home = world.home;
    this.x = home.x;
    this.z = home.z + home.length / 2 - 90; // parked near the south end of the strip
    this.y = home.alt + FLIGHT.gearHeight;
    this.heading = 0; // north
    this.pitch = 0; // radians, + climbs
    this.roll = 0; // radians, + banks right
    this.speed = 0; // m/s
    this.throttle = 0;
    this.verticalSpeed = 0;
    this.fuel = mission.fuel;
    this.damage = 0; // 0 sound .. 100 wrecked
    this.onGround = true;
    this.stalled = false;
    this.engineOut = false;
    this.shake = 0; // camera/cockpit shake, decays
    this.propPhase = 0;
    this.time = 0;
  }

  groundHeight(world) {
    return heightAt(this.x, this.z, world);
  }

  // Advance the model. events is filled with things the game reacts to:
  // { tookOff, touchedDown: {speed, verticalSpeed, onRunway} , crashed: reason }
  update(dt, stick, throttleDelta, world, events) {
    this.time += dt;
    this.throttle = clamp(this.throttle + throttleDelta * dt * 0.55, 0, 1);
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.engineOut = true;
    }
    const power = this.engineOut ? 0 : this.throttle;

    // Airspeed chases the throttle's target; climbing bleeds it, diving feeds it.
    const target = FLIGHT.minThrottleSpeed + power * (FLIGHT.maxThrottleSpeed - FLIGHT.minThrottleSpeed);
    const ground = this.groundHeight(world);
    if (this.onGround) {
      const accel = power * 7.5 - 0.6 - this.speed * 0.012;
      this.speed = Math.max(0, this.speed + accel * dt);
    } else {
      const chase = (this.engineOut ? 0.22 : 0.5) * dt;
      this.speed += (target - this.speed) * chase;
      this.speed -= Math.sin(this.pitch) * FLIGHT.gravity * 0.62 * dt;
      this.speed -= this.speed * 0.0016 * dt * 60 * 0.016;
      this.speed = Math.max(9, this.speed);
    }

    // Elevator: the stick asks for a pitch; the wing can only hold it with speed.
    const wantPitch = stick.pitch >= 0
      ? stick.pitch * FLIGHT.maxPitchUp
      : stick.pitch * -FLIGHT.maxPitchDown;
    this.pitch += (wantPitch - this.pitch) * Math.min(1, FLIGHT.pitchResponse * dt);
    this.stalled = !this.onGround && this.speed < FLIGHT.stallSpeed;
    if (this.stalled) {
      this.pitch += (-0.34 - this.pitch) * Math.min(1, 2.4 * dt); // the nose falls away
    }

    // Ailerons: bank follows the stick, and bank is what turns the aeroplane.
    const wantRoll = stick.roll * FLIGHT.maxRoll;
    this.roll += (wantRoll - this.roll) * Math.min(1, FLIGHT.rollResponse * dt);
    if (!this.onGround) {
      const turnRate = (FLIGHT.gravity * Math.tan(this.roll)) / Math.max(this.speed, 20);
      this.heading += turnRate * dt;
    } else if (this.speed > 4) {
      this.heading += stick.roll * 0.25 * dt * (this.speed / 30); // nosewheel steering
    }

    // Move: forward is heading in the ground plane, tilted by pitch.
    const climb = Math.sin(this.pitch) * this.speed;
    const forwardSpeed = Math.cos(this.pitch) * this.speed;
    const fx = Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    this.x += fx * forwardSpeed * dt;
    this.z += fz * forwardSpeed * dt;

    if (this.onGround) {
      this.y = ground + FLIGHT.gearHeight;
      this.verticalSpeed = 0;
      const liftOff = this.speed >= FLIGHT.liftoffSpeed && this.pitch > 0.045;
      if (liftOff) {
        this.onGround = false;
        events.tookOff = true;
      } else if (this.y > ground + FLIGHT.gearHeight + 40) {
        this.onGround = false; // rolled off a cliff edge, unlikely but honest
      }
    } else {
      this.verticalSpeed = climb;
      this.y += climb * dt;
      const floorY = ground + FLIGHT.gearHeight;
      if (this.y <= floorY) {
        this.y = floorY;
        this.onGround = true;
        events.touchedDown = {
          speed: this.speed,
          verticalSpeed: climb,
          x: this.x,
          z: this.z,
        };
      }
    }

    // Fuel and wear.
    if (!this.engineOut && (this.throttle > 0.02 || !this.onGround)) {
      const burn = FLIGHT.fuelBurnAtIdle + power * FLIGHT.fuelBurnAtFullThrottle;
      this.fuel = Math.max(0, this.fuel - burn * dt * (this.onGround ? 0.4 : 1));
      if (this.fuel <= 0) this.engineOut = true;
    }
    this.propPhase += dt * (4 + power * 46 + this.speed * 0.12);
    this.shake = Math.max(0, this.shake - dt * 1.7);
    if (this.stalled) this.shake = Math.max(this.shake, 0.22);
  }

  hurt(amount) {
    this.damage = Math.min(100, this.damage + amount);
    this.shake = Math.min(1, this.shake + amount / 38);
  }

  speedKt() {
    return this.speed * 1.944;
  }

  altitudeFt(world) {
    return Math.max(0, (this.y - 8)) * 3.281; // feet above the field elevation
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
