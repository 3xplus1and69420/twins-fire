// Mapa anatómico vectorial interactivo (Anterior / Posterior) con tokens Light/Dark y fatiga autoreportada.
import { MUSCLE_LABELS } from '../data/exercises-es.js';
import { calcEpley1RM } from './routine-engine.js';

export const FATIGUE_LEVELS = [
  { id: 'none',      label: 'Óptimo',   fill: 'var(--bm-idle)',     stroke: 'var(--bm-stroke)',   badge: '' },
  { id: 'mild',      label: 'Leve',     fill: 'var(--bm-mild)',     stroke: 'var(--state-warn)',  badge: 'amber' },
  { id: 'moderate',  label: 'Moderado', fill: 'var(--bm-moderate)', stroke: 'var(--state-warn)',  badge: 'amber' },
  { id: 'severe',    label: 'Grave',    fill: 'var(--bm-severe)',   stroke: 'var(--state-alert)', badge: 'crimson' },
  { id: 'excessive', label: 'Excesivo', fill: 'var(--bm-excessive)',stroke: 'var(--state-alert)', badge: 'crimson' }
];

const MUSCLE_KEYS = [
  'chest', 'shoulders', 'biceps', 'abdominals', 'quadriceps',
  'lats', 'middle back', 'triceps', 'lower back', 'glutes', 'hamstrings', 'calves'
];

function normMuscle(m) {
  const k = String(m || '').toLowerCase();
  if (k === 'forearms') return 'biceps';
  if (k === 'traps') return 'middle back';
  if (k === 'adductors' || k === 'abductors') return 'glutes';
  if (k === 'neck') return 'shoulders';
  return k;
}

export function computeMuscleRecovery(workouts, userFatigue = {}) {
  const now = Date.now();
  const stats = {};
  MUSCLE_KEYS.forEach((m) => {
    const saved = userFatigue?.[m] || null;
    const levelId = saved?.level || 'none';
    const meta = FATIGUE_LEVELS.find((l) => l.id === levelId) || FATIGUE_LEVELS[0];
    stats[m] = {
      muscle: m,
      label: MUSCLE_LABELS[m] || m,
      level: levelId,
      levelLabel: meta.label,
      fill: meta.fill,
      stroke: meta.stroke,
      badge: meta.badge,
      reportedAt: saved?.updatedAt || null,
      sets7d: 0,
      best1RM: 0
    };
  });

  for (const w of workouts || []) {
    const wTime = new Date((w.date || '') + 'T18:00:00').getTime();
    const daysAgo = Number.isFinite(wTime) ? Math.max(0, (now - wTime) / 86400000) : 99;
    for (const ex of w.exercises || []) {
      if (ex.cardio) continue;
      const m = normMuscle(ex.m);
      if (!stats[m]) continue;
      const doneSets = (ex.sets || []).filter((s) => s.done);
      if (!doneSets.length) continue;
      if (daysAgo <= 7) stats[m].sets7d += doneSets.length;
      for (const s of doneSets) {
        const rm = calcEpley1RM(s.weight, s.reps);
        if (rm > stats[m].best1RM) stats[m].best1RM = rm;
      }
    }
  }
  return stats;
}

export function renderBodyMapSVG(recovery, selectedMuscle = 'chest', compact = false) {
  const part = (m, shape) => {
    const e = recovery[m];
    const sel = selectedMuscle === m;
    const fill = e?.fill || 'var(--bm-idle)';
    const stroke = sel ? 'var(--accent-primary)' : (e?.stroke || 'var(--bm-stroke)');
    const sw = sel ? 2 : 1.05;
    return `<g class="bm-muscle ${sel ? 'is-selected' : ''}" data-muscle="${m}" role="button" tabindex="0" aria-label="${e?.label || m}: ${e?.levelLabel || 'Óptimo'}" style="cursor:pointer">
      ${shape.replaceAll('__F__', fill).replaceAll('__S__', stroke).replaceAll('__W__', String(sw))}
    </g>`;
  };

  const frontSilhouette = `
    <g fill="var(--bm-body)" stroke="var(--bm-outline)" stroke-width="1.2">
      <ellipse cx="90" cy="40" rx="13.5" ry="16.5"/>
      <path d="M81 55v9c0 2-6 4-15 7-11 4-17 11-20 26l-8 44c-1 6-2 13 0 18l3 9c1 2 5 2 6-1l1-9 5-28 5-22 3 34c-2 20-3 46-2 72l2 52c0 8 11 8 12 0l5-52 3-18 3 18 5 52c1 8 12 8 12 0l2-52c1-26 0-52-2-72l3-34 5 22 5 28 1 9c1 3 5 3 6 1l3-9c2-5 1-12 0-18l-8-44c-3-15-9-22-20-26-9-3-15-5-15-7v-9z"/>
    </g>`;

  const backSilhouette = `
    <g fill="var(--bm-body)" stroke="var(--bm-outline)" stroke-width="1.2">
      <ellipse cx="270" cy="40" rx="13.5" ry="16.5"/>
      <path d="M261 55v9c0 2-6 4-15 7-11 4-17 11-20 26l-8 44c-1 6-2 13 0 18l3 9c1 2 5 2 6-1l1-9 5-28 5-22 3 34c-2 20-3 46-2 72l2 52c0 8 11 8 12 0l5-52 3-18 3 18 5 52c1 8 12 8 12 0l2-52c1-26 0-52-2-72l3-34 5 22 5 28 1 9c1 3 5 3 6 1l3-9c2-5 1-12 0-18l-8-44c-3-15-9-22-20-26-9-3-15-5-15-7v-9z"/>
    </g>`;

  const maxW = compact ? 270 : 380;

  return `
    <svg class="bodymap-svg" viewBox="0 0 360 300" style="width:100%;max-width:${maxW}px;height:auto;display:block;margin:0 auto" role="img" aria-label="Mapa muscular interactivo anterior y posterior">
      <text x="90" y="16" text-anchor="middle" fill="var(--text-secondary)" font-size="10" font-weight="600" letter-spacing="1.4" font-family="var(--font-sans)">ANTERIOR</text>
      <text x="270" y="16" text-anchor="middle" fill="var(--text-secondary)" font-size="10" font-weight="600" letter-spacing="1.4" font-family="var(--font-sans)">POSTERIOR</text>
      <line x1="180" y1="24" x2="180" y2="288" stroke="var(--border-hairline)" stroke-dasharray="3 5" stroke-width="1"/>

      ${frontSilhouette}
      ${backSilhouette}

      <!-- ANTERIOR MÚSCULOS -->
      ${part('shoulders', `
        <path d="M62 72c-7 2-12 9-12 19 3 2 9 1 13-3 2-5 3-11-1-16z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M118 72c7 2 12 9 12 19-3 2-9 1-13-3-2-5-3-11 1-16z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('chest', `
        <path d="M66 72c7-3 16-2 23 1v24c-6 4-17 4-24 0-3-7-2-18 1-25z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M114 72c-7-3-16-2-23 1v24c6 4 17 4 24 0 3-7 2-18-1-25z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('biceps', `
        <path d="M49 94c-3 10-4 22-3 31 4 2 8 1 11-2 2-9 3-20 1-29z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M131 94c3 10 4 22 3 31-4 2-8 1-11-2-2-9-3-20-1-29z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('abdominals', `
        <path d="M72 103h36c2 15 1 32-3 46-4 5-26 5-30 0-4-14-5-31-3-46z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <line x1="90" y1="104" x2="90" y2="151" stroke="var(--bg-card)" stroke-width="1.3"/>
        <line x1="73" y1="119" x2="107" y2="119" stroke="var(--bg-card)" stroke-width="1.1"/>
        <line x1="74" y1="135" x2="106" y2="135" stroke="var(--bg-card)" stroke-width="1.1"/>
      `)}
      ${part('quadriceps', `
        <path d="M64 156c6 1 16 4 23 12 2 18 0 36-4 54-5 3-13 2-17-2-6-20-7-42-2-64z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M116 156c-6 1-16 4-23 12-2 18 0 36 4 54 5 3 13 2 17-2 6-20 7-42 2-64z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('calves', `
        <path d="M68 232c5-2 10-1 14 2 1 14 0 28-3 42-4 2-7 1-10-1-3-14-3-29-1-43z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M112 232c-5-2-10-1-14 2-1 14 0 28 3 42 4 2 7 1 10-1 3-14 3-29 1-43z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}

      <!-- POSTERIOR MÚSCULOS -->
      ${part('shoulders', `
        <path d="M242 72c-7 2-12 9-12 19 3 2 9 1 13-3 2-5 3-11-1-16z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M298 72c7 2 12 9 12 19-3 2-9 1-13-3-2-5-3-11 1-16z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('middle back', `
        <path d="M254 68c8-3 24-3 32 0l4 20c-4 14-12 19-20 19s-16-5-20-19l4-20z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('lats', `
        <path d="M243 87c3 0 8 12 12 26l-2 14c-7-7-11-22-10-40z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M297 87c-3 0-8 12-12 26l2 14c7-7 11-22 10-40z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('triceps', `
        <path d="M229 94c-3 10-4 22-3 31 4 2 8 1 11-2 2-9 3-20 1-29z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M311 94c3 10 4 22 3 31-4 2-8 1-11-2-2-9-3-20-1-29z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('lower back', `
        <path d="M255 112h30c2 12 1 24-2 32-8 4-18 4-26 0-3-8-4-20-2-32z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <line x1="270" y1="113" x2="270" y2="145" stroke="var(--bg-card)" stroke-width="1.2"/>
      `)}
      ${part('glutes', `
        <path d="M244 148c7-3 18-3 25 2v23c-7 5-19 5-27-1-3-8-2-17 2-24z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M296 148c-7-3-18-3-25 2v23c7 5 19 5 27-1 3-8 2-17-2-24z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('hamstrings', `
        <path d="M246 177c6 1 15 1 21 0 1 15 0 31-4 45-5 3-11 2-15-1-5-14-5-30-2-44z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M294 177c-6 1-15 1-21 0-1 15 0 31 4 45 5 3 11 2 15-1 5-14 5-30 2-44z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
      ${part('calves', `
        <path d="M248 232c5-2 10-1 14 2 1 14 0 28-3 42-4 2-7 1-10-1-3-14-3-29-1-43z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
        <path d="M292 232c-5-2-10-1-14 2-1 14 0 28 3 42 4 2 7 1 10-1 3-14 3-29 1-43z" fill="__F__" stroke="__S__" stroke-width="__W__"/>
      `)}
    </svg>
  `;
}
