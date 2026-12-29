import { PAINT, PICTURES_MAP, SITE, TUBES, WORK } from '../data/content';
import { Brushes } from './brushes';
import { Crew, type CrewTask } from './crew';
import { LETTERS } from './letters';
import { Paint, type ColorInput, type Painting, type Stroke } from './paint';
import { Sound } from './sound';
import { sunsetPlan } from './sunset';

export interface StudioCallbacks {
  onProgress: (done: number, total: number) => void;
  onPauseChange: (paused: boolean) => void;
  onSpeedChange: (speed: number) => void;
  onSoundChange: (on: boolean) => void;
  onTourChange: (touring: boolean) => void;
  onTubeChange: (tubeIdx: number) => void;
  onFlatMode: () => void;
}

export interface StudioHandle {
  togglePause: () => void;
  cycleSpeed: () => void;
  toggleSound: () => void;
  toggleTour: () => void;
  restart: () => void;
  selectTube: (idx: number) => void;
  setBrushSize: (size: number) => void;
  wipeEasel: () => void;
  saveEasel: () => void;
  isWorkDone: (id: string) => boolean;
  destroy: () => void;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const C = PAINT;
const S = Crew.step;
const SPEEDS = [1, 2, 0.5];

export async function mountStudio(callbacks: StudioCallbacks): Promise<StudioHandle> {
  const root = document.documentElement;
  const $ = <T extends Element>(s: string, r: ParentNode = document): T | null => r.querySelector<T>(s);
  const $$ = <T extends Element>(s: string, r: ParentNode = document): T[] => [...r.querySelectorAll<T>(s)];

  const qs = new URLSearchParams(window.location.search);
  const paintCanvas = $<HTMLCanvasElement>('#paint');
  const brushCanvas = $<HTMLCanvasElement>('#brushes');

  let ok = false;
  try {
    ok =
      !qs.has('flat') &&
      !!paintCanvas &&
      !!brushCanvas &&
      Paint.init(paintCanvas) &&
      Brushes.init(brushCanvas);
  } catch (err) {
    console.error('WebGL 2 initialization failed:', err);
  }

  if (!ok) {
    root.classList.add('flat');
    callbacks.onFlatMode();
    $$<HTMLElement>('.piece').forEach((p) => {
      const id = p.dataset.id;
      const shot = $<HTMLElement>('.shot', p);
      if (id && shot && PICTURES_MAP[id]?.paint) {
        shot.style.backgroundImage = `url(${PICTURES_MAP[id].paint})`;
      }
    });
    const portrait = $<HTMLElement>('.portrait');
    if (portrait && PICTURES_MAP.hero.paint) {
      portrait.style.backgroundImage = `url(${PICTURES_MAP.hero.paint})`;
    }
    return {
      togglePause: () => {},
      cycleSpeed: () => {},
      toggleSound: () => {},
      toggleTour: () => {},
      restart: () => {},
      selectTube: () => {},
      setBrushSize: () => {},
      wipeEasel: () => {},
      saveEasel: () => {},
      isWorkDone: () => true,
      destroy: () => {},
    };
  }

  root.classList.add('painting');
  Crew.state.still =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches && !qs.has('motion');
  if (qs.has('clean')) document.body.classList.add('clean');
  if (qs.has('speed')) {
    Crew.state.speed = Math.max(0.25, Math.min(6, Number(qs.get('speed')) || 1));
    callbacks.onSpeedChange(Crew.state.speed);
  }

  let destroyed = false;
  let rafId = 0;

  await Promise.all([
    document.fonts.load(
      `80px "Dela Gothic One"`,
      `${SITE.heroLeftWord}${SITE.heroRightWord}THINGSBUILTHOWWEBUILDITOURTURN SAYHELLO`,
    ),
    document.fonts.load('18px "Instrument Sans"'),
    Paint.decode('hero', 'paint'),
    Paint.decode('hero', 'pencil'),
    Paint.decode('front', 'pencil'),
    ...WORK.flatMap((w) => [Paint.decode(w.id, 'paint'), Paint.decode(w.id, 'pencil')]),
  ]);

  if (destroyed) {
    return {
      togglePause: () => {},
      cycleSpeed: () => {},
      toggleSound: () => {},
      toggleTour: () => {},
      restart: () => {},
      selectTube: () => {},
      setBrushSize: () => {},
      wipeEasel: () => {},
      saveEasel: () => {},
      isWorkDone: () => false,
      destroy: () => {},
    };
  }

  const finished = new Set<string>();
  let easel: { pg: Painting; rect: [number, number, number, number]; sketch: CrewTask[] } | null =
    null;
  let swarmed = false;
  let tour = qs.has('tour');
  let tube = 0;
  let brushSliderValue = 42;
  let liveStroke: Stroke | null = null;
  let trail: [number, number][] = [];
  let trailDirty = false;
  let lastScrollHeight = document.documentElement.scrollHeight;
  let secOffsets: { id: string; top: number; ink: string }[] = [];
  let lastHeaderY = -1;
  let lastCurId = '';
  let lastAway = false;
  let lastMoved = false;

  callbacks.onTourChange(tour);

  const at = (pg: Painting, el: Element): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left + window.scrollX - pg.x, y: r.top + window.scrollY - pg.y, w: r.width, h: r.height };
  };

  function job(
    pg: Painting,
    key: string,
    y0: number,
    y1: number,
    o: Partial<CrewTask>,
  ): CrewTask {
    const t = Crew.add(Object.assign({ key, top: pg.y + y0, bottom: pg.y + y1 }, o));
    t.onDone = () => finished.add(key);
    if (finished.has(key)) t.redo = true;
    return t;
  }

  function scrub(
    b: Box,
    angle: number,
    width: number,
    gap: number,
    bow = 0.06,
    over = 0.5,
  ): [number, number][][] {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const L = Math.abs(b.w * c) + Math.abs(b.h * s) + width * over * 2;
    const D = Math.abs(b.w * s) + Math.abs(b.h * c);
    const n = Math.max(1, Math.ceil(D / (width * gap)));
    const out: [number, number][][] = [];
    for (let i = 0; i <= n; i++) {
      const d = -D / 2 + (D * i) / n;
      let t0 = 1e9;
      let t1 = -1e9;
      for (let k = 0; k <= 60; k++) {
        const t = -L / 2 + (L * k) / 60;
        const x = cx + c * t - s * d;
        const y = cy + s * t + c * d;
        if (
          x > b.x - width * 0.5 &&
          x < b.x + b.w + width * 0.5 &&
          y > b.y - width * 0.5 &&
          y < b.y + b.h + width * 0.5
        ) {
          t0 = Math.min(t0, t);
          t1 = Math.max(t1, t);
        }
      }
      if (t1 - t0 < width * 0.5) continue;
      const p: [number, number][] = [];
      for (let k = 0; k <= 4; k++) {
        const t = t0 + ((t1 - t0) * k) / 4;
        const w = d + Math.sin((k / 4) * Math.PI) * (t1 - t0) * bow;
        p.push([cx + c * t - s * w, cy + s * t + c * w]);
      }
      out.push(i % 2 ? p.reverse() : p);
    }
    return out;
  }

  const split = <T,>(a: T[], n: number): T[][] => {
    const out: T[][] = Array.from({ length: Math.min(n, a.length) }, () => []);
    if (!out.length) return out;
    a.forEach((v, i) => out[Math.min(out.length - 1, Math.floor((i / a.length) * out.length))].push(v));
    return out;
  };

  interface HeadingSpec {
    el: HTMLElement;
    colors: ColorInput[] | ((i: number, len: number) => ColorInput[]);
    order?: number;
    needs?: CrewTask[] | ((i: number) => CrewTask[]);
    rule?: string;
  }

  function headings(pg: Painting, list: HeadingSpec[]): CrewTask[] {
    const cv = document.createElement('canvas');
    const m = cv.getContext('2d', { willReadFrequently: false })!;
    const boxes = list.map((h) => at(pg, h.el));
    const x0 = Math.min(...boxes.map((b) => b.x)) - 20;
    const y0 = Math.min(...boxes.map((b) => b.y)) - 20;
    const x1 = Math.max(...boxes.map((b) => b.x + b.w)) + 20;
    const y1 = Math.max(...boxes.map((b) => b.y + b.h)) + 20;
    const k = Math.min(2, 4000 / Math.max(1, x1 - x0));
    cv.width = Math.max(1, Math.round((x1 - x0) * k));
    cv.height = Math.max(1, Math.round((y1 - y0) * k));
    m.scale(k, k);
    m.translate(-x0, -y0);
    m.fillStyle = '#fff';
    pg.maskRect = [x0, y0, x1 - x0, y1 - y0];

    const tasks: CrewTask[] = [];
    list.forEach((h, hi) => {
      const cs = getComputedStyle(h.el);
      const node = h.el.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) return;
      const text = (node as Text).data;
      const size = parseFloat(cs.fontSize);
      m.font = `${size}px "Dela Gothic One"`;
      m.textBaseline = 'alphabetic';
      const fm = m.measureText('H');
      const cap = fm.actualBoundingBoxAscent;
      const range = document.createRange();
      let gy0 = 1e9;
      let gy1 = 0;
      let addedCount = 0;

      [...text].forEach((ch, i) => {
        if (ch === ' ' || !LETTERS[ch]) return;
        const need = (typeof h.needs === 'function' ? h.needs(i) : h.needs) || [];
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        const x = r.left + window.scrollX - pg.x;
        const base =
          r.top +
          window.scrollY -
          pg.y +
          (r.height - fm.fontBoundingBoxAscent - fm.fontBoundingBoxDescent) / 2 +
          fm.fontBoundingBoxAscent;
        m.fillText(ch, x, base);
        const g = m.measureText(ch);
        const gx = x - g.actualBoundingBoxLeft;
        const gw = g.actualBoundingBoxLeft + g.actualBoundingBoxRight;
        const gy = base - g.actualBoundingBoxAscent;
        const gh = g.actualBoundingBoxAscent + g.actualBoundingBoxDescent;
        gy0 = Math.min(gy0, gy);
        gy1 = Math.max(gy1, gy + gh);
        const cols = typeof h.colors === 'function' ? h.colors(i, text.length) : h.colors;
        const w = cap * 0.47;
        tasks.push(
          job(pg, `${pg.el.id}-h${hi}-${i}`, gy, gy + gh, {
            x: pg.x + gx,
            order: h.order ?? 1,
            needs: need,
            steps: LETTERS[ch].map((st) =>
              S.stroke(
                pg,
                st.pts.map(([a, b]) => [gx + a * gw, gy + b * gh]),
                { width: w, c: cols, smooth: st.smooth, masked: true, body: 1.15, dry: 0.06, rag: 0.05 },
                cap * 6.6 + 480,
              ),
            ),
          }),
        );
        addedCount++;
      });

      const b = boxes[hi];
      const ln = (y: number): [number, number][] => [
        [b.x - 26, y + 1],
        [b.x + b.w * 0.5, y - 1],
        [b.x + b.w + 30, y],
      ];
      const rule = job(pg, `${pg.el.id}-r${hi}`, gy0, gy1, {
        kind: 'pencil',
        order: 0,
        needs: typeof h.needs === 'function' ? [] : h.needs || [],
        x: pg.x + b.x,
        steps: [ln(gy0), ln(gy1).reverse()].map((p) =>
          S.stroke(
            pg,
            p,
            { width: 2.4, c: [h.rule || C.graphite], body: 0.02, dry: 0.5, rag: 0.2, alpha: h.rule ? 0.5 : 0.55 },
            3600,
          ),
        ),
      });
      if (addedCount > 0) {
        tasks.slice(-addedCount).forEach((t) => {
          t.needs = [...t.needs, rule];
        });
      }
    });

    pg.mask = Paint.maskFrom(cv);
    return tasks;
  }

  function washes(
    pg: Painting,
    els: HTMLElement[],
    color: ColorInput,
    o: { tag?: string; order?: number; needs?: CrewTask[] } = {},
  ): CrewTask[] {
    return els
      .map((el, i) => {
        if (el.classList.contains('washed')) return null;
        const b = at(pg, el);
        return job(
          pg,
          `${pg.el.id}-w-${o.tag || ''}${i}`,
          b.y,
          b.y + b.h,
          Object.assign({ order: 3, x: pg.x + b.x, steps: [S.wash(el, color)] }, o),
        );
      })
      .filter((t): t is CrewTask => !!t);
  }

  function framed(
    pg: Painting,
    id: string,
    el: HTMLElement,
    frame: HTMLElement,
    needs: CrewTask[],
    tag: string,
  ) {
    const f = at(pg, frame);
    const b = at(pg, el);
    const rect: [number, number, number, number] = [b.x, b.y, b.w, b.h];
    const y0 = f.y;
    const y1 = f.y + f.h;
    const o = { x: pg.x + f.x, order: 2 };
    const shade = job(pg, `${tag}-shadow`, y0, y1, {
      needs,
      time: 0.5,
      run: (_n, d) => {
        if (d > 0) Paint.shadow(pg, f.x + 4, f.y + 14, f.w, f.h, 30, 1 - Math.pow(1 - 0.5, d));
      },
    });
    const prime = split(scrub(f, 0, Math.min(120, f.h / 4), 0.62, 0, 0.2), 2).map((p, i) =>
      job(pg, `${tag}-prime${i}`, y0, y1, {
        ...o,
        order: 1,
        needs: [shade],
        steps: p.map((q) =>
          S.stroke(
            pg,
            q,
            {
              width: Math.min(120, f.h / 4),
              c: [C.white, '#FFFFFF', '#EEF0F6'],
              clip: [f.x, f.y, f.w, f.h],
              body: 0.2,
              dry: 0,
              rag: 0.1,
            },
            3600,
          ),
        ),
      }),
    );
    const sketch = split(scrub(b, 0.5, 90, 0.62), 2).map((p, i) =>
      job(pg, `${tag}-pencil${i}`, y0, y1, {
        ...o,
        kind: 'pencil',
        needs: prime,
        steps: p.map((q) =>
          S.stroke(
            pg,
            q,
            { mode: 2, src: [id, 'pencil'], rect, width: 110, c: [C.graphite], alpha: 0.85, clip: rect },
            3400,
          ),
        ),
      }),
    );
    return { f, b, rect, sketch, prime, o, y0, y1 };
  }

  function picture(
    pg: Painting,
    id: string,
    el: HTMLElement,
    frame: HTMLElement,
    needs: CrewTask[],
  ): CrewTask[] {
    const { b, rect, sketch, o, y0, y1 } = framed(pg, id, el, frame, needs, id);
    const W = Math.max(46, b.w / 8);
    const rough = split(scrub(b, -0.42, W, 0.6), 3).map((p, i) =>
      job(pg, `${id}-rough${i}`, y0, y1, {
        ...o,
        needs: sketch,
        steps: p.map((q) =>
          S.stroke(
            pg,
            q,
            { mode: 1, src: [id, 'paint'], rect, lod: 4.6, width: W, clip: rect, clipRag: 9, body: 1, dry: 0.3, rag: 0.2, c: ['#8890B8'] },
            3300,
          ),
        ),
      }),
    );
    return split(scrub(b, 0.16, W * 0.62, 0.56, 0.03), 3).map((p, i) =>
      job(pg, `${id}-fine${i}`, y0, y1, {
        ...o,
        needs: rough,
        steps: p.map((q) =>
          S.stroke(
            pg,
            q,
            { mode: 1, src: [id, 'paint'], rect, lod: 0.2, width: W * 0.62, clip: rect, clipRag: 9, body: 0.3, dry: 0.0, rag: 0.12, c: ['#F4F0E0'] },
            3600,
          ),
        ),
      }),
    );
  }

  function flood(pg: Painting, c: ColorInput[], o: { toEdge?: boolean } = {}) {
    const W = Math.max(150, Math.min(270, pg.w * 0.19));
    const n = Math.ceil((pg.h - W * 0.3) / (W * 0.72));
    const rows: [number, number][][] = [];
    for (let i = 0; i <= n; i++) {
      const y = Math.min(pg.h - (o.toEdge ? 0 : W * 0.6), W * 0.62 + i * W * 0.72);
      const a: [number, number][] = [
        [-W * 0.5, y],
        [pg.w * 0.3, y + W * 0.05],
        [pg.w * 0.7, y - W * 0.05],
        [pg.w + W * 0.5, y],
      ];
      rows.push(i % 2 ? a.reverse() : a);
    }
    let prev: CrewTask[] = [];
    const out: CrewTask[] = [];
    split(rows, Math.ceil(rows.length / 2)).forEach((p, i) => {
      const y0 = p[0][0][1] - W;
      const t = job(pg, `${pg.el.id}-flood${i}`, Math.max(0, y0), p[p.length - 1][0][1], {
        kind: 'wide',
        order: 0,
        needs: prev,
        steps: p.map((q) => S.stroke(pg, q, { width: W, c, body: 0.5, dry: 0.08, rag: 0.13 }, pg.w * 2.5 + 900)),
      });
      prev = [t];
      out.push(t);
    });
    return (y: number): CrewTask[] => {
      const k = out.findIndex((t) => t.bottom - pg.y > y + 40);
      return [out[k < 0 ? out.length - 1 : k]];
    };
  }

  function hero(): void {
    const el = $<HTMLElement>('#home');
    const sunEl = $<HTMLElement>('.sun', el ?? undefined);
    const portraitEl = $<HTMLElement>('.portrait', el ?? undefined);
    if (!el || !sunEl || !portraitEl) return;

    const pg = new Paint.Painting(el, C.canvas);
    const s = at(pg, sunEl);
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    const R = s.w / 2;
    const W = R * 0.27;
    const spiral: [number, number][] = [];
    const turns = (R - W * 0.45) / (W * 0.66);
    for (let i = 0; i <= turns * 26; i++) {
      const a = (i / 26) * 6.283 - 1.9;
      const r = (i / 26) * W * 0.66;
      spiral.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    for (let i = 1; i <= 20; i++) {
      const a = turns * 6.283 - 1.9 + (i / 26) * 6.283;
      spiral.push([cx + Math.cos(a) * (R - W * 0.45), cy + Math.sin(a) * (R - W * 0.45)]);
    }

    const sun = job(pg, 'sun', s.y, s.y + s.h, {
      x: cx,
      order: 0,
      steps: [
        S.stroke(pg, spiral, { width: W, c: [C.yellow, C.yellowLight, C.orange], body: 1.5, dry: 0.03, rag: 0.14 }, R * 17),
      ],
    });

    const rays: [number, number][][] = [];
    const N = 26;
    const hSpans = $$<HTMLElement>('h1 .paint', el);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.283 - 1.6;
      const r0 = R * 1.08;
      const r1 = R * (i % 2 ? 1.24 : 1.4);
      const xm = cx + Math.cos(a) * R * 1.24;
      const ym = cy + Math.sin(a) * R * 1.24;
      if (
        hSpans.some((q) => {
          const l = at(pg, q);
          return xm > l.x - 20 && xm < l.x + l.w + 20 && ym > l.y - 4 && ym < l.y + l.h * 1.04;
        })
      ) {
        continue;
      }
      const pb = at(pg, portraitEl);
      if (ym > pb.y + pb.h * 0.6 && xm > pb.x && xm < pb.x + pb.w) continue;
      rays.push([
        [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0],
        [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1],
      ]);
    }

    const beams = split(rays, 3).map((p, i) =>
      job(pg, `rays${i}`, s.y, s.y + s.h, {
        x: cx,
        needs: [sun],
        order: 2,
        steps: p.map((q, j) =>
          S.stroke(
            pg,
            q,
            {
              width: R * 0.075,
              c: j % 2 ? [C.yellow, C.yellowLight, C.orange] : [C.orange, C.yellow, C.redLight],
              body: 1.5,
              dry: 0.3,
              rag: 0.3,
            },
            900,
          ),
        ),
      }),
    );

    const [leftWord, rightWord] = hSpans;
    const blue: ColorInput[] = [C.blue, C.blueLight, C.blueDeep];
    const letters =
      leftWord && rightWord
        ? headings(pg, [
            { el: leftWord, colors: blue, order: 0, needs: (i) => (i >= 2 ? [sun] : []) },
            { el: rightWord, colors: blue, order: 0, needs: (i) => (i === 0 ? [sun] : []) },
          ])
        : [];

    const b = at(pg, portraitEl);
    const rect: [number, number, number, number] = [b.x, b.y, b.w, b.h];
    const fade: [number, number] = [b.y + b.h * 0.72, b.y + b.h * 0.99];
    const clip: [number, number, number, number] = [b.x - 20, b.y - 20, b.w + 40, b.h + 40];
    const y0 = b.y;
    const y1 = b.y + b.h;
    const baseOpts = { src: ['hero', 'paint'] as [string, 'paint'], rect, mode: 1, clip, clipRag: 44 };

    const P = (
      key: string,
      paths: [number, number][][],
      o: Parameters<typeof S.stroke>[2],
      speed: number,
      needs: CrewTask[],
      order = 1,
      n = 3,
    ) =>
      split(paths, n).map((p, i) =>
        job(pg, `${key}${i}`, y0, y1, {
          x: b.x,
          needs,
          order,
          kind: o.mode === 2 ? 'pencil' : 'brush',
          steps: p.map((q) => S.stroke(pg, q, { ...baseOpts, ...o }, speed)),
        }),
      );

    const letterDeps = letters.slice(0, 3);
    const line = P(
      'p-line',
      scrub(b, 0.55, 120, 0.6),
      { mode: 2, src: ['hero', 'pencil'], width: 150, c: ['#22222A'], alpha: 0.92, fade },
      9000,
      [sun, ...beams, ...letterDeps],
      0,
      3,
    );
    const block = P(
      'p-block',
      scrub(b, -0.7, 96, 0.55),
      { width: 96, lod: 5, body: 1.1, dry: 0.22, rag: 0.22, fade, c: ['#8A5236'] },
      5200,
      line,
      0,
      5,
    );
    const form = P(
      'p-form',
      scrub(b, 0.35, 50, 0.56),
      { width: 50, lod: 2.4, body: 0.8, dry: 0.22, rag: 0.18, fade: [fade[0] - b.h * 0.03, fade[1] - b.h * 0.06], c: ['#B0714A'] },
      4700,
      block,
      0,
      6,
    );
    P(
      'p-fine',
      scrub({ ...b, h: b.h * 0.9 }, -0.5, 34, 0.54),
      { width: 34, lod: 0, body: 0.24, dry: 0, rag: 0.1, fade: [fade[0] - b.h * 0.05, fade[1] - b.h * 0.09], c: ['#C98A5E'] },
      4800,
      form,
      0,
      9,
    );
    washes(pg, $$<HTMLElement>('.wash', el), C.blue, { order: 1, needs: [sun] });
  }

  function work(): void {
    const el = $<HTMLElement>('#work');
    if (!el) return;
    const pg = new Paint.Painting(el, C.canvas);
    const wet = flood(pg, [C.blue, '#2A44EE', '#1424A8']);
    const hs = $$<HTMLElement>('.paint', el);
    headings(
      pg,
      hs.map((h) => ({
        el: h,
        colors: [C.white, '#FFFFFF', '#FFE489'],
        needs: wet(at(pg, h).y + at(pg, h).h),
        rule: '#A9B6FF',
      })),
    );
    $$<HTMLElement>('.piece', el).forEach((p) => {
      const id = p.dataset.id;
      const shot = $<HTMLElement>('.shot', p);
      const cap = $<HTMLElement>('.cap', p);
      if (!id || !shot || !cap) return;
      const b = at(pg, p);
      const fine = picture(pg, id, shot, p, wet(b.y + b.h * 0.7));
      washes(pg, [cap], C.blue, { tag: id, needs: fine.slice(0, 1) });
    });
    const topEl = $<HTMLElement>('.work-top', el);
    if (topEl) {
      washes(pg, $$<HTMLElement>('.work-top .wash', el), C.yellow, {
        tag: 'top',
        needs: wet(at(pg, topEl).y + 200),
      });
    }
    $$<HTMLElement>('.apps .wash', el).forEach((a, i) => {
      const b = at(pg, a);
      washes(pg, [a], C.yellow, { tag: `app${i}`, needs: wet(b.y + b.h) });
    });
  }

  function story(): void {
    const el = $<HTMLElement>('#story');
    if (!el) return;
    const pg = new Paint.Painting(el, C.canvas);
    const hs = $$<HTMLElement>('.paint', el);
    headings(pg, hs.map((h) => ({ el: h, colors: [C.red, C.redLight, C.redDeep] })));

    const rows = $$<HTMLElement>('.year', el).map((y) => at(pg, y));
    if (!rows.length) return;
    const H = rows[0].h;
    const w = pg.w;
    const gap = rows.length > 1 ? rows[1].y - rows[0].y : 240;
    const pts: [number, number][] = [];
    const R = gap / 2;
    const far = Math.max(R * 0.55, w * 0.04);

    rows.forEach((r, i) => {
      const y = r.y + H / 2;
      const dir = i % 2 ? -1 : 1;
      const a = dir > 0 ? far + R * 0.4 : w - far - R * 0.4;
      const b = w - a;
      const n = Math.max(6, Math.min(24, Math.round(Math.abs(b - a) / 26)));
      const gapX = Math.abs(b - a) / n;
      if (!i) {
        for (let x = -H; x < a - gapX * 0.5; x += gapX) pts.push([x, y]);
      }
      for (let k = 0; k <= n; k++) {
        const q = k / n;
        pts.push([a + (b - a) * q, y + Math.sin(q * 10 + i) * H * 0.035 * Math.sin(q * Math.PI)]);
      }
      if (i < rows.length - 1) {
        for (let k = 1; k < 16; k++) {
          const t = (k / 16) * Math.PI;
          pts.push([b + dir * Math.sin(t) * R * 0.62, y + R * (1 - Math.cos(t))]);
        }
      } else {
        for (let x = gapX; x < far + R + H + gapX; x += gapX) pts.push([b + dir * x, y]);
      }
    });

    let line: Stroke | null = null;
    const make = () =>
      (line =
        line ||
        new Paint.Stroke(pg, pts, {
          mode: 3,
          width: H * 1.02,
          body: 1.25,
          dry: 0,
          rag: 0.1,
          pal: [C.blue, C.green, C.red, C.rose, C.violet, C.blue],
          c: [C.blue],
        }));

    const L = make().len;
    const per = rows.map((r, i) =>
      i === rows.length - 1
        ? 1
        : (((r.y - rows[0].y) / gap) * (w - 2 * far + R * 1.6) + w - far * 0.5) / L,
    );
    let prev: CrewTask[] = [];
    const cols = [C.blue, C.green, C.red, C.rose, C.violet];
    const items = $$<HTMLElement>('li', el);
    rows.forEach((r, i) => {
      const t = job(pg, `story-band${i}`, i ? rows[i - 1].y : r.y, r.y + H, {
        order: 0,
        needs: prev,
        x: i % 2 ? pg.w : 0,
        steps: [S.part(pg, make, Math.min(1, per[i]), 2300, cols[i % cols.length], H * 1.02)],
      });
      prev = [t];
      const li = items[i];
      if (li) {
        washes(pg, $$<HTMLElement>('.wash', li), i ? cols[i % cols.length] : C.blue, {
          tag: `y${i}`,
          order: 1,
          needs: [t],
        });
      }
    });
  }

  function play(): void {
    const el = $<HTMLElement>('#paint-me');
    if (!el) return;
    const pg = new Paint.Painting(el, C.canvas);
    const wet = flood(pg, [C.yellow, '#FFD02E', '#FFAE12'], { toEdge: true });
    const hs = $$<HTMLElement>('.paint', el);
    const all = wet(1e9);
    headings(
      pg,
      hs.map((h) => ({
        el: h,
        colors: [C.blue, C.blueLight, C.blueDeep],
        needs: wet(at(pg, h).y + at(pg, h).h),
      })),
    );
    washes(pg, $$<HTMLElement>('.wash', el), C.blue, { needs: all });
    const box = $<HTMLElement>('.easel', el);
    if (!box) return;
    const f = framed(pg, 'front', box, box, all, 'easel');
    $$<HTMLElement>('.tubes button', el).forEach((b, i) => {
      const r = at(pg, b);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const q = r.w / 62;
      const p: [number, number][] = [];
      for (let k = 0; k < 34; k++) {
        p.push([cx + Math.cos(k * 0.42) * k * 0.52 * q, cy + Math.sin(k * 0.42) * k * 0.52 * q]);
      }
      job(pg, `tube${i}`, r.y, r.y + r.h, {
        x: r.x + pg.x,
        order: 2,
        needs: all,
        steps: [S.stroke(pg, p, { width: 23 * q, c: [...TUBES[i].slice(1)], body: 2.1, dry: 0, rag: 0.16 }, 420)],
      });
    });
    easel = { pg, rect: f.rect, sketch: f.sketch };
  }

  function hello(): void {
    const el = $<HTMLElement>('#hello');
    if (!el) return;
    const pg = new Paint.Painting(el, C.yellow);
    const plan = sunsetPlan(pg.w, pg.h);
    const keep = [...$$<HTMLElement>('.paint', el), ...$$<HTMLElement>('.wash', el)].map((e) =>
      at(pg, e),
    );
    const size = (n: number) => Math.ceil(n / (window.innerWidth < 760 ? 14 : 11));
    const lay = (
      name: string,
      list: ReturnType<typeof sunsetPlan>['top'],
      n: number,
      speed: number,
      needs: CrewTask[],
    ) =>
      split(list, n).map((p, i) => {
        const ys = p.map((q) => q.pts[0][1]);
        return job(pg, `sunset-${name}${i}`, Math.min(...ys), Math.max(...ys) + 20, {
          needs,
          order: 0,
          x: pg.x + p[0].pts[0][0],
          swarm: true,
          steps: p.map((q) => S.stroke(pg, q.pts, q.o, speed)),
        });
      });

    plan.top = plan.top.filter(
      (q) =>
        !q.pts.some(([x, y]) =>
          keep.some((b) => x > b.x - 26 && x < b.x + b.w + 26 && y > b.y - 14 && y < b.y + b.h + 14),
        ),
    );

    const under = lay('under', plan.base[0], size(plan.base[0].length * 6), 4200, []);
    const base = lay('base', plan.base[1], size(plan.base[1].length * 6), 4200, under);
    const mid = lay('mid', plan.mid, size(plan.mid.length), 2700, base);
    lay('top', plan.top, size(plan.top.length), 1100, mid);

    const under2 = (e: HTMLElement) => {
      const b = at(pg, e);
      return mid.filter((t) => t.top - pg.y < b.y + b.h + 20 && t.bottom - pg.y > b.y - 20);
    };

    headings(
      pg,
      $$<HTMLElement>('.paint', el).map((h) => ({
        el: h,
        colors: [C.white, '#FFFFFF', '#FFE489'],
        needs: under2(h),
        order: 1,
        rule: '#FFFFFF',
      })),
    );
    $$<HTMLElement>('.wash', el).forEach((w, i) =>
      washes(pg, [w], C.yellow, { needs: under2(w), order: 1, tag: `h${i}` }),
    );
  }

  function updateCount(): void {
    const [a, b] = Crew.progress();
    callbacks.onProgress(a, b);
  }

  Crew.changed = updateCount;

  let width = 0;
  let height = 0;
  function measureSections(): void {
    secOffsets = secs.map((s) => ({
      id: s.id,
      top: s.offsetTop,
      ink: s.dataset.ink || 'dark',
    }));
    lastScrollHeight = root.scrollHeight;
    lastHeaderY = -1;
  }

  function build(): void {
    if (destroyed) return;
    width = root.clientWidth;
    height = window.innerHeight;
    Paint.clear();
    Crew.reset();
    easel = null;
    Paint.resize();
    Brushes.resize();
    hero();
    work();
    story();
    play();
    hello();
    Crew.hire('wide', 1);
    Crew.hire('pencil', 3);
    Crew.hire('brush', SITE.brushes - 1);
    swarmed = false;
    Crew.tasks.filter((t) => t.redo).forEach((t) => Crew.instant(t));
    measureSections();
    updateCount();
  }

  function restart(): void {
    finished.clear();
    $$<HTMLElement>('.washed').forEach((e) => {
      e.classList.remove('washed');
      e.classList.add('wash');
      e.style.removeProperty('--w');
    });
    $$<HTMLElement>('.wash').forEach((e) => e.style.removeProperty('--w'));
    root.classList.add('touring');
    window.scrollTo(0, 0);
    build();
    window.requestAnimationFrame(() => root.classList.remove('touring'));
  }

  // Interactive "Your Turn" easel painting brush
  const mine = new Crew.Agent('brush');
  Object.assign(mine, { kind: 'flat', handle: '#B3201A', tip: '#17161A', on: false, z: 26 });

  const easelBox = $<HTMLElement>('.easel');
  const local = (e: PointerEvent): [number, number] => [
    e.pageX - (easel?.pg.x ?? 0),
    e.pageY - (easel?.pg.y ?? 0),
  ];
  const brushW = () => brushSliderValue * Math.min(1, window.innerWidth / 900 + 0.3);

  const onEaselEnter = (e: PointerEvent) => {
    mine.on = true;
    mine.x = e.pageX;
    mine.y = e.pageY;
  };
  const onEaselLeave = () => {
    if (!liveStroke) mine.on = false;
  };
  const onEaselDown = (e: PointerEvent) => {
    if (!easel || !easel.sketch.every((t) => t.done) || !easelBox) return;
    try {
      easelBox.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic or cancelled pointers
    }
    mine.on = true;
    trail = [local(e)];
    trailDirty = false;
    mine.tx = e.pageX;
    mine.ty = e.pageY;
    liveStroke = new Paint.Stroke(
      easel.pg,
      [trail[0], [trail[0][0] + 0.5, trail[0][1]]],
      {
        width: brushW(),
        c: [...TUBES[tube].slice(1)],
        body: 1.35,
        dry: 0,
        rag: 0.16,
        clip: easel.rect,
        live: true,
      },
    );
  };
  const onEaselMove = (e: PointerEvent) => {
    mine.tx = e.pageX;
    mine.ty = e.pageY;
    if (!liveStroke) return;
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const q of events) {
      const p = local(q);
      const l = trail[trail.length - 1];
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 5) {
        trail.push([l[0] + (p[0] - l[0]) * 0.78, l[1] + (p[1] - l[1]) * 0.78]);
        trailDirty = true;
      }
    }
  };
  const onEaselUp = (e: PointerEvent) => {
    liveStroke = null;
    trailDirty = false;
    if (e.pointerType === 'touch') mine.on = false;
  };

  easelBox?.addEventListener('pointerenter', onEaselEnter);
  easelBox?.addEventListener('pointerleave', onEaselLeave);
  easelBox?.addEventListener('pointerdown', onEaselDown);
  easelBox?.addEventListener('pointermove', onEaselMove);
  easelBox?.addEventListener('pointerup', onEaselUp);
  easelBox?.addEventListener('pointercancel', onEaselUp);

  function minePaint(dt: number): void {
    if (!mine.on) return;
    const px = mine.x;
    const py = mine.y;
    const k = 1 - Math.exp(-dt * 26);
    const kv = 1 - Math.exp(-dt * 18);
    if (liveStroke && trailDirty && trail.length > 2) {
      trailDirty = false;
      const u = liveStroke.u;
      liveStroke.setPath(trail.length > 3 ? Paint.curve(trail) : trail);
      liveStroke.u = Math.min(u, liveStroke.len);
      liveStroke.paintTo(liveStroke.len - liveStroke.o.width * 0.12);
    }
    mine.x += ((mine.tx ?? mine.x) - mine.x) * k;
    mine.y += ((mine.ty ?? mine.y) - mine.y) * k;
    mine.z += ((liveStroke ? 0 : 26) - mine.z) * k;
    mine.size += (Math.max(9, brushW() * 0.84) - mine.size) * k;
    mine.len = mine.length(mine.size);
    mine.paint = TUBES[tube][1];
    mine.load = 0.72;
    const invDt = 1 / Math.max(dt, 0.004);
    const vx = (mine.x - px) * invDt;
    const vy = (mine.y - py) * invDt;
    mine.vx += (vx - mine.vx) * kv;
    mine.vy += (vy - mine.vy) * kv;
    const v = Math.hypot(mine.vx, mine.vy);
    const B = liveStroke ? mine.len * 0.16 * Math.min(1, v / 500) : 0;
    mine.bx += ((v > 5 ? (mine.vx / v) * B : 0) - mine.bx) * kv;
    mine.by += ((v > 5 ? (mine.vy / v) * B : 0) - mine.by) * kv;
    if (v > 60) {
      const r = Math.atan2(mine.vy, mine.vx);
      const d = (((r - mine.roll) % Math.PI) + Math.PI * 1.5) % Math.PI - Math.PI / 2;
      mine.roll += d * (1 - Math.exp(-dt * 14));
    }
    if (liveStroke) Crew.state.press += Math.min(2, v / 400);
  }

  const togglePause = () => {
    Crew.state.paused = !Crew.state.paused;
    callbacks.onPauseChange(Crew.state.paused);
  };
  const cycleSpeed = () => {
    Crew.state.speed = SPEEDS[(SPEEDS.indexOf(Crew.state.speed) + 1) % SPEEDS.length];
    callbacks.onSpeedChange(Crew.state.speed);
  };
  const toggleSound = () => {
    const isOn = Sound.toggle();
    callbacks.onSoundChange(isOn);
  };
  const toggleTour = () => {
    tour = !tour;
    callbacks.onTourChange(tour);
  };
  const wipeEasel = () => {
    for (const t of Crew.tasks) {
      if (/^easel-(prime|pencil)/.test(t.key)) {
        t.done = false;
        t.busy = false;
        t.steps.forEach((st) => {
          st.live = null;
        });
        Crew.agents.forEach((a) => {
          if (a.task === t) a.drop();
        });
        finished.delete(t.key);
      }
    }
    updateCount();
  };
  const saveEasel = () => {
    if (!easel) return;
    const [x, y, w, h] = easel.rect;
    const cv = Paint.snapshot(easel.pg, x, y, w, h, 1400 / Math.max(1, w));
    const a = document.createElement('a');
    a.download = 'rohith-painted-by-me.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  };

  const stopTour = () => {
    if (tour) {
      tour = false;
      callbacks.onTourChange(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.matches('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && target === document.body) {
      e.preventDefault();
      togglePause();
    } else if (k === 's') {
      cycleSpeed();
    } else if (k === 'm') {
      toggleSound();
    } else if (k === 'r') {
      restart();
    } else if (k === 'h') {
      document.body.classList.toggle('clean');
    } else if (k === 't') {
      toggleTour();
    } else if (k === 'f') {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        root.requestFullscreen?.().catch(() => {});
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    Paint.lamp.tx = e.clientX / Math.max(1, window.innerWidth);
    Paint.lamp.ty = (e.clientY / Math.max(1, window.innerHeight)) * 0.8 - 0.1;
  };

  let resizeTimer: number | null = null;
  const onResize = () => {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (destroyed) return;
      const wChanged = root.clientWidth !== width;
      const hChanged = Math.abs(window.innerHeight - height) > 100;
      if (wChanged || (window.innerWidth > 820 && hChanged)) {
        build();
      } else {
        Paint.resize();
        Brushes.resize();
        measureSections();
      }
    }, 220);
  };

  const onVisibility = () => {
    if (!document.hidden) last = performance.now();
  };

  const onContextLost = (e: Event) => e.preventDefault();
  const onContextRestored = () => {
    Paint.setup();
    build();
  };

  paintCanvas?.addEventListener('webglcontextlost', onContextLost);
  paintCanvas?.addEventListener('webglcontextrestored', onContextRestored);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('wheel', stopTour, { passive: true });
  window.addEventListener('touchstart', stopTour, { passive: true });
  window.addEventListener('pointerdown', stopTour, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // Hands-free tour driver
  let ty = 0;
  let tv = 0;
  function drive(dt: number, scrollY: number, vh: number, scrollHeight: number): void {
    if (!tour) {
      ty = scrollY;
      tv = 0;
      if (root.classList.contains('touring')) root.classList.remove('touring');
      return;
    }
    if (!root.classList.contains('touring')) root.classList.add('touring');
    const max = Math.max(0, scrollHeight - vh);
    if (Math.abs(ty - scrollY) > 4) ty = scrollY;
    const waiting = Crew.waiting(scrollY, vh);
    const wantSpeed = waiting ? 0 : vh * 0.58;
    tv += (wantSpeed - tv) * (1 - Math.exp(-dt * 3.6));
    ty = Math.min(max, ty + tv * dt);
    window.scrollTo(0, ty);
    if (ty >= max - 1 && !waiting) {
      tour = false;
      callbacks.onTourChange(false);
    }
  }

  // Adaptive header contrast & hide on scroll down (zero per-frame layout reads)
  const bar = $<HTMLElement>('.bar');
  const secs = $$<HTMLElement>('main section');
  const links = $$<HTMLAnchorElement>('.bar nav a');
  let lastY = 0;
  function updateHeader(y: number, vh: number): void {
    if (!bar || !secOffsets.length || y === lastHeaderY) return;
    lastHeaderY = y;
    let cur = secOffsets[0];
    for (let i = 0; i < secOffsets.length; i++) {
      if (secOffsets[i].top <= y + 60) cur = secOffsets[i];
    }
    if (cur.id !== lastCurId) {
      lastCurId = cur.id;
      bar.classList.toggle('light', cur.ink === 'light');
      for (let i = 0; i < links.length; i++) {
        const a = links[i];
        if (a.hash === `#${cur.id}`) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    }
    const moved = y > 60;
    if (moved !== lastMoved) {
      lastMoved = moved;
      bar.classList.toggle('moved', moved);
    }
    if (Math.abs(y - lastY) > 6) {
      const away = y > lastY && y > vh * 0.4;
      if (away !== lastAway) {
        lastAway = away;
        bar.classList.toggle('away', away);
      }
      lastY = y;
    }
  }

  const drawList: (typeof Crew.agents)[number][] = [];

  build();
  let last = performance.now();

  const frame = (t: number) => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    const scrollY = window.scrollY;
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const sh = lastScrollHeight;
    drive(dt, scrollY, vh, sh);
    Crew.update(dt, scrollY, vh, vw, sh);
    minePaint(dt);
    if (
      !swarmed &&
      !Crew.state.still &&
      Crew.tasks.some((j) => j.swarm && !j.done && j.top < scrollY + vh * 0.9)
    ) {
      swarmed = true;
      Crew.hire('brush', vw < 760 ? 12 : SITE.swarm, { temp: true });
    }
    Paint.render(false, dt, scrollY, vh, sh);
    drawList.length = 0;
    for (let i = 0; i < Crew.agents.length; i++) {
      const a = Crew.agents[i];
      if (a.isSeen(scrollY, vw, vh)) drawList.push(a);
    }
    if (mine.on) drawList.push(mine);
    drawList.sort((a, b) => a.y - b.y);
    Brushes.draw(drawList, scrollY);
    Sound.update(Crew.state.activity, t / 1000);
    updateHeader(scrollY, vh);
    rafId = window.requestAnimationFrame(frame);
  };

  rafId = window.requestAnimationFrame(frame);

  return {
    togglePause,
    cycleSpeed,
    toggleSound,
    toggleTour,
    restart,
    selectTube: (idx: number) => {
      tube = idx;
      callbacks.onTubeChange(idx);
    },
    setBrushSize: (size: number) => {
      brushSliderValue = size;
    },
    wipeEasel,
    saveEasel,
    isWorkDone: (id: string) =>
      Crew.tasks.filter((t) => t.key.startsWith(`${id}-`)).every((t) => t.done),
    destroy: () => {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      if (resizeTimer) window.clearTimeout(resizeTimer);
      Crew.changed = null;
      paintCanvas?.removeEventListener('webglcontextlost', onContextLost);
      paintCanvas?.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', stopTour);
      window.removeEventListener('touchstart', stopTour);
      window.removeEventListener('pointerdown', stopTour);
      window.removeEventListener('pointermove', onPointerMove);
      easelBox?.removeEventListener('pointerenter', onEaselEnter);
      easelBox?.removeEventListener('pointerleave', onEaselLeave);
      easelBox?.removeEventListener('pointerdown', onEaselDown);
      easelBox?.removeEventListener('pointermove', onEaselMove);
      easelBox?.removeEventListener('pointerup', onEaselUp);
      easelBox?.removeEventListener('pointercancel', onEaselUp);
      Paint.clear();
      Crew.reset();
    },
  };
}
