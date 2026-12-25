// Routine and timer logic. No browser APIs that Node lacks, so it can be tested there.

export const LIMITS = { rounds: [1, 50], seconds: [5, 3600], prepare: [0, 60], roundRest: [0, 3600] };

const clamp = (value, [min, max], fallback = min) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

export const makeInterval = (kind, seconds, exercise = '') => ({ id: newId(), kind, seconds, exercise });

export const intervalTitle = (interval) => interval.exercise || (interval.kind === 'work' ? 'Work' : 'Rest');

/** Cleans untrusted routine data and gives it new ids. Returns null if unusable. */
export function sanitizeRoutine(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.intervals)) return null;
  const intervals = raw.intervals.slice(0, 100)
    .filter((i) => i && typeof i === 'object')
    .map((i) => makeInterval(i.kind === 'rest' ? 'rest' : 'work', clamp(i.seconds, LIMITS.seconds), String(i.exercise ?? '').trim().slice(0, 60)));
  if (!intervals.length) return null;
  return {
    id: newId(),
    name: String(raw.name ?? '').trim().slice(0, 80) || 'My routine',
    prepare: clamp(raw.prepare, LIMITS.prepare),
    rounds: clamp(raw.rounds, LIMITS.rounds),
    roundRest: clamp(raw.roundRest, LIMITS.roundRest),
    intervals,
  };
}

/** Flattens a routine into timed steps with rounds expanded. */
export function buildSteps(routine) {
  const steps = [];
  const add = (phase, title, round, seconds) => {
    if (seconds <= 0) return;
    const start = steps.at(-1)?.end ?? 0;
    steps.push({ phase, title, round, seconds, start, end: start + seconds });
  };
  if (!routine.intervals.length) return steps;
  add('prepare', 'Get ready', 1, routine.prepare);
  for (let round = 1; round <= routine.rounds; round++) {
    for (const i of routine.intervals) add(i.kind, intervalTitle(i), round, i.seconds);
    if (round < routine.rounds) add('rest', 'Round rest', round, routine.roundRest);
  }
  return steps;
}

export const totalSeconds = (routine) => buildSteps(routine).at(-1)?.end ?? 0;

export function formatTime(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const pad = (n) => String(n).padStart(2, '0');
  return s >= 3600
    ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
    : `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/**
 * A running workout. Position always comes from the clock (`now`, in ms), so
 * slow or suspended timers can't make it drift.
 */
export class Session {
  #now; #banked = 0; #startedAt = null; #lastIndex = null; #lastLeft = null;

  constructor(routine, now = Date.now) {
    this.steps = buildSteps(routine);
    this.rounds = routine.rounds;
    this.total = this.steps.at(-1)?.end ?? 0;
    this.finished = false;
    this.#now = now;
  }

  get running() { return this.#startedAt !== null; }
  get elapsed() {
    const live = this.running ? (this.#now() - this.#startedAt) / 1000 : 0;
    return Math.min(this.#banked + live, this.total);
  }

  start() { if (!this.running && !this.finished) this.#startedAt = this.#now(); }
  pause() { this.#banked = this.elapsed; this.#startedAt = null; }

  skip() {
    const step = this.position().step;
    if (step) this.#seek(step.end);
  }

  /** Restarts the step, or goes to the previous one if this one just began. */
  back() {
    const { index, step, elapsed } = this.position();
    if (step) this.#seek(elapsed - step.start < 2 && index > 0 ? this.steps[index - 1].start : step.start);
  }

  position() {
    const elapsed = this.elapsed;
    const index = this.steps.findIndex((s) => elapsed < s.end);
    const step = this.steps[index] ?? null;
    return {
      elapsed, index, step,
      next: step ? this.steps[index + 1] ?? null : null,
      left: step ? Math.ceil(step.end - elapsed) : 0,
      totalLeft: Math.ceil(this.total - elapsed),
      progress: step ? (elapsed - step.start) / step.seconds : 1,
    };
  }

  /** The sound cue due now, if any. Each is returned once. */
  cue() {
    if (this.finished) return null;
    const { index, step, left } = this.position();
    if (!step) {
      this.pause();
      this.finished = true;
      return { type: 'finish' };
    }
    const changedStep = index !== this.#lastIndex;
    const changedLeft = left !== this.#lastLeft;
    this.#lastIndex = index;
    this.#lastLeft = left;
    if (changedStep) return { type: 'step', index };
    if (changedLeft && left <= 3) return { type: 'countdown', left };
    return null;
  }

  #seek(seconds) {
    this.#banked = seconds;
    if (this.running) this.#startedAt = this.#now();
    this.#lastIndex = null; // announce wherever we land
  }
}

// Sharing: the routine itself travels in the link after #r=, so there is no server.

export function encodeRoutine(routine) {
  const compact = [1, routine.name, routine.prepare, routine.rounds, routine.roundRest,
    routine.intervals.map((i) => [i.kind === 'work' ? 1 : 0, i.seconds, i.exercise])];
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeRoutine(code) {
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
    if (!Array.isArray(data) || data[0] !== 1) return null;
    const [, name, prepare, rounds, roundRest, intervals] = data;
    return sanitizeRoutine({
      name, prepare, rounds, roundRest,
      intervals: intervals.map(([work, seconds, exercise]) => ({ kind: work ? 'work' : 'rest', seconds, exercise })),
    });
  } catch {
    return null;
  }
}

/** Finds a shared routine in a link, or in a message containing one. */
export function routineFromText(text) {
  const match = /#r=([\w-]+)/.exec(text);
  return match ? decodeRoutine(match[1]) : null;
}

export const LIBRARY = {
  Cardio: ['Burpees', 'Butt kicks', 'High knees', 'Jump rope', 'Jumping jacks', 'Mountain climbers', 'Run', 'Skaters', 'Sprint'],
  Legs: ['Calf raises', 'Glute bridges', 'Jump squats', 'Lunges', 'Reverse lunges', 'Side lunges', 'Squats', 'Step-ups', 'Wall sit'],
  'Upper body': ['Bicep curls', 'Dumbbell rows', 'Pike push-ups', 'Pull-ups', 'Push-ups', 'Shoulder press', 'Shoulder taps', 'Tricep dips'],
  Core: ['Bicycle crunches', 'Crunches', 'Dead bug', 'Flutter kicks', 'Hollow hold', 'Leg raises', 'Plank', 'Russian twists', 'Side plank', 'Sit-ups', 'Superman'],
  'Full body': ['Bear crawl', 'Inchworms', 'Kettlebell swings', 'Squat to press', 'Thrusters'],
  Mobility: ['Cat-cow', "Child's pose", 'Downward dog', 'Hip flexor stretch', 'Walk'],
};

export const starterRoutines = () => [
  { name: 'Tabata', prepare: 10, rounds: 8, roundRest: 0, intervals: [
    { kind: 'work', seconds: 20, exercise: 'Burpees' }, { kind: 'rest', seconds: 10 }] },
  { name: 'Full body 40/20', prepare: 10, rounds: 3, roundRest: 60, intervals:
    ['Squats', 'Push-ups', 'Mountain climbers', 'Lunges', 'Plank'].flatMap((exercise) => [
      { kind: 'work', seconds: 40, exercise }, { kind: 'rest', seconds: 20 }]) },
  { name: 'Run / walk', prepare: 10, rounds: 8, roundRest: 0, intervals: [
    { kind: 'work', seconds: 60, exercise: 'Run' }, { kind: 'rest', seconds: 90, exercise: 'Walk' }] },
].map(sanitizeRoutine);
