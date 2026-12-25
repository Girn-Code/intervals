import { starterRoutines } from './core.js';

const KEY = 'intervals.v1';

function load() {
  const text = localStorage.getItem(KEY);
  if (text === null) return { routines: starterRoutines(), exercises: [], muted: false };
  try {
    const data = JSON.parse(text);
    if (!Array.isArray(data.routines) || !Array.isArray(data.exercises)) throw new Error('bad data');
    return data;
  } catch {
    localStorage.setItem(`${KEY}.unreadable`, text); // keep it rather than overwrite it
    return { routines: starterRoutines(), exercises: [], muted: false };
  }
}

export const data = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    alert("Your changes couldn't be saved. This device may be out of storage, or in private browsing.");
  }
}
