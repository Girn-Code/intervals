// Beeps and speech. iOS only allows sound after a tap, so unlock() must be
// called from a tap handler.

let context;
let muted = false;

export function setMuted(value) {
  muted = value;
  if (muted) window.speechSynthesis?.cancel();
}

export function unlock() {
  // "ambient" mixes with the user's music instead of stopping it.
  if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  context ??= new (window.AudioContext ?? window.webkitAudioContext)();
  if (context.state !== 'running') context.resume().catch(() => {});
}

export function beep(frequency, seconds) {
  if (muted || context?.state !== 'running') return;
  const t = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.6, t + 0.01);
  gain.gain.setValueAtTime(0.6, t + seconds - 0.02);
  gain.gain.linearRampToValueAtTime(0, t + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

export function say(text) {
  if (muted || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

export const hush = () => window.speechSynthesis?.cancel();
