import type { BrushKind, DrawableBrush } from './brushes';
import { Paint, type ColorInput, type Painting, type Stroke, type StrokeOptions } from './paint';

export type AgentWant = 'brush' | 'wide' | 'pencil';

export interface TaskStep {
  pg?: Painting;
  make?: () => Stroke;
  live?: Stroke | null;
  to?: number;
  speed?: number;
  color?: ColorInput;
  width?: number;
  press?: number;
  wash?: HTMLElement;
}

export interface CrewTask {
  key: string;
  top: number;
  bottom: number;
  kind: AgentWant;
  needs: CrewTask[];
  order: number;
  steps: TaskStep[];
  x?: number;
  done: boolean;
  busy: boolean;
  wanted?: boolean;
  redo?: boolean;
  swarm?: boolean;
  time?: number;
  age?: number;
  was?: number;
  run?: (n: number, d: number) => void;
  onDone?: () => void;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

const HANDLES: [string, string][] = [
  ['#B3201A', '#17161A'],
  ['#17161A', '#FFC20E'],
  ['#0B6B50', '#F4F2EA'],
  ['#D9A05B', '#B3201A'],
  ['#1C2FA8', '#FFC20E'],
  ['#E9E4D6', '#17161A'],
  ['#7A2A16', '#E5B24A'],
  ['#E8A300', '#17161A'],
];

const tasks: CrewTask[] = [];
const agents: Agent[] = [];

const state = {
  speed: 1,
  paused: false,
  still: false,
  activity: 0,
  press: 0,
};

export const step = {
  stroke: (pg: Painting, pts: [number, number][], o: StrokeOptions, speed: number): TaskStep => ({
    pg,
    make: () => new Paint.Stroke(pg, pts, o),
    speed,
    color: o.c ? o.c[0] : '#888888',
    width: o.width ?? 40,
    press: o.press ?? 1,
  }),
  part: (
    pg: Painting,
    holder: () => Stroke,
    to: number,
    speed: number,
    color: ColorInput,
    width: number,
  ): TaskStep => ({
    pg,
    make: holder,
    to,
    speed,
    color,
    width,
    press: 1,
  }),
  wash: (el: HTMLElement, color: ColorInput): TaskStep => ({
    wash: el,
    color,
  }),
};

const washLast = new WeakMap<HTMLElement, number>();
const openBuf: CrewTask[] = [];
const freeBuf: Agent[] = [];

export function washTo(el: HTMLElement, f: number): void {
  if (f >= 1) {
    washLast.delete(el);
    el.classList.remove('wash');
    el.classList.add('washed');
    el.style.removeProperty('--w');
  } else {
    const prev = washLast.get(el) ?? -1;
    if (Math.abs(f - prev) < 0.006) return;
    washLast.set(el, f);
    el.style.setProperty('--w', (f * 118).toFixed(1));
  }
}

let onChanged: (() => void) | null = null;

function complete(t: CrewTask): void {
  t.done = true;
  t.busy = false;
  t.onDone?.();
  onChanged?.();
}

function want(t: CrewTask): void {
  if (!t.done && !t.wanted) {
    t.wanted = true;
    t.needs.forEach(want);
  }
}

const ready = (t: CrewTask): boolean => !t.done && !t.busy && t.needs.every((n) => n.done);

function instant(t: CrewTask): void {
  if (t.done) return;
  t.needs.forEach(instant);
  if (t.run) {
    t.run(1, 1);
    complete(t);
    return;
  }
  for (const s of t.steps) {
    if (s.wash) {
      washTo(s.wash, 1);
      continue;
    }
    if (s.make) {
      const k = (s.live = s.live || s.make());
      k.paintTo(s.to ? s.to * k.len : k.len);
    }
  }
  agents.forEach((a) => {
    if (a.task === t) a.drop();
  });
  complete(t);
}

let made = 0;

export class Agent implements DrawableBrush {
  i: number;
  want: AgentWant;
  kind: BrushKind;
  handle: string;
  tip: string;
  hair: string;
  paint: ColorInput;
  load = 0.6;
  temp: boolean;
  size: number;
  len: number;
  az: number;
  az0: number;
  tilt = 0.7;
  roll = 0.4;
  z = 60;
  bx = 0;
  by = 0;
  vx = 0;
  vy = 0;
  hx = 0;
  hy = 0;
  x = 0;
  y = 0;
  tx?: number;
  ty?: number;
  on = false;
  state: 'idle' | 'fly' | 'work' = 'idle';
  wait = 0;
  leaving = false;
  task: CrewTask | null = null;
  n = -1;
  s: TaskStep | null = null;
  k: Stroke | null = null;
  u = 0;
  end = 0;
  f = 0;
  t = 0;
  dur = 0.5;
  fly = 0.4;
  arc = 40;
  bulge = 0;
  newSize = 34;
  newPaint: ColorInput = '#1C2FD0';
  box = { x: 0, y: 0, w: 1, h: 1 };
  from = { x: 0, y: 0, z: 0, size: 34 };
  to = { x: 0, y: 0 };

  constructor(kind: AgentWant, o: { temp?: boolean } = {}) {
    const i = made++;
    const h = HANDLES[(i * 5 + 1) % HANDLES.length];
    this.i = i;
    this.want = kind;
    this.kind = kind === 'brush' ? (i % 3 === 1 ? 'round' : 'flat') : kind;
    this.handle = kind === 'pencil' ? '#FFC20E' : kind === 'wide' ? '#D9A668' : h[0];
    this.tip = kind === 'pencil' ? '#E98E9C' : kind === 'wide' ? '#B3201A' : h[1];
    this.hair = kind === 'wide' ? '#E6D3AE' : ['#C08F55', '#8A5A30', '#E0C48E'][i % 3];
    this.paint = ['#1C2FD0', '#FFC20E', '#E5391B', '#0B7F5C'][i % 4];
    this.temp = !!o.temp;
    this.size = kind === 'pencil' ? 11 : kind === 'wide' ? 150 : 34;
    this.len = this.length(this.size);
    this.az = -0.9 + ((i % 5) - 2) * 0.09;
    this.az0 = this.az;
    this.home();
    this.x = this.hx;
    this.y = this.hy + window.scrollY;
  }

  length(s: number): number {
    return this.want === 'pencil'
      ? 210
      : this.want === 'wide'
        ? clamp(s * 2.5, 260, 760)
        : clamp(120 + s * 2.35, 165, 640);
  }

  home(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const f = (this.i * 0.618 + 0.2) % 1;
    const side = this.want === 'wide' ? 0 : this.i % 4;
    if (side === 0) {
      this.hx = this.want === 'wide' ? -900 : -520;
      this.hy = h * (0.3 + f * 0.6);
    } else if (side === 1) {
      this.hx = w + 140;
      this.hy = h * f;
    } else if (side === 2) {
      this.hx = w * f;
      this.hy = -170;
    } else {
      this.hx = w * f;
      this.hy = h + 640;
    }
  }

  take(t: CrewTask): void {
    this.task = t;
    t.busy = true;
    this.n = -1;
    this.next(true);
  }

  drop(): void {
    this.task = null;
    this.s = null;
    this.k = null;
    this.state = 'idle';
    this.wait = 0.02;
  }

  next(first = false): void {
    if (!this.task) return;
    const s = this.task.steps[++this.n];
    if (!s) {
      const t = this.task;
      this.task = null;
      this.s = null;
      this.state = 'idle';
      this.wait = 0.02;
      complete(t);
      return;
    }
    this.s = s;
    let to: { x: number; y: number };
    if (s.wash) {
      const r = s.wash.getBoundingClientRect();
      this.box = { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
      to = this.washAt(0);
      this.newSize = clamp(r.height * 0.5, 20, 46);
      this.dur = clamp(r.width / 1100, 0.3, 0.75) * (1 + clamp(r.height / 500, 0, 0.5));
    } else {
      this.k = s.live = s.live || s.make!();
      this.u = this.k.u;
      this.end = s.to ? s.to * this.k.len : this.k.len;
      const p = this.k.at(this.u);
      to = { x: p.x + s.pg!.x, y: p.y + s.pg!.y };
      this.newSize = this.want === 'pencil' ? 11 : clamp((s.width ?? 40) * 0.84, 9, 330);
    }
    const d = Math.hypot(to.x - this.x, to.y - this.y);
    this.from = { x: this.x, y: this.y, z: this.z, size: this.size };
    this.to = to;
    this.t = 0;
    this.fly = first ? clamp(d / 1900, 0.2, 0.62) : clamp(d / 3400, 0.03, 0.4);
    this.arc = first ? 90 + this.size * 0.5 : clamp(d * 0.35, 6, 80);
    this.bulge = (this.i % 2 ? 1 : -1) * d * (first ? 0.16 : 0.08);
    this.newPaint = s.color ?? '#1C2FD0';
    this.state = 'fly';
  }

  washAt(f: number): { x: number; y: number } {
    const b = this.box;
    return { x: b.x + b.w * f, y: b.y + b.h * (0.5 + 0.42 * Math.sin(f * 17)) };
  }

  update(dt: number, rate: number): void {
    const px = this.x;
    const py = this.y;
    let press = 0;
    if (this.state === 'fly') {
      this.t += (dt * rate) / this.fly;
      const t = clamp(this.t, 0, 1);
      const e = ease(t);
      const a = this.from;
      const b = this.to;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.sin(e * Math.PI) * this.bulge;
      this.x = a.x + dx * e - (dy / d) * k;
      this.y = a.y + dy * e + (dx / d) * k;
      this.z = a.z * (1 - e) + Math.sin(e * Math.PI) * this.arc;
      this.size = a.size + (this.newSize - a.size) * Math.min(1, e * 1.4);
      if (t > 0.3) {
        this.paint = this.newPaint;
        this.load = 0.72;
      }
      if (t >= 1) {
        this.state = 'work';
        this.f = 0;
        this.z = 0;
      }
    } else if (this.state === 'work' && this.s) {
      press = 1;
      state.press += this.want === 'wide' ? 3 : 1;
      if (this.s.wash) {
        this.f += (dt * rate) / this.dur;
        const p = this.washAt(clamp(this.f, 0, 1));
        this.x = p.x;
        this.y = p.y;
        washTo(this.s.wash, clamp(this.f, 0, 1));
        this.z = 3;
        press = 0.6;
        if (this.f >= 1) this.next();
      } else if (this.k) {
        const L = this.end;
        const w = this.k.o.width;
        const slow = clamp(Math.min(this.u + w * 0.25, L - this.u + w * 0.2) / (w * 0.9), 0.32, 1);
        this.u = Math.min(L, this.u + (this.s.speed ?? 1200) * slow * dt * rate);
        this.k.paintTo(this.u);
        const p = this.k.at(this.u);
        this.x = p.x + this.s.pg!.x;
        this.y = p.y + this.s.pg!.y;
        this.load = 0.74 - (0.4 * this.u) / Math.max(1, this.k.len);
        press = this.s.press ?? 1;
        if (this.u >= L - 0.01) this.next();
      }
    } else {
      this.wait -= dt;
      if (this.wait < -0.35) {
        const hy = this.hy + window.scrollY;
        const k = 1 - Math.exp(-dt * 1.7);
        this.x += (this.hx - this.x) * k;
        this.y += (hy - this.y) * k;
        this.z += (80 - this.z) * k * 2;
      } else {
        this.z += (34 - this.z) * (1 - Math.exp(-dt * 5));
        this.y -= 26 * dt;
      }
    }

    const ix = 1 / Math.max(dt, 0.004);
    const k = 1 - Math.exp(-dt * 16);
    this.vx += ((this.x - px) * ix - this.vx) * k;
    this.vy += ((this.y - py) * ix - this.vy) * k;
    const v = Math.hypot(this.vx, this.vy);
    const B = this.len * 0.2 * press * clamp(v / 700, 0.15, 1);
    this.bx += ((v > 5 ? (this.vx / v) * B : 0) - this.bx) * k;
    this.by += ((v > 5 ? (this.vy / v) * B : 0) - this.by) * k;
    this.len += (this.length(this.size) - this.len) * (1 - Math.exp(-dt * 14));
    this.az += (this.az0 + clamp(this.vx / 2600, -0.32, 0.32) - this.az) * k * 0.5;
    this.tilt += ((press ? 0.82 : 0.52) - this.tilt) * k * 0.5;
    if (v > 60 && press) {
      const r = Math.atan2(this.vy, this.vx);
      const d = (((r - this.roll) % Math.PI) + Math.PI * 1.5) % Math.PI - Math.PI / 2;
      this.roll += d * k * 0.7;
    }
  }

  isSeen(scrollY: number, vw: number, vh: number): boolean {
    const y = this.y - scrollY;
    return this.x > -820 && this.x < vw + 130 && y > -160 && y < vh + 620;
  }

  get seen(): boolean {
    return this.isSeen(window.scrollY, window.innerWidth, window.innerHeight);
  }
}

export const Crew = {
  tasks,
  agents,
  state,
  step,
  washTo,
  instant,
  Agent,

  set changed(fn: (() => void) | null) {
    onChanged = fn;
  },

  add(o: Partial<CrewTask> & { key: string; top: number; bottom: number }): CrewTask {
    const t: CrewTask = Object.assign(
      {
        kind: 'brush' as AgentWant,
        needs: [] as CrewTask[],
        order: 0,
        steps: [] as TaskStep[],
        done: false,
        busy: false,
      },
      o,
    );
    tasks.push(t);
    return t;
  },

  hire(kind: AgentWant, n: number, o?: { temp?: boolean }): void {
    for (let i = 0; i < n; i++) agents.push(new Agent(kind, o));
  },

  reset(): void {
    tasks.length = 0;
    agents.length = 0;
    made = 0;
  },

  update(
    dt: number,
    top = window.scrollY,
    vh = window.innerHeight,
    vw = window.innerWidth,
    scrollHeight = document.documentElement.scrollHeight,
  ): void {
    if (state.paused) return;
    const end = top + vh >= scrollHeight - 4;
    state.press = 0;
    let quick = 5;
    openBuf.length = 0;

    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      if (t.done) continue;
      if (t.bottom < top - 40 && !t.busy && quick > 0) {
        quick--;
        instant(t);
        continue;
      }
      if (!t.wanted && !end && t.top > top + vh * 0.93) continue;
      if (!ready(t)) {
        t.needs.forEach(want);
        continue;
      }
      if (state.still) {
        if (quick-- > 0) instant(t);
        continue;
      }
      if (t.run) {
        t.age = (t.age || 0) + (dt * state.speed) / (t.time || 1);
        const f = Math.min(1, t.age);
        const was = t.was || 0;
        t.run(f, f - was);
        t.was = f;
        if (f >= 1) complete(t);
        continue;
      }
      openBuf.push(t);
    }

    openBuf.sort((a, b) => a.order - b.order || a.top - b.top);
    freeBuf.length = 0;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.state === 'idle' && a.wait <= 0 && !a.leaving) freeBuf.push(a);
    }
    const midX = vw * 0.5;
    for (let i = 0; i < openBuf.length; i++) {
      const t = openBuf[i];
      let best: Agent | undefined;
      let bd = 1e9;
      for (let j = 0; j < freeBuf.length; j++) {
        const a = freeBuf[j];
        if (a.want === t.kind && !a.task) {
          const d = Math.hypot(a.x - (t.x ?? midX), a.y - t.top);
          if (d < bd) {
            bd = d;
            best = a;
          }
        }
      }
      if (best) best.take(t);
    }

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const off = a.task && !a.task.swarm && (a.task.bottom < top || a.task.top > top + vh);
      a.update(dt, state.speed * (off ? 3.5 : 1));
    }
    for (let i = agents.length - 1; i >= 0; i--) {
      if (agents[i].temp && agents[i].state === 'idle' && agents[i].wait < -3) agents.splice(i, 1);
    }
    state.activity += (Math.min(1, state.press / 6) - state.activity) * (1 - Math.exp(-dt * 10));
  },

  waiting: (top = window.scrollY, vh = window.innerHeight): boolean =>
    tasks.some((t) => !t.done && t.top < top + vh * 0.8 && t.bottom > top),

  progress: (): [number, number] => [tasks.filter((t) => t.done).length, tasks.length],
};
