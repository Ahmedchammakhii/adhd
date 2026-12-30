import { smooth, overload } from "./chapters";

// An entirely local score. The same beat drives the clock and the visible echoes.
export function createSoundscape() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const echo = ctx.createDelay();
  echo.delayTime.value = 0.273;
  const wet = ctx.createGain();
  wet.gain.value = 0.185;
  echo.connect(wet).connect(master);
  wet.connect(echo);
  function channel(pan, space = false) {
    const gain = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    gain.connect(stereo).connect(master);
    if (space) stereo.connect(echo);
    return gain;
  }
  const air = channel(-0.25);
  const birds = channel(0.66, true);
  const clock = channel(0.59);
  const fabric = channel(-0.73);
  const engine = channel(0.43);
  const pulse = channel(-0.08);
  const music = channel(0, true);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function wind(bus, cutoff) {
    const loop = ctx.createBufferSource();
    loop.buffer = buffer;
    loop.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    loop.connect(filter).connect(bus);
    loop.start();
    return filter;
  }
  wind(air, 670);
  const rumble = wind(engine, 180);
  function note(
    bus,
    pitch,
    volume,
    duration,
    delay = 0,
    endPitch = pitch,
    attack = 0.008,
    noisy = false,
  ) {
    const start = ctx.currentTime + delay;
    const source = noisy ? ctx.createBufferSource() : ctx.createOscillator();
    const gain = ctx.createGain();
    if (noisy) {
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 2;
      filter.frequency.value = pitch;
      source.connect(filter).connect(gain);
    } else {
      source.frequency.setValueAtTime(pitch, start);
      source.frequency.exponentialRampToValueAtTime(endPitch, start + duration);
      source.connect(gain);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    gain.connect(bus);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  let on = false,
    paused = false,
    timer;
  let lastBeat = -1,
    lastBar = -1,
    lastBird = -1,
    section = -1;
  const fade = (node, value, t = 0.1) => node.gain.setTargetAtTime(value, ctx.currentTime, t);
  function sync() {
    clearTimeout(timer);
    const playing = on && !document.hidden && !paused;
    fade(master, playing ? 0.44 : 0, playing ? 0.2 : 0.025);
    if (playing && ctx.state === "suspended") ctx.resume();
    if (!playing) timer = setTimeout(() => ctx.suspend(), 180);
  }

  // The bus motor carries two low harmonics. The other sources are dry and
  // close to the ears, with the room tone falling away as Amir loses the words.
  const motor = [62, 124, 187].map((hz, i) => {
    const gain = ctx.createGain(),
      source = ctx.createOscillator();
    gain.gain.value = [0.165, 0.084, 0.029][i];
    source.frequency.value = hz;
    source.connect(gain).connect(engine);
    source.start();
    return source;
  });
  const melody = [220, 329.63, 246.94, 369.99, 293.66, 277.18, 220, 196];
  function update(p, near, now, clockQuiet) {
    if (!on || paused || document.hidden) return;
    const hush = (1 - near) * (1 - smooth(8, 8.85, p));
    const stress = overload(p) * (1 - near);
    const minute = smooth(1.92, 2.99, p) * hush + 0.49 * smooth(10.24, 11, p);
    const cuff =
      smooth(3.47, 3.93, p) * hush + 0.8 * smooth(12.45, 13, p) * (1 - smooth(13.24, 13.89, p));
    const bus =
      smooth(4.41, 5, p) * hush +
      1.06 * smooth(14.42, 15, p) * (1 - 0.91 * smooth(15.15, 15.95, p)) * (1 - smooth(16.04, 17, p));
    const morning = 1 - smooth(1.7, 3.6, p) + 0.54 * smooth(9.4, 11, p);
    const tick = (0.19 + 0.69 * minute) * (1 - smooth(3.11, 3.87, p) * 0.63) + 0.51 * stress;
    fade(air, 0.03 + 0.105 * morning);
    fade(birds, 0.64 * morning);
    fade(clock, clockQuiet ? 0 : tick * (1 - 0.92 * near) * (1 - smooth(11.16, 11.96, p)));
    fade(fabric, cuff * (1.18 - 0.65 * smooth(4.15, 4.95, p)) + 0.39 * stress);
    fade(engine, bus * (0.87 - 0.47 * smooth(5.22, 6, p)) + 0.35 * stress);
    motor.forEach((o, i) =>
      o.frequency.setTargetAtTime(
        (i + 1) * (62 + Math.sin(now * 0.0025) * 2.2 + 13 * stress),
        ctx.currentTime,
        0.11,
      ),
    );
    rumble.frequency.setTargetAtTime(205 + stress * 254, ctx.currentTime, 0.1);
    fade(pulse, 0.07 + 0.62 * stress);
    fade(music, 0.53 - 0.25 * stress + 0.21 * smooth(9.58, 10.95, p));
    const bar = Math.floor(now / 2800);
    if (bar !== lastBar) {
      lastBar = bar;
      const pitch = melody[bar % melody.length];
      note(music, pitch, 0.072, 4.6, 0, pitch, 0.047);
      note(music, pitch * 2.005, 0.02, 3.2);
      note(music, pitch * 0.5, 0.058, 4.8, 0.2, pitch * 0.5, 0.49);
      if (bar % 3 === 1) note(music, 440, 0.026, 3.75, 1.46);
    }
    const bird = Math.floor(now / 5300);
    if (bird !== lastBird) {
      lastBird = bird;
      note(birds, 1800, 0.028, 0.24, 0.4, 3200, 0.08);
      note(birds, 2650, 0.024, 0.31, 0.69, 1420, 0.1);
    }
    const beat = Math.floor(now / 500);
    if (beat !== lastBeat) {
      lastBeat = beat;
      if (beat % 2 === 0) {
        const pitch = beat % 4 === 0 ? 1410 : 1110;
        note(clock, pitch, 0.75, 0.099, 0, pitch, 0.0018, true);
        note(clock, pitch * 0.72, 0.076, 0.071);
        note(clock, pitch * 1.35, 0.025, 0.04, 0.019);
        note(pulse, 96, 0.22, 0.32, 0.16, 45, 0.042);
        note(pulse, 82, 0.14, 0.285, 0.366, 41, 0.037);
      }
      if (beat % 3 === 0 || (stress > 0.8 && beat % 2 === 0)) {
        for (let i = 0; i < 7; i++) {
          note(fabric, 2800 - i * 189, 0.146 - 0.011 * i, 0.155, i * 0.029, 1200, 0.023, true);
          note(fabric, 897 + i * 39, 0.104, 0.122, 0.36 + i * 0.033, 800, 0.033, true);
        }
      }
    }
    if (Math.round(p) !== section) {
      section = Math.round(p);
      if (section === 9 || section === 19)
        [220, 329.63, 493.88].forEach((freq, i) => note(music, freq, 0.071, 4.75, i * 0.32));
      if (section === 12 || section === 14 || section === 16 || section === 18) {
        const base = 293.66 + (section - 12) * 19.04;
        note(music, base, 0.082, 2.2, 0, base, 0.015);
        note(music, base * 1.5, 0.041, 2.8, 0.33);
      }
      if (section === 5 || section === 15) {
        note(engine, 163, 0.13, 1.7, 0, 85, 0.22);
        note(engine, 1870, 0.22, 1.16, 0.47, 1100, 0.085, true);
      }
    }
  }
  document.addEventListener("visibilitychange", sync);
  return {
    update,
    async power(active) {
      if (active) await ctx.resume();
      on = active;
      sync();
    },
    pause(active) {
      paused = active;
      sync();
    },
    dispose() {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
      ctx.close();
    },
  };
}
