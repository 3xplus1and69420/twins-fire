// Mapa anatómico interactivo — Geometría EXACTA restaurada del commit 650259f
// Colores adaptados a tokens Light/Dark + soporte dual: 'fatigue' (reporte) y 'select' (wizard Nueva rutina).
import { MUSCLE_LABELS } from '../data/exercises-es.js';
import { calcEpley1RM } from './routine-engine.js';

export const FATIGUE_LEVELS = [
  { id: 'none',      label: 'Óptimo',   fill: 'var(--bm-idle)',      stroke: 'var(--bm-stroke)',   badge: '' },
  { id: 'mild',      label: 'Leve',     fill: 'var(--bm-mild)',      stroke: 'var(--state-warn)',  badge: 'amber' },
  { id: 'moderate',  label: 'Moderado', fill: 'var(--bm-moderate)',  stroke: 'var(--state-warn)',  badge: 'amber' },
  { id: 'severe',    label: 'Grave',    fill: 'var(--bm-severe)',    stroke: 'var(--state-alert)', badge: 'crimson' },
  { id: 'excessive', label: 'Excesivo', fill: 'var(--bm-excessive)', stroke: 'var(--state-alert)', badge: 'crimson' }
];

export const MUSCLE_KEYS = [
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

export function renderBodyMapSVG(recovery = {}, selectedMuscle = 'chest', compact = false, opts = {}) {
  const isSelect = opts.mode === 'select';
  const selSet = new Set(Array.isArray(opts.selectedMuscles) ? opts.selectedMuscles : []);
  const warnSet = new Set(Array.isArray(opts.warningMuscles) ? opts.warningMuscles : []);

  const part = (m, shape) => {
    const e = recovery[m];
    const active = isSelect ? selSet.has(m) : (selectedMuscle === m);
    const warned = isSelect && warnSet.has(m);
    const fill = isSelect
      ? (warned ? 'var(--state-alert-bg)' : (active ? 'var(--accent-primary)' : 'var(--bm-idle)'))
      : (e?.fill || 'var(--bm-idle)');
    const stroke = isSelect
      ? (warned ? 'var(--state-alert)' : (active ? 'var(--accent-primary)' : 'var(--bm-stroke)'))
      : (active ? 'var(--accent-primary)' : (e?.stroke || 'var(--bm-stroke)'));
    const sw = active || warned ? 1.9 : 0.9;
    const aria = isSelect
      ? `${MUSCLE_LABELS[m] || m}: ${active ? 'seleccionado' : 'no seleccionado'}`
      : `${e?.label || m}: ${e?.levelLabel || 'Óptimo'}`;
    return `<g class="bm-muscle" data-muscle="${m}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${aria}" style="cursor:pointer">
      ${shape.replaceAll('__F__', fill).replaceAll('__S__', stroke).replaceAll('__W__', String(sw))}
    </g>`;
  };

  const w = compact ? 260 : 310;
  const h = compact ? 216 : 258;

  return `
    <svg class="bodymap-svg" viewBox="0 0 320 265" style="width:100%;max-width:${w}px;height:${h}px;display:block;margin:0 auto" role="img" aria-label="Mapa muscular anterior y posterior">
      <text x="80" y="14" text-anchor="middle" fill="var(--text-secondary)" font-size="8.5" letter-spacing="2" font-family="var(--font-sans)">ANTERIOR</text>
      <text x="240" y="14" text-anchor="middle" fill="var(--text-secondary)" font-size="8.5" letter-spacing="2" font-family="var(--font-sans)">POSTERIOR</text>

      <!-- ANTERIOR (geometría exacta commit 650259f) -->
      <circle cx="80" cy="36" r="11" fill="var(--bm-body)" stroke="var(--bm-stroke)" stroke-width="0.9"/>
      <path d="M74 47 L86 47 L88 56 L72 56 Z" fill="var(--bm-body)" stroke="var(--bm-stroke)" stroke-width="0.7"/>
      ${part('chest', '<path d="M59 58 L79 58 L79 81 L58 84 L54 70 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M101 58 L81 58 L81 81 L102 84 L106 70 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('shoulders', '<path d="M57 57 L45 63 L41 79 L52 81 L56 68 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M103 57 L115 63 L119 79 L108 81 L104 68 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('biceps', '<path d="M41 81 L51 82 L47 110 L36 108 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M119 81 L109 82 L113 110 L124 108 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M36 112 L46 113 L41 138 L33 136 Z" fill="__F__" stroke="__S__" stroke-width="__W__" opacity="0.65"/><path d="M124 112 L114 113 L119 138 L127 136 Z" fill="__F__" stroke="__S__" stroke-width="__W__" opacity="0.65"/>')}
      ${part('abdominals', '<path d="M62 86 L98 86 L94 128 L66 128 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><line x1="80" y1="86" x2="80" y2="128" stroke="var(--bg-card)" stroke-width="1"/><line x1="64" y1="100" x2="96" y2="100" stroke="var(--bg-card)" stroke-width="0.9"/><line x1="65" y1="114" x2="95" y2="114" stroke="var(--bg-card)" stroke-width="0.9"/>')}
      <path d="M64 130 L96 130 L88 144 L72 144 Z" fill="var(--bm-body)" stroke="var(--bm-stroke)" stroke-width="0.7"/>
      ${part('quadriceps', '<path d="M58 134 L77 146 L74 196 L59 194 L55 162 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M102 134 L83 146 L86 196 L101 194 L105 162 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('calves', '<path d="M60 201 L73 201 L71 242 L61 242 Z" fill="__F__" stroke="__S__" stroke-width="__W__" opacity="0.7"/><path d="M100 201 L87 201 L89 242 L99 242 Z" fill="__F__" stroke="__S__" stroke-width="__W__" opacity="0.7"/>')}

      <!-- POSTERIOR (geometría exacta commit 650259f) -->
      <circle cx="240" cy="36" r="11" fill="var(--bm-body)" stroke="var(--bm-stroke)" stroke-width="0.9"/>
      <path d="M234 47 L246 47 L248 56 L232 56 Z" fill="var(--bm-body)" stroke="var(--bm-stroke)" stroke-width="0.7"/>
      ${part('middle back', '<path d="M225 56 L255 56 L252 84 L228 84 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('lats', '<path d="M214 68 L227 68 L227 104 L217 98 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M266 68 L253 68 L253 104 L263 98 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('shoulders', '<path d="M216 57 L205 63 L201 79 L212 80 L215 68 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M264 57 L275 63 L279 79 L268 80 L265 68 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('triceps', '<path d="M201 81 L211 82 L207 110 L196 108 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M279 81 L269 82 L273 110 L284 108 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('lower back', '<path d="M226 86 L254 86 L251 124 L229 124 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><line x1="240" y1="86" x2="240" y2="124" stroke="var(--bg-card)" stroke-width="1"/>')}
      ${part('glutes', '<path d="M217 126 L239 126 L238 152 L215 148 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M263 126 L241 126 L242 152 L265 148 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('hamstrings', '<path d="M217 154 L237 154 L235 196 L219 194 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M263 154 L243 154 L245 196 L261 194 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}
      ${part('calves', '<path d="M219 201 L234 201 L232 242 L221 242 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/><path d="M261 201 L246 201 L248 242 L259 242 Z" fill="__F__" stroke="__S__" stroke-width="__W__"/>')}

      <line x1="160" y1="22" x2="160" y2="250" stroke="var(--border-hairline)" stroke-dasharray="2 4" stroke-width="0.9"/>
    </svg>
  `;
}
