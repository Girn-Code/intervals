import { Session, formatTime } from './core.js';
import { h, icon, iconButton, show } from './dom.js';
import { beep, hush, say, setMuted, unlock } from './sound.js';
import { data, save } from './store.js';

const RADIUS = 140;
const LENGTH = 2 * Math.PI * RADIUS;

/** Must be called from a tap so iOS allows sound. */
export function play(routine, onExit) {
  const session = new Session(routine);
  let timer = null;
  let wakeLock = null;
  let closed = false;

  const round = h('span');
  const totalLeft = h('span');
  const title = h('h1', { class: 'player-title' });
  const time = h('div', { class: 'player-time', role: 'timer' });
  const next = h('p', { class: 'player-next' });
  const toggle = h('button', { type: 'button', class: 'player-toggle', onclick: () => (session.running ? pause() : resume()) });
  const mute = h('button', { type: 'button', class: 'icon-button', onclick: () => {
    data.muted = !data.muted;
    save();
    drawMute();
  } });

  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 300 300');
  ring.setAttribute('aria-hidden', 'true');
  const [track, bar] = ['track', 'progress'].map((name) => {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ class: name, cx: 150, cy: 150, r: RADIUS })) circle.setAttribute(k, v);
    return circle;
  });
  bar.style.strokeDasharray = LENGTH;
  ring.append(track, bar);

  const screen = h('main', { class: 'player' },
    h('header', { class: 'player-bar' },
      iconButton('close', 'End workout', () => { if (confirm('End this workout?')) exit(); }),
      h('strong', {}, routine.name), mute),
    h('div', { class: 'player-meta' }, round, totalLeft),
    h('div', { class: 'player-center' }, title, h('div', { class: 'ring' }, ring, time), next),
    h('div', { class: 'player-controls' },
      iconButton('prev', 'Back', () => { session.back(); tick(); }),
      toggle,
      iconButton('next', 'Skip', () => { session.skip(); tick(); })));

  function drawMute() {
    setMuted(data.muted);
    mute.replaceChildren(icon(data.muted ? 'mute' : 'sound'));
    mute.setAttribute('aria-label', data.muted ? 'Turn sound on' : 'Turn sound off');
  }

  function drawToggle() {
    toggle.replaceChildren(icon(session.running ? 'pause' : 'play'));
    toggle.setAttribute('aria-label', session.running ? 'Pause' : 'Resume');
  }

  function tick() {
    // While paused, a skipped-to step is announced on resume instead.
    const atEnd = !session.position().step;
    const cue = session.running || atEnd ? session.cue() : null;
    if (cue?.type === 'finish') return finish();
    if (cue?.type === 'countdown') beep(880, 0.12);
    if (cue?.type === 'step') {
      const step = session.steps[cue.index];
      const after = session.steps[cue.index + 1];
      beep(1320, 0.4);
      say(step.phase !== 'work' && after ? `${step.title}. Next: ${after.title}` : step.title);
    }
    const p = session.position();
    if (!p.step) return;
    screen.dataset.phase = p.step.phase;
    round.textContent = `Round ${p.step.round} of ${session.rounds}`;
    totalLeft.textContent = `${formatTime(p.totalLeft)} left`;
    title.textContent = p.step.title;
    time.textContent = p.left < 60 ? p.left : formatTime(p.left);
    time.classList.toggle('long', p.left >= 600);
    next.textContent = p.next ? `Next: ${p.next.title} · ${formatTime(p.next.seconds)}` : 'Last one!';
    bar.style.strokeDashoffset = LENGTH * p.progress;
  }

  async function keepAwake() {
    if (!session.running || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (session.running && !closed) {
        wakeLock?.release();
        wakeLock = lock;
      } else lock.release();
    } catch { /* e.g. Low Power Mode: the workout still runs */ }
  }

  function halt() {
    clearInterval(timer);
    timer = null;
    wakeLock?.release();
    wakeLock = null;
  }

  function resume() {
    unlock();
    session.start();
    timer ??= setInterval(tick, 50);
    keepAwake();
    drawToggle();
    tick();
  }

  function pause() {
    session.pause();
    halt();
    hush();
    drawToggle();
    tick();
  }

  function finish() {
    halt();
    beep(1320, 0.8);
    say('Workout complete. Nice work!');
    show(h('main', { class: 'player done', 'data-phase': 'work' },
      icon('check'), h('h1', {}, 'Workout complete'), h('p', {}, `${routine.name} · ${formatTime(session.total)}`),
      h('button', { type: 'button', class: 'button light', onclick: exit }, 'Done')));
  }

  // iOS drops the wake lock and may suspend audio when the app is hidden.
  function onVisible() {
    if (document.visibilityState !== 'visible' || !session.running) return;
    unlock();
    keepAwake();
    tick();
  }
  document.addEventListener('visibilitychange', onVisible);

  function exit() {
    closed = true;
    session.pause();
    halt();
    hush();
    document.removeEventListener('visibilitychange', onVisible);
    onExit();
  }

  drawMute();
  show(screen);
  resume();
}
