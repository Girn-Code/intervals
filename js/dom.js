/** Builds an element. Text is always inserted as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value == null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const PATHS = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7',
  check: 'M5 13l5 5L19 7', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14', next: 'M6 5v14l9-7zM19 5v14', prev: 'M18 5v14l-9-7zM5 5v14',
  sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6', mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export const iconButton = (name, label, onclick, className = 'icon-button') =>
  h('button', { type: 'button', class: className, 'aria-label': label, onclick }, icon(name));

export function show(...nodes) {
  document.getElementById('app').replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

/** Opens a modal sheet. `build` gets a close function and returns its content. */
export function sheet(title, build) {
  const dialog = h('dialog', { class: 'sheet', 'aria-label': title, onclose: () => dialog.remove() });
  const close = () => dialog.close();
  dialog.append(
    h('header', { class: 'bar' }, h('h2', {}, title), iconButton('close', 'Close', close)),
    h('div', { class: 'sheet-body' }, build(close)));
  document.body.append(dialog);
  dialog.showModal();
}
