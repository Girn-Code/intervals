import { LIBRARY, LIMITS, formatTime, intervalTitle, makeInterval, totalSeconds } from './core.js';
import { h, icon, iconButton, sheet, show } from './dom.js';
import { data, save } from './store.js';

const clampSeconds = (n) => Math.min(Math.max(n, LIMITS.seconds[0]), LIMITS.seconds[1]);

/** Edits a copy; onDone gets the saved routine, or null if cancelled. */
export function editRoutine(original, isNew, onDone) {
  const draft = structuredClone(original);
  const list = h('ol', { class: 'cards' });
  const total = h('p', { class: 'muted' });
  const settings = h('div', { class: 'group' });
  const name = h('input', {
    type: 'text', value: draft.name, placeholder: 'Routine name', maxLength: 80, 'aria-label': 'Routine name',
    oninput: () => { draft.name = name.value; },
  });

  function cancel() {
    const changed = JSON.stringify(draft) !== JSON.stringify(original);
    if (!changed || confirm('Discard your changes?')) onDone(null);
  }

  function stepper(label, key, step, format, limits = LIMITS[key]) {
    const change = (by) => {
      draft[key] = Math.min(Math.max(draft[key] + by, limits[0]), limits[1]);
      draw();
    };
    return h('div', { class: 'setting' }, h('span', {}, label),
      iconButton('minus', `Less: ${label}`, () => change(-step), 'step-button'),
      h('output', {}, format(draft[key])),
      iconButton('plus', `More: ${label}`, () => change(step), 'step-button'));
  }

  function add(kind, fallback) {
    // Reuse the length of the last interval of the same kind.
    const seconds = draft.intervals.findLast((i) => i.kind === kind)?.seconds ?? fallback;
    draft.intervals.push(makeInterval(kind, seconds));
    draw();
  }

  function row(interval) {
    const change = (by) => { interval.seconds = clampSeconds(interval.seconds + by); draw(); };
    return h('li', { class: `card row ${interval.kind}` },
      h('button', { type: 'button', class: 'row-main', onclick: () => editInterval(interval, draft, draw) },
        h('strong', {}, intervalTitle(interval)),
        h('small', {}, interval.exercise ? (interval.kind === 'work' ? 'Work' : 'Rest') : 'Tap to choose an exercise')),
      iconButton('minus', '5 seconds less', () => change(-5), 'step-button'),
      h('output', {}, formatTime(interval.seconds)),
      iconButton('plus', '5 seconds more', () => change(5), 'step-button'));
  }

  function draw() {
    settings.replaceChildren(
      stepper('Rounds', 'rounds', 1, String),
      ...(draft.rounds > 1 ? [stepper('Rest between rounds', 'roundRest', 15, formatTime)] : []),
      stepper('Get ready', 'prepare', 5, formatTime));
    list.replaceChildren(...draft.intervals.map(row));
    total.textContent = `Total time ${formatTime(totalSeconds(draft))}`;
    saveButton.disabled = !draft.intervals.length;
  }

  const saveButton = h('button', { type: 'button', class: 'text-button strong', onclick: () => {
    draft.name = draft.name.trim() || 'My routine';
    onDone(draft);
  } }, 'Save');

  draw();
  show(
    h('header', { class: 'bar' },
      h('button', { type: 'button', class: 'text-button', onclick: cancel }, 'Cancel'),
      h('h1', {}, isNew ? 'New routine' : 'Edit routine'), saveButton),
    h('main', { class: 'page' }, name, settings, h('h2', {}, 'Each round'), list,
      h('div', { class: 'pair' },
        h('button', { type: 'button', class: 'button work', onclick: () => add('work', 40) }, icon('plus'), 'Work'),
        h('button', { type: 'button', class: 'button rest', onclick: () => add('rest', 20) }, icon('plus'), 'Rest')),
      total));
}

function editInterval(interval, draft, redraw) {
  sheet('Interval', (close) => {
    const body = h('div', { class: 'stack' });

    const update = (changes) => { Object.assign(interval, changes); draw(); redraw(); };
    const setTime = (min, sec) => update({ seconds: clampSeconds(min * 60 + sec) });
    const move = (by) => {
      const from = draft.intervals.indexOf(interval);
      draft.intervals.splice(from, 1);
      draft.intervals.splice(from + by, 0, interval);
      update({});
    };

    function select(label, max, value, onPick) {
      const el = h('select', { 'aria-label': label, onchange: () => onPick(Number(el.value)) },
        Array.from({ length: max + 1 }, (_, n) => h('option', { value: String(n), selected: n === value }, `${n} ${label}`)));
      return el;
    }

    function draw() {
      const min = Math.floor(interval.seconds / 60);
      const sec = interval.seconds % 60;
      const index = draft.intervals.indexOf(interval);
      body.replaceChildren(
        h('div', { class: 'pair' }, ['work', 'rest'].map((kind) =>
          h('button', { type: 'button', class: `button ${interval.kind === kind ? kind : 'plain'}`,
            'aria-pressed': String(interval.kind === kind), onclick: () => update({ kind }) }, kind === 'work' ? 'Work' : 'Rest'))),
        h('button', { type: 'button', class: 'card choice', onclick: () => pickExercise(interval.exercise, (exercise) => update({ exercise })) },
          h('span', {}, 'Exercise'), h('strong', {}, interval.exercise || 'None')),
        h('div', { class: 'pair' },
          select('min', 60, min, (n) => setTime(n, sec)),
          select('sec', 59, sec, (n) => setTime(min, n))),
        h('div', { class: 'presets' }, [15, 20, 30, 45, 60].map((n) =>
          h('button', { type: 'button', class: 'button plain', onclick: () => update({ seconds: n }) }, `${n}s`))),
        h('div', { class: 'pair' },
          h('button', { type: 'button', class: 'button plain', disabled: index === 0, onclick: () => move(-1) }, icon('up'), 'Move up'),
          h('button', { type: 'button', class: 'button plain', disabled: index === draft.intervals.length - 1, onclick: () => move(1) }, icon('down'), 'Move down')),
        h('div', { class: 'pair' },
          h('button', { type: 'button', class: 'button plain', onclick: () => {
            draft.intervals.splice(index + 1, 0, makeInterval(interval.kind, interval.seconds, interval.exercise));
            redraw();
            close();
          } }, 'Duplicate'),
          h('button', { type: 'button', class: 'button danger', onclick: () => {
            draft.intervals.splice(index, 1);
            redraw();
            close();
          } }, 'Delete')),
        h('button', { type: 'button', class: 'button work', onclick: close }, 'Done'));
    }
    draw();
    return body;
  });
}

function pickExercise(current, onPick) {
  sheet('Exercise', (close) => {
    const results = h('div', { class: 'stack' });
    const search = h('input', { type: 'search', placeholder: 'Search or add your own', maxLength: 60, 'aria-label': 'Search or add your own', oninput: draw });
    const choose = (name) => { onPick(name); close(); };

    const option = (name, label = name) => h('button', { type: 'button', class: 'option', onclick: () => choose(name) },
      h('span', {}, label), name === current && icon('check'));

    function draw() {
      const query = search.value.trim();
      const matches = (name) => name.toLowerCase().includes(query.toLowerCase());
      const known = [...data.exercises, ...Object.values(LIBRARY).flat()];
      const nodes = [];
      if (!query) nodes.push(h('div', { class: 'group' }, option('', 'None')));
      else if (!known.some((n) => n.toLowerCase() === query.toLowerCase())) {
        nodes.push(h('button', { type: 'button', class: 'button work', onclick: () => {
          data.exercises = [...data.exercises, query].sort((a, b) => a.localeCompare(b));
          save();
          choose(query);
        } }, icon('plus'), `Add "${query}"`));
      }
      const mine = data.exercises.filter(matches);
      if (mine.length) {
        nodes.push(h('h3', {}, 'My exercises'), h('div', { class: 'group' }, mine.map((name) =>
          h('div', { class: 'option-row' }, option(name), iconButton('close', `Remove ${name}`, () => {
            data.exercises = data.exercises.filter((n) => n !== name);
            save();
            draw();
          })))));
      }
      for (const [group, names] of Object.entries(LIBRARY)) {
        const found = names.filter(matches);
        if (found.length) nodes.push(h('h3', {}, group), h('div', { class: 'group' }, found.map((n) => option(n))));
      }
      results.replaceChildren(...nodes);
    }
    draw();
    return h('div', { class: 'stack' }, search, results);
  });
}
