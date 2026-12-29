import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CRAFT_LIST, SITE, STORY, TUBES, WORK, type WorkItem } from './data/content';
import { mountStudio, type StudioHandle } from './engine/studio';

export default function App() {
  const studioRef = useRef<StudioHandle | null>(null);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [soundOn, setSoundOn] = useState(false);
  const [touring, setTouring] = useState(false);
  const [activeTube, setActiveTube] = useState(0);
  const [brushSize, setBrushSize] = useState(42);
  const [hoveredWorkId, setHoveredWorkId] = useState<string | null>(null);
  const [selectedWork, setSelectedWork] = useState<WorkItem | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    let active = true;
    let instance: StudioHandle | null = null;

    mountStudio({
      onProgress: (a, b) => {
        if (active) {
          setDone(a);
          setTotal(b);
        }
      },
      onPauseChange: (p) => active && setPaused(p),
      onSpeedChange: (s) => active && setSpeed(s),
      onSoundChange: (on) => active && setSoundOn(on),
      onTourChange: (t) => active && setTouring(t),
      onTubeChange: (i) => active && setActiveTube(i),
      onFlatMode: () => {},
    }).then((handle) => {
      if (!active) {
        handle.destroy();
        return;
      }
      instance = handle;
      studioRef.current = handle;
    });

    return () => {
      active = false;
      instance?.destroy();
      studioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedWork) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedWork(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedWork]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SITE.email);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  };

  const speedLabel = `${speed}×`.replace('0.5', '½');

  return (
    <>
      <a className="skip" href="#work">
        Skip to the work
      </a>

      <div className="surface" aria-hidden="true">
        <canvas id="paint" />
      </div>

      <header className="bar">
        <a className="name" href="#home">
          {SITE.name}
        </a>
        <nav aria-label="Sections">
          <a href="#work">Work</a>
          <a href="#story">Process</a>
          <a href="#paint-me">Paint me</a>
          <a href="#hello">Hire me</a>
        </nav>
      </header>

      <main>
        <section id="home" className="hero" data-ink="dark">
          <h1 aria-label={SITE.name}>
            <span className="paint">{SITE.heroLeftWord}</span>
            <span className="paint">{SITE.heroRightWord}</span>
          </h1>
          <div className="sun" />
          <div
            className="portrait"
            role="img"
            aria-label="Painted portrait of Rohith Acharya, Artist and Web Designer, in front of a yellow sun"
          />
          <div className="hero-left">
            <p className="lead wash">
              Artist &amp; web designer crafting custom websites around your favourite theme,
              animations, and story.
            </p>
            <p className="acts wash">
              <a className="button" href="#hello">
                Start your website
              </a>
              <a className="link" href="#work">
                See the work
              </a>
            </p>
          </div>
          <div className="hero-right">
            <p className="wash">
              If you can imagine the mood, colour, and motion, I&rsquo;ll design and animate it into
              a site nobody forgets.
            </p>
            <p className="wash">
              Working with clients in {SITE.location}.
            </p>
          </div>
        </section>

        <section id="work" className="work" data-ink="light">
          <div className="work-top">
            <h2 aria-label="Things I built">
              <span className="paint">THINGS</span>
              <span className="paint">I BUILT</span>
            </h2>
            <p className="wash">
              Every website is built around your brand&rsquo;s own theme—zero templates. Hover to
              reveal the crisp finish, or click any canvas for details.
            </p>
          </div>

          <div className="wall">
            {WORK.map((w) => {
              const isPlaying = hoveredWorkId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  className={`piece${isPlaying ? ' playing' : ''}`}
                  data-id={w.id}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse' && studioRef.current?.isWorkDone(w.id)) {
                      setHoveredWorkId(w.id);
                    }
                  }}
                  onPointerLeave={() => setHoveredWorkId((cur) => (cur === w.id ? null : cur))}
                  onFocus={() => {
                    if (studioRef.current?.isWorkDone(w.id)) setHoveredWorkId(w.id);
                  }}
                  onBlur={() => setHoveredWorkId((cur) => (cur === w.id ? null : cur))}
                  onClick={() => setSelectedWork(w)}
                >
                  <div className="shot">
                    <img
                      className="shot-reveal"
                      src={w.image}
                      alt={w.title}
                      referrerPolicy="no-referrer"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="cap wash">
                    <div>
                      <h3>{w.title}</h3>
                      {w.note && <span>{w.note}</span>}
                    </div>
                    <p>{w.text}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="apps">
            <h3 className="wash">What I design &amp; build for clients</h3>
            <ul>
              {CRAFT_LIST.map((item) => (
                <li key={item.title} className="wash">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('hello');
                      el?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    <b>{item.title}</b>
                    {item.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="story" className="story" data-ink="dark">
          <h2 aria-label="How we build it">
            <span className="paint">HOW WE</span>
            <span className="paint">BUILD IT</span>
          </h2>
          <ol>
            {STORY.map((s) => (
              <li key={s.year}>
                <div className="year wash">{s.year}</div>
                <div className="tale wash">
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="paint-me" className="play" data-ink="dark">
          <div className="play-side">
            <h2 aria-label="Your turn">
              <span className="paint">YOUR</span>
              <span className="paint">TURN</span>
            </h2>
            <p className="wash">
              Want to test my craft? Pick a colour, paint over my pencil portrait, and save your
              artwork—imagine this level of playfulness built around your own brand.
            </p>
            <div className="tubes" role="group" aria-label="Paint colour">
              {TUBES.map(([name], i) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={activeTube === i}
                  onClick={() => studioRef.current?.selectTube(i)}
                />
              ))}
            </div>
            <div className="play-acts wash">
              <label htmlFor="size">
                Brush size{' '}
                <input
                  id="size"
                  type="range"
                  min={10}
                  max={110}
                  value={brushSize}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setBrushSize(next);
                    studioRef.current?.setBrushSize(next);
                  }}
                />
              </label>
              <button
                type="button"
                className="button"
                id="save"
                onClick={() => studioRef.current?.saveEasel()}
              >
                Save the picture
              </button>
              <button
                type="button"
                className="link"
                id="wipe"
                onClick={() => studioRef.current?.wipeEasel()}
              >
                Start again
              </button>
            </div>
          </div>
          <div className="easel" aria-label="A canvas you can paint on" role="img" />
        </section>

        <section id="hello" className="hello" data-ink="light">
          <h2 aria-label="Say hello">
            <span className="paint">SAY</span>
            <span className="paint">HELLO</span>
          </h2>
          <div className="hello-foot">
            <p className="lead wash">
              Want a website built around your favourite theme and animations? Now booking local and
              international projects.
            </p>
            <p className="acts wash">
              <a
                className="button sunny"
                href={`mailto:${SITE.email}?subject=${encodeURIComponent('Custom Website Project Inquiry')}`}
              >
                Book your website
              </a>
              <a className="link" href={SITE.whatsappHref} target="_blank" rel="noopener noreferrer">
                WhatsApp {SITE.phoneDisplay}
              </a>
              <button type="button" className="link" onClick={handleCopyEmail}>
                {copiedEmail ? 'Email copied!' : SITE.email}
              </button>
            </p>
          </div>
        </section>
      </main>

      <canvas id="brushes" aria-hidden="true" />

      <div className="tray" role="group" aria-label="Painting controls">
        <span className="tray-count">
          <b id="done">{done}</b> of <b id="total">{total}</b> painted
        </span>
        <button
          type="button"
          id="pause"
          onClick={() => studioRef.current?.togglePause()}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          id="tour"
          aria-pressed={touring}
          onClick={() => studioRef.current?.toggleTour()}
        >
          {touring ? 'Stop tour' : 'Tour'}
        </button>
        <button
          type="button"
          id="speed"
          aria-label="Painting speed"
          onClick={() => studioRef.current?.cycleSpeed()}
        >
          {speedLabel}
        </button>
        <button
          type="button"
          id="sound"
          aria-pressed={soundOn}
          onClick={() => studioRef.current?.toggleSound()}
        >
          {soundOn ? 'Sound on' : 'Sound off'}
        </button>
        <button
          type="button"
          id="again"
          onClick={() => studioRef.current?.restart()}
        >
          Start over
        </button>
      </div>

      {selectedWork && (
        <div
          className="study-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-title"
          onClick={() => setSelectedWork(null)}
        >
          <div className="study-modal" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#D9DCE8] sticky top-0 bg-[#FBFBF7]">
              <div className="text-sm font-semibold text-[#1C2FD0] tabular-nums">
                {selectedWork.year} · {selectedWork.client}
              </div>
              <button
                type="button"
                aria-label="Close project details"
                onClick={() => setSelectedWork(null)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#E9EBF8] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-5">
              <div className="aspect-[16/10] w-full overflow-hidden rounded bg-[#EFEFF2]">
                <img
                  src={selectedWork.image}
                  alt={selectedWork.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h3
                  id="study-title"
                  className="text-3xl font-bold tracking-tight text-[#15161F]"
                >
                  {selectedWork.title}
                </h3>
                <p className="mt-2 text-[#4B4D5C] text-[17px] leading-relaxed">
                  {selectedWork.text}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[#D9DCE8] text-sm">
                <div>
                  <div className="font-semibold text-[#15161F]">Role</div>
                  <div className="text-[#4B4D5C] mt-0.5">{selectedWork.role}</div>
                </div>
                <div>
                  <div className="font-semibold text-[#15161F]">Deliverables</div>
                  <div className="text-[#4B4D5C] mt-0.5">{selectedWork.deliverables}</div>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-[#15161F] text-base">Craft notes</h4>
                <p className="mt-1.5 text-[#4B4D5C] text-[15px] leading-relaxed">
                  {selectedWork.craftNote}
                </p>
              </div>
              <ul className="flex flex-col gap-2 text-[15px] text-[#15161F]">
                {selectedWork.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 w-2 h-2 rounded-full bg-[#1C2FD0] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex items-center justify-end gap-4">
                <button
                  type="button"
                  className="link"
                  onClick={() => setSelectedWork(null)}
                >
                  Close
                </button>
                <a
                  href={`mailto:${SITE.email}?subject=${encodeURIComponent(`Similar project to ${selectedWork.title}`)}`}
                  className="button"
                >
                  Start a similar project
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
