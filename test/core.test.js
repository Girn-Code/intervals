import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Session, buildSteps, decodeRoutine, encodeRoutine, formatTime, routineFromText, sanitizeRoutine, starterRoutines, totalSeconds } from '../js/core.js';
import { versions } from '../stamp.js';

const sample = sanitizeRoutine({ name: 'Test', prepare: 5, rounds: 2, roundRest: 30, intervals: [
  { kind: 'work', seconds: 20, exercise: 'Squats' }, { kind: 'rest', seconds: 10 }] });

function sessionWithClock() {
  const clock = { ms: 1000 };
  return { clock, session: new Session(sample, () => clock.ms) };
}

test('expands rounds, with no rest after the last', () => {
  const steps = buildSteps(sample);
  assert.deepEqual(steps.map((s) => s.title), ['Get ready', 'Squats', 'Rest', 'Round rest', 'Squats', 'Rest']);
  assert.deepEqual(steps.map((s) => s.start), [0, 5, 25, 35, 65, 85]);
  assert.deepEqual(steps.map((s) => s.round), [1, 1, 1, 1, 2, 2]);
  assert.equal(totalSeconds(sample), 95);
});

test('each cue fires once, in order', () => {
  const { clock, session } = sessionWithClock();
  session.start();
  const cues = [];
  for (let i = 0; i <= 1000; i++, clock.ms += 100) {
    const cue = session.cue();
    if (cue) cues.push(cue.type === 'countdown' ? cue.left : cue.type);
  }
  assert.deepEqual(cues, [...Array(6).fill(['step', 3, 2, 1]).flat(), 'finish']);
  assert.equal(session.running, false);
});

test('pause, skip and back', () => {
  const { clock, session } = sessionWithClock();
  session.start();
  clock.ms += 7000;
  session.pause();
  clock.ms += 60000;
  assert.equal(session.elapsed, 7);
  session.skip();
  assert.equal(session.elapsed, 25);
  session.back();
  assert.equal(session.elapsed, 5);
  session.start();
  clock.ms += 10000;
  session.back();
  assert.equal(session.elapsed, 5);
});

test('catches up after the phone was asleep', () => {
  const { clock, session } = sessionWithClock();
  session.start();
  session.cue();
  clock.ms += 70000;
  assert.deepEqual(session.cue(), { type: 'step', index: 4 });
  clock.ms += 999999;
  assert.equal(session.cue().type, 'finish');
  assert.equal(session.cue(), null);
});

test('shared links round-trip, including emoji and accents', () => {
  const routine = { ...sample, name: 'Été 💪' };
  const strip = ({ id, intervals, ...rest }) => ({ ...rest, intervals: intervals.map(({ id: _, ...i }) => i) });
  const result = routineFromText(`Try this! https://example.com/app/#r=${encodeRoutine(routine)} enjoy`);
  assert.deepEqual(strip(result), strip(routine));
  assert.notEqual(result.id, routine.id);
});

test('bad links are rejected and odd values are cleaned', () => {
  for (const text of ['', 'hello', '#r=', '#r=abc', `#r=${btoa('[2]')}`, `#r=${btoa('[1,"x",0,1,0,[]]')}`]) {
    assert.equal(routineFromText(text), null, text);
  }
  const code = btoa(JSON.stringify([1, ' ', -5, 1e9, 'x', [[1, 1e12, 5]]]));
  const r = decodeRoutine(code);
  assert.deepEqual([r.name, r.prepare, r.rounds, r.roundRest, r.intervals[0].seconds, r.intervals[0].exercise], ['My routine', 0, 50, 0, 3600, '5']);
});

test('formats time', () => {
  assert.deepEqual([45, 725, 3720].map(formatTime), ['0:45', '12:05', '1:02:00']);
});

test('starter routines are playable', () => {
  for (const r of starterRoutines()) assert.ok(totalSeconds(r) > 0);
});

test('service worker lists every script and is stamped (npm run stamp)', () => {
  const { files, stamped, actual } = versions();
  for (const f of readdirSync(new URL('../js', import.meta.url))) assert.ok(files.includes(`js/${f}`), f);
  assert.equal(stamped, actual);
});
