// Keyboard and mouse input. Keys are tracked as a set; the mouse steers by
// offset from screen centre while held (or always, once it has moved), which
// gives the gentle "point where you want to go" feel of a yoke.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0.5, y: 0.5, active: false, down: false };
    this.pressed = new Set();   // one-shot keys, cleared each frame by main
    this.click = null;          // {x, y} in logical 1280x720 coordinates
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) / rect.width;
      this.mouse.y = (event.clientY - rect.top) / rect.height;
      if (this.mouse.down) this.mouse.active = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.down = true;
      this.mouse.active = true;
      this.click = {
        x: ((event.clientX - rect.left) / rect.width) * 1280,
        y: ((event.clientY - rect.top) / rect.height) * 720,
      };
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  has(...keys) {
    return keys.some((k) => this.keys.has(k));
  }

  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  /** Flight controls for one step: pitch/roll/throttle in -1..1, plus drop. */
  controls() {
    let pitch = 0;
    let roll = 0;
    let throttle = 0;
    if (this.has('w', 'arrowup')) pitch += 1;
    if (this.has('s', 'arrowdown')) pitch -= 1;
    if (this.has('a', 'arrowleft')) roll -= 1;
    if (this.has('d', 'arrowright')) roll += 1;
    if (this.has('shift')) throttle += 1;
    if (this.has('control', 'ctrl')) throttle -= 1;
    if (this.mouse.active && this.mouse.down) {
      // Drag-steer: right of centre banks right, above centre climbs.
      roll += clamp((this.mouse.x - 0.5) * 2.6, -1, 1);
      pitch += clamp((0.5 - this.mouse.y) * 2.2, -1, 1);
    }
    return {
      pitch: clamp(pitch, -1, 1),
      roll: clamp(roll, -1, 1),
      throttle,
      drop: this.wasPressed(' '),
    };
  }

  endFrame() {
    this.pressed.clear();
    this.click = null;
  }
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
