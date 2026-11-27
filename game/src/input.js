// Skyward Courier — pilot input from keyboard, mouse and touch.
//
// The rest of the game reads three things from here: the pitch and roll stick axes
// (-1..1), the throttle movement, and edge-triggered action presses (start, pause,
// restart, mission select). Keyboard is primary; the mouse works as a stick when it
// moves over the canvas, and touch gets a left-half stick plus a right-edge throttle.

const held = new Set();
const pressedOnce = new Set();

const KEY_ACTIONS = {
  Enter: 'confirm',
  Space: 'confirm',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  ArrowLeft: 'selectPrev',
  ArrowRight: 'selectNext',
  KeyA: 'selectPrev',
  KeyD: 'selectNext',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouse = { x: 0.5, y: 0.5, active: false, wheel: 0 };
    this.touchStick = { x: 0, y: 0, active: false, id: -1 };
    this.touchThrottle = { value: 0, active: false, id: -1, startY: 0, startValue: 0 };
    this.touchConfirm = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!held.has(e.code)) {
        held.add(e.code);
        const action = KEY_ACTIONS[e.code];
        if (action) pressedOnce.add(action);
      }
    });
    window.addEventListener('keyup', (e) => held.delete(e.code));
    window.addEventListener('blur', () => held.clear());

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) / rect.width;
      this.mouse.y = (e.clientY - rect.top) / rect.height;
      this.mouse.active = true;
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.active = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.mouse.wheel += Math.sign(e.deltaY) * -1; // wheel up = more throttle
    }, { passive: false });
    canvas.addEventListener('mousedown', () => { this.touchConfirm = true; });

    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (const t of e.changedTouches) {
        const x = (t.clientX - rect.left) / rect.width;
        const y = (t.clientY - rect.top) / rect.height;
        if (x < 0.55 && this.touchStick.id === -1) {
          this.touchStick = { x: 0, y: 0, active: true, id: t.identifier, startX: x, startY: y };
        } else if (this.touchThrottle.id === -1) {
          this.touchThrottle = { value: 0, active: true, id: t.identifier, startY: y, startValue: 0 };
        }
        this.touchConfirm = true;
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      for (const t of e.changedTouches) {
        const x = (t.clientX - rect.left) / rect.width;
        const y = (t.clientY - rect.top) / rect.height;
        if (t.identifier === this.touchStick.id) {
          this.touchStick.x = clamp((x - (this.touchStick.startX ?? x)) * 3.2, -1, 1);
          this.touchStick.y = clamp((y - (this.touchStick.startY ?? y)) * 3.2, -1, 1);
        }
        if (t.identifier === this.touchThrottle.id) {
          this.touchThrottle.value = clamp((this.touchThrottle.startY - y) * 1.6, -1, 1);
        }
      }
    }, { passive: false });
    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.touchStick.id) this.touchStick = { x: 0, y: 0, active: false, id: -1 };
        if (t.identifier === this.touchThrottle.id) this.touchThrottle = { value: 0, active: false, id: -1, startY: 0, startValue: 0 };
      }
    };
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
  }

  // Stick axes: pitch -1 (nose down) .. 1 (nose up), roll -1 (left) .. 1 (right).
  stick() {
    let pitch = 0;
    let roll = 0;
    if (held.has('ArrowUp') || held.has('KeyW')) pitch += 1;
    if (held.has('ArrowDown') || held.has('KeyS')) pitch -= 1;
    if (held.has('ArrowLeft') || held.has('KeyA')) roll -= 1;
    if (held.has('ArrowRight') || held.has('KeyD')) roll += 1;
    if (pitch === 0 && roll === 0) {
      if (this.touchStick.active) {
        roll = this.touchStick.x;
        pitch = -this.touchStick.y;
      } else if (this.mouse.active && held.size === 0) {
        roll = clamp((this.mouse.x - 0.5) * 1.7, -1, 1);
        pitch = clamp((0.5 - this.mouse.y) * 1.5, -1, 1);
        if (Math.abs(roll) < 0.08) roll = 0;
        if (Math.abs(pitch) < 0.08) pitch = 0;
      }
    }
    return { pitch: clamp(pitch, -1, 1), roll: clamp(roll, -1, 1) };
  }

  // Throttle change per second from keys, wheel and touch, -1..1.
  throttleDelta() {
    let delta = 0;
    if (held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyE')) delta += 1;
    if (held.has('ControlLeft') || held.has('KeyQ')) delta -= 1;
    if (this.mouse.wheel !== 0) {
      delta += this.mouse.wheel * 0.6;
      this.mouse.wheel = 0;
    }
    if (this.touchThrottle.active) delta += this.touchThrottle.value;
    return clamp(delta, -1, 1);
  }

  takePress(action) {
    if (action === 'confirm' && this.touchConfirm) {
      this.touchConfirm = false;
      return true;
    }
    if (pressedOnce.has(action)) {
      pressedOnce.delete(action);
      return true;
    }
    return false;
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
