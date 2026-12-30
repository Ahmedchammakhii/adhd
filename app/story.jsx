"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Workshop, { Reading } from "./workshop";
import { lessons } from "./lessons";
import Link from "next/link";
import {
  sides,
  chapterStarts,
  chapterAt,
  holdAt,
  morningAt,
  morningEnd,
  morningStep,
  smooth,
} from "./chapters";
import { createSoundscape } from "./soundscape";
import { animateEchoes } from "./echoes";
import s from "./story.module.css";

function Wave({ on }) {
  return (
    <span className={s.wave} data-on={on} aria-hidden="true">
      {[5, 12, 19, 7, 14, 10, 5].map((height, i) => (
        <i key={i} style={{ height, animationDelay: -i * 0.25 + "s" }} />
      ))}
    </span>
  );
}

function Knot() {
  return (
    <svg
      width="43"
      height="39"
      viewBox="0 0 46 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M1 22C5 20 12 14 25 14C44 14 44 30 24 30C-3 30 12 8 27 9C41 10 36 33 20 35C4 37 12 14 24 6C36-3 33 21 16 26C-2 31 20 4 33 8C46 12 25 39 17 33C3 24 16 6 25 6C37 6 27 29 21 25C15 21 27 10 34 15Q40 19 45 19" />
    </svg>
  );
}

function Hold({ model, complete, reduced, label }) {
  const button = useRef(null);
  useEffect(() => {
    let raf = 0,
      pressed = false,
      start = 0;
    const signal = new AbortController();
    const opts = { signal: signal.signal };
    const node = button.current;
    function animate(forward, quick = false) {
      cancelAnimationFrame(raf);
      let previous = performance.now();
      function frame(now) {
        if (!model.paused) {
          const delta = (now - previous) / (reduced ? 1 : quick ? 1100 : 2050);
          model.near = Math.min(1, Math.max(0, model.near + delta * (forward ? 1 : -3.5)));
          node.style.setProperty("--held", String(model.near));
        }
        previous = now;
        if (model.near >= 1) {
          pressed = false;
          complete();
          return;
        }
        if (forward || model.near > 0) raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    function begin(e) {
      if (pressed || model.paused || e.repeat) return;
      pressed = true;
      start = performance.now();
      animate(true);
    }
    function finish(e) {
      if (!pressed) return;
      pressed = false;
      const quick = e.type !== "pointercancel" && performance.now() - start < 290;
      animate(quick, quick);
    }
    node.addEventListener(
      "pointerdown",
      (e) => {
        node.setPointerCapture(e.pointerId);
        begin(e);
      },
      opts,
    );
    node.addEventListener("pointerup", finish, opts);
    node.addEventListener("pointercancel", finish, opts);
    node.addEventListener(
      "click",
      (e) => {
        if (!e.detail) animate(true, true);
      },
      opts,
    );
    function space(e) {
      if (model.paused || e.code !== "Space" || (e.target.closest("button") && e.target !== node))
        return;
      e.preventDefault();
      if (e.type === "keydown") begin(e);
      else finish(e);
    }
    window.addEventListener("keydown", space, opts);
    window.addEventListener("keyup", space, opts);
    return () => {
      cancelAnimationFrame(raf);
      signal.abort();
      model.near = 0;
    };
  }, [model, reduced]);
  return (
    <button className={s.hold} ref={button}>
      <span>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="38" pathLength="1" />
        </svg>
        <Knot />
      </span>
      {label}
    </button>
  );
}

export default function Story({ font, lang, text }) {
  const book = useRef(null),
    page = useRef(null),
    stage = useRef(null),
    lines = useRef(null),
    notes = useRef(null),
    modal = useRef(null);
  const model = useRef({
    progress: 0,
    near: 0,
    paused: false,
    reduced: false,
    seek: null,
  });
  const sound = useRef(null);
  const [practice, setPractice] = useState(null);
  const inWorkshop = Boolean(practice);
  const lesson = lessons[lang];
  const [beat, setBeat] = useState(0),
    [audio, setAudio] = useState(false),
    [panel, setPanel] = useState(""),
    [reaction, setReaction] = useState(""),
    [error, setError] = useState(false),
    [reduced, setReduced] = useState(false),
    [clockQuiet, setClockQuiet] = useState(false);
  const scene = chapterAt(beat);
  const english = lang === "en";
  useEffect(() => {
    // The layout is in French. Match the chosen language, and restore it on exit.
    const root = document.documentElement;
    const skip = document.querySelector(".skip-link");
    const previous = root.lang;
    const skipText = skip?.textContent;
    root.lang = lang;
    if (skip) skip.textContent = text.skip;
    return () => {
      root.lang = previous;
      if (skip) skip.textContent = skipText;
    };
  }, [lang, text.skip]);

  function motion(value) {
    model.current.reduced = value;
    setReduced(value);
  }
  function quietClock(value) {
    model.current.clockQuiet = value;
    setClockQuiet(value);
  }
  // Both mornings share a native scroller. Restore the first morning only
  // after its full scroll height is back, including when leaving at the knot.
  useLayoutEffect(() => {
    const node = book.current;
    node.scrollTo({
      top: (inWorkshop ? 0 : model.current.progress) * node.clientHeight,
      behavior: "instant",
    });
  }, [inWorkshop]);

  function startMorning() {
    if (modal.current.open) modal.current.close();
    const state = model.current;
    state.seek = null;
    state.near = 0;
    state.theater?.reset();
    delete page.current.dataset.rewind;
    const initial = morningAt(0);
    if (state.lesson) book.current.scrollTo({ top: 0, behavior: "instant" });
    state.lesson = { position: 0, frame: initial };
    page.current.style.setProperty("--morning", "0");
    setReaction("");
    setPractice(initial);
    sound.current?.pause(state.paused);
    book.current.focus({ preventScroll: true });
  }
  function stepMorning(direction) {
    const { lesson, reduced } = model.current;
    const node = book.current;
    const stop = lesson.frame.index * 2 + Number(lesson.frame.response);
    const to = Math.min(morningEnd, Math.max(0, stop + direction));
    node.scrollTo({
      top: to * morningStep * node.clientHeight,
      behavior: reduced ? "instant" : "smooth",
    });
  }
  function leave() {
    model.current.lesson = null;
    sound.current?.pause(model.current.paused);
    model.current.theater?.reset();
    setPractice(null);
    book.current.focus({ preventScroll: true });
  }
  function go(to) {
    if (model.current.lesson) leave();
    const state = model.current;
    if (modal.current.open) modal.current.close();
    if (to === 0) {
      state.near = 0;
      state.theater?.reset();
      quietClock(false);
      setReaction("");
    }
    state.seek = Math.min(to, holdAt);
    book.current.focus({ preventScroll: true });
  }
  function open(name) {
    model.current.paused = true;
    sound.current?.pause(true);
    setPanel(name);
    modal.current.showModal();
  }
  async function power(on) {
    try {
      sound.current ??= createSoundscape();
      const film = model.current.lesson;
      sound.current.pause(Boolean(model.current.paused || film?.frame.ended));
      await sound.current.power(on);
      setError(false);
      setAudio(on);
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    const state = model.current,
      node = book.current;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => motion(media.matches);
    change();
    media.addEventListener("change", change);
    const abort = new AbortController();
    let render, dispose, message;
    const notify = (text) => {
      if (text === "clock") {
        quietClock(!state.clockQuiet);
        return;
      }
      if (text === "bag") {
        go(Math.round(state.progress) + 1);
        return;
      }
      setReaction(text);
      clearTimeout(message);
      message = setTimeout(() => setReaction(""), 2700);
    };
    import("./theater")
      .then(async ({ mount }) => {
        if (abort.signal.aborted) return;
        const theater = await mount(stage.current, abort.signal, notify);
        if (!theater) return;
        state.theater = theater;
        render = theater.render;
        dispose = theater.dispose;
      })
      .catch((err) => {
        if (!abort.signal.aborted) console.warn("Using stills of the 3D scenes", err);
      });
    let current = -1,
      old = -1,
      viewportHeight = node.clientHeight,
      frame,
      last = performance.now(),
      time = 0,
      audioTime = 0;
    function tick(now) {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      if (state.paused || document.hidden) return;
      const h = node.clientHeight;
      if (!h) return;
      const lesson = state.lesson;
      // Rebase the offset before reading it if rotation or mobile browser
      // controls changed the viewport while the reader was mid-gesture.
      if (h !== viewportHeight) {
        viewportHeight = h;
        node.scrollTop = (lesson ? lesson.position * morningStep : state.progress) * h;
      }
      audioTime += dt;
      if (!state.reduced) time = audioTime;
      if (lesson) {
        // The scroll offset alone drives all six gestures in both directions.
        const position =
          node.scrollTop >= node.scrollHeight - h - 1
            ? morningEnd
            : Math.max(0, node.scrollTop / (h * morningStep));
        if (position !== lesson.position) {
          const next = morningAt(position);
          const prev = lesson.frame;
          if (
            next.shot !== prev.shot ||
            next.index !== prev.index ||
            next.response !== prev.response ||
            next.ended !== prev.ended
          ) {
            setPractice(next);
          }
          if (next.ended !== prev.ended) sound.current?.pause(next.ended);
          lesson.position = position;
          lesson.frame = next;
          page.current.style.setProperty("--morning", String(position / morningEnd));
        }
        const { pose } = lesson.frame;
        sound.current?.update(pose, 0, audioTime * 1000, state.clockQuiet);
        render?.(pose, 0, state.reduced, dt, time, state.clockQuiet);
        return;
      }
      if (state.seek !== null && node.scrollHeight >= h * (1 + state.seek) - 1) {
        const jump = Math.abs(state.seek - state.progress) > 1.55;
        node.scrollTo({ top: state.seek * h, behavior: state.reduced || jump ? "instant" : "smooth" });
        if (jump) state.progress = state.seek;
        state.seek = null;
      }
      const target = Math.min(holdAt, Math.max(0, node.scrollTop / h));
      const delta = target - state.progress;
      state.progress =
        state.reduced || Math.abs(delta) < 0.001
          ? target
          : state.progress + delta * (1 - Math.exp(-dt * 14));
      const p = state.progress;
      const active = Math.round(p);
      if (active !== current) {
        current = active;
        setBeat(active);
        setReaction("");
      }
      if (old !== p) {
        for (let i = 0; i <= holdAt; i++) {
          const line = lines.current.children[i];
          const distance = Math.abs(p - i);
          line.style.opacity = state.reduced ? Number(i === current) : 1 - smooth(0.21, 0.5, distance);
          line.style.transform = state.reduced ? "" : `translate3d(0,${(i - p) * 5}vh,0)`;
        }
        page.current.style.setProperty("--progress", String(p / holdAt));
        old = p;
      }

      animateEchoes(notes.current, p, time * 1000, state.reduced, state.near, state.clockQuiet);
      sound.current?.update(p, state.near, audioTime * 1000, state.clockQuiet);
      // Rewind through the same moments before Mom steps in.
      const rewind = !state.reduced && current === holdAt && state.near > 0;
      const frameP = rewind ? holdAt - Math.floor(7.98 * state.near) : p;
      if (rewind) page.current.dataset.rewind = "true";
      else if (page.current.dataset.rewind) delete page.current.dataset.rewind;
      render?.(frameP, state.near, state.reduced, dt, time, state.clockQuiet);
    }
    frame = requestAnimationFrame(tick);
    function key(e) {
      if (modal.current.open || e.metaKey || e.altKey || e.ctrlKey) return;
      if (state.lesson) {
        if (e.key === "Escape") return leave();
        if (e.code === "Space" && !e.target.closest("button,a")) {
          e.preventDefault();
          if (!e.repeat) stepMorning(e.shiftKey ? -1 : 1);
          return;
        }
      }
      const dir = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageDown: 1, PageUp: -1 }[
        e.key
      ];
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return;
      if (state.lesson) stepMorning(dir);
      else state.seek = Math.max(0, Math.min(holdAt, Math.round(state.progress) + dir));
    }
    window.addEventListener("keydown", key, { signal: abort.signal });
    // Let readers explore freely. If they stop in a dissolve, settle on the
    // line in their direction of travel, so small wheel steps keep making progress.
    let idle;
    let touching = false,
      scrollY = 0,
      direction = 1;
    function settle() {
      if (state.lesson) return;
      if (node.scrollTop !== scrollY) direction = Math.sign(node.scrollTop - scrollY);
      scrollY = node.scrollTop;
      clearTimeout(idle);
      idle = setTimeout(() => {
        if (touching || state.lesson || state.paused || !node.clientHeight) return;
        const raw = node.scrollTop / node.clientHeight;
        const dest = Math.round(raw);
        if (Math.abs(dest - raw) > 0.22) state.seek = direction > 0 ? Math.ceil(raw) : Math.floor(raw);
      }, 350);
    }
    node.addEventListener("scroll", settle, { signal: abort.signal });
    node.addEventListener(
      "touchstart",
      () => {
        touching = true;
      },
      { passive: true, signal: abort.signal },
    );
    for (const event of ["touchend", "touchcancel"])
      node.addEventListener(
        event,
        () => {
          touching = false;
          settle();
        },
        { signal: abort.signal },
      );
    return () => {
      clearTimeout(message);
      clearTimeout(idle);
      abort.abort();
      dispose?.();
      cancelAnimationFrame(frame);
      sound.current?.dispose();
      sound.current = null;
      media.removeEventListener("change", change);
    };
  }, []);
  const still = practice?.shot ?? (beat === 0 ? "cover" : beat);
  const side = practice ? "left" : sides[beat];
  return (
    <main
      lang={lang}
      id="main-content"
      ref={page}
      className={s.story + " " + font}
      data-reduced={reduced}
      data-practice={practice?.shot}
      data-beat={practice?.shot ?? beat}
    >
      <div className={s.book} ref={book} tabIndex={0} role="region" aria-label={text.instructions}>
        <div className={s.viewport}>
          <div className={s.stage} ref={stage} aria-hidden="true">
            <div
              className={s.poster}
              data-side={side}
              style={{
                "--wide": `url(/stills/${still}.webp)`,
                "--tall": `url(/stills/${still}-tall.webp)`,
              }}
            />
            <canvas />
          </div>
          <div className={s.shade} data-side={side} />
          <div className={s.echoes} ref={notes} aria-hidden="true" hidden>
            {text.echoes.map((v, i) => (
              <span key={i}>{v}</span>
            ))}
          </div>
          <div inert={Boolean(practice)} className={s.lines} ref={lines} aria-live="polite">
            {text.lines.map(([main, soft], i) => {
              const Title = i === 0 ? "h1" : "h2";
              return (
                <section className={s[sides[i]]} key={i} inert={beat !== i} data-scene={i}>
                  <div className={s.verse}>
                    {i === 0 && <p className={s.eyebrow}>{text.intro}</p>}
                    <Title>
                      {main}
                      <br />
                      <em>{soft}</em>
                    </Title>
                    {i === 0 && (
                      <button
                        className={s.listen}
                        onClick={() => {
                          if (!audio) power(true);
                          go(1);
                        }}
                      >
                        <span>
                          <Wave on={audio} />
                        </span>
                        {audio ? text.begin : text.listen}
                      </button>
                    )}
                    {i === 0 && (
                      <button className={s.workshopLink} onClick={startMorning}>
                        {lesson.name} <span>↗</span>
                      </button>
                    )}
                    {i === 3 && (
                      <button
                        className={s.tiny}
                        aria-pressed={clockQuiet}
                        onClick={() => quietClock(!clockQuiet)}
                      >
                        {clockQuiet ? text.ticking : text.silence}
                      </button>
                    )}
                    {i === holdAt && !practice && beat === holdAt && (
                      <>
                        <Hold
                          label={reduced ? text.remember : text.hold}
                          model={model.current}
                          complete={startMorning}
                          reduced={reduced}
                        />
                        <p className={s.rewindNote}>{text.rewind}</p>
                      </>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
          {practice && <Workshop lang={lang} frame={practice} restart={() => go(0)} />}
          <header className={s.header}>
            <button className={s.logo} aria-label={text.home} onClick={() => go(0)}>
              <Knot />
              <span>
                {text.logo[0]} <em>{text.logo[1]}</em> {text.logo[2]}
              </span>
            </button>
            <Link
              className={s.language}
              href={english ? "/" : "/?lang=en"}
              hrefLang={english ? "fr" : "en"}
              lang={english ? "fr" : "en"}
              aria-label={english ? "Lire en français" : "Read in English"}
              scroll={false}
              replace
            >
              {english ? "FR" : "EN"}
            </Link>
            <button
              className={s.chapter}
              aria-label={text.menu + ", " + (practice ? lesson.title : text.chapters[scene])}
              aria-haspopup="dialog"
              onClick={() => open("chapters")}
            >
              <span>0{practice ? 4 : scene + 1}</span>
              <i />
              {practice ? lesson.title : text.chapters[scene]}
            </button>
          </header>
          <small aria-live="polite" className={s.reaction}>
            {text.thoughts[reaction] || (error && text.soundError)}
          </small>
          <footer className={s.footer}>
            <div className={s.age}>
              <i>
                <b />
              </i>
              <span>{practice ? lesson.name : text.age}</span>
            </div>
            {practice?.ended && (
              <button className={s.repeat} onClick={startMorning}>
                <span aria-hidden="true">↺</span>
                {lesson.repeat}
              </button>
            )}
            {(practice ? !practice.ended : beat < holdAt) && (
              <button
                className={s.next}
                onClick={() => (practice ? stepMorning(1) : go(beat + 1))}
                aria-label={!practice && beat === 0 ? text.startQuiet : text.next}
              >
                <span>{practice || beat === 0 ? text.scrollSlow : text.scroll}</span>
                <svg
                  width="13"
                  height="21"
                  viewBox="0 0 13 21"
                  fill="none"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path d="M6.5 1v18m-5-5 5 5 5-5" />
                </svg>
              </button>
            )}
            <button className={s.about} onClick={() => open("about")} aria-haspopup="dialog">
              {text.about}
            </button>
            <button className={s.sound} aria-pressed={audio} onClick={() => power(!audio)}>
              <Wave on={audio} /> {audio ? text.soundOn : text.soundOff}
            </button>
          </footer>
        </div>
        <div
          aria-hidden="true"
          style={{ height: (practice ? morningEnd * morningStep : holdAt) * 100 + "%" }}
        />
      </div>
      <dialog
        className={s.dialog}
        ref={modal}
        aria-label={panel === "about" ? text.aboutLabel : text.menu}
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
        onClose={() => {
          model.current.paused = false;
          sound.current?.pause(Boolean(model.current.lesson?.frame.ended));
          setPanel("");
        }}
      >
        <article>
          <button className={s.close} onClick={() => modal.current.close()} aria-label={text.close}>
            ×
          </button>
          {panel === "about" ? (
            <>
              <p className={s.eyebrow}>{text.story}</p>
              <h2>
                {text.heading[0]}
                <br />
                <em>{text.heading[1]}</em>
              </h2>
              <p>{text.doorway}</p>
              <p>{text.note}</p>
              <p>
                {text.invite} <em>{text.question}</em>
              </p>
              <p>{text.explore}</p>
              <Reading lang={lang} />
              {!practice && (
                <button className={s.jump} onClick={startMorning}>
                  {lesson.name} <span>↗</span>
                </button>
              )}
              <button className={s.setting} onClick={() => motion(!reduced)} aria-pressed={reduced}>
                {text.reduce} <span>{reduced ? text.on : text.off}</span>
              </button>
            </>
          ) : (
            <>
              <p className={s.eyebrow}>{text.menu}</p>
              {chapterStarts.map((at, i) => (
                <button
                  className={s.jump}
                  key={i}
                  onClick={() => go(at)}
                  aria-current={!practice && scene === i ? "step" : undefined}
                >
                  <small>0{i + 1}</small>
                  {text.chapters[i]}
                  <span>↗</span>
                </button>
              ))}
              <button
                className={s.jump}
                onClick={startMorning}
                aria-current={practice ? "step" : undefined}
              >
                <small>04</small>
                {lesson.enter}
                <span>↗</span>
              </button>
            </>
          )}
        </article>
      </dialog>
    </main>
  );
}
