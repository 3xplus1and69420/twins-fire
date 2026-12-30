// Vistas minimalistas v2: Hoy limpio, Rutina (Presets + Texto + Voz guiada), Fatiga autoreportada y Nutrición drag-to-plate con ml/g.
import { FOODS_DB } from '../data/foods.js';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, exerciseImageUrl, exerciseGifUrl, exerciseSupportsUnilateral, cacheRoutineMediaOffline } from '../data/exercises-es.js';
import { DAY_NAMES, DAY_FULL, todayISO, todayDayIndex } from './db.js';
import { generateRoutine, generateCustomRoutine, generateSpecialSession, buildEffectiveWeek, estimateSessionMinutes, getAlternatives, computeStreak } from './routine-engine.js';
import { computeTargets, evaluateDayAdvice, searchOpenFoodFacts } from './nutrition-engine.js';
import { renderDynamicPlateSVG } from './charts.js';
import { FATIGUE_LEVELS } from './body-map.js';
import { ROUTINE_PRESETS, VOICE_QUESTIONS, parseNaturalRoutine, parseSpecialSession } from './voice-wizard.js';
import { MASCOT_SVGS, getCooperCue, getHarryNote, detectBobRisk, renderMascotPill } from './mascots.js';

const COOK_TYPES = [
  { id: 'raw',     label: 'Crudo / Hervido / Vapor', kcal: 0 },
  { id: 'grilled', label: 'Plancha / Airfryer / Horno', kcal: 0 },
  { id: 'sauteed', label: 'Salteado', kcal: 0 },
  { id: 'stew',    label: 'Guisado', kcal: 0 },
  { id: 'fried',   label: 'Frito', kcal: 0 }
];

const SAUCE_TYPES = [
  { id: 'light',  label: 'Salsa ligera (tomate/soya)', kcalPerG: 1.4, fatPerG: 0.05 },
  { id: 'mayo',   label: 'Mayonesa / crema',           kcalPerG: 6.5, fatPerG: 0.70 },
  { id: 'butter', label: 'Mantequilla',                kcalPerG: 7.2, fatPerG: 0.81 }
];

const ING_COLORS = ['#2e5ea6', '#d8d4ce', '#cfa06e', '#7ec4a2', '#b85a6f', '#8d8580'];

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
  const kcalPct = Math.min(100, Math.round((totals.kcal / targets.kcal) * 100));
  const protPct = Math.min(100, Math.round((totals.p / targets.proteinG) * 100));
  const cur30 = computePeriodStats(isoDaysAgo(29), t);
  const doneToday = state.workouts.some((w) => w.date === t);
  const dayAdvice = evaluateDayAdvice(totals, targets, state.profile.goal);
  const effWeek = buildEffectiveWeek(state.routine, state.specialOverride, t);
  const todayPlan = effWeek.days[idx];
  const shiftPreview = effWeek.hasSpecial && effWeek.originalTodayFocus && state.specialOverride?.shiftDays !== false && idx < 6
    ? `${effWeek.originalTodayFocus} → ${DAY_FULL[idx + 1]}`
    : '';

  const recoveryBanner = ctx.pendingDraft ? `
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
        <div class="eyebrow">${esc(DAY_FULL[idx])} · Racha ${streak} ${streak === 1 ? 'sesión' : 'sesiones'}</div>
        <h1 class="view-title">Hola, ${esc(state.profile.name)}</h1>
      </div>
      <div class="row">
        <button class="btn btn-primary" id="homeGoWorkout">${doneToday ? '+ Otra sesión' : 'Entrenar hoy'}</button>
        <button class="btn btn-amber" id="homeGoMeal">+ Plato</button>
      </div>
    </div>

    <section class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:6px">
        <span>Sesión especial de hoy</span>
        ${effWeek.hasSpecial ? '<span class="badge">Especial · Plantilla intacta</span>' : '<span class="small dim">No altera tu rutina</span>'}
      </div>
      <form id="specialSessionForm" class="stack" style="gap:8px">
        <div class="voice-bar">
          <input id="specialInp" type="text" placeholder='Ej: "Hoy quiero hacer espalda, 40 min"' style="flex:1" autocomplete="off">
          <button type="submit" class="btn btn-primary" style="min-height:44px">Generar</button>
        </div>
        <label class="row small muted" style="gap:8px;cursor:pointer;align-items:center">
          <input type="checkbox" id="specialShiftChk" checked style="width:18px;height:18px;min-height:18px">
          <span>Correr los demás días (+1 día${todayPlan?.active && !effWeek.hasSpecial && idx < 6 ? `: ${esc(todayPlan.focus)} pasa a ${DAY_FULL[idx + 1]}` : ''})</span>
        </label>
      </form>
      ${effWeek.hasSpecial ? `
        <div class="row-between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border-hairline);flex-wrap:wrap;gap:8px">
          <div class="small">
            <strong>Hoy: ${esc(todayPlan?.focus || '')}</strong> (${todayPlan?.exercises?.length || 0} ej.)
            ${shiftPreview ? `<span class="muted"> · ${esc(shiftPreview)}</span>` : ''}
            ${effWeek.overflowNote ? `<div class="dim" style="margin-top:2px">${esc(effWeek.overflowNote)}</div>` : ''}
          </div>
          <div class="row" style="gap:6px">
            <button class="btn btn-sm btn-ghost" id="editSpecialFullBtn">Editar completo</button>
            <button class="btn btn-sm btn-primary" id="startSpecialBtn">Entrenar</button>
            <button class="btn btn-sm btn-ghost" id="clearSpecialBtn">Restablecer</button>
          </div>
        </div>
      ` : ''}
      <details class="science-box" id="specialFormDetails" style="margin-top:10px">
        <summary>Formulario completo de sesión especial <span class="small dim">(tiempo, enfoque, grupos)</span></summary>
        <div class="stack" style="gap:10px;margin-top:10px">
          <div class="grid-2" style="gap:8px">
            <label class="field">Duración (min)
              <input id="spMinInp" type="number" min="15" max="90" step="5" value="${Number(state.specialOverride?.specialDay?.plannedMinutes) || 40}">
            </label>
            <label class="field">Enfoque equipo
              <select id="spFocusEq">
                <option value="balanced">Balanceado</option>
                <option value="machine">Máquina / Polea</option>
                <option value="calisthenics">Calistenia</option>
                <option value="dumbbell">Mancuerna</option>
                <option value="barbell">Barra</option>
                <option value="cardio">Cardio</option>
              </select>
            </label>
          </div>
          <div>
            <div class="field-lbl" style="margin-bottom:6px">Grupos musculares de hoy (cantidad exacta)</div>
            <div class="mq-grid">
              ${[['chest','Pecho'],['back','Espalda'],['shoulders','Hombros'],['arms','Brazos'],['legs','Pierna'],['core','Core'],['cardio','Cardio']].map(([k,lbl]) => `
                <div class="mq-row">
                  <span class="small">${lbl}</span>
                  <div class="row" style="gap:4px;flex-wrap:nowrap">
                    <button type="button" class="mq-step-btn" data-sp-g="${k}" data-dir="-1">−</button>
                    <strong class="tabular" id="spCnt_${k}" style="min-width:18px;text-align:center">${k === 'back' ? 2 : 0}</strong>
                    <button type="button" class="mq-step-btn" data-sp-g="${k}" data-dir="1">+</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
          <button type="button" class="btn btn-primary" style="width:100%;min-height:44px" id="spCustomBuildBtn">Armar sesión especial con estos datos</button>
        </div>
      </details>
    </section>

    ${!state.routine && !effWeek.hasSpecial ? `
      <section class="card card-tight row-between" style="margin-bottom:16px;flex-wrap:wrap;gap:10px">
        <div>
          <strong style="font-size:15px">Aún no tienes rutina semanal</strong>
          <div class="small muted">Cada cuenta empieza limpia para que armes la tuya por texto, voz o con una sesión especial.</div>
        </div>
        <button class="btn btn-primary" id="homeBuildRoutine">Armar mi rutina</button>
      </section>
    ` : ''}

    <section class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:6px"><span>Esta semana</span><span class="small dim">Toca un día para entrenar</span></div>
      <div class="week-rings">${renderWeekRingsHTML()}</div>
    </section>

    <div class="grid-3" style="margin-bottom:16px">
      <div class="card card-tight">
        <div class="kpi-label">Calorías hoy</div>
        <div class="kpi-val">${Math.round(totals.kcal)}<span class="kpi-unit">/ ${targets.kcal}</span></div>
        <div class="bar amber" style="margin-top:9px"><i style="width:${kcalPct}%"></i></div>
      </div>
      <div class="card card-tight">
        <div class="kpi-label">Proteína hoy</div>
        <div class="kpi-val">${Math.round(totals.p)}<span class="kpi-unit">/ ${targets.proteinG} g</span></div>
        <div class="bar" style="margin-top:9px"><i style="width:${protPct}%"></i></div>
      </div>
      <div class="card card-tight">
        <div class="kpi-label">Agua / Café</div>
        <div class="row-between">
          <div class="kpi-val">${waterCups}<span class="kpi-unit">vasos</span></div>
          <div class="row" style="gap:6px">
            <button class="btn btn-sm btn-ghost" id="waterMinus">−</button>
            <button class="btn btn-sm" id="waterPlus">+1</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:8px">
        <span>Dudas, biomecánica y ciencia</span>
        <button type="button" class="btn btn-sm btn-ghost" id="homeOpenDoubts">Abrir guía</button>
      </div>
      <div class="grid-3 doubts-chars">
        <button type="button" class="char-card" data-home-doubt="cooper">
          <span class="char-avatar">${MASCOT_SVGS.cooper}</span>
          <div style="text-align:left"><strong>Cooper</strong><div class="small muted">Técnica y GIFs</div></div>
        </button>
        <button type="button" class="char-card" data-home-doubt="harry">
          <span class="char-avatar">${MASCOT_SVGS.harry}</span>
          <div style="text-align:left"><strong>Harry Truman</strong><div class="small muted">Ciencia / PubMed</div></div>
        </button>
        <button type="button" class="char-card" data-home-doubt="bob">
          <span class="char-avatar">${MASCOT_SVGS.bob}</span>
          <div style="text-align:left"><strong>Bob</strong><div class="small muted">Alertas y riesgo</div></div>
        </button>
      </div>
    </div>

    <div class="card card-tight">
      <div class="advice-item ${dayAdvice[0]?.level || 'info'}" style="border-left-color:var(--crimson-bright)">${esc(dayAdvice[0]?.text || '')}</div>
    </div>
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

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <div class="eyebrow">TWINS FIRE // TU SEMANA</div>
        <h1 class="view-title">Rutina</h1>
        <p class="view-sub">Elige un plan listo, escribe qué buscas o cuéntalo por voz.</p>
      </div>
      <span class="badge amber">${targets.kcal} kcal · ${targets.proteinG}g P</span>
    </div>

    <div class="master-detail">
      <div>
        <!-- 1. Texto o voz guiada -->
        <section class="card stack" style="margin-bottom:14px">
          <div class="card-title"><span>Crear rutina rápida</span><span class="small dim">Voz o texto</span></div>
          <div class="voice-bar">
            <button class="voice-btn" id="voiceWizardBtn" title="Hablar y responder 4 preguntas rápidas" aria-label="Entrevista por voz">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/></svg>
            </button>
            <input id="nlpInput" placeholder='Ej: "Lun, mié y vie, 35 min"' style="flex:1">
            <button class="btn btn-primary" id="nlpApplyBtn">Crear</button>
          </div>
        </section>

        <!-- 1.5 Mini cuestionario del generador (tiempo, enfoque y ejercicios por grupo) -->
        <details class="science-box" id="miniQuizDetails" style="margin-bottom:14px" ${mqOpen ? 'open' : ''}>
          <summary>Mini cuestionario del generador <span class="small dim">(tiempo, enfoque, grupos)</span></summary>
          <div class="stack" style="gap:12px;margin-top:10px">
            <div class="ob-slider-wrap">
              <div class="row-between">
                <span class="field-lbl">Tiempo por sesión</span>
                <strong class="ob-slider-val tabular" id="mqMinVal">${mqDefaults.minutes} min</strong>
              </div>
              <div class="ob-slider-row">
                <button type="button" class="nudge-btn ob-nudge" id="mqMinSub" aria-label="Restar 5 minutos">−</button>
                <input type="range" class="syc-slider ob-range" id="mqMinRange" min="20" max="90" step="5" value="${mqDefaults.minutes}" style="--pct:${mqPct.toFixed(1)}%">
                <button type="button" class="nudge-btn ob-nudge" id="mqMinAdd" aria-label="Sumar 5 minutos">+</button>
              </div>
            </div>

            <div>
              <div class="field-lbl" style="margin-bottom:6px">Días de entrenamiento</div>
              <div class="ob-chips">
                ${DAY_NAMES.map((dn, i) => `<button type="button" class="chip ${mqDefaults.activeDays.includes(i) ? 'active' : ''}" data-mq-day="${i}" style="min-height:40px;padding:6px 10px">${dn}</button>`).join('')}
              </div>
            </div>

            <div>
              <div class="field-lbl" style="margin-bottom:6px">Enfoque principal</div>
              <div class="ob-chips">
                ${MQ_FOCUS.map(([val, lbl]) => `<button type="button" class="chip ${mqDefaults.focusEquipment === val ? 'active' : ''}" data-mq-focus="${val}" style="min-height:40px;padding:6px 10px">${lbl}</button>`).join('')}
              </div>
            </div>

            <div>
              <div class="field-lbl" style="margin-bottom:6px">Ejercicios por grupo muscular (semanal)</div>
              <div class="mq-grid">
                ${MQ_GROUPS.map(([k, lbl]) => `
                  <div class="mq-row">
                    <span class="small">${lbl}</span>
                    <div class="row" style="gap:4px;flex-wrap:nowrap">
                      <button type="button" class="mq-step-btn" data-mq-g="${k}" data-dir="-1" aria-label="Menos ${lbl}">−</button>
                      <strong class="tabular" id="mqCnt_${k}" style="min-width:18px;text-align:center">${mqDefaults.muscleCounts[k]}</strong>
                      <button type="button" class="mq-step-btn" data-mq-g="${k}" data-dir="1" aria-label="Más ${lbl}">+</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <button type="button" class="btn btn-primary" style="width:100%;min-height:46px" id="mqBuildBtn">Generar rutina a medida</button>
          </div>
        </details>

        <!-- 2. Plantillas opcionales colapsadas (no predefinidas por defecto) -->
        <details class="science-box" style="margin-bottom:14px">
          <summary>Plantillas base opcionales <span class="small dim">(elegir solo si quieres)</span></summary>
          <div class="preset-grid" style="margin-top:10px">
            ${ROUTINE_PRESETS.map((pr) => `
              <button class="preset-card" data-preset="${pr.id}">
                <strong>${esc(pr.title)}</strong>
                <span>${esc(pr.desc)}</span>
              </button>
            `).join('')}
          </div>
        </details>
      </div>

      <div>
        <!-- 3. Tu semana actual (muestra vista efectiva si hay sesión especial) -->
        ${state.routine || effWeek.hasSpecial ? `
          <section class="card stack" style="margin-bottom:14px">
            <div class="card-title">
              <span>${effWeek.hasSpecial ? 'Esta semana (ajustada)' : `Tu semana (${state.routine.days.filter((d) => d.active).length} días)`}</span>
              <div class="row" style="gap:6px">
                <button class="btn btn-sm btn-ghost" id="cacheMediaBtn" title="Guardar imágenes y GIFs para entrenar sin señal">Offline</button>
                ${effWeek.hasSpecial ? '<button class="btn btn-sm btn-ghost" id="rtClearSpecial">Restablecer</button>' : ''}
                ${state.routine ? `<button class="btn btn-sm btn-ghost" id="regenVarBtn">Bloque ${state.routine.blockLabel === 'B' ? 'A' : 'B'}</button>` : ''}
              </div>
            </div>
            ${effWeek.hasSpecial ? `
              <div class="small muted">
                Sesión especial activa hoy. Tu plantilla base está intacta${effWeek.overflowNote ? ` · ${esc(effWeek.overflowNote)}` : ''}.
              </div>
            ` : ''}
            ${state.routine?.scienceMeta ? (() => {
              const sm = state.routine.scienceMeta;
              const eqLabels = { machine: 'Máquina/Polea', barbell: 'Barra', dumbbell: 'Mancuerna', calisthenics: 'Calistenia', cardio: 'Cardio' };
              return `
                <details class="science-box" id="scienceDetails" ${sciOpen ? 'open' : ''}>
                  <summary>Base científica · ${esc(sm.goalLabel)} · Bloque ${esc(sm.blockLabel || 'A')} <span class="small dim">(ver)</span></summary>
                  <div class="science-body">
                    <div class="small" style="margin-bottom:6px">${renderMascotPill('harry', 'Evidencia aplicada', getHarryNote({ compound: true, rest: 90 }, p), esc, { open: true })}</div>
                    <div class="small"><strong>Estructura:</strong> ${esc(sm.splitReason)}</div>
                    <div class="small tabular"><strong>Prescripción:</strong> ${esc(sm.repRange)} · ~${sm.totalWeeklySets} series efectivas/sem</div>
                    <div class="small"><strong>Equipo real:</strong> ${(sm.equipmentUsed || []).map((e) => esc(eqLabels[e] || e)).join(', ')}</div>
                    ${sm.includedPreferences?.length ? `<div class="small" style="color:var(--accent-text,#78a6e8)"><strong>Incluido por ti:</strong> ${sm.includedPreferences.map((n) => esc(n)).join(', ')}</div>` : ''}
                    ${sm.safetyWarnings?.map((w) => `<div class="ob-alert" style="font-size:11.5px;padding:8px 10px">${esc(w)}</div>`).join('') || ''}
                    ${sm.clinicalNotes?.map((n) => `<div class="small muted">• ${esc(n)}</div>`).join('') || ''}
                    <div class="small dim" style="padding-top:6px;border-top:1px solid var(--border-hairline);display:flex;flex-direction:column;gap:4px">
                      ${(sm.sources || []).map((s) => `<div>— ${esc(s)}</div>`).join('')}
                    </div>
                    ${sm.portals?.length ? `
                      <div class="row" style="gap:6px;padding-top:6px">
                        ${sm.portals.map((pt) => `<a class="chip" style="padding:6px 12px;font-size:11.5px;text-decoration:none;display:inline-flex;align-items:center" href="${esc(pt.url)}" target="_blank" rel="noopener noreferrer">${esc(pt.name)} ↗</a>`).join('')}
                      </div>
                    ` : ''}
                  </div>
                </details>
              `;
            })() : ''}
            <div class="day-strip">
              ${effWeek.days.map((d, i) => `
                <button class="day-pill ${selectedDayIdx === i ? 'selected' : ''} ${i === todayDayIndex() ? 'today' : ''}" data-sel-day="${i}">
                  <div class="d-name">${DAY_NAMES[i]}</div>
                  <div class="d-focus">${esc(d.active ? d.focus : 'Desc.')}</div>
                  <div class="d-min">${d.active ? (d.isSpecial ? 'Esp.' : (d.shiftedFrom ? `← ${d.shiftedFrom}` : `${d.estimatedMinutes || d.plannedMinutes}m`)) : '—'}</div>
                </button>
              `).join('')}
            </div>
            ${(() => {
              const day = effWeek.days[selectedDayIdx];
              if (!day || !day.active || !day.exercises?.length) {
                return `
                  <div class="empty small" style="padding:14px 0">
                    ${DAY_FULL[selectedDayIdx]} · Sin ejercicios asignados.
                    <div style="margin-top:10px">
                      <button type="button" class="btn btn-sm btn-primary" id="addExToDayBtn">+ Añadir ejercicio</button>
                    </div>
                  </div>
                `;
              }
              return `
                <div class="row-between" style="flex-wrap:wrap;gap:8px">
                  <strong style="font-size:15px">${esc(day.dayName)} · ${esc(day.focus)} <span class="small muted tabular">(${day.estimatedMinutes || day.plannedMinutes} min)</span></strong>
                  <div class="row" style="gap:8px;flex-wrap:nowrap">
                    <div class="notion-view-toggle" role="group" aria-label="Vista de ejercicios">
                      <button type="button" data-rt-mode="cards" class="${viewMode === 'cards' ? 'active' : ''}">Tarjetas</button>
                      <button type="button" data-rt-mode="table" class="${viewMode === 'table' ? 'active' : ''}">Tabla</button>
                    </div>
                    <button class="btn btn-sm btn-primary" id="trainThisDayBtn">Entrenar</button>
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
                              <td><strong>${esc(ex.n)}</strong>${ex.preferred ? ' <span class="badge crimson">Elegido</span>' : ''}</td>
                              <td class="muted">${esc(eqMap[ex.e] || ex.e)}</td>
                              <td class="tabular">${ex.cardio ? `${ex.targetReps} min` : `${ex.targetSets}×${ex.targetReps}`}</td>
                              <td class="tabular muted">${ex.rest ? `${ex.rest}s` : '—'}</td>
                              <td style="text-align:right;white-space:nowrap">
                                <button class="btn btn-sm btn-ghost" data-swap-ex="${ei}" aria-label="Cambiar ${esc(ex.n)}">⇄</button>
                                <button class="btn btn-sm btn-danger" data-del-ex="${ei}" aria-label="Eliminar ${esc(ex.n)}">✕</button>
                              </td>
                            </tr>
                          `;
                        }).join('')}
                      </tbody>
                    </table>
                  </div>
                ` : `
                <div class="ex-visual-grid">
                  ${day.exercises.map((ex, ei) => {
                    const eqMap = { machine: 'Máquina / Polea', barbell: 'Barra', dumbbell: 'Mancuerna', calisthenics: 'Calistenia', cardio: 'Cardio' };
                    const gifUrl = exerciseGifUrl(ex.id);
                    const thumbUrl = exerciseImageUrl(ex.id);
                    const canUni = !ex.cardio && !ex.timed && exerciseSupportsUnilateral(ex.id);
                    const isUni = ex.laterality === 'unilateral';
                    const bob = detectBobRisk(ex, null, p, null);
                    return `
                      <div class="ex-visual-card">
                        <div class="ex-visual-media" data-gif-toggle="${ei}">
                          <img src="${thumbUrl}" data-thumb="${thumbUrl}" data-gif="${gifUrl}" data-playing="0" alt="${esc(ex.n)}" loading="lazy" decoding="async" onerror="this.style.opacity='0.18'">
                          ${gifUrl ? '<span class="ex-gif-pill">GIF</span>' : ''}
                          ${ex.preferred ? '<span class="ex-pref-pill">Elegido por ti</span>' : ''}
                        </div>
                        <div class="ex-visual-body">
                          <div class="ex-visual-title">${esc(ex.n)}</div>
                          <div class="small muted">${esc(eqMap[ex.e] || ex.e)}${ex.rest ? ` · desc. ${ex.rest}s` : ''}${isUni ? ' · L/R' : ''}</div>
                          <div class="row-between" style="margin-top:6px;gap:6px;flex-wrap:wrap">
                            <span class="badge ${ex.preferred ? 'crimson' : ''}">${ex.cardio ? `${ex.targetReps} min` : `${ex.targetSets}×${ex.targetReps}`}</span>
                            <div class="row" style="gap:4px;flex-wrap:nowrap">
                              ${canUni ? `<button type="button" class="btn btn-sm ${isUni ? 'btn-primary' : 'btn-ghost'}" data-uni-ex="${ei}" aria-label="Alternar unilateral ${esc(ex.n)}">L/R</button>` : ''}
                              <button type="button" class="btn btn-sm btn-ghost" data-swap-ex="${ei}" aria-label="Cambiar ${esc(ex.n)}">⇄</button>
                              <button type="button" class="btn btn-sm btn-danger" data-del-ex="${ei}" aria-label="Eliminar ${esc(ex.n)}">✕</button>
                            </div>
                          </div>
                          ${renderMascotPill('cooper', 'Ver técnica', getCooperCue(ex, { isUnilateral: isUni }), esc)}
                          ${bob ? renderMascotPill('bob', bob.title, bob.message, esc, { open: true }) : ''}
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                `}
                <button type="button" class="btn btn-ghost" style="width:100%;min-height:44px;margin-top:4px" id="addExToDayBtn">+ Añadir ejercicio</button>
              `;
            })()}
          </section>
        ` : `
          <div class="card empty stack" style="gap:10px;align-items:center">
            <div>Aún no tienes rutina guardada. Usa el mini cuestionario, escribe o habla, o añade ejercicios manualmente.</div>
            <button type="button" class="btn btn-primary" id="addExToDayBtn">+ Añadir primer ejercicio al ${DAY_FULL[selectedDayIdx]}</button>
          </div>
        `}
      </div>
    </div>

    <!-- 4. Ajustes finos colapsables -->
    <div style="text-align:center">
      <button class="btn btn-sm btn-ghost" id="toggleAdvRoutine">${showAdvanced ? 'Ocultar ajustes finos' : 'Ajustar datos personales (opcional)'}</button>
    </div>
    ${showAdvanced ? `
      <section class="card stack" style="margin-top:12px">
        <div class="grid-4" style="gap:10px">
          <label class="field">Peso (kg)<input id="profWeight" type="number" value="${p.weightKg}"></label>
          <label class="field">Altura (cm)<input id="profHeight" type="number" value="${p.heightCm}"></label>
          <label class="field">Edad<input id="profAge" type="number" value="${p.age}"></label>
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
}

// ==================== NUTRICIÓN: 1 BUSCADOR + DRAG-TO-PLATE + ML/G ====================
export function renderDragNutrition(ctx) {
  const { mainEl, state, esc, saveState, toast, getTodayMeals, getDayNutritionTotals, plateState } = ctx;
  const targets = computeTargets(state.profile);
  const allFoods = [...FOODS_DB, ...(state.customFoods || [])];
  const q = (plateState.query || '').trim().toLowerCase();
  const matches = q
    ? allFoods.filter((f) => f.name.toLowerCase().includes(q)).slice(0, 8)
    : allFoods.filter((f) => ['arepa', 'chicken_breast', 'white_rice', 'eggs', 'black_beans', 'salad_mix', 'plantain_ripe', 'avocado'].includes(f.id));

  // Cálculo exacto por porcentaje del plato (base plato estándar ≈ 450 g equivalentes)
  const PLATE_REF_G = 450;
  const usedPct = plateState.items.reduce((a, it) => a + (Number(it.pct) || 0), 0);
  const remainPct = Math.max(0, 100 - usedPct);

  const sauceMeta = SAUCE_TYPES.find((s) => s.id === plateState.sauceType) || SAUCE_TYPES[0];
  const oilMl = Number(plateState.oilMl) || 0;
  const sauceG = Number(plateState.sauceG) || 0;
  const oilKcal = Math.round(oilMl * 8.3);
  const oilFat = Math.round(oilMl * 0.92 * 10) / 10;
  const sauceKcal = Math.round(sauceG * sauceMeta.kcalPerG);
  const sauceFat = Math.round(sauceG * sauceMeta.fatPerG * 10) / 10;

  let kcal = oilKcal + sauceKcal;
  let p = 0; let c = 0; let g = oilFat + sauceFat; let f = 0;
  const computedItems = plateState.items.map((it, idx) => {
    const grams = Math.round(((it.pct || 0) / 100) * PLATE_REF_G);
    const ratio = grams / 100;
    const ik = Math.round((it.food.kcal || 0) * ratio);
    const ip = Math.round((it.food.p || 0) * ratio * 10) / 10;
    const ic = Math.round((it.food.c || 0) * ratio * 10) / 10;
    const ig = Math.round((it.food.g || 0) * ratio * 10) / 10;
    const ifi = Math.round((it.food.f || 0) * ratio * 10) / 10;
    kcal += ik; p += ip; c += ic; g += ig; f += ifi;
    return { ...it, grams, kcal: ik, p: ip, color: ING_COLORS[idx % ING_COLORS.length] };
  });

  const dayMeals = getTodayMeals();
  const dayTotals = getDayNutritionTotals(todayISO());
  const cookObj = COOK_TYPES.find((x) => x.id === plateState.cookId) || COOK_TYPES[1];

  const tip = (() => {
    if (!computedItems.length) return 'Busca un alimento y arrástralo (o tócalo) dentro del plato.';
    if (oilMl >= 20) return `El aceite (${oilMl} ml) suma ~${oilKcal} kcal. Si buscas perder grasa, intenta bajarlo a 5–10 ml o usar plancha/airfryer.`;
    if (p < 22) return `Proteína baja en este plato (${Math.round(p)} g). Arrastra pollo, huevo, atún o carne para equilibrarlo.`;
    if (state.profile.goal === 'lose' && kcal > 650) return `Plato alto (${kcal} kcal) para pérdida de grasa. Reduce un poco los carbos o el aceite.`;
    if (state.profile.goal === 'gain' && kcal < 450) return `Plato ligero (${kcal} kcal) para ganar masa. Sube un poco el % de carbohidrato.`;
    return `Plato equilibrado: ${kcal} kcal · ${Math.round(p)} g de proteína.`;
  })();

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <div class="eyebrow">TWINS FIRE // PLATO INTERACTIVO</div>
        <h1 class="view-title">Nutrición</h1>
        <p class="view-sub">Meta hoy: ${Math.round(dayTotals.kcal)} / ${targets.kcal} kcal · ${Math.round(dayTotals.p)} / ${targets.proteinG} g P</p>
      </div>
      <select id="mealTypeSel" style="width:140px">
        ${['Desayuno', 'Almuerzo', 'Cena', 'Snack'].map((m) => `<option ${plateState.mealType === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
    </div>

    <section class="card stack" style="max-width:740px;margin:0 auto 16px">
      <!-- 1. Único buscador limpio -->
      <div class="row" style="gap:8px;flex-wrap:nowrap">
        <input id="nutQuery" placeholder="Busca un alimento (ej. arepa, pollo, ensalada)..." value="${esc(plateState.query)}" style="flex:1">
        <button class="btn btn-sm btn-ghost" id="nutOffBtn">${plateState.offLoading ? '...' : 'Online'}</button>
      </div>

      <!-- Chips arrastrables (o 1 toque en móvil) -->
      <div class="drag-foods">
        ${matches.map((fd) => `
          <button class="drag-food" draggable="true" data-drag-food="${esc(fd.id)}" title="Arrástralo al plato o tócalo">
            <span>+ ${esc(fd.name)}</span>
          </button>
        `).join('')}
      </div>

      ${plateState.offResults.length ? `
        <div class="small muted">Open Food Facts (toca para agregar):</div>
        <div class="drag-foods">
          ${plateState.offResults.map((fd, i) => `
            <button class="drag-food" style="border-color:rgba(207,160,110,0.55)" data-off-pick="${i}">+ ${esc(fd.name)} (${fd.kcal})</button>
          `).join('')}
        </div>
      ` : ''}

      <!-- 2. El plato (dropzone + gráfico circular vivo) -->
      <div class="plate-dropzone" id="plateDropzone">
        ${renderDynamicPlateSVG(computedItems.map((it) => ({ name: it.food.name, pct: it.pct, color: it.color })))}
        <div class="mono muted" style="margin-top:8px">
          <strong style="color:var(--bone);font-size:18px">${kcal} kcal</strong> · P ${Math.round(p)}g · C ${Math.round(c)}g · G ${Math.round(g)}g
        </div>
        ${remainPct > 0 ? `<div class="small dim" style="margin-top:3px">Espacio libre en el plato: ${remainPct}% · Arrastra aquí o toca un alimento</div>` : `<div class="small" style="color:var(--amber);margin-top:3px">Plato al 100% — ajusta un slider si quieres añadir otro.</div>`}
      </div>

      <!-- 3. Sliders por ingrediente (respetan automáticamente el espacio restante!) -->
      ${computedItems.length ? `
        <div class="stack" style="gap:8px">
          ${computedItems.map((it, idx) => {
            const others = usedPct - it.pct;
            const maxForThis = Math.max(it.pct, 100 - others);
            return `
              <div class="ing-row">
                <div class="row-between">
                  <div class="row" style="gap:8px">
                    <span class="swatch" style="background:${it.color};border-radius:3px"></span>
                    <strong>${esc(it.food.name)}</strong>
                    <span class="small muted">~${it.grams} g · ${it.kcal} kcal</span>
                  </div>
                  <div class="row" style="gap:8px">
                    <span class="mono" style="color:var(--bone)">${it.pct}%</span>
                    <button class="btn btn-sm btn-ghost" data-rem-ing="${idx}" style="padding:3px 7px">✕</button>
                  </div>
                </div>
                <input type="range" min="5" max="${maxForThis}" step="5" value="${it.pct}" data-ing-slider="${idx}">
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <!-- 4. Cocción + Aceite (ml) + Salsas (g) exactos -->
      <div class="stack" style="gap:10px;padding-top:10px;border-top:1px solid var(--border)">
        <div>
          <div class="kpi-label" style="margin-bottom:6px">Cómo fue cocinado</div>
          <div class="row" style="gap:6px">
            ${COOK_TYPES.map((ck) => `<button class="chip ${plateState.cookId === ck.id ? 'active' : ''}" data-cook="${ck.id}">${ck.label}</button>`).join('')}
          </div>
        </div>
        <div class="grid-2" style="gap:12px">
          <div class="ing-row">
            <div class="row-between">
              <span class="small muted">Aceite</span>
              <span class="mono"><strong>${oilMl} ml</strong> · ${oilKcal} kcal</span>
            </div>
            <input type="range" id="oilMlSlider" min="0" max="60" step="5" value="${oilMl}">
          </div>
          <div class="ing-row">
            <div class="row-between">
              <select id="sauceTypeSel" style="width:auto;padding:3px 6px;font-size:11.5px;border-color:transparent;background:transparent">
                ${SAUCE_TYPES.map((s) => `<option value="${s.id}" ${plateState.sauceType === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
              <span class="mono"><strong>${sauceG} g</strong> · ${sauceKcal} kcal</span>
            </div>
            <input type="range" id="sauceGSlider" min="0" max="80" step="5" value="${sauceG}">
          </div>
        </div>
      </div>

      <div class="advice-item" style="border-left-color:var(--crimson-bright)">${esc(tip)}</div>

      <div class="row">
        <button class="btn btn-primary" style="flex:1" id="saveDragPlate">Guardar plato (${kcal} kcal)</button>
        <button class="btn btn-ghost" id="clearDragPlate">Limpiar</button>
      </div>
    </section>

    ${dayMeals.length ? `
      <section class="card stack" style="max-width:740px;margin:0 auto">
        <div class="card-title"><span>Comidas de hoy</span><span class="small muted">${Math.round(dayTotals.kcal)} kcal</span></div>
        ${dayMeals.slice().reverse().map((m) => `
          <div class="list-item">
            <div>
              <strong>${esc(m.mealType)}</strong> <span class="small dim">· ${esc(m.cookName || '')}</span>
              <div class="small muted">${(m.items || []).map((i) => `${esc(i.name)} (${i.portionLabel})`).join(', ')}</div>
            </div>
            <div class="row" style="gap:6px">
              <span class="badge amber">${m.kcal} kcal</span>
              <button class="btn btn-sm btn-ghost" data-del-meal="${esc(m.id)}">✕</button>
            </div>
          </div>
        `).join('')}
      </section>
    ` : ''}
  `;

  const addFoodToPlate = (food) => {
    const used = plateState.items.reduce((a, it) => a + (Number(it.pct) || 0), 0);
    const rem = 100 - used;
    if (rem <= 0) return toast('El plato ya está al 100%. Baja un slider para añadir otro ingrediente.');
    if (plateState.items.some((it) => it.food.id === food.id)) return toast(`${food.name} ya está en el plato.`);
    const give = Math.min(35, rem);
    const snap = Math.max(5, Math.round(give / 5) * 5);
    plateState.items.push({ food, pct: Math.min(snap, rem) });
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

  // Open Food Facts search
  document.getElementById('nutOffBtn')?.addEventListener('click', async () => {
    if ((plateState.query || '').trim().length < 2) return toast('Escribe al menos 2 letras.');
    plateState.offLoading = true; renderDragNutrition(ctx);
    try {
      plateState.offResults = await searchOpenFoodFacts(plateState.query);
      if (!plateState.offResults.length) toast('Sin resultados en Open Food Facts.');
    } catch { toast('Sin conexión a Open Food Facts.'); }
    finally { plateState.offLoading = false; renderDragNutrition(ctx); }
  });

  mainEl.querySelectorAll('[data-off-pick]').forEach((b) => b.addEventListener('click', async () => {
    const f = plateState.offResults[Number(b.dataset.offPick)];
    if (!f) return;
    if (!state.customFoods.some((x) => x.id === f.id)) state.customFoods.unshift(f);
    plateState.offResults = [];
    await saveState();
    addFoodToPlate(f);
  }));

  // Click OR Drag onto plate!
  const dropzone = document.getElementById('plateDropzone');
  mainEl.querySelectorAll('[data-drag-food]').forEach((el) => {
    const fid = el.dataset.dragFood;
    el.addEventListener('click', () => {
      const f = allFoods.find((x) => x.id === fid);
      if (f) addFoodToPlate(f);
    });
    el.addEventListener('dragstart', (ev) => {
      ev.dataTransfer?.setData('text/plain', fid);
    });
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (ev) => { ev.preventDefault(); dropzone.classList.add('over'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('over'));
    dropzone.addEventListener('drop', (ev) => {
      ev.preventDefault();
      dropzone.classList.remove('over');
      const fid = ev.dataTransfer?.getData('text/plain');
      const f = allFoods.find((x) => x.id === fid);
      if (f) addFoodToPlate(f);
    });
  }

  // Ingredient sliders (strictly bounded by remaining plate space!)
  mainEl.querySelectorAll('[data-ing-slider]').forEach((sl) => {
    sl.addEventListener('input', (e) => {
      const idx = Number(sl.dataset.ingSlider);
      const others = plateState.items.reduce((a, it, i) => (i === idx ? a : a + it.pct), 0);
      plateState.items[idx].pct = Math.min(100 - others, Math.max(5, Number(e.target.value)));
    });
    sl.addEventListener('change', () => renderDragNutrition(ctx));
  });

  mainEl.querySelectorAll('[data-rem-ing]').forEach((b) => b.addEventListener('click', () => {
    plateState.items.splice(Number(b.dataset.remIng), 1);
    renderDragNutrition(ctx);
  }));

  document.getElementById('mealTypeSel')?.addEventListener('change', (e) => { plateState.mealType = e.target.value; });
  mainEl.querySelectorAll('[data-cook]').forEach((b) => b.addEventListener('click', () => { plateState.cookId = b.dataset.cook; renderDragNutrition(ctx); }));
  // Oil & Sauce live DOM readout during drag, redraw on release for buttery 60fps sliding!
  document.getElementById('oilMlSlider')?.addEventListener('input', (e) => {
    plateState.oilMl = Number(e.target.value);
    const lbl = e.target.previousElementSibling?.querySelector('.mono');
    if (lbl) lbl.innerHTML = `<strong>${plateState.oilMl} ml</strong> · ${Math.round(plateState.oilMl * 8.3)} kcal`;
  });
  document.getElementById('oilMlSlider')?.addEventListener('change', () => renderDragNutrition(ctx));
  document.getElementById('sauceGSlider')?.addEventListener('input', (e) => {
    plateState.sauceG = Number(e.target.value);
    const lbl = e.target.previousElementSibling?.querySelector('.mono');
    if (lbl) lbl.innerHTML = `<strong>${plateState.sauceG} g</strong> · ${Math.round(plateState.sauceG * sauceMeta.kcalPerG)} kcal`;
  });
  document.getElementById('sauceGSlider')?.addEventListener('change', () => renderDragNutrition(ctx));
  document.getElementById('sauceTypeSel')?.addEventListener('change', (e) => { plateState.sauceType = e.target.value; renderDragNutrition(ctx); });

  document.getElementById('clearDragPlate')?.addEventListener('click', () => {
    plateState.items = []; plateState.oilMl = 0; plateState.sauceG = 0; renderDragNutrition(ctx);
  });

  document.getElementById('saveDragPlate')?.addEventListener('click', async () => {
    if (!computedItems.length) return toast('Arrastra o toca al menos un alimento para armar tu plato.');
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
      shares: { protein: 0.33, carb: 0.33, veg: 0.34 },
      items: computedItems.map((i) => ({ name: i.food.name, portionLabel: `${i.pct}% (~${i.grams}g)`, grams: i.grams, kcal: i.kcal, p: i.p })),
      updatedAt: new Date().toISOString()
    });
    plateState.items = []; plateState.oilMl = 0; plateState.sauceG = 0; plateState.query = '';
    await saveState();
    toast(`Plato guardado (${Math.round(kcal)} kcal).`);
    renderDragNutrition(ctx);
  });

  mainEl.querySelectorAll('[data-del-meal]').forEach((b) => b.addEventListener('click', async () => {
    state.meals = state.meals.filter((m) => m.id !== b.dataset.delMeal);
    await saveState(); renderDragNutrition(ctx);
  }));
}
