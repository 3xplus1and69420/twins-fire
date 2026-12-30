// Skill #9 (monotonic-timers-background) + #7 (micro-interactions-haptics) + #17 (isolated DOM ticks)
import { dbGet, dbSet } from './db.js';

const TIMER_KEY = 'activeTimer';

let state = null; // { endTimeMs, pausedRemainingMs, totalSec, running, label }
let rafHandle = null;
let lastAnnouncedBucket = -1;
let prefs = { haptics: true, audioCue: false };

function el(id) { return document.getElementById(id); }

export function setTimerPrefs(next) {
  prefs = { ...prefs, ...next };
}

export function vibrate(pattern) {
  if (!prefs.haptics) return;
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {}
}

// Audio breve y suave opcional — nunca corta música de fondo con alertas largas
export function playCue(freq = 528) {
  if (!prefs.audioCue) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.21);
    setTimeout(() => { try { ctx.close(); } catch {} }, 300);
  } catch {}
}

function getRemainingSec() {
  if (!state) return 0;
  if (!state.running) return Math.max(0, Math.round(state.pausedRemainingMs || 0));
  return Math.max(0, Math.ceil((state.endTimeMs - Date.now()) / 1000));
}

function fmt(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function announce(msg) {
  const sr = el('restTimerSr');
  if (sr) sr.textContent = msg;
}

// Actualiza ÚNICAMENTE el nodo del cronómetro (0 re-renders globales)
function paint() {
  const bar = el('restTimer');
  const val = el('restTimerVal');
  const pBtn = el('restPauseBtn');
  const prog = el('restTimerProg');
  if (!bar || !val) return;
  if (!state) {
    bar.classList.add('hidden');
    return;
  }
  const rem = getRemainingSec();
  bar.classList.remove('hidden');
  val.textContent = fmt(rem);
  if (pBtn) {
    pBtn.textContent = state.running ? 'Pausar' : 'Seguir';
    pBtn.setAttribute('aria-label', state.running ? 'Pausar cronómetro' : 'Reanudar cronómetro');
  }
  if (prog && state.totalSec > 0) {
    prog.style.width = `${Math.max(0, Math.min(100, (rem / state.totalSec) * 100))}%`;
  }
}

async function persist() {
  await dbSet(TIMER_KEY, state);
}

function stopLoop() {
  if (rafHandle) { clearInterval(rafHandle); rafHandle = null; }
}

function finishTimer() {
  stopLoop();
  state = null;
  lastAnnouncedBucket = -1;
  persist();
  paint();
  announce('Descanso terminado. Siguiente serie.');
  vibrate([40, 60, 40]);
  playCue(660);
  window.dispatchEvent(new CustomEvent('twinsfire:timer-done'));
}

function tick() {
  if (!state || !state.running) { stopLoop(); return; }
  const rem = getRemainingSec();
  if (rem <= 0) {
    finishTimer();
    return;
  }
  // Anuncios discretos a lectores de pantalla (solo al marcar minuto o últimos 10 s)
  const bucket = rem === 10 ? 10 : (rem % 60 === 0 ? rem : -1);
  if (bucket !== -1 && bucket !== lastAnnouncedBucket) {
    lastAnnouncedBucket = bucket;
    announce(rem === 10 ? '10 segundos restantes.' : `${rem / 60} minuto restante.`);
  }
  paint();
}

function startLoop() {
  stopLoop();
  rafHandle = setInterval(tick, 250);
}

export async function restoreTimer() {
  const saved = await dbGet(TIMER_KEY, null);
  if (!saved) return;
  state = saved;
  if (state.running) {
    if (getRemainingSec() <= 0) {
      finishTimer();
      return;
    }
    startLoop();
  }
  paint();
}

export function isTimerActive() {
  return Boolean(state);
}

export async function startTimer(seconds = 60, label = 'Descanso') {
  const clean = Math.max(5, Math.round(seconds));
  state = {
    endTimeMs: Date.now() + clean * 1000,
    pausedRemainingMs: clean,
    totalSec: clean,
    running: true,
    label
  };
  lastAnnouncedBucket = -1;
  await persist();
  paint();
  announce(`${label} iniciado: ${fmt(clean)}.`);
  startLoop();
}

export async function adjustTimer(deltaSec) {
  if (!state) return;
  if (state.running) {
    const newEnd = state.endTimeMs + deltaSec * 1000;
    if (newEnd <= Date.now()) { finishTimer(); return; }
    state.endTimeMs = newEnd;
    state.totalSec = Math.max(state.totalSec, Math.ceil((newEnd - Date.now()) / 1000));
  } else {
    state.pausedRemainingMs = Math.max(5, (state.pausedRemainingMs || 0) + deltaSec);
    state.totalSec = Math.max(state.totalSec, state.pausedRemainingMs);
  }
  await persist();
  paint();
}

export async function togglePauseTimer() {
  if (!state) return;
  if (state.running) {
    state.pausedRemainingMs = getRemainingSec();
    state.running = false;
    stopLoop();
    announce('Cronómetro en pausa.');
  } else {
    const rem = Math.max(1, state.pausedRemainingMs || 1);
    state.endTimeMs = Date.now() + rem * 1000;
    state.running = true;
    startLoop();
    announce(`Cronómetro reanudado: ${fmt(rem)}.`);
  }
  await persist();
  paint();
}

export async function cancelTimer() {
  stopLoop();
  state = null;
  lastAnnouncedBucket = -1;
  await persist();
  paint();
  announce('Cronómetro cancelado.');
}

// Reconciliación al volver del segundo plano (Android / cambio de pestaña)
export function bindTimerLifecycle() {
  const reconcile = () => {
    if (!state || !state.running) return;
    if (getRemainingSec() <= 0) finishTimer();
    else paint();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reconcile(); });
  window.addEventListener('focus', reconcile);
}
