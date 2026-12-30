import { FOODS_DB, COOKING_METHODS, PORTION_OPTIONS } from '../data/foods.js';
import { CURATED_EXERCISES, EQUIPMENT_LABELS, MUSCLE_LABELS, exerciseImageUrl } from '../data/exercises-es.js';
import { dbGet, dbSet, dbClear, defaultState, DAY_NAMES, DAY_FULL, todayISO, todayDayIndex } from './db.js';
import { generateRoutine, buildEffectiveWeek, getEffectiveDay, getAlternatives, getLastExercisePerformance, getProgressionTip, computeStreak, calcEpley1RM } from './routine-engine.js';
import { computeTargets, calcItemMacros, calcPlateSummary, evaluatePlateAdvice, evaluateDayAdvice, searchOpenFoodFacts } from './nutrition-engine.js';
import { renderPlateSVG, renderLineChartSVG } from './charts.js';
import { computeMuscleRecovery, renderBodyMapSVG } from './body-map.js';
import { downloadWeeklyPoster } from './poster.js';
import { renderSimpleHome, renderSimpleRoutine, renderDragNutrition, renderFatiguePanel } from './views-v2.js';
import { migrateState, normalizeSet, workoutsToCSV, mealsToCSV } from './domain.js';
import { startTimer, adjustTimer, togglePauseTimer, cancelTimer, restoreTimer, bindTimerLifecycle, setTimerPrefs, vibrate, playCue, isTimerActive } from './timer.js';
import { renderEquipmentDiagramSVG } from './diagrams.js';
import { identifyMachineWithGemini } from './machine-lens.js';
import { renderAuthGate, renderAccessStatusGate, renderAdminView } from './auth-admin.js';
import { buildOnboardingDraft, applyOnboardingToProfile, renderOnboardingScreen } from './onboarding.js';
import { initVoiceOrb } from './voice/voice-orb-ui.js';
import { applyWorkoutProposal, resolveExerciseByNameOrId } from './voice/coach-tools.js';
import * as cloud from './cloud.js';

const mainEl = document.getElementById('mainView');
const modalRoot = document.getElementById('modalRoot');
const toastRoot = document.getElementById('toastRoot');
const authGateEl = document.getElementById('authGate');

let state = defaultState();
let currentView = 'home';
let selectedDayIdx = todayDayIndex();
let selectedMuscle = 'chest';
let selectedAnalyticsEx = '';
let analyticsMetric = 'rm';
let activeWorkoutExIdx = 0;
let activeSetIdx = 0;
let showVariantMenu = false;
let showAdvRoutine = false;
let historyVisibleCount = 5;
let pendingDraft = null;
const scrollByView = {};
let lastUndo = null;
let dragPlateState = { mealType: 'Almuerzo', cookId: 'grilled', oilMl: 5, sauceG: 0, sauceType: 'light', query: '', items: [], offResults: [], offLoading: false };
let workoutDraft = null; // sesión activa en pantalla Entrenar
let plateDraft = { mealType: 'Almuerzo', cookingId: 'grilled', oilMult: 1, items: [] };
let foodSearch = '';
let foodCat = 'all';
let offResults = [];
let offLoading = false;
let fullExerciseDb = null;
let cloudSession = null;
let myAccess = null;
let authMode = 'login';
let authBusy = false;
let authError = '';
let pendingInviteCode = (() => { try { return sessionStorage.getItem('tf_pending_code') || ''; } catch { return ''; } })();
let adminInvites = [];
let adminMembers = [];
let adminLoading = false;
let syncTimer = null;
let onboardingStep = 0;
let onboardingDraft = null;
let voiceOrb = null;
let myLeagues = [];
let activeLeagueId = '';
let leagueBoard = [];
let leagueDays = 7;
let deferredInstallPrompt = null;
let timerInterval = null;
let timerRemaining = 0;

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function toast(msg, onUndo = null) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  const txt = document.createElement('span');
  txt.textContent = msg;
  el.appendChild(txt);
  if (typeof onUndo === 'function') {
    const u = document.createElement('button');
    u.className = 'toast-undo';
    u.textContent = 'Deshacer';
    u.addEventListener('click', () => { el.remove(); onUndo(); });
    el.appendChild(u);
  }
  toastRoot.innerHTML = '';
  toastRoot.appendChild(el);
  setTimeout(() => { if (el.isConnected) el.remove(); }, onUndo ? 4800 : 3000);
}

function userStateKey(uid = cloudSession?.user?.id) {
  return uid ? `state:${uid}` : 'state';
}
function userDraftKey(uid = cloudSession?.user?.id) {
  return uid ? `activeSessionDraft:${uid}` : 'activeSessionDraft';
}
function userAccessKey(uid = cloudSession?.user?.id) {
  return uid ? `accessCache:${uid}` : 'accessCache';
}
function setPendingInvite(code) {
  pendingInviteCode = String(code || '').trim().toUpperCase();
  try {
    if (pendingInviteCode) sessionStorage.setItem('tf_pending_code', pendingInviteCode);
    else sessionStorage.removeItem('tf_pending_code');
  } catch {}
}
function toggleAdminNav() {
  const isAdmin = myAccess?.status === 'active' && myAccess?.role === 'admin';
  document.getElementById('navAdminDesktop')?.classList.toggle('hidden', !isAdmin);
  document.getElementById('navAdminMobile')?.classList.toggle('hidden', !isAdmin);
}

async function persistDraft() {
  if (workoutDraft) {
    pendingDraft = workoutDraft;
    await dbSet(userDraftKey(), workoutDraft);
  } else {
    pendingDraft = null;
    await dbSet(userDraftKey(), null);
  }
}

function applyTheme() {
  const theme = state.ui?.theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#191919');
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function scheduleCloudSync() {
  if (!navigator.onLine || !cloud.isConfigured(state.cloud) || !cloudSession || myAccess?.status !== 'active') return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    try {
      const merged = await cloud.syncAll(state, computeStreak(state.workouts));
      state.workouts = merged.workouts;
      state.meals = merged.meals;
      state.routine = merged.routine;
      state.cloud.lastSync = merged.lastSync;
      await dbSet(userStateKey(), state);
      updateSyncBadge();
    } catch (err) {
      console.warn('Auto sync:', err?.message || err);
    }
  }, 4000);
}

async function saveState(opts = {}) {
  await dbSet(userStateKey(), state);
  if (opts.sync !== false) scheduleCloudSync();
}

function applyGlassOpacity() {
  // Superficies sólidas iOS + Notion definidas en styles/tokens.css (2 niveles puros sin tinte azul)
}

function updateSyncBadge() {
  const dot = document.getElementById('syncDotDesktop');
  const txt = document.getElementById('syncTextDesktop');
  if (!dot || !txt) return;
  if (!navigator.onLine) {
    dot.className = 'sync-dot offline';
    txt.textContent = 'Sin conexión (offline)';
  } else if (cloud.isConfigured(state.cloud) && cloudSession && myAccess?.status === 'active') {
    dot.className = 'sync-dot online';
    txt.textContent = `${myAccess.display_name || state.profile.name}${myAccess.role === 'admin' ? ' · Admin' : ''}`;
  } else if (cloud.isConfigured(state.cloud)) {
    dot.className = 'sync-dot';
    txt.textContent = 'Supabase listo (sin sesión)';
  } else {
    dot.className = 'sync-dot';
    txt.textContent = 'Modo local';
  }
}

function setView(view) {
  scrollByView[currentView] = window.scrollY;
  currentView = view;
  if (state.ui) { state.ui.lastView = view; saveState(); }
  document.querySelectorAll('[data-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  render();
  mainEl.focus({ preventScroll: true });
  const targetY = scrollByView[view] || 0;
  window.scrollTo({ top: targetY, behavior: 'instant' });
}

function getTodayMeals() {
  const t = todayISO();
  return state.meals.filter((m) => m.date === t);
}

function getDayNutritionTotals(dateISO) {
  const list = state.meals.filter((m) => m.date === dateISO);
  return list.reduce((acc, m) => {
    acc.kcal += m.kcal || 0;
    acc.p += m.p || 0;
    acc.c += m.c || 0;
    acc.g += m.g || 0;
    acc.f += m.f || 0;
    if (m.shares) {
      acc.shares.protein += m.shares.protein || 0;
      acc.shares.carb += m.shares.carb || 0;
      acc.shares.veg += m.shares.veg || 0;
    }
    return acc;
  }, { kcal: 0, p: 0, c: 0, g: 0, f: 0, shares: { protein: 0, carb: 0, veg: 0 } });
}

function ensureWorkoutDraft(dayIdx = selectedDayIdx) {
  const day = getEffectiveDay(state, dayIdx, todayISO());
  const label = day ? `${day.dayName} · ${day.focus}` : `Sesión libre`;
  if (workoutDraft && workoutDraft.dayIndex === dayIdx) return workoutDraft;

  const exList = (day?.exercises || []).map((ex) => {
    const last = getLastExercisePerformance(ex.id, state.workouts);
    const defaultWeight = last?.best?.weight || 0;
    const defaultReps = ex.cardio ? (parseInt(ex.targetReps, 10) || 15) : (parseInt(String(ex.targetReps).split('-')[0], 10) || 10);
    return {
      ...ex,
      sets: Array.from({ length: ex.targetSets || 3 }, () => ({
        weight: defaultWeight,
        reps: defaultReps,
        done: false
      }))
    };
  });

  workoutDraft = {
    id: uid('w'),
    date: todayISO(),
    dayIndex: dayIdx,
    label,
    startedAt: Date.now(),
    exercises: exList
  };
  return workoutDraft;
}

// Rest Timer (subtle WebAudio tone + Android vibration)
function startRestTimer(seconds = 60) {
  startTimer(seconds, 'Descanso');
}

// Modals / iOS Bottom Sheets (detent handle on mobile, max 1-2 levels)
function openModal(html) {
  modalRoot.innerHTML = `<div class="modal-backdrop" id="modalBackdrop"><div class="modal" role="dialog" aria-modal="true"><div class="sheet-handle" aria-hidden="true"></div>${html}</div></div>`;
  modalRoot.classList.remove('hidden');
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });
}
function closeModal() {
  modalRoot.classList.add('hidden');
  modalRoot.innerHTML = '';
}

// ===================== RENDER VIEWS =====================
function render() {
  updateSyncBadge();
  const baseCtx = {
    mainEl, modalRoot, state, esc, saveState, setView, toast, openModal, closeModal,
    renderWeekRingsHTML, computePeriodStats, isoDaysAgo, getDayNutritionTotals, getTodayMeals,
    CURATED_EXERCISES,
    getSelectedDay: () => selectedDayIdx,
    setSelectedDay: (i) => { selectedDayIdx = i; },
    getShowAdvanced: () => showAdvRoutine,
    setShowAdvanced: (v) => { showAdvRoutine = v; },
    clearDraft: () => { workoutDraft = null; activeWorkoutExIdx = 0; activeSetIdx = 0; persistDraft(); },
    pendingDraft: !workoutDraft ? pendingDraft : null,
    resumeDraft: () => {
      if (!pendingDraft) return;
      workoutDraft = pendingDraft;
      selectedDayIdx = workoutDraft.dayIndex ?? todayDayIndex();
      activeWorkoutExIdx = 0; activeSetIdx = 0;
      setView('workout');
    },
    discardDraft: async () => { workoutDraft = null; await persistDraft(); toast('Borrador descartado.'); },
    onOpenWorkout: (i) => { selectedDayIdx = i; workoutDraft = null; activeWorkoutExIdx = 0; activeSetIdx = 0; setView('workout'); },
    plateState: dragPlateState
  };
  if (currentView === 'home') renderSimpleHome(baseCtx);
  else if (currentView === 'routine') renderSimpleRoutine(baseCtx);
  else if (currentView === 'workout') renderWorkout();
  else if (currentView === 'analytics') renderAnalytics();
  else if (currentView === 'nutrition') renderDragNutrition(baseCtx);
  else if (currentView === 'leagues') renderLeagues();
  else if (currentView === 'admin') {
    if (myAccess?.role === 'admin') renderAdmin();
    else setView('home');
  }
  else if (currentView === 'settings') renderSettings();
}

function isoDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function computePeriodStats(fromISO, toISO) {
  const list = (state.workouts || []).filter((w) => w.date >= fromISO && w.date <= toISO);
  const sessions = list.length;
  const totalMin = list.reduce((a, w) => a + (Number(w.durationMin) || 0), 0);
  const totalVol = list.reduce((a, w) => a + (Number(w.totalVolume) || 0), 0);
  const totalSets = list.reduce((a, w) => a + (Number(w.setsCompleted) || 0), 0);
  const uniqueEx = new Set();
  for (const w of list) for (const ex of w.exercises || []) uniqueEx.add(ex.id || ex.n);
  return {
    sessions,
    totalMin,
    avgMin: sessions ? Math.round(totalMin / sessions) : 0,
    uniqueEx: uniqueEx.size,
    totalSets,
    avgSets: sessions ? Math.round((totalSets / sessions) * 10) / 10 : 0,
    totalVol: Math.round(totalVol),
    avgVol: sessions ? Math.round(totalVol / sessions) : 0
  };
}

function deltaBadge(curr, prev) {
  if (prev === 0 && curr === 0) return '<span class="delta flat">— 0%</span>';
  if (prev === 0) return '<span class="delta up">↑ NUEVO</span>';
  const pct = Math.round(((curr - prev) / prev) * 100);
  if (pct > 0) return `<span class="delta up">↑ +${pct}%</span>`;
  if (pct < 0) return `<span class="delta down">↓ ${pct}%</span>`;
  return '<span class="delta flat">→ 0%</span>';
}

function renderLedgerHTML(cur, prev, unit) {
  const rows = [
    ['Sesiones', cur.sessions, prev.sessions],
    ['Tiempo total', `${Math.floor(cur.totalMin / 60)}h ${cur.totalMin % 60}m`, `${cur.totalMin}`, prev.totalMin],
    ['Media / sesión', `${cur.avgMin} min`, cur.avgMin, prev.avgMin],
    ['Ejercicios únicos', cur.uniqueEx, prev.uniqueEx],
    ['Series / sesión', cur.avgSets, cur.avgSets, prev.avgSets],
    ['Volumen medio', `${cur.avgVol.toLocaleString('es-VE')} ${unit}`, cur.avgVol, prev.avgVol]
  ];
  return rows.map((r) => {
    const label = r[0];
    const disp = r[1];
    const cv = r.length === 4 ? r[2] : r[1];
    const pv = r.length === 4 ? r[3] : r[2];
    return `<div class="ledger-row"><span class="ledger-key">${label}</span><span class="ledger-val">${disp}</span>${deltaBadge(cv, pv)}</div>`;
  }).join('');
}

function renderWeekRingsHTML() {
  const now = new Date();
  const monday = new Date(now);
  const diff = (now.getDay() + 6) % 7;
  monday.setDate(now.getDate() - diff);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const t = todayISO();
  const effWeek = buildEffectiveWeek(state.routine, state.specialOverride, t);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const ds = iso(d);
    const ws = state.workouts.filter((w) => w.date === ds);
    const mins = ws.reduce((a, w) => a + (Number(w.durationMin) || 0), 0);
    const plan = effWeek.days[i];
    const cls = ws.length ? 'done' : (plan?.active ? 'planned' : '');
    const inner = ws.length ? `${mins}m` : (plan?.active ? '·' : '—');
    return `
      <button class="ring-day ${ds === t ? 'today' : ''}" data-ring-day="${i}">
        <span class="ring-circle ${cls}">${inner}</span>
        <span class="ring-lbl">${DAY_NAMES[i]} ${d.getDate()}</span>
      </button>
    `;
  }).join('');
}

function renderMuscleDetailHTML(recovery, unit) {
  const info = recovery[selectedMuscle] || Object.values(recovery)[0];
  if (!info) return '';
  const statusBadge = info.status === 'fatigued'
    ? '<span class="badge crimson">FATIGADO</span>'
    : info.status === 'recovering'
      ? '<span class="badge amber">RECUPERANDO</span>'
      : '<span class="badge">ÓPTIMO</span>';
  return `
    <div class="stack" style="gap:10px">
      <div class="row-between">
        <strong style="font-family:var(--font-display);font-size:24px;letter-spacing:0.04em;text-transform:uppercase">${esc(info.label)}</strong>
        ${statusBadge}
      </div>
      <div class="grid-2" style="gap:8px">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">Fatiga actual</span>
          <strong class="mono" style="font-size:18px;color:${info.status === 'fatigued' ? 'var(--crimson-bright)' : 'var(--bone)'}">${info.fatigue}%</strong>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">95% listo en</span>
          <strong class="mono" style="font-size:18px">${esc(info.recoveryText)}</strong>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">Series (7 d)</span>
          <strong class="mono" style="font-size:18px">${info.sets7d}</strong>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px">
          <span class="kpi-label" style="margin:0">Mejor 1RM</span>
          <strong class="mono" style="font-size:18px">${info.best1RM ? `${info.best1RM} ${unit}` : '—'}</strong>
        </div>
      </div>
      <div class="bm-legend">
        <span><i class="bm-dot" style="background:rgba(200,35,60,0.88)"></i>Fatigado</span>
        <span><i class="bm-dot" style="background:rgba(207,138,69,0.75)"></i>Recuperando</span>
        <span><i class="bm-dot" style="background:rgba(216,212,206,0.22)"></i>Óptimo</span>
      </div>
      <div class="small dim">Toca cualquier grupo muscular en el mapa para inspeccionar carga y recuperación.</div>
    </div>
  `;
}

function renderHome() {
  const t = todayISO();
  const idx = todayDayIndex();
  const unit = state.profile.unit || 'kg';
  const todayPlan = state.routine?.days?.[idx];
  const totals = getDayNutritionTotals(t);
  const targets = computeTargets(state.profile);
  const streak = computeStreak(state.workouts);
  const waterCups = state.water[t] || 0;
  const kcalPct = Math.min(100, Math.round((totals.kcal / targets.kcal) * 100));
  const protPct = Math.min(100, Math.round((totals.p / targets.proteinG) * 100));
  const doneToday = state.workouts.some((w) => w.date === t);
  const dayAdvice = evaluateDayAdvice(totals, targets, state.profile.goal);

  const cur30 = computePeriodStats(isoDaysAgo(29), t);
  const prev30 = computePeriodStats(isoDaysAgo(59), isoDaysAgo(30));
  const recovery = computeMuscleRecovery(state.workouts);

  const volPoints = state.workouts.slice(-12).map((w) => ({
    label: w.date.slice(5),
    value: Math.round(w.totalVolume || 0)
  }));

  mainEl.innerHTML = `
    <div class="card hero-dossier">
      <div>
        <div class="eyebrow">TWINS FIRE // EXPEDIENTE 30 DÍAS · ${esc(DAY_FULL[idx].toUpperCase())}</div>
        <div class="hero-num">${cur30.totalVol.toLocaleString('es-VE')} <span style="font-size:0.42em;color:var(--crimson-bright);letter-spacing:0.08em">${unit.toUpperCase()}</span></div>
        <div class="hero-meta">${esc(state.profile.name.toUpperCase())} · ${cur30.sessions} SESIONES · ${cur30.totalSets} SERIES · ${esc(targets.label.toUpperCase())}</div>
      </div>
      <div class="row">
        <button class="btn btn-primary" id="homeGoWorkout">${doneToday ? '+ Otra sesión' : 'Iniciar sesión'}</button>
        <button class="btn btn-amber" id="homeGoMeal">+ Plato</button>
        <button class="btn btn-ghost" id="exportPosterBtn">Exportar póster</button>
      </div>
    </div>

    <section class="card card-tight" style="margin-bottom:16px">
      <div class="card-title" style="margin-bottom:6px"><span>Actividad semanal</span><span class="small dim">Racha ${streak} ses.</span></div>
      <div class="week-rings">${renderWeekRingsHTML()}</div>
    </section>

    <div class="grid-4" style="margin-bottom:16px">
      <div class="card card-tight card-crimson">
        <div class="kpi-label">Racha activa</div>
        <div class="kpi-val">${streak}<span class="kpi-unit">SES</span></div>
        <div class="kpi-note">Total histórico: ${state.workouts.length}</div>
      </div>
      <div class="card card-tight">
        <div class="kpi-label">Calorías hoy</div>
        <div class="kpi-val">${Math.round(totals.kcal)}<span class="kpi-unit">/ ${targets.kcal}</span></div>
        <div class="bar amber" style="margin-top:8px"><i style="width:${kcalPct}%"></i></div>
      </div>
      <div class="card card-tight">
        <div class="kpi-label">Proteína hoy</div>
        <div class="kpi-val">${Math.round(totals.p)}<span class="kpi-unit">/ ${targets.proteinG} G</span></div>
        <div class="bar" style="margin-top:8px"><i style="width:${protPct}%"></i></div>
      </div>
      <div class="card card-tight">
        <div class="kpi-label">Agua / Café</div>
        <div class="kpi-val">${waterCups}<span class="kpi-unit">VASOS</span></div>
        <div class="row" style="margin-top:6px;gap:6px">
          <button class="btn btn-sm btn-ghost" id="waterMinus">−</button>
          <button class="btn btn-sm" id="waterPlus">+1</button>
        </div>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>Recuperación muscular</span><button class="btn btn-sm btn-ghost" id="goAnalyticsBtn">Abrir dossier</button></div>
        <div class="bodymap-grid" style="grid-template-columns:1fr">
          ${renderBodyMapSVG(recovery, selectedMuscle, true)}
          ${renderMuscleDetailHTML(recovery, unit)}
        </div>
      </section>

      <section class="card stack">
        <div class="card-title"><span>Rendimiento (últimos 30 días vs previo)</span><span class="badge crimson">LIVE Δ</span></div>
        <div>${renderLedgerHTML(cur30, prev30, unit)}</div>
        <div style="margin-top:6px">${renderLineChartSVG(volPoints, unit, 132)}</div>
      </section>
    </div>

    <div class="grid-2">
      <section class="card stack">
        <div class="card-title">
          <span>Plan de hoy</span>
          ${doneToday ? '<span class="badge sage">COMPLETADO</span>' : (todayPlan?.active ? `<span class="badge crimson">${todayPlan.estimatedMinutes || todayPlan.plannedMinutes} MIN</span>` : '<span class="badge">DESCANSO</span>')}
        </div>
        ${todayPlan?.active ? `
          <div style="font-family:var(--font-display);font-size:24px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase">${esc(todayPlan.focus)}</div>
          <div class="stack" style="gap:6px">
            ${todayPlan.exercises.slice(0, 5).map((ex) => `
              <div class="list-item">
                <span>${esc(ex.n)}</span>
                <span class="badge">${ex.cardio ? `${ex.targetReps}m` : `${ex.targetSets}×${ex.targetReps}`}</span>
              </div>
            `).join('')}
            ${todayPlan.exercises.length > 5 ? `<div class="small dim">+${todayPlan.exercises.length - 5} ejercicios más</div>` : ''}
          </div>
          <button class="btn btn-primary btn-block" id="startTodayBtn">Abrir registro rápido</button>
        ` : `
          <div class="empty" style="padding:14px 4px">
            Recuperación activa hoy.
            ${!state.routine ? '<br><br><button class="btn btn-primary" id="goGenRoutine">Generar rutina semanal</button>' : ''}
          </div>
        `}
      </section>

      <section class="card stack">
        <div class="card-title"><span>Equilibrio nutricional hoy</span><span class="badge amber">${esc(targets.label.toUpperCase())}</span></div>
        <div class="plate-wrap" style="grid-template-columns:145px 1fr;gap:12px">
          ${renderPlateSVG(totals.shares).replace('class="plate-svg"', 'style="width:138px;height:138px"')}
          <div class="stack" style="gap:8px">
            <div class="mono muted">P <strong style="color:var(--bone)">${Math.round(totals.p)}g</strong> · C <strong style="color:var(--bone)">${Math.round(totals.c)}g</strong> · G <strong style="color:var(--bone)">${Math.round(totals.g)}g</strong></div>
            ${dayAdvice.map((a) => `<div class="advice-item ${a.level}">${esc(a.text)}</div>`).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  document.getElementById('homeGoWorkout')?.addEventListener('click', () => { selectedDayIdx = idx; workoutDraft = null; setView('workout'); });
  document.getElementById('startTodayBtn')?.addEventListener('click', () => { selectedDayIdx = idx; workoutDraft = null; setView('workout'); });
  document.getElementById('homeGoMeal')?.addEventListener('click', () => setView('nutrition'));
  document.getElementById('goGenRoutine')?.addEventListener('click', () => setView('routine'));
  document.getElementById('goAnalyticsBtn')?.addEventListener('click', () => setView('analytics'));
  document.getElementById('exportPosterBtn')?.addEventListener('click', () => {
    downloadWeeklyPoster({ profile: state.profile, workouts: state.workouts, streak, unit });
    toast('Póster semanal PNG descargado.');
  });
  document.getElementById('waterPlus')?.addEventListener('click', async () => { state.water[t] = (state.water[t] || 0) + 1; await saveState(); renderHome(); });
  document.getElementById('waterMinus')?.addEventListener('click', async () => { state.water[t] = Math.max(0, (state.water[t] || 0) - 1); await saveState(); renderHome(); });
  mainEl.querySelectorAll('[data-ring-day]').forEach((b) => b.addEventListener('click', () => {
    selectedDayIdx = Number(b.dataset.ringDay); workoutDraft = null; setView('workout');
  }));
  mainEl.querySelectorAll('[data-muscle]').forEach((g) => g.addEventListener('click', () => {
    selectedMuscle = g.dataset.muscle; renderHome();
  }));
}

function renderAnalytics() {
  const unit = state.profile.unit || 'kg';
  const recovery = computeMuscleRecovery(state.workouts, state.muscleFatigue);
  const cur30 = computePeriodStats(isoDaysAgo(29), todayISO());
  const prev30 = computePeriodStats(isoDaysAgo(59), isoDaysAgo(30));

  // Build map of every exercise ever performed
  const exHist = {};
  for (const w of state.workouts) {
    for (const ex of w.exercises || []) {
      if (ex.cardio) continue;
      const done = (ex.sets || []).filter((s) => s.done);
      if (!done.length) continue;
      const key = ex.id || ex.n;
      if (!exHist[key]) exHist[key] = { id: key, n: ex.n, m: ex.m, sessions: [] };
      const maxW = Math.max(...done.map((s) => Number(s.weight) || 0));
      const bestRM = Math.max(...done.map((s) => calcEpley1RM(s.weight, s.reps)));
      const bestSetVol = Math.max(...done.map((s) => (Number(s.weight) || 0) * (Number(s.reps) || 0)));
      const sesVol = done.reduce((a, s) => a + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
      exHist[key].sessions.push({ date: w.date, sets: done.length, maxW, bestRM, bestSetVol, sesVol });
    }
  }
  const exList = Object.values(exHist).sort((a, b) => b.sessions.length - a.sessions.length);
  if (!selectedAnalyticsEx && exList.length) selectedAnalyticsEx = exList[0].id;
  const activeEx = exHist[selectedAnalyticsEx] || exList[0] || null;

  const metricMeta = {
    maxW:       { label: 'Peso máx',       unit },
    rm:         { label: '1RM estimado',   unit },
    bestSetVol: { label: 'Mejor serie',    unit },
    sesVol:     { label: 'Volumen sesión', unit }
  };
  const points = activeEx
    ? activeEx.sessions.map((s) => ({
        label: s.date.slice(5),
        value: Math.round((analyticsMetric === 'rm' ? s.bestRM : s[analyticsMetric]) * 10) / 10
      }))
    : [];

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <div class="eyebrow">TWINS FIRE // TELEMETRÍA &amp; ANATOMÍA</div>
        <h1 class="view-title">Datos &amp; Fatiga</h1>
        <p class="view-sub">Toca un músculo y marca cómo lo sientes (Leve, Moderado, Grave o Excesivo).</p>
      </div>
      <button class="btn btn-primary" id="anPosterBtn">Exportar póster semanal</button>
    </div>

    <div class="card card-crimson" style="margin-bottom:16px">
      <div class="card-title"><span>Mapa muscular — Fatiga autoreportada</span><span class="badge crimson">TU REPORTE</span></div>
      <div class="bodymap-grid">
        ${renderBodyMapSVG(recovery, selectedMuscle, false)}
        ${renderFatiguePanel(recovery, selectedMuscle, unit, esc)}
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>Rendimiento 30 días vs 30 previos</span><span class="badge">LEDGER</span></div>
        <div>${renderLedgerHTML(cur30, prev30, unit)}</div>
      </section>

      <section class="card stack">
        <div class="card-title"><span>Dossier por ejercicio</span><span class="badge pine">${exList.length} REGISTRADOS</span></div>
        ${activeEx ? `
          <select id="anExSelect">
            ${exList.map((x) => `<option value="${esc(x.id)}" ${x.id === activeEx.id ? 'selected' : ''}>${esc(x.n)} (${x.sessions.length} ses.)</option>`).join('')}
          </select>
          <div class="row" style="gap:6px">
            ${Object.entries(metricMeta).map(([k, m]) => `<button class="chip ${analyticsMetric === k ? 'active' : ''}" data-an-metric="${k}">${m.label}</button>`).join('')}
          </div>
          <div class="grid-4" style="gap:8px">
            <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px">
              <span class="kpi-label" style="margin:0">Sesiones</span><strong class="mono">${activeEx.sessions.length}</strong>
            </div>
            <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px">
              <span class="kpi-label" style="margin:0">Series</span><strong class="mono">${activeEx.sessions.reduce((a, s) => a + s.sets, 0)}</strong>
            </div>
            <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px">
              <span class="kpi-label" style="margin:0">Máx</span><strong class="mono">${Math.max(...activeEx.sessions.map((s) => s.maxW))} ${unit}</strong>
            </div>
            <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px">
              <span class="kpi-label" style="margin:0">Total</span><strong class="mono">${Math.round(activeEx.sessions.reduce((a, s) => a + s.sesVol, 0))} ${unit}</strong>
            </div>
          </div>
          ${renderLineChartSVG(points, metricMeta[analyticsMetric].unit, 165)}
        ` : `<div class="empty">Registra al menos un ejercicio con series completadas para desbloquear tu dossier.</div>`}
      </section>
    </div>

    <section class="card stack">
      <div class="card-title"><span>Historial de sesiones</span><span class="small dim">${state.workouts.length} total</span></div>
      ${state.workouts.length ? state.workouts.slice().reverse().slice(0, historyVisibleCount).map((w) => `
        <div class="list-item">
          <div>
            <strong>${esc(w.label)}</strong>
            <div class="small muted mono">${esc(w.date)} · ${w.setsCompleted || 0} series · ${w.durationMin || 0} min · cardio ${w.cardioMin || 0}m</div>
          </div>
          <span class="badge crimson">${Math.round(w.totalVolume || 0)} ${esc(w.unit || unit)}</span>
        </div>
      `).join('') : '<div class="empty small">Aún sin sesiones registradas.</div>'}
      ${state.workouts.length > historyVisibleCount ? `<button class="btn btn-sm btn-ghost" id="showMoreHistBtn">Mostrar más (${state.workouts.length - historyVisibleCount} restantes)</button>` : ''}
    </section>
  `;

  // Scrubber interactivo en la curva SVG
  mainEl.querySelectorAll('.chart-dot').forEach((dot) => {
    const update = () => {
      const out = dot.closest('.chart-wrap')?.querySelector('[data-scrubber-out]');
      if (out) out.textContent = `${dot.dataset.scLbl} → ${dot.dataset.scVal}`;
    };
    dot.addEventListener('pointerenter', update);
    dot.addEventListener('click', update);
    dot.addEventListener('focus', update);
  });
  document.getElementById('showMoreHistBtn')?.addEventListener('click', () => {
    historyVisibleCount += 10; renderAnalytics();
  });

  document.getElementById('anPosterBtn')?.addEventListener('click', () => {
    downloadWeeklyPoster({ profile: state.profile, workouts: state.workouts, streak: computeStreak(state.workouts), unit });
    toast('Póster semanal PNG descargado.');
  });
  mainEl.querySelectorAll('[data-muscle]').forEach((g) => g.addEventListener('click', () => {
    selectedMuscle = g.dataset.muscle; renderAnalytics();
  }));
  mainEl.querySelectorAll('[data-set-fatigue]').forEach((b) => b.addEventListener('click', async () => {
    const [m, lvl] = b.dataset.setFatigue.split(':');
    if (!state.muscleFatigue) state.muscleFatigue = {};
    state.muscleFatigue[m] = { level: lvl, updatedAt: new Date().toISOString() };
    await saveState();
    toast(`${MUSCLE_LABELS[m] || m}: ${lvl === 'none' ? 'Óptimo' : lvl === 'mild' ? 'Leve' : lvl === 'moderate' ? 'Moderado' : lvl === 'severe' ? 'Grave' : 'Excesivo'}`);
    renderAnalytics();
  }));
  document.getElementById('anExSelect')?.addEventListener('change', (e) => {
    selectedAnalyticsEx = e.target.value; renderAnalytics();
  });
  mainEl.querySelectorAll('[data-an-metric]').forEach((b) => b.addEventListener('click', () => {
    analyticsMetric = b.dataset.anMetric; renderAnalytics();
  }));
}

function renderRoutine() {
  const p = state.profile;
  const targets = computeTargets(p);
  const injLabels = { shoulder: 'Hombro sensible', knee: 'Rodilla sensible', lower_back: 'Lumbar sensible' };

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Generador de Rutina Factible</h1>
        <p class="view-sub">Se adapta a tus minutos reales por día, energía según tu estilo de vida, equipo y molestias.</p>
      </div>
      <div class="row">
        <button class="btn btn-primary" id="genRoutineBtn">${state.routine ? 'Regenerar variante' : 'Generar rutina'}</button>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>1. Perfil y metas</span><span class="badge amber">${targets.kcal} kcal · ${targets.proteinG} g P</span></div>
        <div class="grid-2" style="gap:10px">
          <label class="field">Objetivo
            <select id="profGoal">
              <option value="recomp" ${p.goal === 'recomp' ? 'selected' : ''}>Recomposición</option>
              <option value="gain" ${p.goal === 'gain' ? 'selected' : ''}>Ganar masa</option>
              <option value="lose" ${p.goal === 'lose' ? 'selected' : ''}>Perder grasa</option>
              <option value="endurance" ${p.goal === 'endurance' ? 'selected' : ''}>Resistencia</option>
            </select>
          </label>
          <label class="field">Nivel
            <select id="profLevel">
              <option value="beginner" ${p.level === 'beginner' ? 'selected' : ''}>Principiante</option>
              <option value="intermediate" ${p.level === 'intermediate' ? 'selected' : ''}>Intermedio</option>
              <option value="advanced" ${p.level === 'advanced' ? 'selected' : ''}>Avanzado</option>
            </select>
          </label>
          <label class="field">Peso (kg)
            <input id="profWeight" type="number" min="30" max="250" step="0.5" value="${p.weightKg}">
          </label>
          <label class="field">Altura (cm)
            <input id="profHeight" type="number" min="120" max="230" value="${p.heightCm}">
          </label>
          <label class="field">Edad
            <input id="profAge" type="number" min="14" max="95" value="${p.age}">
          </label>
          <label class="field">Sexo (para Mifflin-St Jeor)
            <select id="profSex">
              <option value="male" ${p.sex === 'male' ? 'selected' : ''}>Hombre</option>
              <option value="female" ${p.sex === 'female' ? 'selected' : ''}>Mujer</option>
            </select>
          </label>
        </div>

        <div>
          <div class="small muted" style="margin-bottom:7px">Equipo disponible</div>
          <div class="row" style="gap:7px">
            ${Object.entries(EQUIPMENT_LABELS).map(([k, lbl]) => `
              <button class="chip ${p.equipment.includes(k) ? 'active' : ''}" data-eq="${k}">${esc(lbl)}</button>
            `).join('')}
          </div>
        </div>

        <div>
          <div class="small muted" style="margin-bottom:7px">Proteger articulaciones (opcional)</div>
          <div class="row" style="gap:7px">
            ${Object.entries(injLabels).map(([k, lbl]) => `
              <button class="chip amber ${p.injuries.includes(k) ? 'active' : ''}" data-inj="${k}">${esc(lbl)}</button>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="card stack">
        <div class="card-title"><span>2. Disponibilidad real de tu semana</span><span class="small dim">Minutos + energía</span></div>
        <div class="stack" style="gap:8px">
          ${p.schedule.map((d, i) => `
            <div class="list-item" style="display:grid;grid-template-columns:68px 1fr 94px;gap:8px;align-items:center">
              <button class="chip ${d.active ? 'active' : ''}" data-day-toggle="${i}" style="justify-content:center">${DAY_NAMES[i]}</button>
              <label class="row" style="gap:6px;flex-wrap:nowrap">
                <input type="range" min="0" max="90" step="5" value="${d.minutes}" data-day-min="${i}" ${!d.active ? 'disabled' : ''}>
                <span class="small mono" style="width:42px;text-align:right">${d.active ? d.minutes + 'm' : 'off'}</span>
              </label>
              <select data-day-energy="${i}" style="padding:5px 6px;font-size:12px" ${!d.active ? 'disabled' : ''}>
                <option value="low" ${d.energy === 'low' ? 'selected' : ''}>Baja</option>
                <option value="mid" ${d.energy === 'mid' ? 'selected' : ''}>Normal</option>
                <option value="high" ${d.energy === 'high' ? 'selected' : ''}>Alta</option>
              </select>
            </div>
          `).join('')}
        </div>
        <button class="btn btn-primary btn-block" id="genRoutineBtn2">Armar / actualizar rutina</button>
      </section>
    </div>

    ${state.routine ? `
      <section class="card stack">
        <div class="card-title">
          <span>Tu semana repartida</span>
          <span class="badge sage">${state.routine.days.filter((d) => d.active).length} días activos</span>
        </div>
        <div class="day-strip" style="margin-bottom:8px">
          ${state.routine.days.map((d, i) => {
            const isToday = i === todayDayIndex();
            return `
              <button class="day-pill ${selectedDayIdx === i ? 'selected' : ''} ${isToday ? 'today' : ''}" data-sel-day="${i}">
                <div class="d-name">${DAY_NAMES[i]}</div>
                <div class="d-focus">${esc(d.active ? d.focus : 'Descanso')}</div>
                <div class="d-min">${d.active ? `${d.estimatedMinutes || d.plannedMinutes} min` : '—'}</div>
              </button>
            `;
          }).join('')}
        </div>

        ${(() => {
          const day = state.routine.days[selectedDayIdx];
          if (!day || !day.active) return `<div class="empty small">${DAY_FULL[selectedDayIdx]} es día de recuperación. Puedes activarlo arriba si cambió tu horario.</div>`;
          return `
            <div class="row-between">
              <div>
                <strong style="font-size:16px">${esc(day.dayName)} — ${esc(day.focus)}</strong>
                <div class="small muted">Duración estimada: ${day.estimatedMinutes || day.plannedMinutes} min (planeaste ${day.plannedMinutes} min · energía ${day.energy === 'high' ? 'alta' : day.energy === 'low' ? 'baja' : 'normal'})</div>
              </div>
              <button class="btn btn-primary btn-sm" id="trainThisDayBtn">Entrenar este día</button>
            </div>
            <div class="stack" style="gap:8px">
              ${day.exercises.map((ex, ei) => `
                <div class="list-item">
                  <div>
                    <div style="font-weight:500">${esc(ex.n)}</div>
                    <div class="small muted">${esc(EQUIPMENT_LABELS[ex.e] || ex.e)} · ${esc(MUSCLE_LABELS[ex.m] || ex.m)} · ${ex.cardio ? `${ex.targetReps} min` : `${ex.targetSets} series × ${ex.targetReps} · desc. ${ex.rest}s`}</div>
                  </div>
                  <button class="btn btn-sm btn-ghost" data-swap-ex="${ei}">Cambiar</button>
                </div>
              `).join('')}
            </div>
          `;
        })()}
      </section>
    ` : ''}
  `;

  const saveProfileFields = async () => {
    p.goal = document.getElementById('profGoal').value;
    p.level = document.getElementById('profLevel').value;
    p.weightKg = Math.max(30, Number(document.getElementById('profWeight').value) || 75);
    p.heightCm = Math.max(120, Number(document.getElementById('profHeight').value) || 175);
    p.age = Math.max(14, Number(document.getElementById('profAge').value) || 24);
    p.sex = document.getElementById('profSex').value;
    await saveState();
  };

  ['profGoal', 'profLevel', 'profWeight', 'profHeight', 'profAge', 'profSex'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', async () => { await saveProfileFields(); renderRoutine(); });
  });

  mainEl.querySelectorAll('[data-eq]').forEach((btn) => btn.addEventListener('click', async () => {
    const k = btn.dataset.eq;
    if (p.equipment.includes(k)) {
      if (p.equipment.length === 1) return toast('Deja al menos un tipo de equipo.');
      p.equipment = p.equipment.filter((x) => x !== k);
    } else p.equipment.push(k);
    await saveState(); renderRoutine();
  }));

  mainEl.querySelectorAll('[data-inj]').forEach((btn) => btn.addEventListener('click', async () => {
    const k = btn.dataset.inj;
    p.injuries = p.injuries.includes(k) ? p.injuries.filter((x) => x !== k) : [...p.injuries, k];
    await saveState(); renderRoutine();
  }));

  mainEl.querySelectorAll('[data-day-toggle]').forEach((btn) => btn.addEventListener('click', async () => {
    const i = Number(btn.dataset.dayToggle);
    p.schedule[i].active = !p.schedule[i].active;
    if (p.schedule[i].active && p.schedule[i].minutes < 20) p.schedule[i].minutes = 40;
    await saveState(); renderRoutine();
  }));

  mainEl.querySelectorAll('[data-day-min]').forEach((inp) => inp.addEventListener('input', async (e) => {
    const i = Number(inp.dataset.dayMin);
    p.schedule[i].minutes = Number(e.target.value);
    e.target.nextElementSibling.textContent = p.schedule[i].minutes + 'm';
    await saveState();
  }));

  mainEl.querySelectorAll('[data-day-energy]').forEach((sel) => sel.addEventListener('change', async (e) => {
    p.schedule[Number(sel.dataset.dayEnergy)].energy = e.target.value;
    await saveState();
  }));

  const doGenerate = async () => {
    await saveProfileFields();
    const seed = (state.routine?.seedOffset || 0) + 1;
    state.routine = generateRoutine(state.profile, seed);
    workoutDraft = null;
    await saveState();
    toast('Rutina individualizada actualizada.');
    renderRoutine();
  };
  document.getElementById('genRoutineBtn')?.addEventListener('click', doGenerate);
  document.getElementById('genRoutineBtn2')?.addEventListener('click', doGenerate);

  mainEl.querySelectorAll('[data-sel-day]').forEach((b) => b.addEventListener('click', () => {
    selectedDayIdx = Number(b.dataset.selDay); renderRoutine();
  }));

  document.getElementById('trainThisDayBtn')?.addEventListener('click', () => {
    workoutDraft = null; setView('workout');
  });

  mainEl.querySelectorAll('[data-swap-ex]').forEach((btn) => btn.addEventListener('click', () => {
    const ei = Number(btn.dataset.swapEx);
    const day = state.routine.days[selectedDayIdx];
    const ex = day.exercises[ei];
    const alts = getAlternatives(ex, state.profile);
    openModal(`
      <div class="row-between" style="margin-bottom:12px">
        <strong style="font-size:16px">Cambiar "${esc(ex.n)}"</strong>
        <button class="btn btn-sm btn-ghost" id="mClose">Cerrar</button>
      </div>
      <div class="stack" style="gap:8px">
        ${alts.length ? alts.map((a) => `
          <button class="list-item" style="width:100%;text-align:left;cursor:pointer;color:var(--text)" data-pick-alt="${esc(a.id)}">
            <div>
              <div style="font-weight:500">${esc(a.n)}</div>
              <div class="small muted">${esc(EQUIPMENT_LABELS[a.e] || a.e)} · ${esc(MUSCLE_LABELS[a.m] || a.m)}</div>
            </div>
            <span class="badge pine">Elegir</span>
          </button>
        `).join('') : '<div class="empty small">No hay alternativas sin conflicto articular para ese patrón.</div>'}
      </div>
    `);
    document.getElementById('mClose').addEventListener('click', closeModal);
    modalRoot.querySelectorAll('[data-pick-alt]').forEach((b) => b.addEventListener('click', async () => {
      const picked = CURATED_EXERCISES.find((x) => x.id === b.dataset.pickAlt);
      if (picked) {
        day.exercises[ei] = { ...ex, id: picked.id, n: picked.n, e: picked.e, m: picked.m, compound: picked.compound, rest: picked.rest, cardio: Boolean(picked.cardio) };
        workoutDraft = null;
        await saveState();
        toast(`Reemplazado por ${picked.n}.`);
      }
      closeModal(); renderRoutine();
    }));
  }));
}

function getVariantCards(exercise) {
  const samePat = CURATED_EXERCISES.filter((e) => e.pat === exercise.pat);
  const sameMuscle = CURATED_EXERCISES.filter((e) => e.m === exercise.m && e.pat !== exercise.pat);
  const current = CURATED_EXERCISES.find((e) => e.id === exercise.id) || { id: exercise.id, n: exercise.n, e: exercise.e, m: exercise.m, pat: exercise.pat, rest: exercise.rest, cardio: exercise.cardio };
  const eqSet = new Set(state.profile.equipment || ['calisthenics']);
  const ordered = [current, ...samePat, ...sameMuscle]
    .filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i)
    .sort((a, b) => {
      if (a.id === exercise.id) return -1;
      if (b.id === exercise.id) return 1;
      return (eqSet.has(b.e) ? 1 : 0) - (eqSet.has(a.e) ? 1 : 0);
    });
  return ordered.slice(0, 4);
}

function renderWorkout() {
  const draft = ensureWorkoutDraft(selectedDayIdx);
  const unit = state.profile.unit || 'kg';
  const isLb = unit === 'lb';
  const wStep = isLb ? 5 : 2.5;

  if (!draft.exercises.length) {
    mainEl.innerHTML = `
      <div class="view-header">
        <div>
          <div class="eyebrow">TWINS FIRE // SESIÓN</div>
          <h1 class="view-title">Entrenar</h1>
          <p class="view-sub">Sin ejercicios cargados para este día.</p>
        </div>
        <button class="btn btn-primary" id="emptyAddEx">+ Añadir ejercicio</button>
      </div>
      <div class="card empty">Elige un día de tu rutina o agrega tu primer ejercicio.<br><br><button class="btn btn-primary" id="emptyAddEx2">+ Catálogo (${fullExerciseDb?.length || 897})</button></div>
    `;
    const open = () => openExercisePickerFn(draft);
    document.getElementById('emptyAddEx')?.addEventListener('click', open);
    document.getElementById('emptyAddEx2')?.addEventListener('click', open);
    return;
  }

  activeWorkoutExIdx = Math.max(0, Math.min(draft.exercises.length - 1, activeWorkoutExIdx));
  const ex = draft.exercises[activeWorkoutExIdx];
  const firstPending = ex.sets.findIndex((s) => !s.done);
  if (activeSetIdx < 0 || activeSetIdx >= ex.sets.length) {
    activeSetIdx = firstPending >= 0 ? firstPending : ex.sets.length - 1;
  }
  const mode = ex.setMode || (ex.cardio ? 'interval-rounds' : (ex.timed ? 'time-hold' : 'reps-load'));
  ex.setMode = mode;
  ex.sets[activeSetIdx] = normalizeSet({ ...ex.sets[activeSetIdx], type: mode }, ex);
  const set = ex.sets[activeSetIdx];
  const lastPerf = getLastExercisePerformance(ex.id, state.workouts);
  const totalDoneSets = draft.exercises.reduce((a, x) => a + x.sets.filter((s) => s.done).length, 0);
  const totalVolSoFar = Math.round(draft.exercises.reduce((a, x) =>
    a + x.sets.filter((s) => s.done && (s.type || 'reps-load') === 'reps-load').reduce((b, s) => b + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0), 0));

  const wMax = Math.max(isLb ? 350 : 160, Math.ceil(((Number(set.weight) || 0) + (isLb ? 80 : 40)) / 20) * 20);
  const rMin = 1;
  const rMax = 30;
  const wPct = Math.round(((Number(set.weight) || 0) / wMax) * 100);
  const rPct = Math.round((((Number(set.reps) || 10) - rMin) / (rMax - rMin)) * 100);
  const holdVal = Number(set.holdSec) || 45;
  const holdPct = Math.round(((holdVal - 10) / (180 - 10)) * 100);
  const rndVal = Number(set.rounds) || 4;
  const workVal = Number(set.workSec) || 45;
  const variants = getVariantCards(ex);

  mainEl.innerHTML = `<div class="ios-mode">
    <div class="view-header" style="margin-bottom:12px">
      <div class="row" style="gap:12px;flex-wrap:nowrap">
        <div class="eq-diagram">${renderEquipmentDiagramSVG(ex.e)}</div>
        <div>
          <div class="eyebrow">${esc(draft.label)} · ${totalDoneSets} sets · ${totalVolSoFar.toLocaleString('es-VE')} ${unit}</div>
          <h1 class="view-title">${esc(ex.n)}</h1>
        </div>
      </div>
      <div class="row" style="gap:6px">
        <button class="btn btn-sm btn-ghost" id="muscleMapBtn">Por músculo</button>
        <button class="btn btn-sm btn-ghost" id="lensCamBtn">📷 Máquina</button>
        <button class="btn btn-sm btn-ghost" id="toggleVarBtn">${showVariantMenu ? 'Ocultar variantes' : 'Variantes (4)'}</button>
        <button class="btn btn-sm btn-ghost" id="addExBtn">+ Ejercicio</button>
        <button class="btn btn-sm btn-primary" id="saveWorkoutBtn">Finalizar (${totalDoneSets})</button>
      </div>
    </div>

    <!-- Minimal horizontal exercise stepper -->
    <div class="ex-stepper">
      ${draft.exercises.map((item, i) => {
        const doneCount = item.sets.filter((s) => s.done).length;
        const allDone = doneCount === item.sets.length && doneCount > 0;
        return `
          <button class="ex-step ${i === activeWorkoutExIdx ? 'active' : ''} ${allDone ? 'done' : ''}" data-go-ex="${i}">
            <div class="es-num">${String(i + 1).padStart(2, '0')} · ${doneCount}/${item.sets.length}</div>
            <div class="es-lbl">${esc(item.n)}</div>
          </button>
        `;
      }).join('')}
    </div>

    <!-- Visual 4-Card Variant Picker (1 tap to switch!) -->
    ${showVariantMenu ? `
      <section class="card card-tight" style="margin-bottom:14px">
        <div class="card-title" style="margin-bottom:10px">
          <span>Elige variante (${esc(MUSCLE_LABELS[ex.m] || ex.m)})</span>
          <span class="small dim">1 toque</span>
        </div>
        <div class="variant-grid">
          ${variants.map((v) => `
            <button class="variant-card ${v.id === ex.id ? 'active' : ''}" data-pick-var="${esc(v.id)}">
              <div class="variant-img">
                <img src="${exerciseImageUrl(v.id)}" alt="${esc(v.n)}" loading="lazy" onerror="this.style.display='none'">
              </div>
              <div class="variant-meta">
                <div class="variant-name">${esc(v.n)}</div>
                <div class="variant-eq">${esc(EQUIPMENT_LABELS[v.e] || v.e)}</div>
              </div>
            </button>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <!-- Zero-Typing Tactile Slider Card -->
    <section class="card slider-panel">
      <div class="row-between" style="margin-bottom:10px">
        <span class="badge crimson">Set ${activeSetIdx + 1} de ${ex.sets.length}</span>
        <div class="seg-ctrl" role="tablist" aria-label="Tipo de serie">
          <button role="tab" aria-selected="${mode === 'reps-load'}" class="${mode === 'reps-load' ? 'active' : ''}" data-set-mode="reps-load">Peso</button>
          <button role="tab" aria-selected="${mode === 'time-hold'}" class="${mode === 'time-hold' ? 'active' : ''}" data-set-mode="time-hold">Tiempo</button>
          <button role="tab" aria-selected="${mode === 'interval-rounds'}" class="${mode === 'interval-rounds' ? 'active' : ''}" data-set-mode="interval-rounds">Rondas</button>
        </div>
      </div>
      <div class="small muted" style="margin-bottom:4px">${lastPerf ? `Anterior: ${lastPerf.best.weight} ${unit} × ${lastPerf.best.reps}` : 'Primera marca'} · Atajo PC: Enter confirma, Space pausa timer</div>

      ${mode === 'reps-load' ? `
        <div class="slider-block">
          <div class="slider-head">
            <span class="slider-label">Peso</span>
            <div class="slider-readout" id="wReadout">${Number(set.weight).toFixed(set.weight % 1 ? 1 : 0)}<span>${unit.toUpperCase()}</span></div>
          </div>
          <div class="slider-track-row">
            <button class="nudge-btn" id="wMinus" aria-label="Bajar peso">−</button>
            <input class="syc-slider" id="wSlider" type="range" min="0" max="${wMax}" step="${wStep}" value="${set.weight}" style="--pct:${wPct}%" aria-label="Peso en ${unit}">
            <button class="nudge-btn" id="wPlus" aria-label="Subir peso">+</button>
          </div>
        </div>
        <div class="slider-block">
          <div class="slider-head">
            <span class="slider-label">Repeticiones</span>
            <div class="slider-readout" id="rReadout">${set.reps}<span>reps</span></div>
          </div>
          <div class="slider-track-row">
            <button class="nudge-btn" id="rMinus" aria-label="Bajar repeticiones">−</button>
            <input class="syc-slider" id="rSlider" type="range" min="${rMin}" max="${rMax}" step="1" value="${set.reps}" style="--pct:${rPct}%" aria-label="Repeticiones">
            <button class="nudge-btn" id="rPlus" aria-label="Subir repeticiones">+</button>
          </div>
        </div>
      ` : (mode === 'time-hold' ? `
        <div class="slider-block">
          <div class="slider-head">
            <span class="slider-label">Tiempo sostenido</span>
            <div class="slider-readout" id="hReadout">${holdVal}<span>seg</span></div>
          </div>
          <div class="slider-track-row">
            <button class="nudge-btn" id="hMinus" aria-label="Restar 5 segundos">−</button>
            <input class="syc-slider" id="hSlider" type="range" min="10" max="180" step="5" value="${holdVal}" style="--pct:${holdPct}%" aria-label="Segundos sostenidos">
            <button class="nudge-btn" id="hPlus" aria-label="Sumar 5 segundos">+</button>
          </div>
        </div>
      ` : `
        <div class="slider-block">
          <div class="slider-head">
            <span class="slider-label">Rondas</span>
            <div class="slider-readout" id="rndReadout">${rndVal}<span>rondas</span></div>
          </div>
          <div class="slider-track-row">
            <button class="nudge-btn" id="rndMinus" aria-label="Quitar ronda">−</button>
            <input class="syc-slider" id="rndSlider" type="range" min="1" max="15" step="1" value="${rndVal}" style="--pct:${Math.round(((rndVal - 1) / 14) * 100)}%" aria-label="Rondas">
            <button class="nudge-btn" id="rndPlus" aria-label="Sumar ronda">+</button>
          </div>
        </div>
        <div class="slider-block">
          <div class="slider-head">
            <span class="slider-label">Trabajo por ronda</span>
            <div class="slider-readout" id="wrkReadout">${workVal}<span>seg</span></div>
          </div>
          <div class="slider-track-row">
            <button class="nudge-btn" id="wrkMinus" aria-label="Restar 5 segundos de trabajo">−</button>
            <input class="syc-slider" id="wrkSlider" type="range" min="15" max="120" step="5" value="${workVal}" style="--pct:${Math.round(((workVal - 15) / 105) * 100)}%" aria-label="Segundos de trabajo">
            <button class="nudge-btn" id="wrkPlus" aria-label="Sumar 5 segundos de trabajo">+</button>
          </div>
        </div>
      `)}

      <button class="btn btn-primary cta-log" id="logSetBtn">
        ${set.done ? `Actualizar set ${activeSetIdx + 1}` : `Registrar set ${activeSetIdx + 1}`}
      </button>

      <!-- Minimal set chips -->
      <div class="logged-chips">
        ${ex.sets.map((s, si) => {
          const st = s.type || mode;
          const lbl = st === 'time-hold' ? `${s.holdSec || s.reps}s` : (st === 'interval-rounds' ? `${s.rounds || 4}×${s.workSec || 45}s` : `${s.weight}×${s.reps}`);
          return `<button class="set-chip ${s.done ? 'done' : ''} ${si === activeSetIdx ? 'current' : ''}" data-pick-set="${si}">S${si + 1} · ${lbl}${s.done ? ' ✓' : ''}</button>`;
        }).join('')}
        <button class="set-chip" id="addSetChip">+ Set</button>
      </div>

      <!-- Optional non-blocking RPE & note (progressive disclosure) -->
      <details class="disclosure">
        <summary><span>Notas / RPE (opcional)</span><span class="small muted">${set.rpe ? `RPE ${set.rpe}` : 'Expandir'}</span></summary>
        <div class="stack" style="gap:8px;padding-top:6px">
          <div class="row" style="gap:6px">
            ${[6, 7, 8, 9, 10].map((v) => `<button class="chip ${set.rpe === v ? 'active' : ''}" data-rpe="${v}">RPE ${v}</button>`).join('')}
          </div>
          <input id="setNoteInp" placeholder="Ej: buena técnica, bajé lento..." value="${esc(set.note || '')}">
        </div>
      </details>

      <div class="row-between" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-hairline)">
        <button class="btn btn-sm btn-ghost" id="prevExBtn" ${activeWorkoutExIdx === 0 ? 'disabled' : ''}>← Anterior</button>
        <button class="btn btn-sm btn-ghost" id="delExBtn">Quitar</button>
        <button class="btn btn-sm btn-ghost" id="nextExBtn" ${activeWorkoutExIdx >= draft.exercises.length - 1 ? 'disabled' : ''}>Siguiente →</button>
      </div>
    </section>
  </div>`;

  const paintW = (val) => {
    const clean = Math.max(0, Math.round(val * 2) / 2);
    set.weight = clean;
    persistDraft();
    const ro = document.getElementById('wReadout');
    const sl = document.getElementById('wSlider');
    if (ro) ro.innerHTML = `${clean.toFixed(clean % 1 ? 1 : 0)}<span>${unit.toUpperCase()}</span>`;
    if (sl) {
      if (clean > Number(sl.max)) sl.max = String(Math.ceil((clean + 20) / 20) * 20);
      sl.value = String(clean);
      sl.style.setProperty('--pct', `${Math.round((clean / Number(sl.max)) * 100)}%`);
    }
  };

  const paintR = (val) => {
    const clean = Math.max(rMin, Math.min(rMax, Math.round(val)));
    set.reps = clean;
    persistDraft();
    const ro = document.getElementById('rReadout');
    const sl = document.getElementById('rSlider');
    if (ro) ro.innerHTML = `${clean}<span>reps</span>`;
    if (sl) {
      sl.value = String(clean);
      sl.style.setProperty('--pct', `${Math.round(((clean - rMin) / (rMax - rMin)) * 100)}%`);
    }
  };

  const paintH = (val) => {
    const clean = Math.max(10, Math.min(180, Math.round(val / 5) * 5));
    set.holdSec = clean;
    persistDraft();
    const ro = document.getElementById('hReadout');
    const sl = document.getElementById('hSlider');
    if (ro) ro.innerHTML = `${clean}<span>seg</span>`;
    if (sl) { sl.value = String(clean); sl.style.setProperty('--pct', `${Math.round(((clean - 10) / 170) * 100)}%`); }
  };

  const paintRnd = (val) => {
    const clean = Math.max(1, Math.min(15, Math.round(val)));
    set.rounds = clean;
    persistDraft();
    const ro = document.getElementById('rndReadout');
    const sl = document.getElementById('rndSlider');
    if (ro) ro.innerHTML = `${clean}<span>rondas</span>`;
    if (sl) { sl.value = String(clean); sl.style.setProperty('--pct', `${Math.round(((clean - 1) / 14) * 100)}%`); }
  };

  const paintWrk = (val) => {
    const clean = Math.max(15, Math.min(120, Math.round(val / 5) * 5));
    set.workSec = clean;
    persistDraft();
    const ro = document.getElementById('wrkReadout');
    const sl = document.getElementById('wrkSlider');
    if (ro) ro.innerHTML = `${clean}<span>seg</span>`;
    if (sl) { sl.value = String(clean); sl.style.setProperty('--pct', `${Math.round(((clean - 15) / 105) * 100)}%`); }
  };

  document.getElementById('wSlider')?.addEventListener('input', (e) => paintW(Number(e.target.value)));
  document.getElementById('wMinus')?.addEventListener('click', () => paintW((Number(set.weight) || 0) - wStep));
  document.getElementById('wPlus')?.addEventListener('click', () => paintW((Number(set.weight) || 0) + wStep));
  document.getElementById('rSlider')?.addEventListener('input', (e) => paintR(Number(e.target.value)));
  document.getElementById('rMinus')?.addEventListener('click', () => paintR((Number(set.reps) || rMin) - 1));
  document.getElementById('rPlus')?.addEventListener('click', () => paintR((Number(set.reps) || rMin) + 1));
  document.getElementById('hSlider')?.addEventListener('input', (e) => paintH(Number(e.target.value)));
  document.getElementById('hMinus')?.addEventListener('click', () => paintH(holdVal - 5));
  document.getElementById('hPlus')?.addEventListener('click', () => paintH(holdVal + 5));
  document.getElementById('rndSlider')?.addEventListener('input', (e) => paintRnd(Number(e.target.value)));
  document.getElementById('rndMinus')?.addEventListener('click', () => paintRnd(rndVal - 1));
  document.getElementById('rndPlus')?.addEventListener('click', () => paintRnd(rndVal + 1));
  document.getElementById('wrkSlider')?.addEventListener('input', (e) => paintWrk(Number(e.target.value)));
  document.getElementById('wrkMinus')?.addEventListener('click', () => paintWrk(workVal - 5));
  document.getElementById('wrkPlus')?.addEventListener('click', () => paintWrk(workVal + 5));

  mainEl.querySelectorAll('[data-set-mode]').forEach((b) => b.addEventListener('click', () => {
    ex.setMode = b.dataset.setMode;
    ex.sets[activeSetIdx] = normalizeSet({ ...ex.sets[activeSetIdx], type: ex.setMode }, ex);
    persistDraft();
    renderWorkout();
  }));
  mainEl.querySelectorAll('[data-rpe]').forEach((b) => b.addEventListener('click', () => {
    set.rpe = Number(b.dataset.rpe);
    persistDraft();
    renderWorkout();
  }));
  document.getElementById('setNoteInp')?.addEventListener('input', (e) => {
    set.note = e.target.value; persistDraft();
  });

  document.getElementById('toggleVarBtn')?.addEventListener('click', () => {
    showVariantMenu = !showVariantMenu; renderWorkout();
  });

  mainEl.querySelectorAll('[data-go-ex]').forEach((b) => b.addEventListener('click', () => {
    activeWorkoutExIdx = Number(b.dataset.goEx);
    const nxt = draft.exercises[activeWorkoutExIdx];
    const pIdx = nxt.sets.findIndex((s) => !s.done);
    activeSetIdx = pIdx >= 0 ? pIdx : nxt.sets.length - 1;
    renderWorkout();
  }));

  mainEl.querySelectorAll('[data-pick-var]').forEach((b) => b.addEventListener('click', () => {
    const chosen = CURATED_EXERCISES.find((x) => x.id === b.dataset.pickVar);
    if (!chosen || chosen.id === ex.id) return;
    const prevLast = getLastExercisePerformance(chosen.id, state.workouts);
    const wDef = prevLast?.best?.weight ?? set.weight ?? 0;
    const rDef = chosen.cardio ? 15 : (parseInt(String(chosen.reps).split('-')[0], 10) || set.reps || 10);
    draft.exercises[activeWorkoutExIdx] = {
      ...ex,
      id: chosen.id, n: chosen.n, e: chosen.e, m: chosen.m, pat: chosen.pat,
      compound: chosen.compound, cardio: Boolean(chosen.cardio), timed: Boolean(chosen.timed),
      rest: chosen.rest || 75,
      sets: ex.sets.map((s) => (s.done ? s : { weight: wDef, reps: rDef, done: false }))
    };
    toast(`Variante: ${chosen.n}`);
    renderWorkout();
  }));

  mainEl.querySelectorAll('[data-pick-set]').forEach((b) => b.addEventListener('click', () => {
    activeSetIdx = Number(b.dataset.pickSet); renderWorkout();
  }));

  document.getElementById('addSetChip')?.addEventListener('click', () => {
    ex.sets.push({ weight: set.weight, reps: set.reps, done: false });
    activeSetIdx = ex.sets.length - 1;
    renderWorkout();
  });

  document.getElementById('logSetBtn')?.addEventListener('click', async () => {
    const snap = { exIdx: activeWorkoutExIdx, setIdx: activeSetIdx, prev: { ...set } };
    const wasDone = set.done;
    set.done = true;
    vibrate(18);
    playCue(440);
    const nextPending = ex.sets.findIndex((s, i) => i > activeSetIdx && !s.done);
    if (!wasDone && nextPending >= 0) {
      ex.sets[nextPending] = normalizeSet({ ...ex.sets[nextPending], ...set, done: false }, ex);
    }
    if (!wasDone && mode !== 'interval-rounds') startRestTimer(ex.rest || 75);

    const undoFn = async () => {
      draft.exercises[snap.exIdx].sets[snap.setIdx] = snap.prev;
      activeWorkoutExIdx = snap.exIdx;
      activeSetIdx = snap.setIdx;
      await persistDraft();
      renderWorkout();
    };

    if (nextPending >= 0) {
      activeSetIdx = nextPending;
      toast(`Set ${snap.setIdx + 1} guardado.`, undoFn);
    } else if (!wasDone && activeWorkoutExIdx < draft.exercises.length - 1) {
      toast(`${ex.n} listo — siguiente ejercicio.`, undoFn);
      activeWorkoutExIdx += 1;
      const nxtEx = draft.exercises[activeWorkoutExIdx];
      const np = nxtEx.sets.findIndex((s) => !s.done);
      activeSetIdx = np >= 0 ? np : 0;
    } else {
      toast('Set guardado.', undoFn);
    }
    await persistDraft();
    renderWorkout();
  });

  document.getElementById('prevExBtn')?.addEventListener('click', () => {
    if (activeWorkoutExIdx > 0) { activeWorkoutExIdx -= 1; activeSetIdx = 0; renderWorkout(); }
  });
  document.getElementById('nextExBtn')?.addEventListener('click', () => {
    if (activeWorkoutExIdx < draft.exercises.length - 1) { activeWorkoutExIdx += 1; activeSetIdx = 0; renderWorkout(); }
  });
  document.getElementById('delExBtn')?.addEventListener('click', () => {
    draft.exercises.splice(activeWorkoutExIdx, 1);
    activeWorkoutExIdx = Math.max(0, activeWorkoutExIdx - 1);
    activeSetIdx = 0;
    renderWorkout();
  });

  document.getElementById('addExBtn')?.addEventListener('click', () => openExercisePickerFn(draft));
  document.getElementById('muscleMapBtn')?.addEventListener('click', () => openExercisePickerFn(draft, selectedMuscle));
  document.getElementById('lensCamBtn')?.addEventListener('click', () => openMachineLensSheet(draft));

  document.getElementById('saveWorkoutBtn')?.addEventListener('click', async () => {
    let totalVolume = 0;
    let cardioMin = 0;
    let setsCompleted = 0;
    for (const item of draft.exercises) {
      for (const s of item.sets) {
        if (!s.done) continue;
        setsCompleted += 1;
        const st = s.type || (item.cardio ? 'interval-rounds' : (item.timed ? 'time-hold' : 'reps-load'));
        if (st === 'interval-rounds') cardioMin += Math.max(1, Math.round(((s.rounds || 4) * ((s.workSec || 45) + (s.restSec || 30))) / 60));
        else if (st === 'reps-load') totalVolume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
      }
    }
    if (setsCompleted === 0) return toast('Registra al menos 1 set primero.');
    const durationMin = Math.max(5, Math.round((Date.now() - draft.startedAt) / 60000));
    state.workouts.push({
      id: draft.id,
      date: todayISO(),
      label: draft.label,
      unit,
      deviceId: state.deviceId,
      durationMin,
      totalVolume: Math.round(totalVolume * 10) / 10,
      cardioMin,
      setsCompleted,
      exercises: draft.exercises.map((e) => ({ id: e.id, n: e.n, e: e.e, m: e.m, setMode: e.setMode, cardio: e.cardio, sets: e.sets })),
      updatedAt: new Date().toISOString()
    });
    workoutDraft = null;
    activeWorkoutExIdx = 0;
    activeSetIdx = 0;
    await persistDraft();
    await cancelTimer();
    await saveState();
    toast(`Sesión guardada: ${setsCompleted} sets · ${Math.round(totalVolume)} ${unit}.`);
    setView('home');
  });
}

async function openExercisePickerFn(draft, initialMuscle = 'all') {
  if (!fullExerciseDb) {
    try {
      const res = await fetch('./data/exercises-db.json');
      fullExerciseDb = await res.json();
    } catch { fullExerciseDb = []; }
  }
  let filterMuscle = initialMuscle || 'all';
  const recovery = computeMuscleRecovery(state.workouts, state.muscleFatigue);

  const matchMuscle = (ex, target) => {
    if (!target || target === 'all') return true;
    const ms = Array.isArray(ex.m) ? ex.m.map((x) => String(x).toLowerCase()) : [String(ex.m || '').toLowerCase()];
    if (target === 'biceps') return ms.some((m) => m === 'biceps' || m === 'forearms');
    if (target === 'middle back') return ms.some((m) => m === 'middle back' || m === 'traps');
    if (target === 'glutes') return ms.some((m) => m === 'glutes' || m === 'adductors' || m === 'abductors');
    return ms.includes(target);
  };

  const buildList = (q = '', eq = 'all') => {
    const ql = q.trim().toLowerCase();
    const curatedHits = CURATED_EXERCISES.filter((e) =>
      matchMuscle(e, filterMuscle) &&
      (eq === 'all' || e.e === eq) &&
      (!ql || e.n.toLowerCase().includes(ql) || (MUSCLE_LABELS[e.m] || '').toLowerCase().includes(ql))
    );
    const dbHits = (fullExerciseDb || []).filter((e) => {
      const muscles = (Array.isArray(e.m) ? e.m.join(' ') : String(e.m || '')).toLowerCase();
      return matchMuscle(e, filterMuscle) &&
        (eq === 'all' || e.e === eq) &&
        (!ql || e.n.toLowerCase().includes(ql) || muscles.includes(ql));
    }).slice(0, 30);
    const seen = new Set();
    return [...curatedHits, ...dbHits].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).slice(0, 36);
  };

  const draw = (q = '', eq = 'all') => {
    const list = buildList(q, eq);
    const mapBox = document.getElementById('pickerBodyMap');
    if (mapBox) {
      mapBox.innerHTML = renderBodyMapSVG(recovery, filterMuscle === 'all' ? '' : filterMuscle, true);
      mapBox.querySelectorAll('[data-muscle]').forEach((g) => g.addEventListener('click', () => {
        const m = g.dataset.muscle;
        filterMuscle = filterMuscle === m ? 'all' : m;
        if (filterMuscle !== 'all') selectedMuscle = filterMuscle;
        draw(document.getElementById('pickSearch')?.value || '', document.getElementById('pickEq')?.value || 'all');
      }));
    }
    const labelEl = document.getElementById('pickMuscleTag');
    const buildBtn = document.getElementById('buildMuscleSessionBtn');
    if (labelEl) labelEl.textContent = filterMuscle === 'all' ? 'Todos los músculos' : (MUSCLE_LABELS[filterMuscle] || filterMuscle);
    if (buildBtn) {
      buildBtn.classList.toggle('hidden', filterMuscle === 'all');
      buildBtn.textContent = `Armar sesión de ${MUSCLE_LABELS[filterMuscle] || filterMuscle} → Entrenar`;
    }

    document.getElementById('pickerResults').innerHTML = list.length ? `<div class="picker-grid">${list.map((e) => {
      const m = Array.isArray(e.m) ? (e.m[0] || '') : e.m;
      return `
        <button class="picker-card" data-pick-new="${esc(e.id)}">
          <img src="${exerciseImageUrl(e.id)}" alt="${esc(e.n)}" loading="lazy" onerror="this.style.visibility='hidden'">
          <div class="pc-meta">
            <div class="pc-name">${esc(e.n)}</div>
            <div class="pc-sub">${esc(EQUIPMENT_LABELS[e.e] || e.e)} · ${esc(MUSCLE_LABELS[m] || m)}</div>
          </div>
        </button>
      `;
    }).join('')}</div>` : '<div class="empty small">Sin resultados para ese filtro.</div>';

    modalRoot.querySelectorAll('[data-pick-new]').forEach((b) => b.addEventListener('click', async () => {
      const picked = list.find((x) => x.id === b.dataset.pickNew);
      if (picked) {
        const isCardio = picked.e === 'cardio' || picked.c === 'cardio' || Boolean(picked.cardio);
        const m = Array.isArray(picked.m) ? (picked.m[0] || 'chest') : picked.m;
        const last = getLastExercisePerformance(picked.id, state.workouts);
        draft.exercises.push({
          id: picked.id, n: picked.n, e: picked.e, m,
          setMode: isCardio ? 'interval-rounds' : (picked.timed ? 'time-hold' : 'reps-load'),
          compound: Boolean(picked.compound), cardio: isCardio,
          targetSets: isCardio ? 1 : 3, targetReps: isCardio ? '15' : (picked.reps || '8-12'),
          rest: isCardio ? 0 : (picked.rest || 75),
          sets: Array.from({ length: isCardio ? 1 : 3 }, () => normalizeSet({ weight: last?.best?.weight || 0, reps: isCardio ? 15 : 10 }, picked))
        });
        activeWorkoutExIdx = draft.exercises.length - 1;
        activeSetIdx = 0;
        await persistDraft();
        toast(`Añadido: ${picked.n}`);
        closeModal(); renderWorkout();
      }
    }));
  };

  openModal(`
    <div class="row-between" style="margin-bottom:10px">
      <div>
        <strong>Catálogo por músculo (${fullExerciseDb?.length || CURATED_EXERCISES.length})</strong>
        <div class="small muted">Toca cualquier músculo en el mapa para filtrar.</div>
      </div>
      <button class="btn btn-sm btn-ghost" id="mClose">Cerrar</button>
    </div>
    <div class="muscle-picker-split">
      <div class="card card-tight stack" style="gap:10px">
        <div id="pickerBodyMap"></div>
        <div class="row-between">
          <span class="badge crimson" id="pickMuscleTag">Todos los músculos</span>
          <button class="btn btn-sm btn-ghost" id="clearMuscleFilterBtn">Ver todos</button>
        </div>
        <button class="btn btn-sm btn-primary btn-block hidden" id="buildMuscleSessionBtn">Armar sesión</button>
      </div>
      <div class="stack" style="gap:10px">
        <div class="row" style="gap:8px;flex-wrap:nowrap">
          <input id="pickSearch" placeholder="Buscar: curl, press, squat, máquina..." style="flex:1">
          <select id="pickEq" style="width:142px">
            <option value="all">Todo equipo</option>
            ${Object.entries(EQUIPMENT_LABELS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}
          </select>
        </div>
        <div id="pickerResults" style="max-height:56vh;overflow-y:auto;padding-right:2px"></div>
      </div>
    </div>
  `);
  modalRoot.querySelector('.modal')?.classList.add('modal-wide');
  document.getElementById('mClose').addEventListener('click', closeModal);
  document.getElementById('clearMuscleFilterBtn')?.addEventListener('click', () => {
    filterMuscle = 'all';
    draw(document.getElementById('pickSearch').value, document.getElementById('pickEq').value);
  });
  document.getElementById('buildMuscleSessionBtn')?.addEventListener('click', async () => {
    const picks = buildList('', document.getElementById('pickEq').value).slice(0, 4);
    if (!picks.length) return;
    workoutDraft = {
      id: uid('w'),
      date: todayISO(),
      dayIndex: selectedDayIdx,
      label: `Sesión · ${MUSCLE_LABELS[filterMuscle] || filterMuscle}`,
      startedAt: Date.now(),
      exercises: picks.map((p) => {
        const m = Array.isArray(p.m) ? (p.m[0] || filterMuscle) : p.m;
        const last = getLastExercisePerformance(p.id, state.workouts);
        return {
          id: p.id, n: p.n, e: p.e, m,
          setMode: p.e === 'cardio' ? 'interval-rounds' : 'reps-load',
          compound: Boolean(p.compound), cardio: p.e === 'cardio',
          targetSets: 3, targetReps: p.reps || '8-12', rest: p.rest || 75,
          sets: Array.from({ length: 3 }, () => normalizeSet({ weight: last?.best?.weight || 0, reps: 10 }, p))
        };
      })
    };
    activeWorkoutExIdx = 0; activeSetIdx = 0;
    await persistDraft();
    closeModal();
    toast(`Sesión de ${MUSCLE_LABELS[filterMuscle] || filterMuscle} lista.`);
    renderWorkout();
  });
  const si = document.getElementById('pickSearch');
  const se = document.getElementById('pickEq');
  si.addEventListener('input', () => draw(si.value, se.value));
  se.addEventListener('change', () => draw(si.value, se.value));
  draw();
}

function openMachineLensSheet(draft) {
  const hasProxy = location.protocol === 'https:' || location.hostname === 'localhost';
  const hasKey = hasProxy || Boolean(state.profile.geminiKey);
  openModal(`
    <div class="row-between" style="margin-bottom:8px">
      <strong>Identificar máquina por foto</strong>
      <button class="btn btn-sm btn-ghost" id="mClose">Cerrar</button>
    </div>
    <p class="small muted" style="margin:0 0 12px">
      Google Lens no tiene API pública gratuita. Aquí usamos <strong>Gemini Vision</strong> (API oficial de Google con cuota gratuita en AI Studio) o puedes abrir el mapa muscular.
    </p>
    <div class="stack" style="gap:10px">
      <label class="btn btn-primary btn-block" style="cursor:pointer">
        📷 Tomar o elegir foto de la máquina
        <input type="file" id="lensFileInp" accept="image/*" capture="environment" class="hidden">
      </label>
      <img id="lensPreview" class="hidden" alt="Vista previa" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;border:1px solid var(--border-hairline)">
      <div id="lensStatus" class="small muted"></div>
      <div id="lensResult"></div>
      ${!hasKey ? `
        <div class="advice-item" style="font-size:12px">
          Para reconocimiento automático con IA, pega tu clave gratuita de <strong>aistudio.google.com</strong> en <strong>Ajustes → Cámara / IA (Gemini)</strong>.
        </div>
        <button class="btn btn-ghost btn-block" id="lensGoMapBtn">Buscar manualmente en el mapa muscular</button>
      ` : ''}
    </div>
  `);
  document.getElementById('mClose').addEventListener('click', closeModal);
  document.getElementById('lensGoMapBtn')?.addEventListener('click', () => {
    closeModal(); openExercisePickerFn(draft);
  });
  document.getElementById('lensFileInp')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prev = document.getElementById('lensPreview');
    const st = document.getElementById('lensStatus');
    const resBox = document.getElementById('lensResult');
    prev.src = URL.createObjectURL(file);
    prev.classList.remove('hidden');
    if (!hasKey) {
      st.textContent = 'Foto lista. Configura tu clave Gemini en Ajustes para identificarla automáticamente, o usa el mapa muscular.';
      return;
    }
    st.textContent = 'Analizando máquina con Gemini Vision...';
    resBox.innerHTML = '';
    try {
      const token = await cloud.getAccessToken(state.cloud).catch(() => '');
      const info = await identifyMachineWithGemini(file, state.profile.geminiKey, token);
      st.textContent = '';
      resBox.innerHTML = `
        <div class="card card-tight stack" style="gap:8px">
          <div class="row-between">
            <strong>${esc(info.name)}</strong>
            <span class="badge crimson">${esc(MUSCLE_LABELS[info.muscle] || info.muscle)}</span>
          </div>
          ${info.tip ? `<div class="small muted">${esc(info.tip)}</div>` : ''}
          <button class="btn btn-sm btn-primary" id="lensFilterMuscleBtn">Ver ejercicios de ${esc(MUSCLE_LABELS[info.muscle] || info.muscle)} con foto</button>
        </div>
      `;
      document.getElementById('lensFilterMuscleBtn')?.addEventListener('click', () => {
        closeModal(); openExercisePickerFn(draft, info.muscle);
      });
    } catch (err) {
      st.textContent = 'No se pudo analizar la foto: ' + (err.message || err);
    }
  });
}

function renderNutrition() {
  const targets = computeTargets(state.profile);
  const allFoods = [...FOODS_DB, ...(state.customFoods || [])];
  const plateSum = calcPlateSummary(plateDraft.items, plateDraft.cookingId, plateDraft.oilMult);
  const plateAdvice = evaluatePlateAdvice(plateSum, state.profile);
  const dayMeals = getTodayMeals();
  const dayTotals = getDayNutritionTotals(todayISO());
  const dayAdvice = evaluateDayAdvice(dayTotals, targets, state.profile.goal);

  const q = foodSearch.trim().toLowerCase();
  const filtered = allFoods.filter((f) =>
    (foodCat === 'all' || f.cat === foodCat) &&
    (!q || f.name.toLowerCase().includes(q))
  );

  const catLabels = { all: 'Todos', protein: 'Proteína (⅓)', carb: 'Carbos (⅓)', veg: 'Vegetales (⅓)', extra: 'Grasas / Extras' };

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Nutrición · Regla de los Tercios</h1>
        <p class="view-sub">Sin báscula: arma tu plato por tercios, indica cómo se cocinó y recibe ajustes para <strong>${esc(targets.label.toLowerCase())}</strong>.</p>
      </div>
      <span class="badge amber">Meta: ${targets.kcal} kcal · ${targets.proteinG}g P · ${targets.carbsG}g C · ${targets.fatG}g G</span>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <!-- Plato interactivo -->
      <section class="card stack">
        <div class="card-title">
          <span>Constructor de plato</span>
          <select id="mealTypeSel" style="width:138px;padding:5px 8px;font-size:12.5px">
            ${['Desayuno', 'Almuerzo', 'Cena', 'Snack'].map((t) => `<option ${plateDraft.mealType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="plate-wrap">
          ${renderPlateSVG(plateSum.shares)}
          <div class="stack" style="gap:8px;width:100%">
            <div class="legend-item"><span class="swatch" style="background:#2e5ea6"></span>Proteína · <strong>${plateSum.p} g</strong></div>
            <div class="legend-item"><span class="swatch" style="background:#d8d4ce"></span>Carbos · <strong>${plateSum.c} g</strong></div>
            <div class="legend-item"><span class="swatch" style="background:#b57b42"></span>Vegetales / Fibra · <strong>${plateSum.f} g fibra</strong></div>
            <div class="small muted">Grasas totales: ${plateSum.g} g · Cocción: +${plateSum.cookKcal} kcal</div>
            <div style="font-size:24px;font-weight:600;margin-top:2px">${plateSum.kcal} <span class="kpi-unit">kcal estimadas</span></div>
          </div>
        </div>

        <div class="grid-2" style="gap:10px">
          <label class="field">¿Con qué / cómo fue cocinado?
            <select id="cookMethodSel">
              ${COOKING_METHODS.map((c) => `<option value="${c.id}" ${plateDraft.cookingId === c.id ? 'selected' : ''}>${esc(c.name)} (+${c.kcal} kcal)</option>`).join('')}
            </select>
          </label>
          <label class="field">Cantidad de aceite / salsa
            <select id="oilMultSel">
              <option value="0.5" ${plateDraft.oilMult === 0.5 ? 'selected' : ''}>Poca (0.5×)</option>
              <option value="1" ${plateDraft.oilMult === 1 ? 'selected' : ''}>Normal (1×)</option>
              <option value="1.5" ${plateDraft.oilMult === 1.5 ? 'selected' : ''}>Bastante (1.5×)</option>
            </select>
          </label>
        </div>

        <div class="stack" style="gap:6px">
          ${plateDraft.items.length ? plateDraft.items.map((it, i) => `
            <div class="list-item" style="padding:8px 10px">
              <div>
                <div style="font-size:13px;font-weight:500">${esc(it.name)}</div>
                <div class="small dim">${it.portionLabel} (~${it.grams} g) · ${it.kcal} kcal · ${it.p}g P</div>
              </div>
              <button class="btn btn-sm btn-ghost" data-del-pitem="${i}">✕</button>
            </div>
          `).join('') : '<div class="small dim" style="text-align:center;padding:6px">Añade alimentos abajo para armar tu plato.</div>'}
        </div>

        <div class="stack" style="gap:6px">
          ${plateAdvice.map((a) => `<div class="advice-item ${a.level}">${esc(a.text)}</div>`).join('')}
        </div>

        <div class="row">
          <button class="btn btn-primary" style="flex:1" id="savePlateBtn">Guardar plato de hoy</button>
          <button class="btn btn-ghost" id="clearPlateBtn">Limpiar</button>
        </div>
      </section>

      <!-- Catálogo USDA + Open Food Facts -->
      <section class="card stack">
        <div class="card-title"><span>Añadir alimentos</span><span class="badge pine">USDA offline + Open Food Facts</span></div>
        <div class="row" style="gap:8px">
          <input id="foodSearchInp" placeholder="Buscar: pollo, arepa, arroz, caraotas..." value="${esc(foodSearch)}" style="flex:1">
          <button class="btn btn-sm btn-amber" id="offSearchBtn">${offLoading ? 'Buscando...' : 'Open Food Facts'}</button>
        </div>
        <div class="row" style="gap:6px">
          ${Object.entries(catLabels).map(([k, lbl]) => `
            <button class="chip ${foodCat === k ? 'active' : ''}" data-fcat="${k}">${lbl}</button>
          `).join('')}
        </div>

        ${offResults.length ? `
          <div class="small" style="color:var(--amber)">Resultados en vivo de Open Food Facts (100 g):</div>
          <div class="stack" style="gap:6px;max-height:190px;overflow-y:auto">
            ${offResults.map((f, i) => `
              <div class="list-item" style="padding:8px 10px">
                <div>
                  <div style="font-size:13px">${esc(f.name)}</div>
                  <div class="small dim">${f.kcal} kcal · ${f.p}g P · ${f.c}g C · ${f.g}g G</div>
                </div>
                <button class="btn btn-sm btn-amber" data-off-add="${i}">+ Guardar</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="stack" style="gap:7px;max-height:360px;overflow-y:auto;padding-right:2px">
          ${filtered.map((f) => `
            <div class="list-item" style="flex-direction:column;align-items:stretch;gap:7px;padding:10px">
              <div class="row-between">
                <div>
                  <span style="font-weight:500">${esc(f.name)}</span>
                  <div class="small dim">${esc(f.unit || f.thirdG + ' g')} · ${Math.round(f.kcal * f.thirdG / 100)} kcal / ⅓ plato</div>
                </div>
                <span class="badge ${f.cat === 'protein' ? 'pine' : f.cat === 'carb' ? 'amber' : f.cat === 'veg' ? 'sage' : ''}">${catLabels[f.cat] || f.cat}</span>
              </div>
              <div class="row" style="gap:5px">
                ${PORTION_OPTIONS.slice(0, 4).map((o) => `
                  <button class="chip" data-add-food="${esc(f.id)}:${o.id}">${o.label}</button>
                `).join('')}
              </div>
            </div>
          `).join('')}
          ${!filtered.length ? '<div class="empty small">No está en la base local. Pulsa <strong>Open Food Facts</strong> para buscarlo online.</div>' : ''}
        </div>
      </section>
    </div>

    <section class="card stack">
      <div class="card-title">
        <span>Registro de hoy (${Math.round(dayTotals.kcal)} / ${targets.kcal} kcal)</span>
        <span class="small muted">P ${Math.round(dayTotals.p)}g · C ${Math.round(dayTotals.c)}g · G ${Math.round(dayTotals.g)}g · Fibra ${Math.round(dayTotals.f)}g</span>
      </div>
      <div class="stack" style="gap:6px">
        ${dayAdvice.map((a) => `<div class="advice-item ${a.level}">${esc(a.text)}</div>`).join('')}
      </div>
      ${dayMeals.length ? dayMeals.slice().reverse().map((m) => `
        <div class="list-item">
          <div>
            <strong>${esc(m.mealType)}</strong> <span class="small dim">· ${esc(m.cookName || '')}</span>
            <div class="small muted">${(m.items || []).map((i) => `${esc(i.name)} (${i.portionLabel})`).join(', ')}</div>
          </div>
          <div class="row" style="gap:8px">
            <span class="badge amber">${m.kcal} kcal · ${m.p}g P</span>
            <button class="btn btn-sm btn-ghost" data-del-meal="${esc(m.id)}">✕</button>
          </div>
        </div>
      `).join('') : '<div class="empty small">Aún no registras comidas hoy.</div>'}
    </section>
  `;

  document.getElementById('mealTypeSel')?.addEventListener('change', (e) => { plateDraft.mealType = e.target.value; });
  document.getElementById('cookMethodSel')?.addEventListener('change', (e) => { plateDraft.cookingId = e.target.value; renderNutrition(); });
  document.getElementById('oilMultSel')?.addEventListener('change', (e) => { plateDraft.oilMult = Number(e.target.value); renderNutrition(); });
  document.getElementById('foodSearchInp')?.addEventListener('input', (e) => {
    foodSearch = e.target.value;
    const caret = e.target.selectionStart;
    renderNutrition();
    const inp = document.getElementById('foodSearchInp');
    inp?.focus(); inp?.setSelectionRange(caret, caret);
  });

  mainEl.querySelectorAll('[data-fcat]').forEach((b) => b.addEventListener('click', () => { foodCat = b.dataset.fcat; renderNutrition(); }));

  mainEl.querySelectorAll('[data-add-food]').forEach((b) => b.addEventListener('click', () => {
    const [fid, pid] = b.dataset.addFood.split(':');
    const food = allFoods.find((x) => x.id === fid);
    if (!food) return;
    const m = calcItemMacros(food, pid);
    plateDraft.items.push({ foodId: food.id, name: food.name, cat: food.cat, ...m });
    renderNutrition();
  }));

  mainEl.querySelectorAll('[data-del-pitem]').forEach((b) => b.addEventListener('click', () => {
    plateDraft.items.splice(Number(b.dataset.delPitem), 1);
    renderNutrition();
  }));

  document.getElementById('clearPlateBtn')?.addEventListener('click', () => { plateDraft.items = []; renderNutrition(); });

  document.getElementById('savePlateBtn')?.addEventListener('click', async () => {
    if (!plateDraft.items.length) return toast('Agrega al menos un alimento a tu plato.');
    state.meals.push({
      id: uid('m'),
      date: todayISO(),
      mealType: plateDraft.mealType,
      cookingId: plateDraft.cookingId,
      cookName: plateSum.cookName,
      kcal: plateSum.kcal,
      p: plateSum.p,
      c: plateSum.c,
      g: plateSum.g,
      f: plateSum.f,
      shares: plateSum.shares,
      items: plateDraft.items.map((i) => ({ name: i.name, portionLabel: i.portionLabel, grams: i.grams, kcal: i.kcal, p: i.p })),
      updatedAt: new Date().toISOString()
    });
    plateDraft.items = [];
    await saveState();
    toast(`Plato guardado (${plateSum.kcal} kcal · ${plateSum.p}g P).`);
    renderNutrition();
  });

  mainEl.querySelectorAll('[data-del-meal]').forEach((b) => b.addEventListener('click', async () => {
    state.meals = state.meals.filter((m) => m.id !== b.dataset.delMeal);
    await saveState(); renderNutrition();
  }));

  document.getElementById('offSearchBtn')?.addEventListener('click', async () => {
    if (foodSearch.trim().length < 2) return toast('Escribe al menos 2 letras para buscar.');
    offLoading = true; renderNutrition();
    try {
      offResults = await searchOpenFoodFacts(foodSearch);
      if (!offResults.length) toast('Open Food Facts no encontró resultados.');
    } catch {
      toast('Sin conexión a Open Food Facts en este momento.');
    } finally {
      offLoading = false; renderNutrition();
    }
  });

  mainEl.querySelectorAll('[data-off-add]').forEach((b) => b.addEventListener('click', async () => {
    const f = offResults[Number(b.dataset.offAdd)];
    if (!f) return;
    if (!state.customFoods.some((x) => x.id === f.id)) state.customFoods.unshift(f);
    const m = calcItemMacros(f, 'third');
    plateDraft.items.push({ foodId: f.id, name: f.name, cat: f.cat, ...m });
    offResults = [];
    await saveState();
    toast(`Guardado y añadido: ${f.name}`);
    renderNutrition();
  }));
}

async function refreshCloudData() {
  if (!cloud.isConfigured(state.cloud)) return;
  try {
    cloudSession = await cloud.getSession(state.cloud);
    if (cloudSession) {
      myLeagues = await cloud.listMyLeagues(state.cloud);
      if (myLeagues.length && !activeLeagueId) activeLeagueId = myLeagues[0].id;
      if (activeLeagueId) leagueBoard = await cloud.getLeaderboard(state.cloud, activeLeagueId, leagueDays);
    }
  } catch (err) {
    console.warn('Cloud refresh:', err);
  }
}

function renderLeagues() {
  const configured = cloud.isConfigured(state.cloud);
  const myStreak = computeStreak(state.workouts);

  if (!configured) {
    mainEl.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Ligas &amp; Amigos</h1>
          <p class="view-sub">Cuentas reales, sincronización PC ↔ Android y competencia por código de invitación.</p>
        </div>
      </div>
      <section class="card stack">
        <div class="card-title"><span>Conecta Supabase para activar cuentas y ligas (plan gratis)</span><span class="badge amber">Modo local activo</span></div>
        <p class="muted" style="margin:0">Ahora mismo tus datos se guardan localmente en este dispositivo. Cuando quieras sincronizar entre PC y Android e invitar a tus amigos con un código tipo <span class="mono">TP-7A4F2</span>:</p>
        <ol class="muted" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px">
          <li>Crea un proyecto gratis en <strong>supabase.com</strong>.</li>
          <li>Ejecuta el SQL incluido (<strong>Copiar SQL</strong> en Ajustes → Nube).</li>
          <li>Pega tu <strong>Project URL</strong> y <strong>Anon Key</strong> en Ajustes.</li>
        </ol>
        <div class="row">
          <button class="btn btn-primary" id="goSettingsCloud">Configurar Supabase</button>
        </div>
      </section>
      <section class="card stack" style="margin-top:16px">
        <div class="card-title"><span>Tu puntaje actual (local)</span><span class="badge pine">Últimos 7 días</span></div>
        <div class="grid-3">
          <div class="list-item"><span>Sesiones (7 d)</span><strong>${state.workouts.filter((w) => (Date.now() - new Date(w.date + 'T00:00:00')) <= 7 * 86400000).length}</strong></div>
          <div class="list-item"><span>Racha actual</span><strong>${myStreak}</strong></div>
          <div class="list-item"><span>Volumen relativo</span><strong>${Math.round((state.workouts.reduce((a, w) => a + (w.totalVolume || 0), 0) / Math.max(state.profile.weightKg || 75, 35)) * 10) / 10}×</strong></div>
        </div>
      </section>
    `;
    document.getElementById('goSettingsCloud')?.addEventListener('click', () => setView('settings'));
    return;
  }

  if (!cloudSession) {
    mainEl.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Inicia sesión en Twins Fire Cloud</h1>
          <p class="view-sub">Sincroniza tus rutinas y platos entre PC y Android y compite con tus amigos.</p>
        </div>
      </div>
      <section class="card stack" style="max-width:440px">
        <label class="field">Alias visible en rankings
          <input id="authName" value="${esc(state.profile.name)}" placeholder="Ej. Cooper">
        </label>
        <label class="field">Correo electrónico
          <input id="authEmail" type="email" placeholder="tu@correo.com">
        </label>
        <label class="field">Contraseña (mín. 6 caracteres)
          <input id="authPass" type="password" placeholder="••••••">
        </label>
        <div class="row">
          <button class="btn btn-primary" style="flex:1" id="authLoginBtn">Entrar</button>
          <button class="btn btn-amber" style="flex:1" id="authSignupBtn">Crear cuenta</button>
        </div>
      </section>
    `;
    const runAuth = async (mode) => {
      const email = document.getElementById('authEmail').value;
      const pass = document.getElementById('authPass').value;
      const name = document.getElementById('authName').value.trim();
      if (name) { state.profile.name = name; await saveState(); }
      try {
        if (mode === 'up') {
          await cloud.signUp(state.cloud, email, pass, state.profile.name);
          toast('Cuenta creada. Si Supabase pide confirmar correo, revísalo.');
        } else {
          await cloud.signIn(state.cloud, email, pass);
          toast('Sesión iniciada.');
        }
        await refreshCloudData();
        renderLeagues();
      } catch (e) {
        toast('Error: ' + (e.message || e));
      }
    };
    document.getElementById('authLoginBtn')?.addEventListener('click', () => runAuth('in'));
    document.getElementById('authSignupBtn')?.addEventListener('click', () => runAuth('up'));
    return;
  }

  const activeLeague = myLeagues.find((l) => l.id === activeLeagueId);

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Ligas &amp; Sincronización</h1>
        <p class="view-sub">Conectado como <strong>${esc(cloudSession.user.email)}</strong> · Última sync: ${state.cloud.lastSync ? new Date(state.cloud.lastSync).toLocaleTimeString() : 'pendiente'}</p>
      </div>
      <div class="row">
        <button class="btn btn-primary" id="syncNowBtn">Sincronizar ahora</button>
        <button class="btn btn-ghost" id="signOutBtn">Salir</button>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>Crear una liga privada</span></div>
        <div class="row">
          <input id="newLeagueName" placeholder="Ej. Bookhouse Boys" style="flex:1">
          <button class="btn btn-primary" id="createLeagueBtn">Crear</button>
        </div>
      </section>
      <section class="card stack">
        <div class="card-title"><span>Unirse con código</span></div>
        <div class="row">
          <input id="joinLeagueCode" placeholder="Ej. TP-7A4F2" style="flex:1;text-transform:uppercase">
          <button class="btn btn-amber" id="joinLeagueBtn">Unirme</button>
        </div>
      </section>
    </div>

    <section class="card stack">
      <div class="card-title">
        <span>Ranking competitivo</span>
        <div class="row" style="gap:6px">
          <select id="leaguePick" style="width:auto;padding:5px 8px;font-size:12.5px">
            ${myLeagues.map((l) => `<option value="${l.id}" ${l.id === activeLeagueId ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
          </select>
          <select id="leagueDaysSel" style="width:auto;padding:5px 8px;font-size:12.5px">
            <option value="7" ${leagueDays === 7 ? 'selected' : ''}>7 días</option>
            <option value="30" ${leagueDays === 30 ? 'selected' : ''}>30 días</option>
          </select>
        </div>
      </div>

      ${activeLeague ? `
        <div class="row-between" style="padding:8px 12px;border-radius:10px;background:rgba(217,155,82,0.09);border:1px solid rgba(217,155,82,0.35)">
          <span class="small">Código para invitar amigos: <strong class="mono" style="font-size:14px">${esc(activeLeague.invite_code)}</strong></span>
          <button class="btn btn-sm btn-amber" id="copyCodeBtn">Copiar código</button>
        </div>
      ` : ''}

      <div class="stack" style="gap:8px">
        ${leagueBoard.length ? leagueBoard.map((r, i) => `
          <div class="lb-row ${r.user_id === cloudSession.user.id ? 'me' : ''}">
            <div class="lb-rank">#${i + 1}</div>
            <div>
              <div style="font-weight:600">${esc(r.display_name)}</div>
              <div class="small muted">${r.sessions} ses. · Vol. rel. ${r.relative_volume}× · Cardio ${r.cardio_min} min · Racha ${r.streak_days}</div>
            </div>
            <span class="badge amber">${r.points} pts</span>
          </div>
        `).join('') : '<div class="empty small">Crea una liga o únete con un código para ver la tabla de posiciones.</div>'}
      </div>
      <div class="small dim">Fórmula justa: 25 pts/sesión + 5 pts × racha (tope 30) + 0.5 pts/min cardio + 0.25 × volumen relativo al peso corporal. Nunca se comparten tus comidas privadas.</div>
    </section>
  `;

  document.getElementById('syncNowBtn')?.addEventListener('click', async () => {
    try {
      const merged = await cloud.syncAll(state, myStreak);
      state.workouts = merged.workouts;
      state.meals = merged.meals;
      state.routine = merged.routine;
      state.cloud.lastSync = merged.lastSync;
      await saveState();
      await refreshCloudData();
      toast('Sincronización completada.');
      renderLeagues();
    } catch (e) { toast('Error al sincronizar: ' + (e.message || e)); }
  });

  document.getElementById('signOutBtn')?.addEventListener('click', handleLogout);

  document.getElementById('createLeagueBtn')?.addEventListener('click', async () => {
    const nm = document.getElementById('newLeagueName').value.trim();
    if (nm.length < 2) return toast('Escribe un nombre para la liga.');
    try {
      const l = await cloud.createLeague(state.cloud, nm);
      activeLeagueId = l.id;
      await refreshCloudData();
      toast(`Liga creada. Código: ${l.invite_code}`);
      renderLeagues();
    } catch (e) { toast('Error: ' + (e.message || e)); }
  });

  document.getElementById('joinLeagueBtn')?.addEventListener('click', async () => {
    const code = document.getElementById('joinLeagueCode').value.trim();
    if (!code) return toast('Escribe un código de invitación.');
    try {
      const l = await cloud.joinLeagueByCode(state.cloud, code);
      activeLeagueId = l.id;
      await refreshCloudData();
      toast(`Te uniste a ${l.name}.`);
      renderLeagues();
    } catch (e) { toast('Error: ' + (e.message || e)); }
  });

  document.getElementById('copyCodeBtn')?.addEventListener('click', async () => {
    if (!activeLeague) return;
    await navigator.clipboard?.writeText(activeLeague.invite_code);
    toast('Código copiado.');
  });

  document.getElementById('leaguePick')?.addEventListener('change', async (e) => {
    activeLeagueId = e.target.value;
    await refreshCloudData(); renderLeagues();
  });

  document.getElementById('leagueDaysSel')?.addEventListener('change', async (e) => {
    leagueDays = Number(e.target.value);
    await refreshCloudData(); renderLeagues();
  });
}

function renderSettings() {
  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Ajustes &amp; Respaldo</h1>
        <p class="view-sub">Personaliza Zen Glass, conecta Supabase y respalda tus datos.</p>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>Perfil y apariencia Zen Glass</span></div>
        <label class="field">Tu nombre / alias
          <input id="setName" value="${esc(state.profile.name)}">
        </label>
        <label class="field">Unidades de peso
          <select id="setUnit">
            <option value="kg" ${state.profile.unit === 'kg' ? 'selected' : ''}>Kilogramos (kg)</option>
            <option value="lb" ${state.profile.unit === 'lb' ? 'selected' : ''}>Libras (lb)</option>
          </select>
        </label>
        <label class="field">Tema
          <select id="setTheme">
            <option value="dark" ${(state.ui?.theme || 'dark') === 'dark' ? 'selected' : ''}>Oscuro (Notion)</option>
            <option value="light" ${state.ui?.theme === 'light' ? 'selected' : ''}>Claro (Notion)</option>
          </select>
        </label>
        <div class="row" style="gap:10px">
          <button class="chip ${state.profile.haptics !== false ? 'active' : ''}" id="toggleHapticsBtn">Háptica: ${state.profile.haptics !== false ? 'Sí' : 'No'}</button>
          <button class="chip ${state.profile.audioCue ? 'active' : ''}" id="toggleAudioBtn">Audio timer: ${state.profile.audioCue ? 'Sí' : 'No'}</button>
        </div>
        <label class="field">Opacidad de cristal (${Math.round((state.profile.glassOpacity || 0.44) * 100)}%)
          <input id="setGlass" type="range" min="0.28" max="0.84" step="0.02" value="${state.profile.glassOpacity || 0.44}">
        </label>
        ${deferredInstallPrompt ? '<button class="btn btn-primary" id="installPwaBtn">Instalar Twins Fire en este dispositivo</button>' : '<div class="small dim">En Android / Chrome: menú ⋮ → "Agregar a pantalla de inicio" una vez desplegada en Vercel (HTTPS).</div>'}
      </section>

      <section class="card stack">
        <div class="card-title"><span>Cuenta y acceso</span><span class="badge ${myAccess?.role === 'admin' ? 'crimson' : 'pine'}">${myAccess?.role === 'admin' ? 'Admin' : 'Miembro'}</span></div>
        <div class="small muted">${esc(cloudSession?.user?.email || 'Modo local')} · Última sync: ${state.cloud.lastSync ? new Date(state.cloud.lastSync).toLocaleTimeString() : 'pendiente'}</div>
        <div class="row">
          ${myAccess?.role === 'admin' ? '<button class="btn btn-primary" id="settingsGoAdmin">Panel Admin</button>' : ''}
          <button class="btn btn-ghost" id="settingsLogoutBtn">Cerrar sesión</button>
        </div>
        <div style="border-top:1px solid var(--border-hairline);padding-top:10px;margin-top:4px" class="stack">
          <div class="row-between" style="gap:8px;flex-wrap:wrap">
            <div>
              <div class="small"><strong>Perfil clínico y estilo de vida</strong></div>
              <div class="small dim tabular">
                IMC ${computeTargets(state.profile).bmi} (${esc(computeTargets(state.profile).bmiLabel)})${state.profile.profession ? ` · ${esc(state.profile.profession)}` : ''}${state.profile.pathologies?.length ? ` · ${state.profile.pathologies.length} ant.` : ''}
              </div>
            </div>
            <button class="btn btn-sm btn-ghost" id="settingsReopenOnboarding">Editar cuestionario</button>
          </div>
          <div class="small muted">Servidor Supabase conectado (<span class="mono">twins-fire</span>). Clave Gemini activa en servidor seguro.</div>
          <label class="field">Clave Gemini local (opcional, solo respaldo offline)
            <input id="geminiKeyInp" type="password" class="mono" placeholder="Opcional…" value="${esc(state.profile.geminiKey || '')}">
          </label>
          <input type="hidden" id="sbUrl" value="${esc(state.cloud.url)}">
          <input type="hidden" id="sbKey" value="${esc(state.cloud.anonKey)}">
        </div>
      </section>
    </div>

    <section class="card stack">
      <div class="card-title"><span>Respaldo (JSON y CSV)</span><span class="small dim">Esquema v${state.schemaVersion || 2}</span></div>
      <div class="row">
        <button class="btn btn-primary" id="exportBtn">Exportar JSON</button>
        <button class="btn btn-ghost" id="exportWorkoutsCsv">CSV entrenos</button>
        <button class="btn btn-ghost" id="exportMealsCsv">CSV comidas</button>
        <label class="btn btn-ghost" style="cursor:pointer">
          Importar JSON
          <input type="file" id="importInp" accept="application/json" class="hidden">
        </label>
      </div>
      <div style="padding-top:10px;border-top:1px solid var(--border-hairline)">
        <button class="btn btn-danger btn-sm" id="resetBtn">Borrar datos locales...</button>
      </div>
    </section>
  `;

  document.getElementById('setName')?.addEventListener('change', async (e) => {
    state.profile.name = e.target.value.trim() || 'Cooper';
    await saveState(); toast('Alias actualizado.');
  });
  document.getElementById('setUnit')?.addEventListener('change', async (e) => {
    state.profile.unit = e.target.value;
    await saveState(); toast('Unidad actualizada.');
  });
  document.getElementById('setTheme')?.addEventListener('change', async (e) => {
    state.ui = { ...(state.ui || {}), theme: e.target.value };
    applyTheme(); applyGlassOpacity();
    await saveState(); toast('Tema actualizado.');
  });
  document.getElementById('toggleHapticsBtn')?.addEventListener('click', async () => {
    state.profile.haptics = state.profile.haptics === false;
    setTimerPrefs({ haptics: state.profile.haptics });
    await saveState(); renderSettings();
  });
  document.getElementById('toggleAudioBtn')?.addEventListener('click', async () => {
    state.profile.audioCue = !state.profile.audioCue;
    setTimerPrefs({ audioCue: state.profile.audioCue });
    await saveState(); renderSettings();
  });
  document.getElementById('exportWorkoutsCsv')?.addEventListener('click', () => {
    downloadFile(`twins-fire-entrenos-${todayISO()}.csv`, workoutsToCSV(state.workouts), 'text/csv;charset=utf-8');
    toast('CSV de entrenamientos descargado.');
  });
  document.getElementById('exportMealsCsv')?.addEventListener('click', () => {
    downloadFile(`twins-fire-comidas-${todayISO()}.csv`, mealsToCSV(state.meals), 'text/csv;charset=utf-8');
    toast('CSV de comidas descargado.');
  });
  document.getElementById('setGlass')?.addEventListener('input', async (e) => {
    state.profile.glassOpacity = Number(e.target.value);
    applyGlassOpacity();
    await saveState();
  });
  document.getElementById('installPwaBtn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null; renderSettings();
  });
  document.getElementById('geminiKeyInp')?.addEventListener('change', async (e) => {
    state.profile.geminiKey = e.target.value.trim();
    await saveState();
    toast(state.profile.geminiKey ? 'Clave Gemini guardada en este dispositivo.' : 'Clave Gemini eliminada.');
  });
  document.getElementById('settingsGoAdmin')?.addEventListener('click', () => setView('admin'));
  document.getElementById('settingsReopenOnboarding')?.addEventListener('click', () => openOnboarding(1));
  document.getElementById('settingsLogoutBtn')?.addEventListener('click', handleLogout);
  document.getElementById('saveCloudBtn')?.addEventListener('click', async () => {
    state.cloud.url = document.getElementById('sbUrl').value.trim();
    state.cloud.anonKey = document.getElementById('sbKey').value.trim();
    await saveState();
    await refreshCloudData();
    updateSyncBadge();
    toast(cloud.isConfigured(state.cloud) ? 'Supabase conectado. Ve a Ligas para iniciar sesión.' : 'Modo local activo.');
  });
  document.getElementById('copySqlBtn')?.addEventListener('click', async () => {
    try {
      const res = await fetch('./supabase/schema.sql');
      const sql = await res.text();
      await navigator.clipboard.writeText(sql);
      toast('SQL copiado al portapapeles.');
    } catch { toast('Abre supabase/schema.sql desde la carpeta del proyecto.'); }
  });
  document.getElementById('exportBtn')?.addEventListener('click', () => {
    const clean = { ...state, cloud: { url: '', anonKey: '', lastSync: state.cloud.lastSync } };
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sycamore-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Respaldo descargado.');
  });
  document.getElementById('importInp')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed.profile) throw new Error('Formato inválido');
      state = { ...defaultState(), ...parsed, cloud: state.cloud };
      await saveState(); applyGlassOpacity();
      toast('Respaldo importado.');
      render();
    } catch { toast('No se pudo leer el archivo JSON.'); }
  });
  document.getElementById('resetBtn')?.addEventListener('click', () => {
    openModal(`
      <div class="row-between" style="margin-bottom:8px">
        <strong>¿Borrar todos los datos locales?</strong>
        <button class="btn btn-sm btn-ghost" id="mClose">Cancelar</button>
      </div>
      <p class="muted" style="margin:0 0 14px">Esto elimina sesiones, comidas y fatiga local de este dispositivo. Exporta un JSON o CSV primero si quieres conservarlos.</p>
      <div class="row">
        <button class="btn btn-danger" id="confirmResetBtn">Sí, borrar todo</button>
        <button class="btn btn-ghost" id="cancelResetBtn">Cancelar</button>
      </div>
    `);
    document.getElementById('mClose').addEventListener('click', closeModal);
    document.getElementById('cancelResetBtn').addEventListener('click', closeModal);
    document.getElementById('confirmResetBtn').addEventListener('click', async () => {
      await dbClear();
      await cancelTimer();
      state = migrateState(null, defaultState);
      state.routine = null;
      state.specialOverride = null;
      workoutDraft = null; pendingDraft = null;
      await saveState();
      closeModal();
      toast('Datos locales restablecidos.');
      setView('home');
    });
  });
}

// ===================== AUTH GATE & ADMIN =====================
function showAuthView(kind = 'auth') {
  document.body.classList.add('auth-locked');
  toggleAdminNav();
  if (kind === 'access') {
    renderAccessStatusGate({
      root: authGateEl,
      esc,
      access: myAccess,
      pendingCode: pendingInviteCode,
      busy: authBusy,
      errorMsg: authError,
      onRedeem: async ({ code, alias }) => {
        if (!code) { authError = 'Introduce tu código de invitación.'; showAuthView('access'); return; }
        authBusy = true; authError = ''; showAuthView('access');
        try {
          myAccess = await cloud.redeemInviteCode(state.cloud, code, alias);
          setPendingInvite('');
          await dbSet(userAccessKey(), myAccess);
          authBusy = false; authError = '';
          toast('Acceso activado. Bienvenido a Twins Fire.');
          await enterAuthenticatedApp();
        } catch (e) {
          authBusy = false;
          authError = e?.message || 'No se pudo activar el código.';
          showAuthView('access');
        }
      },
      onSignOut: handleLogout
    });
    return;
  }

  renderAuthGate({
    root: authGateEl,
    esc,
    mode: authMode,
    setMode: (m) => { authMode = m; authError = ''; showAuthView('auth'); },
    pendingCode: pendingInviteCode,
    busy: authBusy,
    errorMsg: authError,
    onLogin: async ({ email, password }) => {
      if (!email || !password) { authError = 'Completa correo y contraseña.'; showAuthView('auth'); return; }
      authBusy = true; authError = ''; showAuthView('auth');
      try {
        await cloud.signIn(state.cloud, email, password);
        authBusy = false; authError = '';
        await verifyAccessAndBoot();
      } catch (e) {
        authBusy = false;
        authError = e?.message || 'Correo o contraseña incorrectos.';
        showAuthView('auth');
      }
    },
    onSignup: async ({ email, password, alias, code }) => {
      if (!email || password.length < 6 || !code) {
        authError = 'Completa correo, contraseña (mín. 6) y código de invitación.';
        showAuthView('auth'); return;
      }
      authBusy = true; authError = '';
      setPendingInvite(code);
      showAuthView('auth');
      try {
        const res = await cloud.signUp(state.cloud, email, password, alias || 'Agente');
        if (res?.session) {
          cloudSession = res.session;
          myAccess = await cloud.redeemInviteCode(state.cloud, code, alias);
          setPendingInvite('');
          await dbSet(userAccessKey(), myAccess);
          authBusy = false; authError = '';
          toast('Cuenta creada. Bienvenido a Twins Fire.');
          await enterAuthenticatedApp();
        } else {
          authBusy = false;
          authMode = 'login';
          authError = 'Revisa tu correo para confirmar tu cuenta y luego inicia sesión (tu código quedó guardado).';
          showAuthView('auth');
        }
      } catch (e) {
        authBusy = false;
        authError = e?.message || 'No se pudo crear la cuenta.';
        showAuthView('auth');
      }
    }
  });
}

async function loadUserLocalState(uid) {
  let saved = await dbGet(userStateKey(uid), null);
  if (!saved) {
    // Migrar datos locales previos SOLO al primer usuario que inicie sesión en este navegador
    const migratedTo = await dbGet('legacyMigratedTo', null);
    if (!migratedTo) {
      const legacy = await dbGet('state', null);
      if (legacy) {
        saved = legacy;
        await dbSet('legacyMigratedTo', uid);
      }
    }
  }
  state = migrateState(saved, defaultState);
  const defCloud = defaultState().cloud;
  state.cloud = { ...(state.cloud || {}), url: defCloud.url, anonKey: defCloud.anonKey };
  if (myAccess?.display_name && myAccess.display_name !== 'Agente' && (!saved?.profile?.name || saved.profile.name === 'Cooper')) {
    state.profile.name = myAccess.display_name;
  }
  if (state.routine === undefined) state.routine = null;
  await dbSet(userStateKey(uid), state);
  pendingDraft = await dbGet(userDraftKey(uid), null);
}

function syncOnboardingToRoutine() {
  if (!state.routine) return;
  const p = state.profile;
  state.routine.meta = {
    ...(state.routine.meta || {}),
    onboardingProfile: {
      sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg: p.weightKg,
      waistCm: p.waistCm ?? null, sleepHours: p.sleepHours || null,
      habits: p.habits || [], profession: p.profession || '',
      workDemand: p.workDemand || 'mixed', shiftType: p.shiftType || 'day',
      stressLevel: p.stressLevel || 'mid', goal: p.goal, level: p.level,
      equipment: p.equipment || [], injuries: p.injuries || [], schedule: p.schedule || [],
      preferredExercises: p.preferredExercises || [],
      dietPattern: p.dietPattern || 'omnivore', mealsPerDay: p.mealsPerDay || 3,
      eatLocation: p.eatLocation || 'mixed', waterHabit: p.waterHabit || '1-2',
      foodAvoid: p.foodAvoid || '', cookHabit: p.cookHabit || 'grilled',
      pathologies: p.pathologies || [], medications: p.medications || '',
      familyHistory: p.familyHistory || [],
      onboardingCompleted: Boolean(p.onboardingCompleted),
      onboardingSkipped: Boolean(p.onboardingSkipped),
      onboardingUpdatedAt: p.onboardingUpdatedAt || null
    }
  };
}

function restoreOnboardingFromRoutine() {
  const snap = state.routine?.meta?.onboardingProfile;
  if (!snap) return;
  const remoteTs = snap.onboardingUpdatedAt || '';
  const localTs = state.profile?.onboardingUpdatedAt || '';
  if ((snap.onboardingCompleted || snap.onboardingSkipped) && (!state.profile.onboardingCompleted || remoteTs > localTs)) {
    state.profile = { ...state.profile, ...snap };
  }
}

function openOnboarding(startStep = 0) {
  onboardingStep = startStep;
  onboardingDraft = buildOnboardingDraft(state.profile);
  document.body.classList.add('auth-locked');
  toggleAdminNav();
  const draw = () => {
    renderOnboardingScreen({
      root: authGateEl,
      esc,
      userName: myAccess?.display_name || state.profile.name || 'Agente',
      step: onboardingStep,
      draft: onboardingDraft,
      onStep: (next) => { onboardingStep = next; draw(); },
      onSkip: async () => {
        state.profile.onboardingSkipped = true;
        state.profile.onboardingUpdatedAt = new Date().toISOString();
        syncOnboardingToRoutine();
        await saveState();
        authGateEl.classList.add('hidden');
        authGateEl.innerHTML = '';
        document.body.classList.remove('auth-locked');
        toggleAdminNav();
        ensureVoiceOrb();
        render();
        toast('Puedes completarlo cuando quieras desde Ajustes.');
      },
      onComplete: async () => {
        state.profile = applyOnboardingToProfile(state.profile, onboardingDraft);
        state.routine = generateRoutine(state.profile, 0);
        syncOnboardingToRoutine();
        await saveState();
        const t = computeTargets(state.profile);
        authGateEl.classList.add('hidden');
        authGateEl.innerHTML = '';
        document.body.classList.remove('auth-locked');
        toggleAdminNav();
        ensureVoiceOrb();
        currentView = 'home';
        document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === 'home'));
        render();
        toast(`Plan listo: ${t.kcal} kcal · ${t.proteinG} g P · IMC ${t.bmi}`);
      }
    });
  };
  draw();
}

async function enterAuthenticatedApp() {
  const uid = cloudSession?.user?.id;
  await loadUserLocalState(uid);
  applyTheme();
  applyGlassOpacity();
  setTimerPrefs({ haptics: state.profile.haptics !== false, audioCue: Boolean(state.profile.audioCue) });
  await restoreTimer();

  // Sincronizar primero para recuperar perfil/onboarding si ya se llenó en otro dispositivo (PC ↔ Android)
  if (navigator.onLine) {
    try {
      const merged = await cloud.syncAll(state, computeStreak(state.workouts));
      state.workouts = merged.workouts;
      state.meals = merged.meals;
      if (merged.routine) state.routine = merged.routine;
      state.cloud.lastSync = merged.lastSync;
      restoreOnboardingFromRoutine();
      await dbSet(userStateKey(uid), state);
      await refreshCloudData();
      if (myAccess?.role === 'admin') await loadAdminData();
    } catch (err) {
      console.warn('Initial sync:', err?.message || err);
    }
  } else {
    restoreOnboardingFromRoutine();
  }

  // Si es la primera vez que abre la cuenta, mostrar "Hola, [nombre]" + cuestionario
  if (!state.profile.onboardingCompleted && !state.profile.onboardingSkipped) {
    openOnboarding(0);
    return;
  }

  authGateEl.classList.add('hidden');
  authGateEl.innerHTML = '';
  document.body.classList.remove('auth-locked');
  toggleAdminNav();
  updateSyncBadge();
  ensureVoiceOrb();
  render();
}

function ensureVoiceOrb() {
  if (voiceOrb) return;
  voiceOrb = initVoiceOrb({
    getToken: () => cloud.getAccessToken(state.cloud).catch(() => ''),
    esc,
    toast,
    bridge: {
      getState: () => state,
      applyProposal: async (proposal) => {
        const res = applyWorkoutProposal(state, proposal);
        if (!res.applied) return;
        await saveState();
        render();
        toast(`Ajuste aplicado: ${proposal.summary}`, async () => {
          state.routine = res.prevRoutine;
          await saveState();
          render();
          toast('Ajuste deshecho.');
        });
      },
      onLogSetOrNote: async (args) => {
        const ex = resolveExerciseByNameOrId(args.exercise) || {
          id: args.exercise.toLowerCase().replace(/\s+/g, '_'),
          n: args.exercise, e: 'dumbbell', m: 'chest', pat: 'push_h'
        };
        const draft = ensureWorkoutDraft(todayDayIndex());
        const prevSnap = JSON.parse(JSON.stringify(draft));
        let item = draft.exercises.find((e) => e.id === ex.id);
        if (!item) {
          item = { id: ex.id, n: ex.n, e: ex.e, m: ex.m, pat: ex.pat, sets: [] };
          draft.exercises.push(item);
        }
        const newSet = normalizeSet({
          type: args.set_mode === 'note_only' ? 'reps-load' : args.set_mode,
          weight: args.weight ?? 0,
          reps: args.reps ?? 0,
          holdSec: args.hold_sec,
          rounds: args.rounds,
          rpe: args.rpe ?? null,
          note: args.notes || '',
          done: args.set_mode !== 'note_only'
        }, item);
        item.sets.push(newSet);
        await persistDraft();
        if (args.start_rest_timer_sec && args.start_rest_timer_sec > 0) {
          startRestTimer(args.start_rest_timer_sec);
        }
        if (currentView === 'workout') renderWorkout();
        toast(`Registrado por voz: ${ex.n}`, async () => {
          workoutDraft = prevSnap;
          await persistDraft();
          if (currentView === 'workout') renderWorkout();
          toast('Registro deshecho.');
        });
        return { saved: true, exercise: ex.n, set: newSet, undo_available: true };
      }
    }
  });
}

async function verifyAccessAndBoot() {
  cloudSession = await cloud.getSession(state.cloud);
  if (!cloudSession) {
    myAccess = null;
    showAuthView('auth');
    return;
  }
  const uid = cloudSession.user.id;
  if (!navigator.onLine) {
    const cached = await dbGet(userAccessKey(uid), null);
    if (cached?.status === 'active') {
      myAccess = cached;
      await enterAuthenticatedApp();
      return;
    }
  }
  try {
    myAccess = await cloud.getMyAccess(state.cloud);
    await dbSet(userAccessKey(uid), myAccess);
  } catch (e) {
    const cached = await dbGet(userAccessKey(uid), null);
    if (!navigator.onLine && cached?.status === 'active') {
      myAccess = cached;
      await enterAuthenticatedApp();
      return;
    }
    authError = 'No se pudo verificar tu acceso. Intenta iniciar sesión de nuevo.';
    showAuthView('auth');
    return;
  }

  if (myAccess?.status === 'active') {
    await enterAuthenticatedApp();
  } else {
    showAuthView('access');
  }
}

async function handleLogout() {
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  try { voiceOrb?.close(); } catch {}
  try { await cloud.signOut(state.cloud); } catch {}
  try { await cancelTimer(); } catch {}
  cloudSession = null;
  myAccess = null;
  myLeagues = [];
  leagueBoard = [];
  adminInvites = [];
  adminMembers = [];
  workoutDraft = null;
  pendingDraft = null;
  const defCloud = defaultState().cloud;
  state = defaultState();
  state.cloud = { ...defCloud };
  currentView = 'home';
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === 'home'));
  authMode = 'login';
  authError = '';
  authBusy = false;
  showAuthView('auth');
}

async function loadAdminData() {
  if (myAccess?.role !== 'admin') return;
  adminLoading = true;
  try {
    const [inv, mem] = await Promise.all([
      cloud.adminListInvites(state.cloud),
      cloud.adminListMembers(state.cloud)
    ]);
    adminInvites = inv;
    adminMembers = mem;
  } catch (e) {
    toast('Error cargando admin: ' + (e?.message || e));
  } finally {
    adminLoading = false;
  }
}

function renderAdmin() {
  renderAdminView({
    mainEl,
    esc,
    invites: adminInvites,
    members: adminMembers,
    myUserId: cloudSession?.user?.id,
    loading: adminLoading,
    onRefresh: async () => { await loadAdminData(); renderAdmin(); },
    onGenerateInvite: async ({ note, expiresDays }) => {
      try {
        const inv = await cloud.adminGenerateInvite(state.cloud, note, expiresDays);
        await loadAdminData();
        renderAdmin();
        await navigator.clipboard?.writeText(inv.code).catch(() => {});
        toast(`Código creado y copiado: ${inv.code}`);
      } catch (e) { toast('Error: ' + (e?.message || e)); }
    },
    onRevokeInvite: (id) => {
      openModal(`
        <div class="row-between" style="margin-bottom:8px">
          <strong>¿Revocar este código?</strong>
          <button class="btn btn-sm btn-ghost" id="mClose">Cancelar</button>
        </div>
        <p class="muted" style="margin:0 0 14px">Ya nadie podrá usarlo para registrarse.</p>
        <div class="row">
          <button class="btn btn-danger" id="confirmRevokeInv">Sí, revocar</button>
          <button class="btn btn-ghost" id="cancelRevokeInv">Cancelar</button>
        </div>
      `);
      document.getElementById('mClose').addEventListener('click', closeModal);
      document.getElementById('cancelRevokeInv').addEventListener('click', closeModal);
      document.getElementById('confirmRevokeInv').addEventListener('click', async () => {
        try {
          await cloud.adminRevokeInvite(state.cloud, id);
          closeModal();
          await loadAdminData(); renderAdmin();
          toast('Código revocado.');
        } catch (e) { toast('Error: ' + (e?.message || e)); }
      });
    },
    onCopyInvite: async (code) => {
      await navigator.clipboard?.writeText(code).catch(() => {});
      toast(`Copiado: ${code}`);
    },
    onShareInvite: async (code, note) => {
      const msg = `Te invité a Twins Fire${note ? ` (${note})` : ''}. Entra a https://twins-fire.vercel.app → "Tengo código" y usa tu código de un solo uso: ${code}`;
      if (navigator.share) {
        try { await navigator.share({ title: 'Invitación Twins Fire', text: msg }); return; } catch {}
      }
      await navigator.clipboard?.writeText(msg).catch(() => {});
      toast('Mensaje de invitación copiado.');
    },
    onToggleStatus: async (uid, nextStatus, name) => {
      try {
        await cloud.adminSetMemberStatus(state.cloud, uid, nextStatus);
        await loadAdminData(); renderAdmin();
        toast(nextStatus === 'revoked' ? `${name} suspendido.` : `${name} reactivado.`);
      } catch (e) { toast('Error: ' + (e?.message || e)); }
    },
    onRemoveMember: (uid, name) => {
      openModal(`
        <div class="row-between" style="margin-bottom:8px">
          <strong>Quitar acceso a ${esc(name)}</strong>
          <button class="btn btn-sm btn-ghost" id="mClose">Cancelar</button>
        </div>
        <p class="muted" style="margin:0 0 14px">Se suspende su cuenta y se saca de todas las ligas. Elige si conservas sus registros históricos o los borras de la nube.</p>
        <div class="stack" style="gap:8px">
          <button class="btn btn-amber" id="rmKeepBtn">Quitar acceso (conservar historial)</button>
          <button class="btn btn-danger" id="rmWipeBtn">Quitar acceso y borrar sus datos en la nube</button>
          <button class="btn btn-ghost" id="rmCancelBtn">Cancelar</button>
        </div>
      `);
      document.getElementById('mClose').addEventListener('click', closeModal);
      document.getElementById('rmCancelBtn').addEventListener('click', closeModal);
      document.getElementById('rmKeepBtn').addEventListener('click', async () => {
        try {
          await cloud.adminRemoveMember(state.cloud, uid, false);
          closeModal(); await loadAdminData(); renderAdmin();
          toast(`${name} fue removido.`);
        } catch (e) { toast('Error: ' + (e?.message || e)); }
      });
      document.getElementById('rmWipeBtn').addEventListener('click', async () => {
        try {
          await cloud.adminRemoveMember(state.cloud, uid, true);
          closeModal(); await loadAdminData(); renderAdmin();
          toast(`Acceso y datos de ${name} eliminados.`);
        } catch (e) { toast('Error: ' + (e?.message || e)); }
      });
    }
  });
}

// ===================== BOOTSTRAP =====================
async function init() {
  const defCloud = defaultState().cloud;
  state = defaultState();
  state.cloud = { ...defCloud };
  applyTheme();
  applyGlassOpacity();

  // Wire navigation
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', async () => {
    setView(b.dataset.view);
    if (b.dataset.view === 'admin' && myAccess?.role === 'admin') {
      await loadAdminData();
      if (currentView === 'admin') renderAdmin();
    }
  }));

  // Wire monotonic timer bar
  document.getElementById('restSubBtn')?.addEventListener('click', () => adjustTimer(-15));
  document.getElementById('restAddBtn')?.addEventListener('click', () => adjustTimer(15));
  document.getElementById('restPauseBtn')?.addEventListener('click', () => togglePauseTimer());
  document.getElementById('restStopBtn')?.addEventListener('click', () => cancelTimer());
  window.addEventListener('twinsfire:timer-done', () => toast('Descanso terminado — siguiente serie.'));
  bindTimerLifecycle();

  // Desktop keyboard shortcuts (focus-guarded so inputs stay untouched!)
  document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.key === 'Escape' && !modalRoot.classList.contains('hidden')) {
      closeModal();
      return;
    }
    if (typing || document.body.classList.contains('auth-locked')) return;
    if (e.code === 'Space' && isTimerActive()) {
      e.preventDefault();
      togglePauseTimer();
    } else if (e.key === 'Enter' && currentView === 'workout' && tag !== 'button') {
      const logBtn = document.getElementById('logSetBtn');
      if (logBtn) { e.preventDefault(); logBtn.click(); }
    }
  });

  window.addEventListener('online', () => { updateSyncBadge(); });
  window.addEventListener('offline', () => { updateSyncBadge(); });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    document.getElementById('installBtnDesktop')?.classList.remove('hidden');
  });
  document.getElementById('installBtnDesktop')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('installBtnDesktop').classList.add('hidden');
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  if (cloud.isConfigured(state.cloud)) {
    document.body.classList.add('auth-locked');
    await verifyAccessAndBoot();
  } else {
    const saved = await dbGet('state', null);
    state = migrateState(saved, defaultState);
    if (state.routine === undefined) state.routine = null;
    pendingDraft = await dbGet('activeSessionDraft', null);
    await restoreTimer();
    render();
  }
}

init();
