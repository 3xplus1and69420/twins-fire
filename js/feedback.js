// Feedback sensorial minimalista (0 KB MP3, WebAudio sintético que nunca corta Spotify)
let audioCtx = null;
let closeTimer = null;
let prefs = { haptics: true, audioCue: false };

export function setFeedbackPrefs(next = {}) {
  prefs = { ...prefs, ...next };
}

export function getFeedbackPrefs() {
  return { ...prefs };
}

export function triggerHaptic(pattern = 18) {
  if (!prefs.haptics) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
}

function getCtx() {
  if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  closeTimer = setTimeout(() => {
    try { audioCtx?.close(); } catch {}
    audioCtx = null;
  }, 4500);
  return audioCtx;
}

function tone(ctx, freq, startOffset, dur, peak = 0.045, type = 'sine') {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// Cues ultra breves (<250 ms) con ganancia baja para respetar música de fondo
export function playSound(kind = 'setComplete') {
  if (kind === 'setComplete') triggerHaptic(18);
  else if (kind === 'restDone') triggerHaptic([25, 60, 25]);
  else if (kind === 'newPR') triggerHaptic([20, 40, 35]);
  else if (kind === 'bobAlert') triggerHaptic([40, 50, 40]);

  if (!prefs.audioCue) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    if (kind === 'setComplete') {
      tone(ctx, 523.25, 0, 0.09, 0.04, 'sine');
      tone(ctx, 783.99, 0.055, 0.12, 0.045, 'sine');
    } else if (kind === 'restDone') {
      tone(ctx, 440, 0, 0.16, 0.05, 'sine');
      tone(ctx, 659.25, 0.10, 0.18, 0.045, 'sine');
    } else if (kind === 'newPR') {
      tone(ctx, 523.25, 0, 0.10, 0.045, 'triangle');
      tone(ctx, 659.25, 0.07, 0.11, 0.045, 'triangle');
      tone(ctx, 783.99, 0.14, 0.16, 0.05, 'triangle');
    } else if (kind === 'bobAlert') {
      tone(ctx, 293.66, 0, 0.11, 0.045, 'triangle');
      tone(ctx, 261.63, 0.09, 0.12, 0.04, 'sine');
    }
  } catch {}
}

export function playCustomFreq(freq = 528) {
  if (!prefs.audioCue) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    tone(ctx, freq, 0, 0.18, 0.045, 'sine');
  } catch {}
}
