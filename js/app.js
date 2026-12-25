import { encodeRoutine, formatTime, intervalTitle, makeInterval, newId, routineFromText, totalSeconds } from './core.js';
import { h, icon, iconButton, sheet, show } from './dom.js';
import { editRoutine } from './editor.js';
import { play } from './player.js';
import { data, save } from './store.js';

const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const summary = (r) => `${formatTime(totalSeconds(r))} · ${plural(r.rounds, 'round')} · ${plural(r.intervals.length, 'interval')}`;
const shareLink = (r) => `${location.origin}${location.pathname}#r=${encodeRoutine(r)}`;

function showList() {
  show(
    h('header', { class: 'bar' }, h('h1', { class: 'big' }, 'Intervals'),
      h('button', { type: 'button', class: 'text-button', onclick: importRoutine }, 'Import'),
      iconButton('plus', 'New routine', createRoutine)),
    h('main', { class: 'page' },
      isIOS && !installed && h('p', { class: 'hint' },
        'To install, open this page in Safari, tap Share, then "Add to Home Screen". Routines you make here in the browser stay in the browser.'),
      data.routines.length
        ? h('ul', { class: 'cards' }, data.routines.map((r) => h('li', { class: 'card row' },
          h('button', { type: 'button', class: 'row-main', onclick: () => showDetail(r.id) }, h('strong', {}, r.name), h('small', {}, summary(r))),
          iconButton('play', `Start ${r.name}`, () => play(r, showList), 'start-button'))))
        : h('p', { class: 'empty' }, 'No routines yet. Tap + to create your first one.')));
}

function createRoutine() {
  const blank = { id: newId(), name: '', prepare: 10, rounds: 3, roundRest: 0, intervals: [makeInterval('work', 40), makeInterval('rest', 20)] };
  editRoutine(blank, true, (saved) => {
    if (!saved) return showList();
    addRoutine(saved);
  });
}

function addRoutine(routine) {
  data.routines.push(routine);
  save();
  showDetail(routine.id);
}

function overview(routine) {
  return [
    h('div', { class: 'group facts' },
      h('div', { class: 'setting' }, h('span', {}, 'Total time'), h('strong', {}, formatTime(totalSeconds(routine)))),
      h('div', { class: 'setting' }, h('span', {}, 'Rounds'), h('strong', {}, String(routine.rounds))),
      routine.rounds > 1 && routine.roundRest > 0 && h('div', { class: 'setting' },
        h('span', {}, 'Rest between rounds'), h('strong', {}, formatTime(routine.roundRest)))),
    h('h2', {}, 'Each round'),
    h('ol', { class: 'cards' }, routine.intervals.map((i) => h('li', { class: `card row ${i.kind}` },
      h('div', { class: 'row-main' }, h('strong', {}, intervalTitle(i)), i.exercise && h('small', {}, i.kind === 'work' ? 'Work' : 'Rest')),
      h('output', {}, formatTime(i.seconds))))),
  ];
}

const startBar = (routine, onExit) => h('footer', { class: 'start-bar' },
  h('button', { type: 'button', class: 'button work large', onclick: () => play(routine, onExit) }, icon('play'), 'Start'));

function showDetail(id) {
  const index = data.routines.findIndex((r) => r.id === id);
  if (index < 0) return showList();
  const routine = data.routines[index];
  const again = () => showDetail(id);

  show(
    h('header', { class: 'bar' }, iconButton('back', 'All routines', showList), h('h1', {}, routine.name),
      h('button', { type: 'button', class: 'text-button', onclick: () => editRoutine(routine, false, (saved) => {
        if (saved) { data.routines[index] = saved; save(); }
        again();
      }) }, 'Edit')),
    h('main', { class: 'page with-start' }, overview(routine),
      h('div', { class: 'triple' },
        h('button', { type: 'button', class: 'button plain', onclick: () => share(routine) }, 'Share'),
        h('button', { type: 'button', class: 'button plain', onclick: () => {
          addRoutine({ ...structuredClone(routine), id: newId(), name: `${routine.name} copy` });
        } }, 'Duplicate'),
        h('button', { type: 'button', class: 'button danger', onclick: () => {
          if (!confirm(`Delete "${routine.name}"?`)) return;
          data.routines.splice(index, 1);
          save();
          showList();
        } }, 'Delete'))),
    startBar(routine, again));
}

async function share(routine) {
  const url = shareLink(routine);
  if (navigator.share) {
    try {
      return await navigator.share({ title: routine.name, url });
    } catch (error) {
      if (error.name === 'AbortError') return; // closed the share menu
    }
  }
  copy(url);
}

async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    alert('Link copied.');
  } catch {
    prompt('Copy this link:', url);
  }
}

function importRoutine() {
  sheet('Import routine', (close) => {
    const input = h('textarea', { rows: 4, placeholder: 'Paste the link here', 'aria-label': 'Routine link' });
    const error = h('p', { class: 'error', role: 'alert' });
    return h('div', { class: 'stack' },
      h('p', { class: 'muted' }, 'Copy the link a friend sent you, then paste it here.'), input, error,
      h('button', { type: 'button', class: 'button work', onclick: () => {
        const routine = routineFromText(input.value);
        if (!routine) { error.textContent = "That doesn't look like a complete routine link."; return; }
        close();
        addRoutine(routine);
      } }, 'Add routine'));
  });
}

/** Someone opened a shared link: preview it before saving. */
function showShared(routine) {
  const leave = () => { history.replaceState(null, '', location.pathname); };
  show(
    h('header', { class: 'bar' }, iconButton('back', 'All routines', () => { leave(); showList(); }), h('h1', {}, routine.name),
      h('button', { type: 'button', class: 'text-button strong', onclick: () => { leave(); addRoutine(routine); } }, 'Save')),
    h('main', { class: 'page with-start' },
      isIOS && !installed && h('div', { class: 'hint' },
        h('p', {}, 'Already have Intervals on your Home Screen? Copy this link, open the app there and tap Import.'),
        h('button', { type: 'button', class: 'button plain', onclick: () => copy(shareLink(routine)) }, 'Copy link')),
      overview(routine)),
    startBar(routine, () => showShared(routine)));
}

function openLink() {
  if (!location.hash.startsWith('#r=')) return false;
  const routine = routineFromText(location.hash);
  if (routine) showShared(routine);
  else {
    history.replaceState(null, '', location.pathname);
    showList();
    alert("That routine link is incomplete or damaged, so it couldn't be opened.");
  }
  return true;
}

window.addEventListener('hashchange', openLink);
if (!openLink()) showList();

navigator.storage?.persist?.().catch(() => {});
navigator.serviceWorker?.register('./sw.js').catch(() => {}); // offline support; needs https
