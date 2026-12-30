// Vistas minimalistas v2: Hoy limpio, Rutina (Presets + Texto + Voz guiada), Fatiga autoreportada y Nutrición drag-to-plate con ml/g.
import { FOODS_DB } from '../data/foods.js';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, exerciseImageUrl, exerciseGifUrl, exerciseSupportsUnilateral, cacheRoutineMediaOffline } from '../data/exercises-es.js';
import { DAY_NAMES, DAY_FULL, todayISO, todayDayIndex } from './db.js';
import { generateRoutine, generateCustomRoutine, generateSpecialSession, buildEffectiveWeek, estimateSessionMinutes, getAlternatives, computeStreak } from './routine-engine.js';
import { computeTargets, evaluateDayAdvice, searchUSDAFoods, getUSDAFoodDetail, searchOpenFoodFacts } from './nutrition-engine.js';
import { renderThreeThirdsPlateSVG } from './charts.js';
import { FATIGUE_LEVELS } from './body-map.js';
import { ROUTINE_PRESETS, VOICE_QUESTIONS, parseNaturalRoutine, parseSpecialSession } from './voice-wizard.js';
import { MASCOT_SVGS, getCooperCue, getHarryNote, detectBobRisk, renderMascotPill } from './mascots.js';
import { observeAutoGifs } from './media-observer.js';
import { FOOD_UNITS, unitToGrams, parseQuickFoodInput, classifyPlateThird, computeThreeThirdsProgress } from './food-parser.js';
import { renderInfoButton } from './ui/source-popover.js';
import { icon } from './ui/icons.js';
import { isDesktopMode } from './platform.js';
import { openRoutineWizard, openQuickAdjustSheet, buildRoutineFromDaySelections, deterministicSplitFallback } from './routine-wizard.js';

const COOK_TYPES = [
  { id: 'raw',     label: 'Hervido / Vapor' },
  { id: 'grilled', label: 'Plancha / Horno' },
  { id: 'sauteed', label: 'Salteado' },
  { id: 'stew',    label: 'Guisado' },
  { id: 'fried',   label: 'Frito' }
];

const SAUCE_TYPES = [
  { id: 'none',   label: 'Sin salsa',        kcalPerG: 0,   fatPerG: 0 },
  { id: 'light',  label: 'Tomate / soya',    kcalPerG: 1.4, fatPerG: 0.05 },
  { id: 'mayo',   label: 'Mayonesa / crema', kcalPerG: 6.5, fatPerG: 0.70 },
  { id: 'butter', label: 'Mantequilla',      kcalPerG: 7.2, fatPerG: 0.81 }
];

const ING_COLORS = ['#4B6584', '#A59E92', '#8B6B43', '#4D6B59', '#9A4A43', '#787774'];

export function renderFatiguePanel(recovery, selectedMuscle, unit, esc) {
  const info = recovery[selectedMuscle] || Object.values(recovery)[0];
  if (!info) return '';
  return `
    <div class="stack" style="gap:12px">
      <div class="row-between">
        <strong style="font-family:var(--font-display);font-size:26px;letter-spacing:0.03em;text-transform:uppercase">${esc(info.label)}</strong>
        <span class="badge ${info.badge}">${esc(info.levelLabel.toUpperCase())}</span>
      </div>
      <div>
        <div class="small muted" style="margin-bottom:7px">¿Qué tanta fatiga sientes en este músculo?</div>
        <div class="fatigue-pills">
          ${FATIGUE_LEVELS.map((lvl) => `
            <button class="f-pill ${info.level === lvl.id ? 'active-' + lvl.id : ''}" data-set-fatigue="${esc(info.muscle)}:${lvl.id}">${lvl.label}</button>
          `).join('')}
        </div>
      </div>
      <div class="grid-2" style="gap:8px">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">Series (7 d)</span>
          <strong class="mono" style="font-size:18px">${info.sets7d}</strong>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">Mejor 1RM</span>
          <strong class="mono" style="font-size:18px">${info.best1RM ? `${info.best1RM} ${unit}` : '—'}</strong>
        </div>
      </div>
      <div class="small dim">${info.reportedAt ? `Último reporte: ${new Date(info.reportedAt).toLocaleDateString('es-VE')}` : 'Toca cualquier músculo en el mapa y marca cómo lo sientes.'}</div>
    </div>
  `;
}

export function renderSimpleHome(ctx) {
  const { mainEl, state, esc, saveState, setView, toast, renderWeekRingsHTML, computePeriodStats, isoDaysAgo, getDayNutritionTotals, onOpenWorkout } = ctx;
  const t = todayISO();
  const idx = todayDayIndex();
  const unit = state.profile.unit || 'kg';
  const totals = getDayNutritionTotals(t);
  const targets = computeTargets(state.profile);
  const streak = computeStreak(state.workouts);
  const waterCups = state.water[t] || 0;
  const desktop = isDesktopMode();
  const kcalPct = targets.ready ? Math.min(100, Math.round((totals.kcal / targets.kcal) * 100)) : 0;
  const protPct = targets.ready ? Math.min(100, Math.round((totals.p / targets.proteinG) * 100)) : 0;
  const cur30 = computePeriodStats(isoDaysAgo(29), t);
  const doneToday = state.workouts.some((w) => w.date === t);
  const dayAdvice = evaluateDayAdvice(totals, targets, state.profile.goal);
  const effWeek = buildEffectiveWeek(state.routine, state.specialOverride, t);
  const todayPlan = effWeek.days[idx];

  const recoveryBanner = !desktop && ctx.pendingDraft ? `
    <div class="recovery-banner" role="alert">
      <div>
        <strong>Sesión en curso recuperada</strong>
        <div class="small muted">${esc(ctx.pendingDraft.label)} · ${ctx.pendingDraft.exercises?.reduce((a, e) => a + (e.sets || []).filter((s) => s.done).length, 0) || 0} series guardadas</div>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn btn-sm btn-primary" id="resumeDraftBtn">Continuar</button>
        <button class="btn btn-sm btn-ghost" id="discardDraftBtn">Descartar</button>
      </div>
    </div>
  ` : '';

  mainEl.innerHTML = `
    ${recoveryBanner}
    <div class="view-header">
      <div>
        <div class="eyebrow">${esc(DAY_FULL[idx])} · Racha ${streak}</div>
        <h1 class="view-title">Hola, ${esc(state.profile.name)}</h1>
      </div>
      <div class="row">
        ${!desktop ? `<button class="btn btn-primary" id="homeGoWorkout">${icon('dumbbell', 16)} ${doneToday ? 'Otra sesión' : 'Entrenar'}</button>` : ''}
        <button class="btn ${desktop ? 'btn-primary' : 'btn-ghost'}" id="homeGoMeal">${icon('plate', 16)} El Plato</button>
      </div>
    </div>

    <section class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:6px">
        <span>Hoy</span>
        ${todayPlan?.active ? `<span class="small muted">${esc(todayPlan.focus)} · ${todayPlan.exercises?.length || 0} ej.</span>` : '<span class="small dim">Descanso</span>'}
      </div>
      <div class="week-rings">${renderWeekRingsHTML()}</div>
    </section>

    <div class="grid-3" style="margin-bottom:16px">
      <div class="card card-tight">
        <div class="row-between">
          <span class="kpi-label" style="margin:0">Calorías hoy</span>
          ${targets.ready ? renderInfoButton(targets.provenance.kcal, 'Ver cálculo calórico') : ''}
        </div>
        ${targets.ready
          ? `<div class="kpi-val tabular">${Math.round(totals.kcal)}<span class="kpi-unit">/ ${targets.kcal}</span></div><div class="bar amber" style="margin-top:9px"><i style="width:${kcalPct}%"></i></div>`
          : `<div class="kpi-val tabular">${Math.round(totals.kcal)}<span class="kpi-unit">kcal</span></div><div class="small dim" style="margin-top:6px">Completa tu perfil para calcular</div>`}
      </div>
      <div class="card card-tight">
        <div class="row-between">
          <span class="kpi-label" style="margin:0">Proteína hoy</span>
          ${targets.ready ? renderInfoButton(targets.provenance.protein, 'Ver rango proteico') : ''}
        </div>
        ${targets.ready
          ? `<div class="kpi-val tabular">${Math.round(totals.p)}<span class="kpi-unit">/ ${targets.proteinG} g</span></div><div class="bar" style="margin-top:9px"><i style="width:${protPct}%"></i></div>`
          : `<div class="kpi-val tabular">${Math.round(totals.p)}<span class="kpi-unit">g</span></div><div class="small dim" style="margin-top:6px">Completa tu perfil para calcular</div>`}
      </div>
      <div class="card card-tight">
        <div class="row-between">
          <span class="kpi-label" style="margin:0">Agua</span>
          ${icon('water', 14)}
        </div>
        <div class="row-between">
          <div class="kpi-val tabular">${waterCups}<span class="kpi-unit">vasos</span></div>
          <div class="row" style="gap:6px">
            <button class="btn btn-sm btn-ghost" id="waterMinus" aria-label="Restar vaso">${icon('minus', 14)}</button>
            <button class="btn btn-sm" id="waterPlus" aria-label="Sumar vaso">${icon('plus', 14)}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:8px">
        <span>Guía</span>
        <button type="button" class="btn btn-sm btn-ghost" id="homeOpenDoubts">Abrir</button>
      </div>
      <div class="grid-3 doubts-chars">
        <button type="button" class="char-card" data-home-doubt="cooper">
          <span class="char-avatar">${MASCOT_SVGS.cooper}</span>
          <div style="text-align:left"><strong>Cooper</strong><div class="small muted">Técnica</div></div>
        </button>
        <button type="button" class="char-card" data-home-doubt="harry">
          <span class="char-avatar">${MASCOT_SVGS.harry}</span>
          <div style="text-align:left"><strong>Harry Truman</strong><div class="small muted">Medicina del ejercicio</div></div>
        </button>
        <button type="button" class="char-card" data-home-doubt="bob">
          <span class="char-avatar">${MASCOT_SVGS.bob}</span>
          <div style="text-align:left"><strong>Bob</strong><div class="small muted">Riesgos</div></div>
        </button>
      </div>
    </div>

    ${dayAdvice.length ? `
      <div class="card card-tight">
        <div class="advice-item ${dayAdvice[0]?.level || 'info'}">${esc(dayAdvice[0]?.text || '')}</div>
      </div>
    ` : ''}
  `;

  document.getElementById('resumeDraftBtn')?.addEventListener('click', () => ctx.resumeDraft?.());
  document.getElementById('discardDraftBtn')?.addEventListener('click', async () => { await ctx.discardDraft?.(); renderSimpleHome(ctx); });
  document.getElementById('homeGoWorkout')?.addEventListener('click', () => onOpenWorkout(idx));
  document.getElementById('homeGoMeal')?.addEventListener('click', () => setView('nutrition'));
  document.getElementById('homeBuildRoutine')?.addEventListener('click', () => setView('routine'));
  document.getElementById('homeOpenDoubts')?.addEventListener('click', () => ctx.openDoubts?.('cooper'));
  mainEl.querySelectorAll('[data-home-doubt]').forEach((b) => b.addEventListener('click', () => ctx.openDoubts?.(b.dataset.homeDoubt)));
  document.getElementById('startSpecialBtn')?.addEventListener('click', () => onOpenWorkout(idx));
  document.getElementById('editSpecialFullBtn')?.addEventListener('click', () => {
    ctx.setSelectedDay?.(idx);
    setView('routine');
  });
  const spCounts = { chest: 0, back: 2, shoulders: 0, arms: 0, legs: 0, core: 0, cardio: 0 };
  mainEl.querySelectorAll('[data-sp-g]').forEach((b) => b.addEventListener('click', () => {
    const g = b.dataset.spG;
    const dir = Number(b.dataset.dir) || 1;
    spCounts[g] = Math.max(0, Math.min(5, (spCounts[g] || 0) + dir));
    const el = document.getElementById(`spCnt_${g}`);
    if (el) el.textContent = String(spCounts[g]);
  }));
  document.getElementById('spCustomBuildBtn')?.addEventListener('click', async () => {
    const total = Object.values(spCounts).reduce((a, b) => a + b, 0);
    if (!total) return toast('Agrega al menos 1 ejercicio en algún grupo muscular.');
    const mins = Math.max(15, Math.min(90, Number(document.getElementById('spMinInp')?.value) || 40));
    const focusEquipment = document.getElementById('spFocusEq')?.value || 'balanced';
    const shiftChk = Boolean(document.getElementById('specialShiftChk')?.checked);
    const customWeek = generateCustomRoutine({ minutes: mins, activeDays: [idx], focusEquipment, muscleCounts: spCounts }, state.profile);
    const specialDay = { ...customWeek.days[idx], isSpecial: true, focus: `${customWeek.days[idx].focus} (Especial)` };
    state.specialOverride = {
      id: `sp_${Date.now().toString(36)}`,
      originDate: t,
      originDayIdx: idx,
      promptText: `Especial ${mins}m`,
      shiftDays: shiftChk,
      specialDay,
      createdAt: new Date().toISOString()
    };
    ctx.clearDraft();
    await saveState();
    toast('Sesión especial lista — puedes editar ejercicios en Rutina.');
    renderSimpleHome(ctx);
  });
  document.getElementById('clearSpecialBtn')?.addEventListener('click', async () => {
    state.specialOverride = null;
    ctx.clearDraft();
    await saveState();
    toast('Semana restablecida a tu rutina base.');
    renderSimpleHome(ctx);
  });
  document.getElementById('specialSessionForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = document.getElementById('specialInp')?.value || '';
    if (!raw.trim()) return toast('Escribe qué quieres entrenar hoy (ej. "hoy quiero hacer espalda").');
    const shiftChk = Boolean(document.getElementById('specialShiftChk')?.checked);
    const parsed = parseSpecialSession(raw, state.profile);
    parsed.shiftDays = shiftChk;
    const specialDay = generateSpecialSession(parsed, state.profile, idx);
    state.specialOverride = {
      id: `sp_${Date.now().toString(36)}`,
      originDate: t,
      originDayIdx: idx,
      promptText: parsed.promptText,
      shiftDays: parsed.shiftDays,
      specialDay,
      createdAt: new Date().toISOString()
    };
    ctx.clearDraft();
    await saveState();
    toast(shiftChk && state.routine ? `Hoy: ${parsed.focusLabel}. Los demás días se corrieron +1.` : `Sesión especial lista: ${parsed.focusLabel}.`);
    renderSimpleHome(ctx);
  });
  document.getElementById('waterPlus')?.addEventListener('click', async () => { state.water[t] = (state.water[t] || 0) + 1; await saveState(); renderSimpleHome(ctx); });
  document.getElementById('waterMinus')?.addEventListener('click', async () => { state.water[t] = Math.max(0, (state.water[t] || 0) - 1); await saveState(); renderSimpleHome(ctx); });
  mainEl.querySelectorAll('[data-ring-day]').forEach((b) => b.addEventListener('click', () => onOpenWorkout(Number(b.dataset.ringDay))));
}

export function renderSimpleRoutine(ctx) {
  const { mainEl, modalRoot, state, esc, saveState, toast, openModal, closeModal, getSelectedDay, setSelectedDay, onOpenWorkout, CURATED_EXERCISES } = ctx;
  const p = state.profile;
  const targets = computeTargets(p);
  const selectedDayIdx = getSelectedDay();
  const showAdvanced = Boolean(ctx.getShowAdvanced());
  const effWeek = buildEffectiveWeek(state.routine, state.specialOverride, todayISO());
  const viewMode = (() => { try { return localStorage.getItem('tf_routine_view') === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } })();
  const sciOpen = (() => { try { return localStorage.getItem('tf_sci_open') === '1'; } catch { return false; } })();
  const mqOpen = (() => {
    try {
      const v = localStorage.getItem('tf_mq_open');
      return v === null ? !state.routine : v === '1';
    } catch { return !state.routine; }
  })();
  const mqDefaults = (() => {
    const saved = state.profile.customQuiz || {};
    const activeDays = (state.profile.schedule || []).map((d, i) => (d.active ? i : -1)).filter((i) => i >= 0);
    return {
      minutes: Number(saved.minutes) || 40,
      activeDays: Array.isArray(saved.activeDays) && saved.activeDays.length ? saved.activeDays : (activeDays.length ? activeDays : [0, 2, 4]),
      focusEquipment: saved.focusEquipment || state.profile.focusEquipment || 'balanced',
      muscleCounts: {
        chest: 2, back: 2, shoulders: 1, arms: 1, legs: 2, core: 1, cardio: 1,
        ...(saved.muscleCounts || {})
      }
    };
  })();
  const mqPct = Math.max(0, Math.min(100, ((mqDefaults.minutes - 20) / 70) * 100));
  const MQ_GROUPS = [
    ['chest', 'Pecho'], ['back', 'Espalda'], ['shoulders', 'Hombros'],
    ['arms', 'Brazos'], ['legs', 'Pierna'], ['core', 'Core'], ['cardio', 'Cardio']
  ];
  const MQ_FOCUS = [
    ['balanced', 'Balanceado'], ['machine', 'Máquina'], ['calisthenics', 'Calistenia'],
    ['dumbbell', 'Mancuerna'], ['barbell', 'Barra'], ['cardio', 'Cardio']
  ];

  const desktop = isDesktopMode();
  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Rutinas</h1>
      </div>
      <div class="row" style="gap:6px;flex-wrap:nowrap">
        ${state.routine ? `<button type="button" class="btn btn-sm btn-ghost" id="quickAdjustBtn" style="min-height:40px">Ajustar rápido</button>` : ''}
        <button type="button" class="voice-btn" id="voiceWizardBtn" title="Crear por voz" aria-label="Crear rutina por voz">
          ${icon('mic', 18)}
        </button>
      </div>
    </div>

    <!-- Acción central destacada: Nueva rutina (sin EJERCICIOS POR GRUPO ni formularios pesados) -->
    <section class="card rt-hero-card" style="margin-bottom:14px">
      <div style="min-width:0">
        <strong style="font-size:15px">${state.routine ? `${esc(state.routine.scienceMeta?.splitLabel || 'Plan semanal')}` : 'Arma tu semana en segundos'}</strong>
        <div class="small muted">${state.routine ? `${state.routine.days.filter((d) => d.active).length} días activos · toca un día abajo` : 'Cuestionario breve + mapa anatómico día por día.'}</div>
      </div>
      <button type="button" class="btn btn-primary rt-cta-primary" id="newRoutineBtn">${icon('plus', 17)} Nueva rutina</button>
    </section>

    <!-- Semana actual -->
    ${state.routine || effWeek.hasSpecial ? `
      <section class="card stack" style="margin-bottom:14px">
        <div class="card-title">
          <span>Semana</span>
          ${state.routine?.scienceMeta ? renderInfoButton({
            title: `Base de tu rutina (${state.routine.scienceMeta.goalLabel || ''})`,
            note: `${state.routine.scienceMeta.splitReason || ''} · ~${state.routine.scienceMeta.totalWeeklySets || 0} series efectivas/sem`,
            references: (state.routine.scienceMeta.sources || []).map((s) => ({ title: s }))
          }, 'Ver sustento científico') : ''}
        </div>
        <div class="day-strip">
          ${effWeek.days.map((d, i) => `
            <button class="day-pill ${selectedDayIdx === i ? 'selected' : ''} ${i === todayDayIndex() ? 'today' : ''}" data-sel-day="${i}">
              <div class="d-name">${DAY_NAMES[i]}</div>
              <div class="d-focus">${esc(d.active ? d.focus : 'Desc.')}</div>
              <div class="d-min">${d.active ? `${d.estimatedMinutes || d.plannedMinutes}m` : '—'}</div>
            </button>
          `).join('')}
        </div>
        ${(() => {
          const day = effWeek.days[selectedDayIdx];
          if (!day || !day.active || !day.exercises?.length) {
            return `
              <div class="empty small" style="padding:14px 0">
                ${DAY_FULL[selectedDayIdx]} · Sin ejercicios.
                <div style="margin-top:10px">
                  <button type="button" class="btn btn-sm btn-primary" id="addExToDayBtn">+ Añadir ejercicio</button>
                </div>
              </div>
            `;
          }
          return `
            <div class="row-between" style="flex-wrap:wrap;gap:8px">
              <strong style="font-size:15px">${esc(day.dayName)} · ${esc(day.focus)} <span class="small muted tabular">${day.estimatedMinutes || day.plannedMinutes} min</span></strong>
              <div class="row" style="gap:8px;flex-wrap:nowrap">
                <div class="notion-view-toggle" role="group" aria-label="Vista de ejercicios">
                  <button type="button" data-rt-mode="cards" class="${viewMode === 'cards' ? 'active' : ''}">Lista</button>
                  <button type="button" data-rt-mode="table" class="${viewMode === 'table' ? 'active' : ''}">Tabla</button>
                </div>
                ${!desktop ? `<button class="btn btn-sm btn-primary" id="trainThisDayBtn">Entrenar</button>` : ''}
              </div>
            </div>
            ${viewMode === 'table' ? `
              <div class="notion-table-wrap">
                <table class="notion-table">
                  <thead><tr><th>Ejercicio</th><th>Equipo</th><th>Series</th><th>Descanso</th><th></th></tr></thead>
                  <tbody>
                    ${day.exercises.map((ex, ei) => {
                      const eqMap = { machine: 'Máquina', barbell: 'Barra', dumbbell: 'Mancuerna', calisthenics: 'Calistenia', cardio: 'Cardio' };
                      return `
                        <tr>
                          <td><strong>${esc(ex.n)}</strong></td>
                          <td class="muted">${esc(eqMap[ex.e] || ex.e)}</td>
                          <td class="tabular">${ex.cardio ? `${ex.targetReps} min` : `${ex.targetSets}×${ex.targetReps}`}</td>
                          <td class="tabular muted">${ex.rest ? `${ex.rest}s` : '—'}</td>
                          <td style="text-align:right;white-space:nowrap">
                            <button class="btn btn-sm btn-ghost" data-swap-ex="${ei}" aria-label="Cambiar ${esc(ex.n)}">${icon('swap', 14)}</button>
                            <button class="btn btn-sm btn-danger" data-del-ex="${ei}" aria-label="Eliminar ${esc(ex.n)}">${icon('x', 14)}</button>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            ` : `
            <div class="stack" style="gap:8px">
              ${day.exercises.map((ex, ei) => {
                const eqMap = { machine: 'Máquina', barbell: 'Barra', dumbbell: 'Mancuerna', calisthenics: 'Calistenia', cardio: 'Cardio' };
                const canUni = !ex.cardio && !ex.timed && exerciseSupportsUnilateral(ex.id);
                const isUni = ex.laterality === 'unilateral';
                const gifUrl = exerciseGifUrl(ex.id);
                const thumbUrl = exerciseImageUrl(ex.id);
                const bob = detectBobRisk(ex, null, p, null);
                return `
                  <div class="rt-ex-row">
                    <div style="flex:1;min-width:0">
                      <div class="row-between" style="gap:6px;flex-wrap:wrap">
                        <strong style="font-size:14.5px">${esc(ex.n)}</strong>
                        <span class="badge tabular">${ex.cardio ? `${ex.targetReps} min` : `${ex.targetSets}×${ex.targetReps}`}</span>
                      </div>
                      <div class="small muted">${esc(eqMap[ex.e] || ex.e)}${ex.rest ? ` · ${ex.rest}s` : ''}${isUni ? ' · L/R' : ''}</div>
                      <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">
                        ${canUni ? `<button type="button" class="btn btn-sm ${isUni ? 'btn-primary' : 'btn-ghost'}" data-uni-ex="${ei}">L/R</button>` : ''}
                        <button type="button" class="btn btn-sm btn-ghost" data-swap-ex="${ei}" title="Cambio rápido" aria-label="Cambiar ${esc(ex.n)}">${icon('swap', 14)}</button>
                        <button type="button" class="btn btn-sm btn-danger" data-del-ex="${ei}" aria-label="Eliminar ${esc(ex.n)}">${icon('x', 14)}</button>
                      </div>
                      ${gifUrl ? `
                        <div class="auto-gif-slot" aria-label="Ejecución de ${esc(ex.n)}">
                          <img src="${thumbUrl}" data-thumb="${thumbUrl}" data-gif="${gifUrl}" data-playing="0" alt="${esc(ex.n)}" loading="lazy" decoding="async" onerror="this.style.opacity='0.2'">
                        </div>
                      ` : ''}
                      ${renderMascotPill('cooper', 'Técnica', getCooperCue(ex, { isUnilateral: isUni }), esc)}
                      ${renderMascotPill('harry', 'Respaldo científico', getHarryNote(ex, p), esc)}
                      ${bob ? renderMascotPill('bob', bob.title, bob.message, esc, { open: true }) : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            `}
            <button type="button" class="btn btn-ghost" style="width:100%;min-height:44px;margin-top:4px" id="addExToDayBtn">${icon('plus', 15)} Añadir ejercicio</button>
          `;
        })()}
      </section>
    ` : `
      <div class="card empty stack" style="gap:10px;align-items:center">
        <div class="small muted">Sin rutina todavía. Toca "Nueva rutina" para empezar.</div>
        <button type="button" class="btn btn-ghost" id="addExToDayBtn">${icon('plus', 15)} Añadir ejercicio manual</button>
      </div>
    `}

    <!-- Ajustes personales colapsables -->
    <div style="text-align:center">
      <button class="btn btn-sm btn-ghost" id="toggleAdvRoutine">${showAdvanced ? 'Ocultar datos personales' : 'Datos personales'}</button>
    </div>
    ${showAdvanced ? `
      <section class="card stack" style="margin-top:12px">
        <div class="grid-4" style="gap:10px">
          <label class="field">Peso (kg)<input id="profWeight" type="number" value="${p.weightKg ?? ''}"></label>
          <label class="field">Altura (cm)<input id="profHeight" type="number" value="${p.heightCm ?? ''}"></label>
          <label class="field">Edad<input id="profAge" type="number" value="${p.age ?? ''}"></label>
          <label class="field">Sexo
            <select id="profSex">
              <option value="male" ${p.sex === 'male' ? 'selected' : ''}>Hombre</option>
              <option value="female" ${p.sex === 'female' ? 'selected' : ''}>Mujer</option>
            </select>
          </label>
        </div>
        <button class="btn btn-primary btn-sm" id="saveAdvBtn" style="align-self:flex-start">Guardar datos</button>
      </section>
    ` : ''}
  `;

  // Wire central "Nueva rutina" wizard + secondary "Ajustar rápido" sheet (ENFOQUE chips)
  document.getElementById('newRoutineBtn')?.addEventListener('click', () => {
    openRoutineWizard({
      openModal, closeModal, profile: state.profile, getToken: ctx.getToken, esc, toast,
      onComplete: async (routine, answers, daySelections) => {
        state.profile = {
          ...state.profile,
          goal: answers.goal,
          level: answers.level,
          equipment: answers.equipment,
          injuries: answers.injuries,
          focusEquipment: answers.focusEquipment || 'balanced',
          customQuiz: { ...(state.profile.customQuiz || {}), minutes: answers.minutes, focusEquipment: answers.focusEquipment || 'balanced', daySelections }
        };
        state.routine = routine;
        state.specialOverride = null;
        ctx.clearDraft();
        await saveState();
        const firstActive = routine.days.findIndex((d) => d.active);
        if (firstActive >= 0) setSelectedDay(firstActive);
        renderSimpleRoutine(ctx);
      }
    });
  });

  document.getElementById('quickAdjustBtn')?.addEventListener('click', () => {
    openQuickAdjustSheet({
      openModal, closeModal, profile: state.profile, currentFocus: state.profile.focusEquipment || 'balanced',
      onApply: async (focusEq) => {
        state.profile.focusEquipment = focusEq;
        const activeIndices = (state.routine?.days || []).map((d, i) => (d.active ? i : -1)).filter((i) => i >= 0);
        const daysCount = Math.max(2, Math.min(6, activeIndices.length || 3));
        const daySelections = activeIndices.map((idx) => {
          const d = state.routine.days[idx];
          return { focus: d.focus, muscles: d.muscles?.length ? d.muscles : deterministicSplitFallback(daysCount).days[0].muscles };
        });
        state.routine = buildRoutineFromDaySelections(
          { goal: state.profile.goal || 'recomp', daysCount, minutes: state.profile.customQuiz?.minutes || 40, level: state.profile.level || 'intermediate', equipment: state.profile.equipment || ['machine', 'dumbbell', 'calisthenics'], injuries: state.profile.injuries || [], focusEquipment: focusEq },
          daySelections,
          activeIndices.length ? activeIndices : [0, 2, 4],
          state.routine?.scienceMeta || {}
        );
        ctx.clearDraft();
        await saveState();
        toast('Enfoque actualizado sin perder tu historial.');
        renderSimpleRoutine(ctx);
      }
    });
  });

  // Apply preset
  mainEl.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', async () => {
    const pr = ROUTINE_PRESETS.find((x) => x.id === b.dataset.preset);
    if (!pr) return;
    state.profile = { ...state.profile, ...pr.apply };
    state.routine = generateRoutine(state.profile, (state.routine?.seedOffset || 0) + 1);
    ctx.clearDraft();
    await saveState();
    toast(`Plan "${pr.title}" listo.`);
    renderSimpleRoutine(ctx);
  }));

  // Apply natural text
  const applyText = async (txt) => {
    if (!txt.trim()) return toast('Escribe o habla primero qué buscas.');
    state.profile = parseNaturalRoutine(txt, state.profile);
    state.routine = generateRoutine(state.profile, 0);
    ctx.clearDraft();
    await saveState();
    const prefs = state.routine.scienceMeta?.includedPreferences || [];
    toast(prefs.length ? `Listo · incluido: ${prefs.join(', ')}` : 'Rutina científica creada.');
    renderSimpleRoutine(ctx);
  };
  document.getElementById('nlpApplyBtn')?.addEventListener('click', () => applyText(document.getElementById('nlpInput').value));
  document.getElementById('nlpInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyText(e.target.value); });

  // Guided Voice Interview (4 crisp questions, Web Speech API es-ES/es-VE)
  document.getElementById('voiceWizardBtn')?.addEventListener('click', () => {
    let step = 0;
    const answers = [];
    let rec = null;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    const drawStep = () => {
      const q = VOICE_QUESTIONS[step];
      openModal(`
        <div class="row-between" style="margin-bottom:10px">
          <span class="badge crimson">PREGUNTA ${step + 1} DE ${VOICE_QUESTIONS.length}</span>
          <button class="btn btn-sm btn-ghost" id="vwClose">Cerrar</button>
        </div>
        <h3 style="margin:6px 0 4px;font-size:19px;font-weight:600">${esc(q.q)}</h3>
        <div class="small muted" style="margin-bottom:14px">${esc(q.hint)}</div>
        <div class="voice-bar" style="margin-bottom:12px">
          <button class="voice-btn" id="vwMicBtn" title="Grabar respuesta">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/></svg>
          </button>
          <input id="vwAns" placeholder="${SR ? 'Pulsa el micrófono o escribe aquí...' : 'Tu navegador no soporta voz: escribe aquí...'}" value="${esc(answers[step] || '')}" style="flex:1">
        </div>
        <div id="vwStatus" class="small dim" style="min-height:18px;margin-bottom:10px"></div>
        <div class="row-between">
          <button class="btn btn-sm btn-ghost" id="vwPrev" ${step === 0 ? 'disabled' : ''}>← Atrás</button>
          <button class="btn btn-primary" id="vwNext">${step === VOICE_QUESTIONS.length - 1 ? 'Armar mi rutina' : 'Siguiente →'}</button>
        </div>
      `);

      const stopMic = () => { try { rec?.stop(); } catch {} };
      document.getElementById('vwClose').addEventListener('click', () => { stopMic(); closeModal(); });
      document.getElementById('vwPrev')?.addEventListener('click', () => { stopMic(); answers[step] = document.getElementById('vwAns').value; step -= 1; drawStep(); });
      document.getElementById('vwNext')?.addEventListener('click', async () => {
        stopMic();
        answers[step] = document.getElementById('vwAns').value.trim();
        if (step < VOICE_QUESTIONS.length - 1) { step += 1; drawStep(); }
        else {
          closeModal();
          await applyText(answers.join('. '));
        }
      });

      document.getElementById('vwMicBtn')?.addEventListener('click', () => {
        const st = document.getElementById('vwStatus');
        const btn = document.getElementById('vwMicBtn');
        if (!SR) { st.textContent = 'Voz no disponible en este navegador — escribe tu respuesta arriba.'; return; }
        try {
          rec = new SR();
          rec.lang = 'es-VE';
          rec.interimResults = true;
          btn.classList.add('listening');
          st.textContent = 'Escuchando...';
          rec.onresult = (ev) => {
            const txt = Array.from(ev.results).map((r) => r[0].transcript).join(' ');
            const inp = document.getElementById('vwAns');
            if (inp) inp.value = txt;
          };
          rec.onerror = () => { btn.classList.remove('listening'); st.textContent = 'No se detectó audio. Intenta de nuevo o escribe.'; };
          rec.onend = () => { btn.classList.remove('listening'); st.textContent = 'Listo. Revisa o pulsa Siguiente.'; };
          rec.start();
        } catch {
          btn.classList.remove('listening');
          st.textContent = 'No se pudo activar el micrófono.';
        }
      });
    };
    drawStep();
  });

  document.getElementById('cacheMediaBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('cacheMediaBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Bajando…'; }
    const target = state.routine || state.specialOverride?.specialDay;
    const res = await cacheRoutineMediaOffline(target);
    if (btn) { btn.disabled = false; btn.textContent = 'Offline ✓'; }
    toast(`${res.cached}/${res.total} imágenes/GIFs guardados para usar sin internet.`);
  });
  mainEl.querySelectorAll('[data-gif-toggle]').forEach((box) => box.addEventListener('click', () => {
    const img = box.querySelector('img');
    const pill = box.querySelector('.ex-gif-pill');
    if (!img || !img.dataset.gif) return;
    const playing = img.dataset.playing === '1';
    img.src = playing ? img.dataset.thumb : img.dataset.gif;
    img.dataset.playing = playing ? '0' : '1';
    if (pill) pill.textContent = playing ? 'GIF' : '■';
  }));
  mainEl.querySelectorAll('[data-uni-ex]').forEach((btn) => btn.addEventListener('click', async () => {
    const ei = Number(btn.dataset.uniEx);
    const targetDay = getMutableTargetDay();
    const ex = targetDay?.exercises?.[ei];
    if (!ex) return;
    ex.laterality = ex.laterality === 'unilateral' ? 'bilateral' : 'unilateral';
    ctx.clearDraft();
    await saveState();
    toast(`${ex.n}: modo ${ex.laterality === 'unilateral' ? 'unilateral (L/R)' : 'bilateral'}.`);
    renderSimpleRoutine(ctx);
  }));
  document.getElementById('rtClearSpecial')?.addEventListener('click', async () => {
    state.specialOverride = null;
    ctx.clearDraft(); await saveState();
    toast('Plantilla base restaurada.');
    renderSimpleRoutine(ctx);
  });
  document.getElementById('regenVarBtn')?.addEventListener('click', async () => {
    const nextBlock = (state.routine?.seedOffset || 0) === 0 ? 1 : 0;
    state.routine = generateRoutine(state.profile, nextBlock);
    ctx.clearDraft(); await saveState();
    toast(`Bloque ${nextBlock === 0 ? 'A (principal)' : 'B (variación equivalente)'} aplicado.`);
    renderSimpleRoutine(ctx);
  });
  mainEl.querySelectorAll('[data-sel-day]').forEach((b) => b.addEventListener('click', () => {
    setSelectedDay(Number(b.dataset.selDay)); renderSimpleRoutine(ctx);
  }));
  mainEl.querySelectorAll('[data-rt-mode]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('tf_routine_view', b.dataset.rtMode); } catch {}
    renderSimpleRoutine(ctx);
  }));
  document.getElementById('scienceDetails')?.addEventListener('toggle', (e) => {
    try { localStorage.setItem('tf_sci_open', e.target.open ? '1' : '0'); } catch {}
  });
  document.getElementById('miniQuizDetails')?.addEventListener('toggle', (e) => {
    try { localStorage.setItem('tf_mq_open', e.target.open ? '1' : '0'); } catch {}
  });

  // Mini cuestionario del generador (persistido en state.profile.customQuiz)
  const persistQuizDraft = (patch) => {
    state.profile.customQuiz = { ...mqDefaults, ...patch };
  };
  const setMqMins = (val) => {
    const clamped = Math.max(20, Math.min(90, Math.round(Number(val) / 5) * 5));
    const rng = document.getElementById('mqMinRange');
    const lbl = document.getElementById('mqMinVal');
    if (rng) { rng.value = String(clamped); rng.style.setProperty('--pct', `${(((clamped - 20) / 70) * 100).toFixed(1)}%`); }
    if (lbl) lbl.textContent = `${clamped} min`;
    persistQuizDraft({ minutes: clamped });
  };
  document.getElementById('mqMinRange')?.addEventListener('input', (e) => setMqMins(e.target.value));
  document.getElementById('mqMinSub')?.addEventListener('click', () => setMqMins((state.profile.customQuiz?.minutes || mqDefaults.minutes) - 5));
  document.getElementById('mqMinAdd')?.addEventListener('click', () => setMqMins((state.profile.customQuiz?.minutes || mqDefaults.minutes) + 5));
  mainEl.querySelectorAll('[data-mq-day]').forEach((b) => b.addEventListener('click', () => {
    const d = Number(b.dataset.mqDay);
    const cur = new Set(state.profile.customQuiz?.activeDays || mqDefaults.activeDays);
    if (cur.has(d) && cur.size > 1) cur.delete(d); else cur.add(d);
    persistQuizDraft({ activeDays: [...cur].sort((a, b2) => a - b2) });
    renderSimpleRoutine(ctx);
  }));
  mainEl.querySelectorAll('[data-mq-focus]').forEach((b) => b.addEventListener('click', () => {
    persistQuizDraft({ focusEquipment: b.dataset.mqFocus });
    renderSimpleRoutine(ctx);
  }));
  mainEl.querySelectorAll('[data-mq-g]').forEach((b) => b.addEventListener('click', () => {
    const g = b.dataset.mqG;
    const dir = Number(b.dataset.dir) || 1;
    const counts = { ...mqDefaults.muscleCounts, ...(state.profile.customQuiz?.muscleCounts || {}) };
    counts[g] = Math.max(0, Math.min(5, (Number(counts[g]) || 0) + dir));
    persistQuizDraft({ muscleCounts: counts });
    const el = document.getElementById(`mqCnt_${g}`);
    if (el) el.textContent = String(counts[g]);
  }));
  document.getElementById('mqBuildBtn')?.addEventListener('click', async () => {
    const q = { ...mqDefaults, ...(state.profile.customQuiz || {}) };
    const total = Object.values(q.muscleCounts).reduce((a, b) => a + (Number(b) || 0), 0);
    if (!total) return toast('Pon al menos 1 ejercicio en algún grupo muscular.');
    state.profile.focusEquipment = q.focusEquipment;
    state.profile.schedule = Array.from({ length: 7 }, (_, i) => ({
      active: q.activeDays.includes(i),
      minutes: q.activeDays.includes(i) ? q.minutes : 0,
      energy: q.minutes >= 50 ? 'high' : 'mid'
    }));
    state.routine = generateCustomRoutine(q, state.profile);
    ctx.clearDraft();
    try { localStorage.setItem('tf_mq_open', '0'); } catch {}
    await saveState();
    toast(`Rutina creada: ${total} ejercicios repartidos en ${q.activeDays.length} días.`);
    renderSimpleRoutine(ctx);
  });

  // Helper para obtener/crear el día mutable (especial o plantilla base)
  const getMutableTargetDay = () => {
    const eff = buildEffectiveWeek(state.routine, state.specialOverride, todayISO());
    const effDay = eff.days[selectedDayIdx];
    if (effDay?.isSpecial && state.specialOverride?.specialDay) {
      return state.specialOverride.specialDay;
    }
    if (typeof effDay?.shiftedFromIdx === 'number' && state.routine?.days?.[effDay.shiftedFromIdx]) {
      const shiftedDay = state.routine.days[effDay.shiftedFromIdx];
      if (!shiftedDay.exercises) shiftedDay.exercises = [];
      return shiftedDay;
    }
    if (!state.routine) {
      state.routine = {
        createdAt: new Date().toISOString(),
        goal: state.profile.goal || 'recomp',
        level: state.profile.level || 'intermediate',
        seedOffset: 0,
        blockLabel: 'Custom',
        days: Array.from({ length: 7 }, (_, i) => ({
          dayIndex: i, dayName: DAY_FULL[i], active: false,
          focus: 'Descanso / Movilidad', plannedMinutes: 0, exercises: []
        }))
      };
    }
    const baseDay = state.routine.days[selectedDayIdx];
    if (!baseDay.exercises) baseDay.exercises = [];
    return baseDay;
  };

  // Eliminar ejercicio con Deshacer inmediato
  mainEl.querySelectorAll('[data-del-ex]').forEach((btn) => btn.addEventListener('click', async () => {
    const ei = Number(btn.dataset.delEx);
    const targetDay = getMutableTargetDay();
    const removed = targetDay.exercises[ei];
    if (!removed) return;
    const prevFocus = targetDay.focus;
    const prevActive = Boolean(targetDay.active);
    targetDay.exercises.splice(ei, 1);
    targetDay.estimatedMinutes = targetDay.exercises.length ? estimateSessionMinutes(targetDay.exercises) : 0;
    if (!targetDay.exercises.length && !targetDay.isSpecial) {
      targetDay.active = false;
      targetDay.focus = 'Descanso / Movilidad';
    }
    ctx.clearDraft();
    await saveState();
    toast(`Eliminado: ${removed.n}`, async () => {
      targetDay.exercises.splice(ei, 0, removed);
      targetDay.active = prevActive || true;
      targetDay.focus = prevFocus;
      targetDay.estimatedMinutes = estimateSessionMinutes(targetDay.exercises);
      await saveState();
      renderSimpleRoutine(ctx);
    });
    renderSimpleRoutine(ctx);
  }));

  // Añadir ejercicio con buscador + filtros + fotos 4:3
  document.getElementById('addExToDayBtn')?.addEventListener('click', () => {
    openModal(`
      <div class="row-between" style="margin-bottom:10px">
        <strong>Añadir ejercicio · ${DAY_FULL[selectedDayIdx]}</strong>
        <button class="btn btn-sm btn-ghost" id="mClose">Cerrar</button>
      </div>
      <div class="stack" style="gap:8px;margin-bottom:12px">
        <input id="addExSearch" type="text" placeholder="Buscar por nombre (ej. press, remo, cuerda…)">
        <div class="grid-2" style="gap:8px">
          <select id="addExMuscle">
            <option value="all">Todos los músculos</option>
            ${Object.entries(MUSCLE_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
          <select id="addExEq">
            <option value="all">Todo equipo</option>
            ${Object.entries(EQUIPMENT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select>
        </div>
      </div>
      <div id="addExGrid" class="picker-grid" style="max-height:52dvh;overflow-y:auto"></div>
    `);
    document.getElementById('mClose')?.addEventListener('click', closeModal);
    const drawPicker = () => {
      const q = (document.getElementById('addExSearch')?.value || '').toLowerCase().trim();
      const mf = document.getElementById('addExMuscle')?.value || 'all';
      const ef = document.getElementById('addExEq')?.value || 'all';
      const list = CURATED_EXERCISES.filter((ex) => {
        if (mf !== 'all' && ex.m !== mf) return false;
        if (ef !== 'all' && ex.e !== ef) return false;
        if (q && !ex.n.toLowerCase().includes(q) && !ex.id.toLowerCase().includes(q)) return false;
        return true;
      });
      const grid = document.getElementById('addExGrid');
      if (!grid) return;
      grid.innerHTML = list.length ? list.map((a) => `
        <button class="picker-card" data-add-pick="${esc(a.id)}">
          <img src="${exerciseImageUrl(a.id)}" alt="${esc(a.n)}" loading="lazy" onerror="this.style.opacity='0.18'">
          <div class="pc-meta">
            <div class="pc-name">${esc(a.n)}</div>
            <div class="pc-sub">${esc(MUSCLE_LABELS[a.m] || a.m)} · ${esc(EQUIPMENT_LABELS[a.e] || a.e)}</div>
          </div>
        </button>
      `).join('') : '<div class="empty small" style="grid-column:1/-1">Sin coincidencias con ese filtro.</div>';

      grid.querySelectorAll('[data-add-pick]').forEach((b) => b.addEventListener('click', async () => {
        const picked = CURATED_EXERCISES.find((x) => x.id === b.dataset.addPick);
        if (!picked) return;
        const targetDay = getMutableTargetDay();
        const entry = {
          id: picked.id, n: picked.n, e: picked.e, m: picked.m, pat: picked.pat,
          compound: Boolean(picked.compound), cardio: Boolean(picked.cardio), timed: Boolean(picked.timed),
          targetSets: picked.cardio ? 1 : 3,
          targetReps: picked.cardio ? '12' : (picked.reps || '10-12'),
          rest: picked.cardio ? 0 : (picked.rest || 75)
        };
        const wasActive = Boolean(targetDay.active);
        const prevFocus = targetDay.focus;
        const prevPlanned = targetDay.plannedMinutes;
        if (!targetDay.active) {
          targetDay.active = true;
          targetDay.focus = 'Personalizada';
          targetDay.plannedMinutes = 40;
        }
        targetDay.exercises.push(entry);
        targetDay.estimatedMinutes = estimateSessionMinutes(targetDay.exercises);
        ctx.clearDraft();
        await saveState();
        closeModal();
        toast(`Añadido: ${picked.n}`, async () => {
          targetDay.exercises.pop();
          if (!wasActive && !targetDay.exercises.length) {
            targetDay.active = false;
            targetDay.focus = prevFocus;
            targetDay.plannedMinutes = prevPlanned;
          }
          targetDay.estimatedMinutes = targetDay.exercises.length ? estimateSessionMinutes(targetDay.exercises) : 0;
          await saveState();
          renderSimpleRoutine(ctx);
        });
        renderSimpleRoutine(ctx);
      }));
    };
    document.getElementById('addExSearch')?.addEventListener('input', drawPicker);
    document.getElementById('addExMuscle')?.addEventListener('change', drawPicker);
    document.getElementById('addExEq')?.addEventListener('change', drawPicker);
    drawPicker();
  });
  document.getElementById('trainThisDayBtn')?.addEventListener('click', () => onOpenWorkout(selectedDayIdx));
  document.getElementById('toggleAdvRoutine')?.addEventListener('click', () => {
    ctx.setShowAdvanced(!showAdvanced); renderSimpleRoutine(ctx);
  });
  document.getElementById('saveAdvBtn')?.addEventListener('click', async () => {
    p.weightKg = Math.max(30, Number(document.getElementById('profWeight').value) || 75);
    p.heightCm = Math.max(120, Number(document.getElementById('profHeight').value) || 175);
    p.age = Math.max(14, Number(document.getElementById('profAge').value) || 24);
    p.sex = document.getElementById('profSex').value;
    await saveState(); toast('Datos actualizados.'); renderSimpleRoutine(ctx);
  });

  mainEl.querySelectorAll('[data-swap-ex]').forEach((btn) => btn.addEventListener('click', () => {
    const ei = Number(btn.dataset.swapEx);
    const day = getMutableTargetDay();
    const ex = day.exercises[ei];
    if (!ex) return;
    const alts = getAlternatives(ex, state.profile);
    openModal(`
      <div class="row-between" style="margin-bottom:10px">
        <strong>Cambiar "${esc(ex.n)}"</strong>
        <button class="btn btn-sm btn-ghost" id="mClose">Cerrar</button>
      </div>
      <div class="picker-grid">
        ${alts.map((a) => `
          <button class="picker-card" data-pick-alt="${esc(a.id)}">
            <img src="${exerciseImageUrl(a.id)}" alt="${esc(a.n)}" loading="lazy" onerror="this.style.visibility='hidden'">
            <div class="pc-meta">
              <div class="pc-name">${esc(a.n)}</div>
              <div class="pc-sub">${esc(EQUIPMENT_LABELS[a.e] || a.e)}</div>
            </div>
          </button>
        `).join('')}
      </div>
    `);
    document.getElementById('mClose').addEventListener('click', closeModal);
    modalRoot.querySelectorAll('[data-pick-alt]').forEach((b) => b.addEventListener('click', async () => {
      const picked = CURATED_EXERCISES.find((x) => x.id === b.dataset.pickAlt);
      if (picked) {
        day.exercises[ei] = { ...ex, id: picked.id, n: picked.n, e: picked.e, m: picked.m, compound: picked.compound, rest: picked.rest, cardio: Boolean(picked.cardio) };
        ctx.clearDraft(); await saveState(); toast(`Cambiado a ${picked.n}.`);
      }
      closeModal(); renderSimpleRoutine(ctx);
    }));
  }));

  observeAutoGifs(mainEl);
}

// ==================== EL PLATO v5: UNIDADES + PARSER + 3 TERCIOS REALES + USDA CACHÉ ====================
const THIRD_LABELS = { protein: 'Proteína', carb: 'Carbos', veg: 'Vegetales', extra: 'Extra' };
const THIRD_COLORS = { protein: 'var(--accent-primary)', carb: 'var(--state-warn)', veg: 'var(--state-pr)', extra: 'var(--border-strong)' };

function defaultUnitForFood(food) {
  const n = String(food?.name || '').toLowerCase();
  if (/huevo|\begg\b|arepa|cambur|banana|pl[aá]tano|scoop|whey/.test(n)) return 'u';
  if (/\bpan\b|bread/.test(n)) return 'reb';
  if (/leche|caf[eé]|aceite|\bmilk\b|\boil\b/.test(n)) return 'ml';
  return 'g';
}

function defaultQtyForFood(food, unitId) {
  if (unitId === 'u' || unitId === 'taza' || unitId === 'cda' || unitId === 'reb') return 1;
  if (unitId === 'ml') return /aceite|\boil\b/i.test(food?.name || '') ? 15 : 200;
  return Math.max(20, Math.min(250, Number(food?.thirdG) || 100));
}

function foodStepForUnit(unitId) {
  return (unitId === 'g' || unitId === 'ml') ? 10 : 1;
}

function matchLocalFoods(allFoods, term) {
  const raw = String(term || '').trim().toLowerCase();
  if (!raw) {
    return allFoods.filter((f) => ['eggs', 'arepa', 'chicken_breast', 'white_rice', 'black_beans', 'salad_mix', 'plantain_ripe', 'avocado'].includes(f.id));
  }
  const tokens = raw.split(/\s+/).filter(Boolean).map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t));
  return allFoods.filter((f) => {
    const nm = String(f.name || '').toLowerCase();
    return nm.includes(raw) || tokens.every((tk) => nm.includes(tk));
  }).slice(0, 8);
}

function formatSourceStatus(plateState) {
  if (plateState.searchSource === 'offline_cache') return { label: 'Sin conexión · Caché local', tone: 'warn' };
  if (plateState.searchSource === 'usda_cache') return { label: 'USDA · Caché', tone: 'ok' };
  if (plateState.searchSource === 'usda_live') return { label: plateState.usdaDemo ? 'USDA (DEMO_KEY)' : 'USDA', tone: 'ok' };
  if (plateState.searchSource === 'off') return { label: 'Open Food Facts', tone: 'neutral' };
  return null;
}

function formatUsdaError(errCode, cachedCount = 0) {
  if (errCode === 'rate_limited') {
    return cachedCount
      ? 'Límite temporal de USDA (HTTP 429). Mostrando caché local.'
      : 'Límite temporal de USDA (HTTP 429). Espera un momento o usa alimentos locales.';
  }
  if (errCode === 'offline') {
    return cachedCount
      ? 'Sin conexión · Mostrando resultados guardados.'
      : 'Sin conexión y sin caché previa para esa búsqueda.';
  }
  if (errCode === 'timeout') {
    return cachedCount
      ? 'USDA tardó demasiado. Mostrando caché local.'
      : 'USDA tardó demasiado en responder. Reintenta en unos segundos.';
  }
  return 'No se pudo consultar USDA en este momento.';
}

export function renderDragNutrition(ctx) {
  const { mainEl, state, esc, saveState, toast, getTodayMeals, getDayNutritionTotals, plateState } = ctx;
  const targets = computeTargets(state.profile);
  const allFoods = [...FOODS_DB, ...(state.customFoods || [])];
  const parsed = parseQuickFoodInput(plateState.query || '');
  const searchTerm = (parsed?.query || plateState.query || '').trim();
  const matches = matchLocalFoods(allFoods, searchTerm);

  // Normalizar ítems previos (si existían con pct) a { food, qty, unit }
  plateState.items = (plateState.items || []).map((it) => {
    if (it && typeof it.qty === 'number' && it.unit) return it;
    const u = defaultUnitForFood(it?.food);
    const gramsFallback = Math.round(((Number(it?.pct) || 30) / 100) * 450);
    return { food: it.food, qty: u === 'g' ? gramsFallback : 1, unit: u };
  });

  const sauceMeta = SAUCE_TYPES.find((s) => s.id === plateState.sauceType) || SAUCE_TYPES[0];
  const oilMl = Number(plateState.oilMl) || 0;
  const sauceG = Number(plateState.sauceG) || 0;
  const oilKcal = Math.round(oilMl * 8.3);
  const oilFat = Math.round(oilMl * 0.92 * 10) / 10;
  const sauceKcal = Math.round(sauceG * sauceMeta.kcalPerG);
  const sauceFat = Math.round(sauceG * sauceMeta.fatPerG * 10) / 10;

  let kcal = oilKcal + sauceKcal;
  let p = 0; let c = 0; let g = oilFat + sauceFat; let f = 0;
  const computedItems = plateState.items.map((it) => {
    const grams = unitToGrams(it.food, it.qty, it.unit);
    const ratio = grams / 100;
    const ik = Math.round((it.food.kcal || 0) * ratio);
    const ip = Math.round((it.food.p || 0) * ratio * 10) / 10;
    const ic = Math.round((it.food.c || 0) * ratio * 10) / 10;
    const ig = Math.round((it.food.g || 0) * ratio * 10) / 10;
    const ifi = Math.round((it.food.f || 0) * ratio * 10) / 10;
    const third = classifyPlateThird(it.food);
    kcal += ik; p += ip; c += ic; g += ig; f += ifi;
    return { ...it, grams, kcal: ik, p: ip, c: ic, g: ig, f: ifi, third, color: THIRD_COLORS[third] || THIRD_COLORS.extra };
  });

  const thirds = computeThreeThirdsProgress(computedItems, targets, plateState.mealType);
  const dayMeals = getTodayMeals();
  const dayTotals = getDayNutritionTotals(todayISO());
  const cookObj = COOK_TYPES.find((x) => x.id === plateState.cookId) || COOK_TYPES[1];
  const srcBadge = formatSourceStatus(plateState);

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">El Plato</h1>
        ${targets.ready
          ? `<div class="row" style="gap:6px;align-items:center;margin-top:2px"><span class="small muted tabular">Hoy: ${Math.round(dayTotals.kcal)} / ${targets.kcal} kcal · ${Math.round(dayTotals.p)} / ${targets.proteinG} g P</span>${renderInfoButton(targets.provenance.kcal, 'Ver cálculo calórico')}</div>`
          : `<div class="small muted" style="margin-top:2px">Completa tu perfil para calcular metas</div>`}
      </div>
      <div class="row" style="gap:4px;flex-wrap:wrap">
        ${['Desayuno', 'Almuerzo', 'Cena', 'Snack'].map((m) => `<button type="button" class="chip ${plateState.mealType === m ? 'active' : ''}" data-meal-type="${m}" style="padding:5px 10px;font-size:12px">${m}</button>`).join('')}
      </div>
    </div>

    <section class="card stack" style="max-width:780px;margin:0 auto 16px">
      <!-- Buscador con parser rápido ("2 huevos", "150 g pollo") + USDA con caché offline -->
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <input id="nutQuery" placeholder='Ej: "2 huevos" o "150 g pollo"' value="${esc(plateState.query)}" style="flex:1" autocomplete="off">
        <button type="button" class="btn btn-sm btn-primary" id="nutUsdaBtn" style="min-height:44px">${plateState.offLoading ? '…' : 'USDA'}</button>
        <button type="button" class="btn btn-sm btn-ghost" id="nutOffBtn" style="min-height:44px" title="Productos empacados (Open Food Facts)">OFF</button>
      </div>
      ${parsed?.parsed ? `<div class="small muted tabular">Detectado: <strong>${parsed.qty} ${esc(parsed.unit)}</strong> · ${esc(parsed.query)} — toca un resultado abajo</div>` : ''}

      <div class="drag-foods">
        ${matches.map((fd) => `
          <button type="button" class="drag-food" draggable="true" data-drag-food="${esc(fd.id)}">
            <span>+ ${esc(fd.name)}</span>
          </button>
        `).join('')}
      </div>

      ${(plateState.offResults.length || plateState.searchError || srcBadge) ? `
        <div class="stack" style="gap:6px">
          <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">
            ${srcBadge ? `<span class="source-badge ${srcBadge.tone}">${esc(srcBadge.label)}</span>` : ''}
            ${plateState.searchError ? `<span class="small muted">${esc(formatUsdaError(plateState.searchError, plateState.offResults.length))}</span>` : ''}
          </div>
          ${plateState.offResults.length ? `
            <div class="drag-foods">
              ${plateState.offResults.map((fd, i) => `
                <div class="row" style="gap:2px;flex-wrap:nowrap">
                  <button type="button" class="drag-food" data-off-pick="${i}">+ ${esc(fd.name)} <span class="tabular muted">(${fd.kcal})</span></button>
                  ${renderInfoButton({
                    title: fd.name,
                    value: `${fd.kcal} kcal / 100 g`,
                    inputs: [['Proteína', `${fd.p} g`], ['Carbos', `${fd.c} g`], ['Grasa', `${fd.g} g`], ['Fibra', `${fd.f} g`]],
                    references: [{ title: fd.source === 'usda_fdc' ? `USDA FoodData Central (${fd.dataType || 'FDC'})` : 'Open Food Facts', code: fd.fdcId ? `FDC ${fd.fdcId}` : '', url: fd.sourceUrl || '' }]
                  }, 'Ver fuente nutricional')}
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Plato proporcional de 3 tercios reales -->
      <div class="plate-dropzone" id="plateDropzone">
        ${renderThreeThirdsPlateSVG(thirds)}
        <div class="tabular muted" style="margin-top:8px">
          <strong style="color:var(--text-primary);font-size:18px">${kcal} kcal</strong> · P ${Math.round(p * 10) / 10}g · C ${Math.round(c * 10) / 10}g · G ${Math.round(g * 10) / 10}g · Fib ${Math.round(f * 10) / 10}g
        </div>
        ${thirds.ready ? `
          <div class="thirds-bars">
            <div class="tb-item">
              <div class="row-between small"><span>Proteína</span><span class="tabular muted">${thirds.filled.protein} / ${thirds.goals.protein} g · <strong>${thirds.pct.protein}%</strong></span></div>
              <div class="tb-track"><i style="width:${thirds.pct.protein}%;background:var(--accent-primary)"></i></div>
            </div>
            <div class="tb-item">
              <div class="row-between small"><span>Carbos</span><span class="tabular muted">${thirds.filled.carb} / ${thirds.goals.carb} g · <strong>${thirds.pct.carb}%</strong></span></div>
              <div class="tb-track"><i style="width:${thirds.pct.carb}%;background:var(--state-warn)"></i></div>
            </div>
            <div class="tb-item">
              <div class="row-between small">
                <span>Vegetales</span>
                <span class="row" style="gap:2px;flex-wrap:nowrap">
                  <span class="tabular muted">${thirds.filled.veg} / ${thirds.goals.veg} g · <strong>${thirds.pct.veg}%</strong></span>
                  ${renderInfoButton({
                    title: `Meta de ${plateState.mealType}`,
                    value: `${Math.round(thirds.share * 100)}% de tu meta diaria`,
                    inputs: [['Proteína', `${thirds.goals.protein} g`], ['Carbos', `${thirds.goals.carb} g`], ['Vegetales (ref. OMS)', `${thirds.goals.veg} g`]],
                    note: 'Cada alimento llena su tercio según su macronutriente dominante. Las grasas y kcal totales se suman siempre sin distorsionar los tercios.',
                    references: [{ title: 'WHO — Healthy Diet Fact Sheet (≥400 g/día frutas y verduras)', url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet' }]
                  }, 'Ver cómo se calculan los 3 tercios')}
                </span>
              </div>
              <div class="tb-track"><i style="width:${thirds.pct.veg}%;background:var(--state-pr)"></i></div>
            </div>
          </div>
        ` : `<div class="small muted" style="margin-top:8px">Completa tu perfil para calcular metas</div>`}
      </div>

      <!-- Lista editable con cantidad numérica, stepper −/+ y selector de unidad -->
      ${computedItems.length ? `
        <div class="stack" style="gap:8px">
          ${computedItems.map((it, idx) => `
            <div class="ing-row">
              <div class="row-between" style="gap:6px">
                <div class="row" style="gap:7px;min-width:0">
                  <span class="swatch" style="background:${it.color};border-radius:3px;flex-shrink:0"></span>
                  <div style="min-width:0">
                    <strong style="font-size:13.5px">${esc(it.food.name)}</strong>
                    <div class="small muted tabular">${THIRD_LABELS[it.third] || 'Extra'} · ${it.grams} g · ${it.kcal} kcal · P ${it.p}g</div>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-ghost icon-btn-head" data-rem-ing="${idx}" aria-label="Quitar ${esc(it.food.name)}">${icon('x', 15)}</button>
              </div>
              <div class="food-qty-row">
                <button type="button" class="food-step-btn" data-qty-step="${idx}:-1" aria-label="Restar cantidad">${icon('minus', 15)}</button>
                <input type="number" step="any" min="0.1" inputmode="decimal" class="food-qty-input tabular" data-qty-input="${idx}" value="${it.qty}" aria-label="Cantidad de ${esc(it.food.name)}">
                <button type="button" class="food-step-btn" data-qty-step="${idx}:1" aria-label="Sumar cantidad">${icon('plus', 15)}</button>
                <div class="food-unit-chips" role="group" aria-label="Unidad">
                  ${FOOD_UNITS.map((u) => `<button type="button" class="chip ${it.unit === u.id ? 'active' : ''}" data-unit-pick="${idx}:${u.id}" title="${u.full}">${u.label}</button>`).join('')}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <!-- Cocción + Aceite (ml) + Salsas en chips Inter -->
      <div class="stack" style="gap:10px;padding-top:10px;border-top:1px solid var(--border-hairline)">
        <div>
          <div class="kpi-label" style="margin-bottom:6px">Cocción</div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            ${COOK_TYPES.map((ck) => `<button type="button" class="chip ${plateState.cookId === ck.id ? 'active' : ''}" data-cook="${ck.id}">${ck.label}</button>`).join('')}
          </div>
        </div>
        <div>
          <div class="kpi-label" style="margin-bottom:6px">Salsa</div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            ${SAUCE_TYPES.map((s) => `<button type="button" class="chip ${plateState.sauceType === s.id ? 'active' : ''}" data-sauce-chip="${s.id}">${s.label}</button>`).join('')}
          </div>
        </div>
        <div class="grid-2" style="gap:12px">
          <div class="ing-row">
            <div class="row-between">
              <span class="small muted">Aceite</span>
              <span class="tabular"><strong>${oilMl} ml</strong> · ${oilKcal} kcal</span>
            </div>
            <input type="range" id="oilMlSlider" min="0" max="60" step="5" value="${oilMl}">
          </div>
          ${plateState.sauceType !== 'none' ? `
            <div class="ing-row">
              <div class="row-between">
                <span class="small muted">${esc(sauceMeta.label)}</span>
                <span class="tabular"><strong>${sauceG} g</strong> · ${sauceKcal} kcal</span>
              </div>
              <input type="range" id="sauceGSlider" min="0" max="80" step="5" value="${sauceG}">
            </div>
          ` : ''}
        </div>
      </div>

      <div class="row">
        <button type="button" class="btn btn-primary" style="flex:1;min-height:46px" id="saveDragPlate">Guardar (${kcal} kcal)</button>
        <button type="button" class="btn btn-ghost" style="min-height:46px" id="clearDragPlate">Limpiar</button>
      </div>
    </section>

    ${dayMeals.length ? `
      <section class="card stack" style="max-width:780px;margin:0 auto">
        <div class="card-title"><span>Comidas de hoy</span><span class="small muted tabular">${Math.round(dayTotals.kcal)} kcal</span></div>
        ${dayMeals.slice().reverse().map((m) => `
          <div class="list-item">
            <div>
              <strong>${esc(m.mealType)}</strong> <span class="small dim">· ${esc(m.cookName || '')}</span>
              <div class="small muted">${(m.items || []).map((i) => `${esc(i.name)} (${i.portionLabel})`).join(', ')}</div>
            </div>
            <div class="row" style="gap:6px">
              <span class="badge amber tabular">${m.kcal} kcal</span>
              <button class="btn btn-sm btn-ghost icon-btn-head" data-del-meal="${esc(m.id)}" aria-label="Eliminar comida">${icon('x', 14)}</button>
            </div>
          </div>
        `).join('')}
      </section>
    ` : ''}
  `;

  const addFoodToPlate = (food, overrideQty = null, overrideUnit = null) => {
    const existing = plateState.items.find((it) => it.food.id === food.id);
    if (existing) {
      const u = overrideUnit || existing.unit;
      const addAmt = overrideQty ?? foodStepForUnit(u);
      existing.unit = u;
      existing.qty = Math.round((existing.qty + addAmt) * 10) / 10;
      renderDragNutrition(ctx);
      return;
    }
    const unit = overrideUnit || defaultUnitForFood(food);
    const qty = overrideQty ?? defaultQtyForFood(food, unit);
    plateState.items.push({ food, qty: Math.max(0.1, Number(qty) || 1), unit });
    renderDragNutrition(ctx);
  };

  const runUsdaSearch = async () => {
    const pNow = parseQuickFoodInput(plateState.query || '');
    const term = (pNow?.query || plateState.query || '').trim();
    if (term.length < 2) return toast('Escribe al menos 2 letras.');
    plateState.offLoading = true;
    plateState.searchError = null;
    renderDragNutrition(ctx);
    const res = await searchUSDAFoods(term, 8);
    if (res.aborted) return;
    plateState.offLoading = false;
    plateState.usdaDemo = Boolean(res.usingDemoKey);
    plateState.offResults = res.foods || [];
    plateState.searchError = res.error || null;
    plateState.searchSource = res.offline && res.cached
      ? 'offline_cache'
      : (res.cached ? 'usda_cache' : (res.foods?.length ? 'usda_live' : null));
    if (!plateState.offResults.length && !res.error) {
      toast('Sin resultados en USDA para esa búsqueda.');
    }
    renderDragNutrition(ctx);
  };

  // Search input
  document.getElementById('nutQuery')?.addEventListener('input', (e) => {
    plateState.query = e.target.value;
    const caret = e.target.selectionStart;
    renderDragNutrition(ctx);
    const inp = document.getElementById('nutQuery');
    inp?.focus(); inp?.setSelectionRange(caret, caret);
  });
  document.getElementById('nutQuery')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runUsdaSearch(); }
  });
  document.getElementById('nutUsdaBtn')?.addEventListener('click', runUsdaSearch);

  // Open Food Facts search (fallback regional)
  document.getElementById('nutOffBtn')?.addEventListener('click', async () => {
    const pNow = parseQuickFoodInput(plateState.query || '');
    const term = (pNow?.query || plateState.query || '').trim();
    if (term.length < 2) return toast('Escribe al menos 2 letras.');
    plateState.offLoading = true;
    plateState.searchError = null;
    renderDragNutrition(ctx);
    try {
      plateState.usdaDemo = false;
      plateState.offResults = await searchOpenFoodFacts(term);
      plateState.searchSource = plateState.offResults.length ? 'off' : null;
      if (!plateState.offResults.length) toast('Sin resultados en Open Food Facts.');
    } catch {
      plateState.searchSource = null;
      toast('Sin conexión con Open Food Facts.');
    } finally {
      plateState.offLoading = false;
      renderDragNutrition(ctx);
    }
  });

  mainEl.querySelectorAll('[data-off-pick]').forEach((b) => b.addEventListener('click', async () => {
    const f = plateState.offResults[Number(b.dataset.offPick)];
    if (!f) return;
    if (!state.customFoods.some((x) => x.id === f.id)) state.customFoods.unshift(f);
    plateState.offResults = [];
    await saveState();
    const pNow = parseQuickFoodInput(plateState.query || '');
    const usedParsed = Boolean(pNow?.parsed);
    if (usedParsed) plateState.query = '';
    addFoodToPlate(f, usedParsed ? pNow.qty : null, usedParsed ? pNow.unit : null);
    if (usedParsed) toast(`Añadido: ${pNow.qty} ${pNow.unit} ${f.name}`);
    // En segundo plano consulta /v1/food/{fdcId} para obtener porciones reales de USDA
    if (f.source === 'usda_fdc' && f.fdcId && (!f.portions || !f.portions.length)) {
      getUSDAFoodDetail(f.fdcId).then((detail) => {
        if (!detail) return;
        f.portions = detail.portions || f.portions;
        if (detail.unitG) f.unitG = detail.unitG;
        const targetItem = plateState.items.find((it) => it.food.id === f.id);
        if (targetItem) {
          targetItem.food = { ...targetItem.food, unitG: f.unitG, portions: f.portions };
          saveState({ sync: false });
          if (document.getElementById('plateDropzone')) renderDragNutrition(ctx);
        }
      }).catch(() => {});
    }
  }));

  // Click OR Drag onto plate
  const dropzone = document.getElementById('plateDropzone');
  mainEl.querySelectorAll('[data-drag-food]').forEach((el) => {
    const fid = el.dataset.dragFood;
    el.addEventListener('click', () => {
      const fd = allFoods.find((x) => x.id === fid);
      if (!fd) return;
      const pNow = parseQuickFoodInput(plateState.query || '');
      const usedParsed = Boolean(pNow?.parsed);
      if (usedParsed) plateState.query = '';
      addFoodToPlate(fd, usedParsed ? pNow.qty : null, usedParsed ? pNow.unit : null);
      if (usedParsed) toast(`Añadido: ${pNow.qty} ${pNow.unit} ${fd.name}`);
    });
    el.addEventListener('dragstart', (ev) => ev.dataTransfer?.setData('text/plain', fid));
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (ev) => { ev.preventDefault(); dropzone.classList.add('over'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('over'));
    dropzone.addEventListener('drop', (ev) => {
      ev.preventDefault();
      dropzone.classList.remove('over');
      const fid = ev.dataTransfer?.getData('text/plain');
      const fd = allFoods.find((x) => x.id === fid);
      if (fd) addFoodToPlate(fd);
    });
  }

  // Steppers − / +, input numérico directo y cambio de unidad
  mainEl.querySelectorAll('[data-qty-step]').forEach((b) => b.addEventListener('click', () => {
    const [idxStr, dirStr] = b.dataset.qtyStep.split(':');
    const idx = Number(idxStr); const dir = Number(dirStr) || 1;
    const it = plateState.items[idx];
    if (!it) return;
    const step = foodStepForUnit(it.unit);
    const min = it.unit === 'g' || it.unit === 'ml' ? 5 : 0.5;
    it.qty = Math.max(min, Math.round((it.qty + dir * step) * 10) / 10);
    renderDragNutrition(ctx);
  }));
  mainEl.querySelectorAll('[data-qty-input]').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const idx = Number(inp.dataset.qtyInput);
      const it = plateState.items[idx];
      if (!it) return;
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      if (Number.isFinite(v) && v > 0) it.qty = Math.round(v * 10) / 10;
      renderDragNutrition(ctx);
    });
  });
  mainEl.querySelectorAll('[data-unit-pick]').forEach((b) => b.addEventListener('click', () => {
    const [idxStr, nextUnit] = b.dataset.unitPick.split(':');
    const idx = Number(idxStr);
    const it = plateState.items[idx];
    if (!it || it.unit === nextUnit) return;
    const prevG = unitToGrams(it.food, it.qty, it.unit);
    it.unit = nextUnit;
    if (nextUnit === 'g' || nextUnit === 'ml') it.qty = Math.max(5, prevG);
    else it.qty = 1;
    renderDragNutrition(ctx);
  }));

  mainEl.querySelectorAll('[data-rem-ing]').forEach((b) => b.addEventListener('click', () => {
    plateState.items.splice(Number(b.dataset.remIng), 1);
    renderDragNutrition(ctx);
  }));

  mainEl.querySelectorAll('[data-meal-type]').forEach((b) => b.addEventListener('click', () => { plateState.mealType = b.dataset.mealType; renderDragNutrition(ctx); }));
  mainEl.querySelectorAll('[data-cook]').forEach((b) => b.addEventListener('click', () => { plateState.cookId = b.dataset.cook; renderDragNutrition(ctx); }));
  mainEl.querySelectorAll('[data-sauce-chip]').forEach((b) => b.addEventListener('click', () => {
    plateState.sauceType = b.dataset.sauceChip;
    if (plateState.sauceType === 'none') plateState.sauceG = 0;
    else if (!plateState.sauceG) plateState.sauceG = 15;
    renderDragNutrition(ctx);
  }));
  document.getElementById('oilMlSlider')?.addEventListener('input', (e) => {
    plateState.oilMl = Number(e.target.value);
    const lbl = e.target.previousElementSibling?.querySelector('.tabular');
    if (lbl) lbl.innerHTML = `<strong>${plateState.oilMl} ml</strong> · ${Math.round(plateState.oilMl * 8.3)} kcal`;
  });
  document.getElementById('oilMlSlider')?.addEventListener('change', () => renderDragNutrition(ctx));
  document.getElementById('sauceGSlider')?.addEventListener('input', (e) => {
    plateState.sauceG = Number(e.target.value);
    const lbl = e.target.previousElementSibling?.querySelector('.tabular');
    if (lbl) lbl.innerHTML = `<strong>${plateState.sauceG} g</strong> · ${Math.round(plateState.sauceG * sauceMeta.kcalPerG)} kcal`;
  });
  document.getElementById('sauceGSlider')?.addEventListener('change', () => renderDragNutrition(ctx));

  document.getElementById('clearDragPlate')?.addEventListener('click', () => {
    plateState.items = []; plateState.oilMl = 0; plateState.sauceG = 0; plateState.offResults = []; plateState.searchError = null; plateState.searchSource = null; renderDragNutrition(ctx);
  });

  document.getElementById('saveDragPlate')?.addEventListener('click', async () => {
    if (!computedItems.length) return toast('Añade al menos un alimento para armar tu plato.');
    const shareSums = { protein: 0, carb: 0, veg: 0 };
    computedItems.forEach((ci) => { if (ci.third in shareSums) shareSums[ci.third] += ci.grams; });
    const totS = Math.max(1, shareSums.protein + shareSums.carb + shareSums.veg);
    state.meals.push({
      id: 'm_' + Date.now().toString(36),
      date: todayISO(),
      mealType: plateState.mealType,
      cookingId: cookObj.id,
      cookName: `${cookObj.label}${oilMl ? ` · ${oilMl}ml aceite` : ''}${sauceG ? ` · ${sauceG}g salsa` : ''}`,
      kcal: Math.round(kcal),
      p: Math.round(p * 10) / 10,
      c: Math.round(c * 10) / 10,
      g: Math.round(g * 10) / 10,
      f: Math.round(f * 10) / 10,
      shares: {
        protein: Math.round((shareSums.protein / totS) * 100) / 100,
        carb: Math.round((shareSums.carb / totS) * 100) / 100,
        veg: Math.round((shareSums.veg / totS) * 100) / 100
      },
      items: computedItems.map((i) => ({ name: i.food.name, portionLabel: `${i.qty} ${i.unit} (${i.grams} g)`, grams: i.grams, kcal: i.kcal, p: i.p })),
      updatedAt: new Date().toISOString()
    });
    plateState.items = []; plateState.oilMl = 0; plateState.sauceG = 0; plateState.query = ''; plateState.offResults = []; plateState.searchError = null;
    await saveState();
    toast(`Plato guardado (${Math.round(kcal)} kcal).`);
    renderDragNutrition(ctx);
  });

  mainEl.querySelectorAll('[data-del-meal]').forEach((b) => b.addEventListener('click', async () => {
    state.meals = state.meals.filter((m) => m.id !== b.dataset.delMeal);
    await saveState(); renderDragNutrition(ctx);
  }));
}
