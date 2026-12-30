// Wizard "Nueva rutina" v4 — Experiencia guiada iOS + Notion
// Flujo: Objetivo → Días → Tiempo → Nivel → Equipo → Molestias → Gemini + EvidenceProvider → Body Map día por día → Rutina con GIFs y biomecánica
import { CURATED_EXERCISES, MUSCLE_LABELS, EQUIPMENT_LABELS, exerciseSupportsUnilateral } from '../data/exercises-es.js';
import { DAY_NAMES, DAY_FULL } from './db.js';
import { renderBodyMapSVG, MUSCLE_KEYS } from './body-map.js';
import { EvidenceProvider } from './evidence/provider.js';
import { estimateSessionMinutes } from './routine-engine.js';
import { MASCOT_SVGS, getCooperCue, getHarryNote, detectBobRisk } from './mascots.js';
import { icon } from './ui/icons.js';

const GOALS = [
  ['gain', 'Ganar músculo', 'Hipertrofia progresiva'],
  ['lose', 'Perder grasa', 'Preservar masa magra'],
  ['recomp', 'Recomposición', 'Fuerza y composición'],
  ['endurance', 'Resistencia', 'Capacidad y salud']
];
const LEVELS = [
  ['beginner', 'Principiante', '0–6 meses'],
  ['intermediate', 'Intermedio', '6–24 meses'],
  ['advanced', 'Avanzado', '+2 años']
];
const EQUIPS = [
  ['machine', 'Máquinas / Polea'],
  ['dumbbell', 'Mancuernas'],
  ['barbell', 'Barra'],
  ['calisthenics', 'Calistenia'],
  ['cardio', 'Cardio']
];
const INJURIES = [
  ['shoulder', 'Hombro'],
  ['knee', 'Rodilla'],
  ['lower_back', 'Lumbar']
];
const FOCUS_OPTS = [
  ['balanced', 'Balanceado'],
  ['machine', 'Máquina'],
  ['calisthenics', 'Calistenia'],
  ['dumbbell', 'Mancuerna'],
  ['barbell', 'Barra'],
  ['cardio', 'Cardio']
];

const DEFAULT_DAYS_BY_COUNT = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5]
};

export function deterministicSplitFallback(daysCount) {
  if (daysCount === 2) {
    return {
      splitLabel: 'Full Body 2 días',
      rationale: 'Dos sesiones de cuerpo completo cumplen la frecuencia óptima mínima (OMS / Schoenfeld 2019).',
      days: [
        { focus: 'Cuerpo completo A', muscles: ['chest', 'lats', 'quadriceps', 'shoulders', 'abdominals'] },
        { focus: 'Cuerpo completo B', muscles: ['middle back', 'hamstrings', 'glutes', 'biceps', 'triceps'] }
      ]
    };
  }
  if (daysCount === 3) {
    return {
      splitLabel: 'Full Body / Empuje-Tirón-Pierna',
      rationale: 'Tres sesiones bien espaciadas favorecen recuperación ≥48 h y estímulo frecuente.',
      days: [
        { focus: 'Empuje', muscles: ['chest', 'shoulders', 'triceps'] },
        { focus: 'Tirón', muscles: ['lats', 'middle back', 'biceps', 'abdominals'] },
        { focus: 'Pierna', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] }
      ]
    };
  }
  if (daysCount === 4) {
    return {
      splitLabel: 'Torso / Pierna (4 días)',
      rationale: 'Frecuencia 2× por músculo/semana distribuyendo mejor la fatiga total.',
      days: [
        { focus: 'Torso A', muscles: ['chest', 'lats', 'shoulders', 'triceps'] },
        { focus: 'Pierna A', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] },
        { focus: 'Torso B', muscles: ['middle back', 'chest', 'biceps', 'shoulders'] },
        { focus: 'Pierna B', muscles: ['hamstrings', 'quadriceps', 'glutes', 'abdominals'] }
      ]
    };
  }
  if (daysCount === 5) {
    return {
      splitLabel: 'Torso-Pierna + PPL (5 días)',
      rationale: 'Permite volumen alto con descansos adecuados por grupo muscular.',
      days: [
        { focus: 'Empuje', muscles: ['chest', 'shoulders', 'triceps'] },
        { focus: 'Tirón', muscles: ['lats', 'middle back', 'biceps'] },
        { focus: 'Pierna A', muscles: ['quadriceps', 'hamstrings', 'calves'] },
        { focus: 'Torso', muscles: ['chest', 'lats', 'shoulders', 'abdominals'] },
        { focus: 'Pierna B', muscles: ['glutes', 'hamstrings', 'quadriceps', 'lower back'] }
      ]
    };
  }
  return {
    splitLabel: 'PPL × 2 (6 días)',
    rationale: 'Dos ciclos semanales de Empuje, Tirón y Pierna maximizan frecuencia con sesiones enfocadas.',
    days: [
      { focus: 'Empuje A', muscles: ['chest', 'shoulders', 'triceps'] },
      { focus: 'Tirón A', muscles: ['lats', 'middle back', 'biceps'] },
      { focus: 'Pierna A', muscles: ['quadriceps', 'hamstrings', 'calves'] },
      { focus: 'Empuje B', muscles: ['shoulders', 'chest', 'triceps'] },
      { focus: 'Tirón B', muscles: ['middle back', 'lats', 'biceps', 'abdominals'] },
      { focus: 'Pierna B', muscles: ['glutes', 'hamstrings', 'quadriceps', 'calves'] }
    ]
  };
}

function focusLabelFromMuscles(muscles) {
  if (!muscles.length) return 'Personalizada';
  const labels = muscles.slice(0, 2).map((m) => MUSCLE_LABELS[m] || m);
  return labels.join(' + ');
}

export function buildRoutineFromDaySelections(answers, daySelections, activeDayIndices, splitMeta = {}) {
  const equipSet = new Set(answers.equipment?.length ? answers.equipment : ['machine', 'dumbbell', 'calisthenics']);
  const injSet = new Set(answers.injuries || []);
  const focusEq = answers.focusEquipment || 'balanced';
  const maxEx = Math.max(3, Math.min(7, Math.round((Number(answers.minutes) || 40) / 8)));
  const repsComp = answers.goal === 'endurance' ? '12-15' : (answers.level === 'beginner' ? '10-12' : '8-12');
  const repsIso = answers.goal === 'endurance' ? '15-20' : '12-15';
  const baseSets = answers.level === 'beginner' ? 2 : 3;

  const days = Array.from({ length: 7 }, (_, i) => ({
    dayIndex: i,
    dayName: DAY_FULL[i],
    active: false,
    focus: 'Descanso',
    plannedMinutes: 0,
    estimatedMinutes: 0,
    exercises: []
  }));

  activeDayIndices.forEach((dayIdx, sIdx) => {
    const sel = daySelections[sIdx] || { focus: 'Sesión', muscles: ['chest', 'lats', 'quadriceps'] };
    const muscles = sel.muscles.length ? sel.muscles : ['chest', 'lats', 'quadriceps'];
    const usedIds = new Set();
    const exercises = [];

    const scoreEx = (ex) => {
      if (!equipSet.has(ex.e)) return -999;
      let sc = ex.compound ? 12 : 6;
      if (focusEq !== 'balanced' && ex.e === focusEq) sc += 20;
      if ((ex.avoid || []).some((a) => injSet.has(a))) sc -= 40;
      if (answers.level === 'beginner' && ['Barbell_Deadlift', 'Handstand_Push-Ups'].includes(ex.id)) sc -= 25;
      return sc;
    };

    // Asegurar al menos 1 ejercicio real por cada músculo elegido (priorizando equipo y evitando lesiones)
    let pass = 0;
    while (exercises.length < maxEx && pass < 3) {
      let added = false;
      for (const m of muscles) {
        if (exercises.length >= maxEx) break;
        const pool = CURATED_EXERCISES
          .filter((ex) => !ex.cardio && ex.m === m && !usedIds.has(ex.id) && equipSet.has(ex.e))
          .sort((a, b) => scoreEx(b) - scoreEx(a));
        const pick = pool[0];
        if (!pick) continue;
        usedIds.add(pick.id);
        exercises.push({
          id: pick.id,
          n: pick.n,
          e: pick.e,
          m: pick.m,
          pat: pick.pat,
          compound: Boolean(pick.compound),
          cardio: false,
          avoid: pick.avoid || [],
          targetSets: pick.compound ? baseSets : Math.max(2, baseSets - (answers.minutes <= 30 ? 1 : 0)),
          targetReps: pick.compound ? repsComp : repsIso,
          rest: pick.rest || (pick.compound ? 90 : 60),
          laterality: 'bilateral'
        });
        added = true;
      }
      if (!added) break;
      pass++;
    }

    // Fallback si el equipo elegido no cubrió los músculos específicos
    if (!exercises.length) {
      const anyPool = CURATED_EXERCISES.filter((ex) => !ex.cardio && equipSet.has(ex.e)).slice(0, Math.min(4, maxEx));
      for (const pick of anyPool) {
        exercises.push({
          id: pick.id, n: pick.n, e: pick.e, m: pick.m, pat: pick.pat,
          compound: Boolean(pick.compound), cardio: false, avoid: pick.avoid || [],
          targetSets: baseSets, targetReps: repsComp, rest: pick.rest || 75, laterality: 'bilateral'
        });
      }
    }

    // Añadir 1 bloque cardio si el objetivo es pérdida de grasa / resistencia y hay equipo
    if ((answers.goal === 'lose' || answers.goal === 'endurance') && equipSet.has('cardio') && exercises.length < maxEx + 1) {
      const cardioEx = CURATED_EXERCISES.find((ex) => ex.cardio && ex.e === 'cardio');
      if (cardioEx) {
        exercises.push({
          id: cardioEx.id, n: cardioEx.n, e: cardioEx.e, m: 'cardio', pat: 'cardio',
          compound: true, cardio: true, targetSets: 1, targetReps: answers.goal === 'endurance' ? '15' : '10', rest: 0
        });
      }
    }

    days[dayIdx] = {
      dayIndex: dayIdx,
      dayName: DAY_FULL[dayIdx],
      active: true,
      focus: sel.focus || focusLabelFromMuscles(muscles),
      plannedMinutes: Number(answers.minutes) || 40,
      estimatedMinutes: estimateSessionMinutes(exercises),
      muscles,
      exercises
    };
  });

  const totalWeeklySets = days.reduce((acc, d) => acc + d.exercises.reduce((a, e) => a + (e.cardio ? 0 : (Number(e.targetSets) || 3)), 0), 0);
  return {
    createdAt: new Date().toISOString(),
    blockLabel: 'A',
    seedOffset: 0,
    days,
    scienceMeta: {
      goalLabel: GOALS.find((g) => g[0] === answers.goal)?.[1] || 'Recomposición',
      splitLabel: splitMeta.splitLabel || `${activeDayIndices.length} días`,
      splitReason: splitMeta.rationale || 'Distribución basada en frecuencia y recuperación muscular.',
      repRange: repsComp,
      totalWeeklySets,
      equipmentUsed: [...equipSet],
      sources: [
        'Schoenfeld BJ et al. (2017, J Sports Sci, PMID: 27433992): volumen semanal y respuesta hipertrófica.',
        'Schoenfeld BJ et al. (2019, J Sports Sci, PMID: 30558493): frecuencia semanal a volumen equiparado.',
        'ACSM Position Stand (2009, Med Sci Sports Exerc, PMID: 19204579): progresión en adultos sanos.'
      ]
    }
  };
}

export function openRoutineWizard({ openModal, closeModal, profile, getToken, esc, toast, onComplete }) {
  const answers = {
    goal: profile?.goal || 'recomp',
    daysCount: Math.max(2, Math.min(6, (profile?.schedule || []).filter((d) => d.active).length || 3)),
    minutes: Number(profile?.customQuiz?.minutes) || 40,
    level: profile?.level || 'intermediate',
    equipment: Array.isArray(profile?.equipment) && profile.equipment.length ? [...profile.equipment] : ['machine', 'dumbbell', 'calisthenics'],
    injuries: Array.isArray(profile?.injuries) ? [...profile.injuries] : [],
    focusEquipment: 'balanced'
  };

  let step = 'goal'; // goal | days | time | level | equip | injuries | suggesting | day_picker | review
  let splitMeta = null;
  let daySelections = [];
  let activePickIdx = 0;
  let generatedRoutine = null;

  const STEP_ORDER = ['goal', 'days', 'time', 'level', 'equip', 'injuries', 'day_picker'];
  const progressBar = () => {
    const idx = Math.max(0, STEP_ORDER.indexOf(step === 'suggesting' ? 'day_picker' : (step === 'review' ? 'day_picker' : step)));
    return `<div class="rw-steps">${STEP_ORDER.map((_, i) => `<i class="rw-step-dot ${i < idx ? 'done' : (i === idx ? 'active' : '')}"></i>`).join('')}</div>`;
  };

  const fetchSuggestion = async () => {
    step = 'suggesting';
    draw();
    let hints = ['Schoenfeld 2017 PMID 27433992 (≥10 series/músculo/sem)'];
    try {
      const ev = await EvidenceProvider.search({ query: `resistance training ${answers.goal} frequency`, include_live_pubmed: true, include_europe_pmc: false });
      if (ev.found) hints = ev.results.slice(0, 2).map((r) => `${r.title} (${r.code || r.source})`);
    } catch {}

    let sug = null;
    try {
      const jwt = await getToken?.();
      if (jwt && navigator.onLine) {
        const res = await fetch('/api/suggest-split', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${jwt}` },
          body: JSON.stringify({ ...answers, evidenceHints: hints })
        });
        if (res.ok) sug = await res.json();
      }
    } catch {}

    if (!sug?.days?.length) sug = deterministicSplitFallback(answers.daysCount);
    splitMeta = sug;
    daySelections = sug.days.slice(0, answers.daysCount).map((d, i) => ({
      focus: d.focus || `Día ${i + 1}`,
      muscles: Array.isArray(d.muscles) && d.muscles.length ? [...d.muscles] : ['chest', 'lats', 'quadriceps']
    }));
    activePickIdx = 0;
    step = 'day_picker';
    draw();
  };

  const draw = () => {
    const header = (title) => `
      <div class="row-between" style="margin-bottom:8px">
        <strong style="font-size:16px">${esc(title)}</strong>
        <button type="button" class="btn btn-sm btn-ghost" id="rwCloseBtn" aria-label="Cerrar">${icon('x', 16)}</button>
      </div>
      ${progressBar()}
    `;

    let body = '';
    if (step === 'goal') {
      body = `
        ${header('¿Cuál es tu objetivo?')}
        <div class="stack" style="gap:8px">
          ${GOALS.map(([id, lbl, sub]) => `
            <button type="button" class="char-card ${answers.goal === id ? 'active' : ''}" data-rw-goal="${id}" style="justify-content:space-between">
              <div style="text-align:left"><strong>${lbl}</strong><div class="small muted">${sub}</div></div>
              ${answers.goal === id ? icon('check', 16) : ''}
            </button>
          `).join('')}
        </div>
        <div class="row" style="justify-content:flex-end;margin-top:12px">
          <button type="button" class="btn btn-primary" id="rwNext">Siguiente</button>
        </div>
      `;
    } else if (step === 'days') {
      body = `
        ${header('¿Cuántos días por semana?')}
        <div class="ob-chips" style="margin:12px 0">
          ${[2, 3, 4, 5, 6].map((n) => `<button type="button" class="chip ${answers.daysCount === n ? 'active' : ''}" data-rw-days="${n}" style="min-width:52px;min-height:46px;font-size:15px">${n}</button>`).join('')}
        </div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwNext">Siguiente</button>
        </div>
      `;
    } else if (step === 'time') {
      body = `
        ${header('¿Cuánto tiempo por sesión?')}
        <div class="ob-chips" style="margin:12px 0">
          ${[25, 35, 45, 60, 75].map((m) => `<button type="button" class="chip tabular ${answers.minutes === m ? 'active' : ''}" data-rw-min="${m}" style="min-width:60px;min-height:46px">${m} min</button>`).join('')}
        </div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwNext">Siguiente</button>
        </div>
      `;
    } else if (step === 'level') {
      body = `
        ${header('Tu experiencia')}
        <div class="stack" style="gap:8px">
          ${LEVELS.map(([id, lbl, sub]) => `
            <button type="button" class="char-card ${answers.level === id ? 'active' : ''}" data-rw-level="${id}" style="justify-content:space-between">
              <div style="text-align:left"><strong>${lbl}</strong><div class="small muted">${sub}</div></div>
              ${answers.level === id ? icon('check', 16) : ''}
            </button>
          `).join('')}
        </div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwNext">Siguiente</button>
        </div>
      `;
    } else if (step === 'equip') {
      body = `
        ${header('Equipo disponible')}
        <div class="ob-chips" style="margin:12px 0">
          ${EQUIPS.map(([id, lbl]) => `<button type="button" class="chip ${answers.equipment.includes(id) ? 'active' : ''}" data-rw-eq="${id}" style="min-height:44px">${lbl}</button>`).join('')}
        </div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwNext">Siguiente</button>
        </div>
      `;
    } else if (step === 'injuries') {
      body = `
        ${header('Molestias o lesiones (opcional)')}
        <div class="ob-chips" style="margin:12px 0">
          ${INJURIES.map(([id, lbl]) => `<button type="button" class="chip ${answers.injuries.includes(id) ? 'active' : ''}" data-rw-inj="${id}" style="min-height:44px">${lbl}</button>`).join('')}
        </div>
        <div class="row-between" style="margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwSuggestBtn">Ver mapa sugerido</button>
        </div>
      `;
    } else if (step === 'suggesting') {
      body = `
        ${header('Preparando tu propuesta')}
        <div class="rw-loading">
          <div class="rw-spinner" aria-hidden="true"></div>
          <div class="small muted">Consultando evidencia y ajustando tus ${answers.daysCount} días…</div>
        </div>
      `;
    } else if (step === 'day_picker') {
      const curDay = daySelections[activePickIdx] || { focus: 'Día 1', muscles: [] };
      const prevDayMuscles = activePickIdx > 0 ? new Set(daySelections[activePickIdx - 1]?.muscles || []) : new Set();
      const overlap = curDay.muscles.filter((m) => prevDayMuscles.has(m));
      const injWarn = curDay.muscles.filter((m) => (m === 'lower back' && answers.injuries.includes('lower_back')) || (m === 'shoulders' && answers.injuries.includes('shoulder')) || ((m === 'quadriceps' || m === 'hamstrings') && answers.injuries.includes('knee')));

      body = `
        ${header(`Elige músculos · ${splitMeta?.splitLabel || ''}`)}
        <div class="small muted" style="margin-bottom:8px">${esc(splitMeta?.rationale || '')}</div>
        <div class="rw-day-tabs" role="tablist">
          ${daySelections.map((d, i) => `<button type="button" class="rw-day-tab ${activePickIdx === i ? 'active' : ''}" data-rw-day-tab="${i}">Día ${i + 1} (${d.muscles.length})</button>`).join('')}
        </div>
        <div style="margin:8px 0">
          ${renderBodyMapSVG({}, '', true, { mode: 'select', selectedMuscles: curDay.muscles, warningMuscles: [...overlap, ...injWarn] })}
        </div>
        <div class="rw-muscle-chips" style="margin-bottom:8px">
          ${MUSCLE_KEYS.filter((m) => curDay.muscles.includes(m)).map((m) => `<span class="badge">${esc(MUSCLE_LABELS[m] || m)}</span>`).join('') || '<span class="small muted">Toca cualquier grupo en el cuerpo</span>'}
        </div>
        ${overlap.length ? `<div class="small" style="color:var(--state-warn);margin-bottom:6px">Bob: ${overlap.map((m) => MUSCLE_LABELS[m] || m).join(', ')} también está en el día anterior.</div>` : ''}
        ${injWarn.length ? `<div class="small" style="color:var(--state-alert);margin-bottom:6px">Bob: se cuidarán cargas en ${injWarn.map((m) => MUSCLE_LABELS[m] || m).join(', ')} por tu molestia.</div>` : ''}
        <div class="row-between" style="margin-top:10px">
          <button type="button" class="btn btn-ghost" id="rwBack">Atrás</button>
          <button type="button" class="btn btn-primary" id="rwGenerateBtn">Generar rutina</button>
        </div>
      `;
    } else if (step === 'review') {
      body = `
        ${header('Tu rutina está lista')}
        <div class="stack" style="gap:8px;max-height:52dvh;overflow-y:auto;padding-right:2px">
          ${generatedRoutine.days.filter((d) => d.active).map((d) => `
            <div class="card card-tight" style="background:var(--bg-grouped)">
              <div class="row-between">
                <strong>${esc(d.dayName)} · ${esc(d.focus)}</strong>
                <span class="small muted tabular">${d.estimatedMinutes} min</span>
              </div>
              <div class="small muted" style="margin-top:4px">${d.exercises.map((e) => esc(e.n)).join(' · ')}</div>
            </div>
          `).join('')}
        </div>
        <div class="row" style="gap:8px;margin-top:12px">
          <button type="button" class="btn btn-ghost" id="rwEditDaysBtn">Ajustar días</button>
          <button type="button" class="btn btn-primary" style="flex:1;min-height:46px" id="rwSaveRoutineBtn">Guardar y empezar</button>
        </div>
      `;
    }

    openModal(body);
    document.getElementById('rwCloseBtn')?.addEventListener('click', closeModal);
    document.querySelectorAll('[data-rw-goal]').forEach((b) => b.addEventListener('click', () => { answers.goal = b.dataset.rwGoal; draw(); }));
    document.querySelectorAll('[data-rw-days]').forEach((b) => b.addEventListener('click', () => { answers.daysCount = Number(b.dataset.rwDays); draw(); }));
    document.querySelectorAll('[data-rw-min]').forEach((b) => b.addEventListener('click', () => { answers.minutes = Number(b.dataset.rwMin); draw(); }));
    document.querySelectorAll('[data-rw-level]').forEach((b) => b.addEventListener('click', () => { answers.level = b.dataset.rwLevel; draw(); }));
    document.querySelectorAll('[data-rw-eq]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.rwEq;
      if (answers.equipment.includes(id)) {
        if (answers.equipment.length > 1) answers.equipment = answers.equipment.filter((x) => x !== id);
      } else answers.equipment.push(id);
      draw();
    }));
    document.querySelectorAll('[data-rw-inj]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.rwInj;
      answers.injuries = answers.injuries.includes(id) ? answers.injuries.filter((x) => x !== id) : [...answers.injuries, id];
      draw();
    }));
    document.querySelectorAll('[data-rw-day-tab]').forEach((b) => b.addEventListener('click', () => {
      activePickIdx = Number(b.dataset.rwDayTab);
      draw();
    }));
    document.querySelectorAll('.bodymap-svg [data-muscle]').forEach((g) => {
      const toggle = () => {
        const m = g.dataset.muscle;
        const cur = daySelections[activePickIdx].muscles;
        if (cur.includes(m)) daySelections[activePickIdx].muscles = cur.filter((x) => x !== m);
        else daySelections[activePickIdx].muscles = [...cur, m];
        draw();
      };
      g.addEventListener('click', toggle);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    });

    const seq = ['goal', 'days', 'time', 'level', 'equip', 'injuries'];
    document.getElementById('rwNext')?.addEventListener('click', () => {
      const i = seq.indexOf(step);
      if (i >= 0 && i < seq.length - 1) { step = seq[i + 1]; draw(); }
    });
    document.getElementById('rwBack')?.addEventListener('click', () => {
      if (step === 'day_picker') { step = 'injuries'; draw(); return; }
      const i = seq.indexOf(step);
      if (i > 0) { step = seq[i - 1]; draw(); }
    });
    document.getElementById('rwSuggestBtn')?.addEventListener('click', fetchSuggestion);
    document.getElementById('rwGenerateBtn')?.addEventListener('click', () => {
      const indices = DEFAULT_DAYS_BY_COUNT[answers.daysCount] || [0, 2, 4];
      generatedRoutine = buildRoutineFromDaySelections(answers, daySelections, indices, splitMeta || {});
      step = 'review';
      draw();
    });
    document.getElementById('rwEditDaysBtn')?.addEventListener('click', () => { step = 'day_picker'; draw(); });
    document.getElementById('rwSaveRoutineBtn')?.addEventListener('click', async () => {
      closeModal();
      await onComplete?.(generatedRoutine, answers, daySelections);
      toast?.('Nueva rutina guardada.');
    });
  };

  draw();
}

export function openQuickAdjustSheet({ openModal, closeModal, profile, currentFocus = 'balanced', onApply }) {
  let chosen = currentFocus;
  const draw = () => {
    openModal(`
      <div class="row-between" style="margin-bottom:10px">
        <strong style="font-size:16px">Ajustar enfoque rápido</strong>
        <button type="button" class="btn btn-sm btn-ghost" id="qaCloseBtn">${icon('x', 16)}</button>
      </div>
      <div class="ob-chips" style="margin-bottom:14px">
        ${FOCUS_OPTS.map(([val, lbl]) => `<button type="button" class="chip ${chosen === val ? 'active' : ''}" data-qa-focus="${val}" style="min-height:42px">${lbl}</button>`).join('')}
      </div>
      <button type="button" class="btn btn-primary" style="width:100%;min-height:46px" id="qaApplyBtn">Aplicar sin perder historial</button>
    `);
    document.getElementById('qaCloseBtn')?.addEventListener('click', closeModal);
    document.querySelectorAll('[data-qa-focus]').forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.qaFocus; draw(); }));
    document.getElementById('qaApplyBtn')?.addEventListener('click', async () => {
      closeModal();
      await onApply?.(chosen);
    });
  };
  draw();
}
