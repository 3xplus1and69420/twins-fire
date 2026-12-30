import { FOODS_DB, COOKING_METHODS, PORTION_OPTIONS } from '../data/foods.js';
import { CURATED_EXERCISES, EQUIPMENT_LABELS, MUSCLE_LABELS, exerciseImageUrl, exerciseGifUrl, exerciseSupportsUnilateral, loadExerciseMediaMap } from '../data/exercises-es.js';
import { dbGet, dbSet, dbClear, defaultState, DAY_NAMES, DAY_FULL, todayISO, todayDayIndex } from './db.js';
import { generateRoutine, buildEffectiveWeek, getEffectiveDay, getAlternatives, getLastExercisePerformance, getProgressionTip, computeStreak, calcEpley1RM } from './routine-engine.js';
import { computeTargets, calcItemMacros, calcPlateSummary, evaluatePlateAdvice, evaluateDayAdvice, searchOpenFoodFacts } from './nutrition-engine.js';
import { renderPlateSVG, renderLineChartSVG } from './charts.js';
import { computeMuscleRecovery, renderBodyMapSVG } from './body-map.js';
import { renderSimpleHome, renderSimpleRoutine, renderDragNutrition, renderFatiguePanel } from './views-v2.js';
import { renderDoubtsView } from './views/doubts.js';
import { renderAnalyticsView } from './views/analytics.js';
import { isDesktopMode, bindPlatformListener } from './platform.js';
import { bindSourceDelegation, clearSourceRegistry } from './ui/source-popover.js';
import { icon } from './ui/icons.js';
import { CURRENT_ONBOARDING_VERSION, startDuolingoTutorial } from './tutorial-coach.js';
import { deterministicSplitFallback, buildRoutineFromDaySelections } from './routine-wizard.js';
import { migrateState, normalizeSet, calcSetVolume, calcSideAsymmetry, workoutsToCSV, mealsToCSV } from './domain.js';
import { startTimer, adjustTimer, togglePauseTimer, cancelTimer, restoreTimer, bindTimerLifecycle, setTimerPrefs, vibrate, playCue, isTimerActive } from './timer.js';
import { playSound, setFeedbackPrefs } from './feedback.js';
import { enqueueSync, flushSyncQueue, getPendingSyncCount } from './sync-queue.js';
import { getCooperCue, getHarryNote, detectBobRisk, renderMascotPill, MASCOT_SVGS } from './mascots.js';
import { observeAutoGifs, releaseAllActiveGifs } from './media-observer.js';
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
let analyticsRange = '3m';
let analyticsMode = 'line';
let expandedWorkoutId = '';
let activeWorkoutExIdx = 0;
let activeSetIdx = 0;
let showVariantMenu = false;
let showTechGif = false;
let showAdvRoutine = false;
let doubtsChar = 'cooper';
let doubtsExId = 'Dumbbell_Bench_Press';
let codeAuthEnabled = false;
let pendingSyncCount = 0;
let lastBobWarnKey = '';
let historyVisibleCount = 5;
let pendingDraft = null;
let pendingDraftMeta = { exIdx: 0, setIdx: 0, savedAt: 0 };
const scrollByView = {};
let lastUndo = null;
let dragPlateState = { mealType: 'Almuerzo', cookId: 'grilled', oilMl: 5, sauceG: 0, sauceType: 'none', query: '', items: [], offResults: [], offLoading: false, usdaDemo: false, searchSource: null, searchError: null };
let workoutDraft = null; // sesión activa en pantalla Entrenar
let plateDraft = { mealType: 'Almuerzo', cookingId: 'grilled', oilMult: 1, items: [] };
let foodSearch = '';
let foodCat = 'all';
let offResults = [];
let offLoading = false;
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

function draftMirrorKey(uid = cloudSession?.user?.id) {
  return uid ? `tf_draft_mirror:${uid}` : 'tf_draft_mirror';
}
function readDraftMirror(uid = cloudSession?.user?.id) {
  try {
    const raw = localStorage.getItem(draftMirrorKey(uid));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeDraftMirror(payload, uid = cloudSession?.user?.id) {
  try {
    if (payload) localStorage.setItem(draftMirrorKey(uid), JSON.stringify(payload));
    else localStorage.removeItem(draftMirrorKey(uid));
  } catch {}
}
function persistDraftSyncOnly() {
  if (workoutDraft) {
    const snap = { draft: workoutDraft, exIdx: activeWorkoutExIdx, setIdx: activeSetIdx, savedAt: Date.now() };
    pendingDraft = workoutDraft;
    writeDraftMirror(snap);
  }
}
async function persistDraft() {
  if (workoutDraft) {
    const snap = { draft: workoutDraft, exIdx: activeWorkoutExIdx, setIdx: activeSetIdx, savedAt: Date.now() };
    pendingDraft = workoutDraft;
    writeDraftMirror(snap);
    await dbSet(userDraftKey(), snap);
  } else {
    pendingDraft = null;
    writeDraftMirror(null);
    await dbSet(userDraftKey(), null);
  }
}
function extractRestoredDraft(raw) {
  if (!raw) return null;
  if (raw.draft && Array.isArray(raw.draft.exercises)) return raw;
  if (Array.isArray(raw.exercises)) return { draft: raw, exIdx: 0, setIdx: 0, savedAt: raw.startedAt || Date.now() };
  return null;
}
function hideSplash() {
  const el = document.getElementById('tfSplash');
  if (!el || el.dataset.done === '1') return;
  el.dataset.done = '1';
  el.classList.add('exit');
  setTimeout(() => { try { el.remove(); } catch {} }, 320);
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
  const uid = cloudSession?.user?.id;
  if (!cloud.isConfigured(state.cloud) || !cloudSession || myAccess?.status !== 'active') return;
  enqueueSync(uid, 'state').then((cnt) => { pendingSyncCount = cnt; updateSyncBadge(); }).catch(() => {});
  if (!navigator.onLine) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const res = await flushSyncQueue(uid, async () => {
      const merged = await cloud.syncAll(state, computeStreak(state.workouts));
      state.workouts = merged.workouts;
      state.meals = merged.meals;
      if (merged.routine) state.routine = merged.routine;
      if (merged.specialOverride) state.specialOverride = merged.specialOverride;
      state.cloud.lastSync = merged.lastSync;
      await dbSet(userStateKey(), state);
    });
    pendingSyncCount = res.pending || 0;
    updateSyncBadge();
    if (!res.flushed && res.error) console.warn('Auto sync queued:', res.error);
  }, 3000);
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
  releaseAllActiveGifs();
  if (isDesktopMode() && view === 'workout') {
    view = 'routine';
    toast('El registro de series está en tu móvil.');
  }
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
  persistDraft();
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
  clearSourceRegistry();
  updateSyncBadge();
  const desktop = isDesktopMode();
  if (desktop && currentView === 'home') currentView = 'analytics';
  document.querySelectorAll('[data-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === currentView);
  });
  const baseCtx = {
    mainEl, modalRoot, state, esc, saveState, setView, toast, openModal, closeModal,
    getToken: () => cloud.getAccessToken(state.cloud).catch(() => ''),
    renderWeekRingsHTML, computePeriodStats, isoDaysAgo, getDayNutritionTotals, getTodayMeals,
    CURATED_EXERCISES,
    getSelectedDay: () => selectedDayIdx,
    setSelectedDay: (i) => { selectedDayIdx = i; },
    getShowAdvanced: () => showAdvRoutine,
    setShowAdvanced: (v) => { showAdvRoutine = v; },
    getDoubtsChar: () => doubtsChar,
    setDoubtsChar: (c) => { doubtsChar = c; },
    getDoubtsExId: () => doubtsExId,
    setDoubtsExId: (id) => { doubtsExId = id; },
    openDoubts: (char = 'cooper', exId = '') => {
      doubtsChar = char;
      if (exId) doubtsExId = exId;
      setView('doubts');
    },
    clearDraft: () => { workoutDraft = null; activeWorkoutExIdx = 0; activeSetIdx = 0; persistDraft(); },
    pendingDraft: !workoutDraft ? pendingDraft : null,
    resumeDraft: () => {
      if (!pendingDraft) return;
      workoutDraft = pendingDraft;
      selectedDayIdx = workoutDraft.dayIndex ?? todayDayIndex();
      activeWorkoutExIdx = pendingDraftMeta.exIdx || 0;
      activeSetIdx = pendingDraftMeta.setIdx || 0;
      setView('workout');
    },
    discardDraft: async () => { workoutDraft = null; activeWorkoutExIdx = 0; activeSetIdx = 0; await persistDraft(); toast('Borrador descartado.'); },
    onOpenWorkout: (i) => {
      if (isDesktopMode()) {
        selectedDayIdx = i;
        setView('routine');
        toast('Planifica aquí; registra series en tu móvil.');
        return;
      }
      const hasProgress = workoutDraft && workoutDraft.exercises?.some((e) => e.sets?.some((s) => s.done));
      if (workoutDraft && workoutDraft.dayIndex === i) {
        selectedDayIdx = i;
        setView('workout');
        return;
      }
      if (hasProgress && workoutDraft.dayIndex !== i) {
        openModal(`
          <div class="stack" style="gap:10px">
            <strong>Tienes una sesión en curso</strong>
            <div class="small muted">${esc(workoutDraft.label)} tiene series guardadas. ¿Quieres continuar esa sesión o empezar una nueva?</div>
            <div class="row" style="gap:8px">
              <button class="btn btn-primary" style="flex:1" id="keepCurDraftBtn">Continuar sesión</button>
              <button class="btn btn-danger" id="swapNewDraftBtn">Empezar nueva</button>
            </div>
          </div>
        `);
        document.getElementById('keepCurDraftBtn')?.addEventListener('click', () => { closeModal(); setView('workout'); });
        document.getElementById('swapNewDraftBtn')?.addEventListener('click', async () => {
          closeModal();
          selectedDayIdx = i;
          workoutDraft = null;
          activeWorkoutExIdx = 0; activeSetIdx = 0;
          await persistDraft();
          setView('workout');
        });
        return;
      }
      selectedDayIdx = i;
      workoutDraft = null;
      activeWorkoutExIdx = 0; activeSetIdx = 0;
      setView('workout');
    },
    plateState: dragPlateState
  };
  if (currentView === 'home') renderSimpleHome(baseCtx);
  else if (currentView === 'routine') renderSimpleRoutine(baseCtx);
  else if (currentView === 'workout') {
    if (isDesktopMode()) {
      mainEl.innerHTML = `
        <div class="card pc-phone-card">
          ${icon('smartphone', 32)}
          <h2 style="margin:0;font-size:18px;font-weight:600">Entrenar vive en tu móvil</h2>
          <p class="small muted" style="margin:0">En PC puedes ver Estadísticas, armar El Plato y planificar tus Rutinas sincronizadas.</p>
          <button type="button" class="btn btn-primary" id="pcGoRoutineBtn">Ir a Rutinas</button>
        </div>
      `;
      document.getElementById('pcGoRoutineBtn')?.addEventListener('click', () => setView('routine'));
    } else {
      renderWorkout();
    }
  }
  else if (currentView === 'analytics') renderAnalytics();
  else if (currentView === 'doubts') renderDoubtsView(baseCtx);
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

function renderAnalytics() {
  renderAnalyticsView({
    mainEl, state, esc, saveState, setView, toast,
    isoDaysAgo, todayISO, computePeriodStats,
    getSelectedMuscle: () => selectedMuscle,
    setSelectedMuscle: (m) => { selectedMuscle = m; },
    getSelectedAnalyticsEx: () => selectedAnalyticsEx,
    setSelectedAnalyticsEx: (id) => { selectedAnalyticsEx = id; },
    getAnalyticsMetric: () => analyticsMetric,
    setAnalyticsMetric: (m) => { analyticsMetric = m; },
    getAnalyticsRange: () => analyticsRange,
    setAnalyticsRange: (r) => { analyticsRange = r; },
    getAnalyticsMode: () => analyticsMode,
    setAnalyticsMode: (m) => { analyticsMode = m; },
    getHistoryVisible: () => historyVisibleCount,
    moreHistory: () => { historyVisibleCount += 10; },
    getExpandedWorkoutId: () => expandedWorkoutId,
    setExpandedWorkoutId: (id) => { expandedWorkoutId = id; }
  });
}

function _legacyAnalyticsUnused() {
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
      const maxW = Math.max(...done.map((s) => (s.laterality === 'unilateral' && s.sides ? Math.max(Number(s.sides.L?.weight) || 0, Number(s.sides.R?.weight) || 0) : (Number(s.weight) || 0))));
      const bestRM = Math.max(...done.map((s) => {
        if (s.laterality === 'unilateral' && s.sides) {
          return Math.max(calcEpley1RM(s.sides.L?.weight, s.sides.L?.reps), calcEpley1RM(s.sides.R?.weight, s.sides.R?.reps));
        }
        return calcEpley1RM(s.weight, s.reps);
      }));
      const bestSetVol = Math.max(...done.map((s) => calcSetVolume(s)));
      const sesVol = done.reduce((a, s) => a + calcSetVolume(s), 0);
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
        <div class="eyebrow">TWINFIRE // TELEMETRÍA &amp; ANATOMÍA</div>
        <h1 class="view-title">Datos &amp; Fatiga</h1>
        <p class="view-sub">Toca un músculo y marca cómo lo sientes (Leve, Moderado, Grave o Excesivo).</p>
      </div>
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
          <div class="eyebrow">TWINFIRE // SESIÓN</div>
          <h1 class="view-title">Entrenar</h1>
          <p class="view-sub">Sin ejercicios cargados para este día.</p>
        </div>
        <button class="btn btn-primary" id="emptyAddEx">+ Añadir ejercicio</button>
      </div>
      <div class="card empty">Elige un día de tu rutina o agrega tu primer ejercicio.<br><br><button class="btn btn-primary" id="emptyAddEx2">+ Catálogo (${CURATED_EXERCISES.length})</button></div>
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
  const canUni = mode === 'reps-load' && exerciseSupportsUnilateral(ex.id);
  const isUni = mode === 'reps-load' && ex.laterality === 'unilateral';
  ex.sets[activeSetIdx] = normalizeSet({ ...ex.sets[activeSetIdx], type: mode, laterality: isUni ? 'unilateral' : 'bilateral' }, ex);
  const set = ex.sets[activeSetIdx];
  const lastPerf = getLastExercisePerformance(ex.id, state.workouts);
  const totalDoneSets = draft.exercises.reduce((a, x) => a + x.sets.filter((s) => s.done).length, 0);
  const totalVolSoFar = Math.round(draft.exercises.reduce((a, x) =>
    a + x.sets.filter((s) => s.done && (s.type || 'reps-load') === 'reps-load').reduce((b, s) => b + calcSetVolume(s), 0), 0));
  const allPlannedDone = ex.sets.length > 0 && ex.sets.every((s) => s.done);
  const asym = isUni ? calcSideAsymmetry(ex.sets) : { pct: 0, weaker: null };
  const techGif = exerciseGifUrl(ex.id);
  const techThumb = exerciseImageUrl(ex.id);
  const bobRisk = detectBobRisk(ex, set, state.profile, lastPerf);
  if (bobRisk) {
    const bk = `${ex.id}:${bobRisk.title}`;
    if (bk !== lastBobWarnKey) { lastBobWarnKey = bk; playSound('bobAlert'); }
  }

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
        <button class="btn btn-sm btn-ghost" id="toggleVarBtn">${showVariantMenu ? 'Ocultar variantes' : 'Variantes'}</button>
        <button class="btn btn-sm btn-ghost" id="addExBtn">+ Ejercicio</button>
        <button class="btn btn-sm btn-primary" id="saveWorkoutBtn">Finalizar (${totalDoneSets})</button>
      </div>
    </div>

    ${asym.pct > 15 ? renderMascotPill('cooper', `Asimetría ${asym.pct}% (${asym.weaker === 'L' ? 'izq.' : 'der.'} menor)`, getCooperCue(ex, { isUnilateral: true, asymmetryPct: asym.pct }), esc, { open: true }) : ''}

    <!-- Ayuda estructurada: Cooper (técnica + GIF inline), Harry (fundamentos), Bob (riesgos discreto) -->
    <div class="wk-help-stack">
      <details class="wk-help-item" id="wkHowToDetails" ${showTechGif ? 'open' : ''}>
        <summary>
          <span class="mascot-avatar">${MASCOT_SVGS.cooper}</span>
          <span class="wk-help-title">¿Cómo hacer el ejercicio?</span>
          <span class="small muted">Técnica</span>
        </summary>
        <div class="wk-help-body">
          ${(techGif || techThumb) ? `
            <div class="auto-gif-slot" aria-label="Ejecución correcta de ${esc(ex.n)}">
              <img src="${techThumb}" data-thumb="${techThumb}" data-gif="${techGif || techThumb}" data-playing="0" alt="${esc(ex.n)}" loading="lazy" decoding="async" onerror="this.style.opacity='0.2'">
            </div>
          ` : ''}
          <p class="small" style="margin:6px 0 0;color:var(--text-secondary);line-height:1.45">${esc(getCooperCue(ex, { isUnilateral: isUni, asymmetryPct: asym.pct }))}</p>
        </div>
      </details>

      <details class="wk-help-item" id="wkScienceDetails">
        <summary>
          <span class="mascot-avatar">${MASCOT_SVGS.harry}</span>
          <span class="wk-help-title">Fundamentos del ejercicio</span>
          <span class="small muted">Respaldo científico</span>
        </summary>
        <div class="wk-help-body">
          <p class="small" style="margin:0;color:var(--text-secondary);line-height:1.45">${esc(getHarryNote(ex, state.profile))}</p>
          <button type="button" class="btn btn-sm btn-ghost" id="wkAskHarry" style="margin-top:8px;min-height:36px">Ver fuentes y dudas</button>
        </div>
      </details>

      <details class="wk-bob-note ${bobRisk ? 'alert' : ''}" id="wkBobDetails" ${bobRisk ? 'open' : ''}>
        <summary>
          <span class="wk-bob-dot" aria-hidden="true"></span>
          <span><strong>Riesgos</strong>${bobRisk ? ` · ${esc(bobRisk.title)}` : ''}</span>
        </summary>
        <div class="wk-bob-body">
          <p class="small" style="margin:0;line-height:1.45">${esc(bobRisk ? bobRisk.message : 'Mantén rango sin dolor articular, respira continuo y evita subidas bruscas de carga.')}</p>
        </div>
      </details>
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
      <div class="small muted" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span>${lastPerf ? `Anterior: ${lastPerf.best.weight} ${unit} × ${lastPerf.best.reps}` : 'Primera marca'} · Enter confirma, Space pausa timer</span>
        ${canUni ? `
          <div class="seg-ctrl" role="group" aria-label="Lateralidad" style="max-width:150px">
            <button type="button" class="${!isUni ? 'active' : ''}" data-lat-mode="bilateral" style="font-size:11.5px;padding:4px 8px">Ambos</button>
            <button type="button" class="${isUni ? 'active' : ''}" data-lat-mode="unilateral" style="font-size:11.5px;padding:4px 8px">L / R</button>
          </div>
        ` : ''}
      </div>

      ${mode === 'reps-load' && isUni ? `
        <div class="uni-grid">
          ${['L', 'R'].map((side) => {
            const sd = set.sides?.[side] || { weight: 0, reps: 10, done: false };
            return `
              <div class="uni-col">
                <div class="uni-col-head">
                  <span>${side === 'L' ? 'IZQUIERDA (L)' : 'DERECHA (R)'}</span>
                  ${side === 'R' ? '<button type="button" class="btn btn-sm btn-ghost" id="copyLtoRBtn" style="min-height:28px;padding:2px 8px;font-size:11px">Igualar ← L</button>' : ''}
                </div>
                <div class="uni-step">
                  <button type="button" class="nudge-btn" data-uni-adj="${side}:w:-1" aria-label="Bajar peso ${side}">−</button>
                  <strong id="uni_${side}_w">${sd.weight} ${unit.toUpperCase()}</strong>
                  <button type="button" class="nudge-btn" data-uni-adj="${side}:w:1" aria-label="Subir peso ${side}">+</button>
                </div>
                <div class="uni-step">
                  <button type="button" class="nudge-btn" data-uni-adj="${side}:r:-1" aria-label="Bajar reps ${side}">−</button>
                  <strong id="uni_${side}_r">${sd.reps} reps</strong>
                  <button type="button" class="nudge-btn" data-uni-adj="${side}:r:1" aria-label="Subir reps ${side}">+</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : (mode === 'reps-load' ? `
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
      `))}

      <button class="btn btn-primary cta-log" id="logSetBtn">
        ${set.done ? `Actualizar set ${activeSetIdx + 1}` : `Registrar set ${activeSetIdx + 1}`}
      </button>

      ${allPlannedDone ? `
        <div class="post-sets-bar" role="status">
          <span class="small"><strong>Series completadas (${ex.sets.length}/${ex.sets.length})</strong></span>
          <div class="row" style="gap:6px">
            <button type="button" class="btn btn-sm btn-ghost" id="bonusAddSetBtn">+ Añadir otra serie</button>
            ${activeWorkoutExIdx < draft.exercises.length - 1
              ? '<button type="button" class="btn btn-sm btn-primary" id="manualNextExBtn">Siguiente ejercicio →</button>'
              : '<button type="button" class="btn btn-sm btn-primary" id="manualFinishBtn">Finalizar sesión</button>'}
          </div>
        </div>
      ` : ''}

      <!-- Minimal set chips -->
      <div class="logged-chips">
        ${ex.sets.map((s, si) => {
          const st = s.type || mode;
          const lbl = st === 'time-hold'
            ? `${s.holdSec || s.reps}s`
            : (st === 'interval-rounds'
              ? `${s.rounds || 4}×${s.workSec || 45}s`
              : (s.laterality === 'unilateral' && s.sides
                ? `L:${s.sides.L.weight}×${s.sides.L.reps} R:${s.sides.R.weight}×${s.sides.R.reps}`
                : `${s.weight}×${s.reps}`));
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

  document.getElementById('wkHowToDetails')?.addEventListener('toggle', (e) => {
    showTechGif = Boolean(e.target.open);
    if (showTechGif) observeAutoGifs(mainEl);
    else releaseAllActiveGifs();
  });
  document.getElementById('wkAskHarry')?.addEventListener('click', () => { doubtsChar = 'harry'; doubtsExId = ex.id; setView('doubts'); });
  document.getElementById('toggleVarBtn')?.addEventListener('click', () => {
    showVariantMenu = !showVariantMenu; renderWorkout();
  });

  mainEl.querySelectorAll('[data-lat-mode]').forEach((b) => b.addEventListener('click', async () => {
    ex.laterality = b.dataset.latMode === 'unilateral' ? 'unilateral' : 'bilateral';
    ex.sets = ex.sets.map((s) => normalizeSet({ ...s, laterality: ex.laterality }, ex));
    await persistDraft();
    renderWorkout();
  }));
  mainEl.querySelectorAll('[data-uni-adj]').forEach((b) => b.addEventListener('click', async () => {
    const [side, kind, dirRaw] = b.dataset.uniAdj.split(':');
    const dir = Number(dirRaw) || 1;
    if (!set.sides) set.sides = { L: { weight: 0, reps: 10, done: false }, R: { weight: 0, reps: 10, done: false } };
    const sd = set.sides[side];
    if (kind === 'w') sd.weight = Math.max(0, Math.round(((Number(sd.weight) || 0) + dir * wStep) * 2) / 2);
    else sd.reps = Math.max(1, Math.min(40, (Number(sd.reps) || 10) + dir));
    set.weight = Math.max(set.sides.L.weight, set.sides.R.weight);
    set.reps = Math.round((set.sides.L.reps + set.sides.R.reps) / 2);
    await persistDraft();
    const wEl = document.getElementById(`uni_${side}_w`);
    const rEl = document.getElementById(`uni_${side}_r`);
    if (wEl) wEl.textContent = `${sd.weight} ${unit.toUpperCase()}`;
    if (rEl) rEl.textContent = `${sd.reps} reps`;
  }));
  document.getElementById('copyLtoRBtn')?.addEventListener('click', async () => {
    if (!set.sides) return;
    set.sides.R = { ...set.sides.L, done: set.sides.R.done };
    await persistDraft();
    renderWorkout();
  });

  mainEl.querySelectorAll('[data-go-ex]').forEach((b) => b.addEventListener('click', async () => {
    activeWorkoutExIdx = Number(b.dataset.goEx);
    const nxt = draft.exercises[activeWorkoutExIdx];
    const pIdx = nxt.sets.findIndex((s) => !s.done);
    activeSetIdx = pIdx >= 0 ? pIdx : nxt.sets.length - 1;
    await persistDraft();
    renderWorkout();
  }));

  mainEl.querySelectorAll('[data-pick-var]').forEach((b) => b.addEventListener('click', async () => {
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
      sets: ex.sets.map((s) => (s.done ? s : normalizeSet({ weight: wDef, reps: rDef, laterality: ex.laterality, done: false }, chosen)))
    };
    await persistDraft();
    toast(`Variante: ${chosen.n}`);
    renderWorkout();
  }));

  mainEl.querySelectorAll('[data-pick-set]').forEach((b) => b.addEventListener('click', async () => {
    activeSetIdx = Number(b.dataset.pickSet);
    await persistDraft();
    renderWorkout();
  }));

  const appendNewSet = async () => {
    const clone = normalizeSet({ ...JSON.parse(JSON.stringify(set)), done: false }, ex);
    if (clone.sides) { clone.sides.L.done = false; clone.sides.R.done = false; }
    ex.sets.push(clone);
    activeSetIdx = ex.sets.length - 1;
    await persistDraft();
    renderWorkout();
  };
  document.getElementById('addSetChip')?.addEventListener('click', appendNewSet);
  document.getElementById('bonusAddSetBtn')?.addEventListener('click', appendNewSet);
  document.getElementById('manualNextExBtn')?.addEventListener('click', async () => {
    if (activeWorkoutExIdx < draft.exercises.length - 1) {
      activeWorkoutExIdx += 1;
      const nxt = draft.exercises[activeWorkoutExIdx];
      const np = nxt.sets.findIndex((s) => !s.done);
      activeSetIdx = np >= 0 ? np : 0;
      await persistDraft();
      renderWorkout();
    }
  });
  document.getElementById('manualFinishBtn')?.addEventListener('click', () => {
    document.getElementById('saveWorkoutBtn')?.click();
  });

  document.getElementById('logSetBtn')?.addEventListener('click', async () => {
    const snap = { exIdx: activeWorkoutExIdx, setIdx: activeSetIdx, prev: JSON.parse(JSON.stringify(set)) };
    const wasDone = set.done;
    set.done = true;
    if (set.sides) { set.sides.L.done = true; set.sides.R.done = true; }
    const isPR = Boolean(
      mode === 'reps-load' && lastPerf?.best?.rm &&
      calcEpley1RM(set.weight, set.reps) > lastPerf.best.rm
    );
    playSound(isPR ? 'newPR' : 'setComplete');
    const nextPending = ex.sets.findIndex((s, i) => i > activeSetIdx && !s.done);
    if (!wasDone && nextPending >= 0) {
      const nextSeed = JSON.parse(JSON.stringify(set));
      if (nextSeed.sides) { nextSeed.sides.L.done = false; nextSeed.sides.R.done = false; }
      ex.sets[nextPending] = normalizeSet({ ...ex.sets[nextPending], ...nextSeed, done: false }, ex);
    }
    if (!wasDone && mode !== 'interval-rounds') startRestTimer(ex.rest || 75);

    const undoFn = async () => {
      draft.exercises[snap.exIdx].sets[snap.setIdx] = snap.prev;
      activeWorkoutExIdx = snap.exIdx;
      activeSetIdx = snap.setIdx;
      await persistDraft();
      renderWorkout();
    };

    // Sin avance forzado entre ejercicios: solo avanza al siguiente set pendiente DEL MISMO ejercicio
    if (nextPending >= 0) {
      activeSetIdx = nextPending;
      toast(isPR ? `¡Nuevo PR! Set ${snap.setIdx + 1} guardado.` : `Set ${snap.setIdx + 1} guardado.`, undoFn);
    } else {
      toast(isPR ? `¡Nuevo PR! Series listas — elige añadir serie o avanzar.` : `Series listas — elige añadir serie o avanzar.`, undoFn);
    }
    await persistDraft();
    renderWorkout();
  });

  document.getElementById('prevExBtn')?.addEventListener('click', async () => {
    if (activeWorkoutExIdx > 0) { activeWorkoutExIdx -= 1; activeSetIdx = 0; await persistDraft(); renderWorkout(); }
  });
  document.getElementById('nextExBtn')?.addEventListener('click', async () => {
    if (activeWorkoutExIdx < draft.exercises.length - 1) { activeWorkoutExIdx += 1; activeSetIdx = 0; await persistDraft(); renderWorkout(); }
  });
  document.getElementById('delExBtn')?.addEventListener('click', async () => {
    draft.exercises.splice(activeWorkoutExIdx, 1);
    activeWorkoutExIdx = Math.max(0, activeWorkoutExIdx - 1);
    activeSetIdx = 0;
    await persistDraft();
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
        else if (st === 'reps-load') totalVolume += calcSetVolume(s);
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

  if (showTechGif) observeAutoGifs(mainEl);
  else releaseAllActiveGifs();
}

async function openExercisePickerFn(draft, initialMuscle = 'all') {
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
    return CURATED_EXERCISES.filter((e) =>
      matchMuscle(e, filterMuscle) &&
      (eq === 'all' || e.e === eq) &&
      (!ql || e.n.toLowerCase().includes(ql) || (MUSCLE_LABELS[e.m] || '').toLowerCase().includes(ql))
    );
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
        <strong>Catálogo por músculo (${CURATED_EXERCISES.length})</strong>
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
          <h1 class="view-title">Inicia sesión en TwinFire Cloud</h1>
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

  document.getElementById('signOutBtn')?.addEventListener('click', confirmLogout);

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
  const ct = computeTargets(state.profile);
  const p = state.profile;
  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Ajustes</h1>
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title"><span>Perfil y mediciones</span></div>
        <label class="field">Alias
          <input id="setName" value="${esc(p.name || '')}">
        </label>
        <div class="grid-2" style="gap:8px">
          <label class="field">Peso (kg)
            <input id="setWeight" type="number" step="0.1" min="25" max="300" placeholder="—" value="${p.weightKg ?? ''}">
          </label>
          <label class="field">Talla (cm)
            <input id="setHeight" type="number" min="120" max="235" placeholder="—" value="${p.heightCm ?? ''}">
          </label>
          <label class="field">Edad
            <input id="setAge" type="number" min="14" max="105" placeholder="—" value="${p.age ?? ''}">
          </label>
          <label class="field">Sexo
            <select id="setSex">
              <option value="" ${!p.sex ? 'selected' : ''}>Seleccionar…</option>
              <option value="male" ${p.sex === 'male' ? 'selected' : ''}>Hombre</option>
              <option value="female" ${p.sex === 'female' ? 'selected' : ''}>Mujer</option>
            </select>
          </label>
          <label class="field">Actividad
            <select id="setWork">
              <option value="sedentary" ${(p.workDemand || 'sedentary') === 'sedentary' ? 'selected' : ''}>Sedentario</option>
              <option value="mixed" ${p.workDemand === 'mixed' ? 'selected' : ''}>Mixto</option>
              <option value="active" ${p.workDemand === 'active' ? 'selected' : ''}>Activo</option>
              <option value="heavy" ${p.workDemand === 'heavy' ? 'selected' : ''}>Físico pesado</option>
            </select>
          </label>
          <label class="field">Objetivo
            <select id="setGoal">
              <option value="recomp" ${(p.goal || 'recomp') === 'recomp' ? 'selected' : ''}>Recomposición</option>
              <option value="lose" ${p.goal === 'lose' ? 'selected' : ''}>Pérdida de grasa</option>
              <option value="gain" ${p.goal === 'gain' ? 'selected' : ''}>Ganancia muscular</option>
              <option value="endurance" ${p.goal === 'endurance' ? 'selected' : ''}>Resistencia</option>
            </select>
          </label>
        </div>
        <div class="grid-2" style="gap:8px">
          <label class="field">Unidades
            <select id="setUnit">
              <option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>kg</option>
              <option value="lb" ${p.unit === 'lb' ? 'selected' : ''}>lb</option>
            </select>
          </label>
          <label class="field">Tema
            <select id="setTheme">
              <option value="dark" ${(state.ui?.theme || 'dark') === 'dark' ? 'selected' : ''}>Oscuro</option>
              <option value="light" ${state.ui?.theme === 'light' ? 'selected' : ''}>Claro</option>
            </select>
          </label>
        </div>
        <div class="row" style="gap:8px">
          <button type="button" class="chip ${p.haptics !== false ? 'active' : ''}" id="toggleHapticsBtn">Vibración: ${p.haptics !== false ? 'Sí' : 'No'}</button>
          <button type="button" class="chip ${p.audioCue ? 'active' : ''}" id="toggleAudioBtn">Sonidos: ${p.audioCue ? 'Sí' : 'No'}</button>
        </div>
        ${deferredInstallPrompt ? '<button class="btn btn-primary" id="installPwaBtn">Instalar TwinFire</button>' : ''}
      </section>

      <section class="card stack">
        <div class="card-title"><span>Cuenta y acceso</span><span class="badge ${myAccess?.role === 'admin' ? 'crimson' : 'pine'}">${myAccess?.role === 'admin' ? 'Admin' : 'Miembro'}</span></div>
        <div class="small muted">${esc(myAccess?.display_name || p.name || 'Sesión activa')} · Última sync: ${state.cloud.lastSync ? new Date(state.cloud.lastSync).toLocaleTimeString() : 'pendiente'}${pendingSyncCount ? ` · ${pendingSyncCount} en cola` : ''}</div>
        <div class="row">
          ${myAccess?.role === 'admin' ? '<button class="btn btn-primary" id="settingsGoAdmin">Panel Admin</button>' : ''}
          <button type="button" class="btn btn-ghost" id="settingsLogoutBtn">${icon('logout', 15)} Cerrar sesión</button>
        </div>
        <div style="border-top:1px solid var(--border-hairline);padding-top:10px;margin-top:4px" class="stack">
          <div class="row-between" style="gap:8px;flex-wrap:wrap">
            <div>
              <div class="small"><strong>Estado clínico</strong></div>
              <div class="small dim tabular">
                ${ct.ready ? `IMC ${ct.bmi} (${esc(ct.bmiLabel)}) · TDEE ${ct.tdee} kcal` : 'Completa peso, talla, edad y sexo para calcular'}
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" id="settingsReopenOnboarding">Cuestionario</button>
          </div>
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
    state.profile.name = e.target.value.trim() || 'Agente';
    await saveState(); toast('Alias actualizado.');
  });
  document.getElementById('setWeight')?.addEventListener('change', async (e) => {
    const v = Number(e.target.value);
    if (v >= 25 && v <= 300) {
      state.profile.weightKg = Math.round(v * 10) / 10;
      state.weightLog = Array.isArray(state.weightLog) ? state.weightLog : [];
      const td = todayISO();
      const idx = state.weightLog.findIndex((x) => x.date === td);
      if (idx >= 0) state.weightLog[idx].kg = state.profile.weightKg;
      else state.weightLog.push({ date: td, kg: state.profile.weightKg });
      await saveState(); renderSettings(); toast('Peso guardado.');
    }
  });
  document.getElementById('setHeight')?.addEventListener('change', async (e) => {
    const v = Number(e.target.value);
    if (v >= 120 && v <= 235) { state.profile.heightCm = Math.round(v); await saveState(); renderSettings(); toast('Talla guardada.'); }
  });
  document.getElementById('setAge')?.addEventListener('change', async (e) => {
    const v = Number(e.target.value);
    if (v >= 14 && v <= 105) { state.profile.age = Math.round(v); await saveState(); renderSettings(); toast('Edad guardada.'); }
  });
  document.getElementById('setSex')?.addEventListener('change', async (e) => {
    state.profile.sex = e.target.value || null; await saveState(); renderSettings();
  });
  document.getElementById('setWork')?.addEventListener('change', async (e) => {
    state.profile.workDemand = e.target.value; await saveState(); renderSettings();
  });
  document.getElementById('setGoal')?.addEventListener('change', async (e) => {
    state.profile.goal = e.target.value; await saveState(); renderSettings();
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
  document.getElementById('settingsLogoutBtn')?.addEventListener('click', confirmLogout);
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
          toast('Acceso activado. Bienvenido a TwinFire.');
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
    pendingCode: pendingInviteCode,
    codeAuthEnabled,
    busy: authBusy,
    errorMsg: authError,
    onCodeLogin: async ({ code, password, alias }) => {
      if (!code) { authError = 'Introduce tu código TF-XXXX-XXXX.'; showAuthView('auth'); return; }
      if (!password || password.length < 6) { authError = 'La contraseña debe tener al menos 6 caracteres.'; showAuthView('auth'); return; }
      authBusy = true; authError = ''; showAuthView('auth');
      try {
        const res = await cloud.signInWithCode(state.cloud, code, password, alias);
        cloudSession = res.session;
        authBusy = false; authError = '';
        toast(res.isNew ? 'Cuenta creada. Bienvenido a TwinFire.' : 'Sesión iniciada.');
        await verifyAccessAndBoot();
      } catch (e) {
        authBusy = false;
        authError = e?.message || 'Código o contraseña incorrectos.';
        showAuthView('auth');
      }
    },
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
  const idbDraft = await dbGet(userDraftKey(uid), null);
  const mirrorDraft = readDraftMirror(uid);
  const pick = [extractRestoredDraft(idbDraft), extractRestoredDraft(mirrorDraft)]
    .filter(Boolean)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0] || null;
  const fresh = pick && (Date.now() - (pick.savedAt || 0) < 12 * 3600 * 1000) ? pick : null;
  pendingDraft = fresh ? fresh.draft : null;
  pendingDraftMeta = fresh ? { exIdx: fresh.exIdx || 0, setIdx: fresh.setIdx || 0, savedAt: fresh.savedAt || 0 } : { exIdx: 0, setIdx: 0, savedAt: 0 };
  pendingSyncCount = await getPendingSyncCount(uid);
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
        await saveState();
        const t = computeTargets(state.profile);
        authGateEl.classList.add('hidden');
        authGateEl.innerHTML = '';
        document.body.classList.remove('auth-locked');
        toggleAdminNav();
        ensureVoiceOrb();
        currentView = 'routine';
        document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === 'routine'));
        render();
        toast(`Perfil listo: ${t.kcal} kcal · ${t.proteinG} g P. Arma tu rutina cuando quieras.`);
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
      if (merged.specialOverride) state.specialOverride = merged.specialOverride;
      if (Number(merged.onboardingVersion) > (Number(state.profile.onboardingVersion) || 0)) {
        state.profile.onboardingVersion = Number(merged.onboardingVersion);
      }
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

  // Si es cuenta nueva sin rutina: generar automáticamente su primer entrenamiento listo para empezar
  if (!state.routine && !(state.workouts || []).length) {
    const fb = deterministicSplitFallback(3);
    state.routine = buildRoutineFromDaySelections(
      {
        goal: state.profile.goal || 'recomp',
        daysCount: 3,
        minutes: 40,
        level: state.profile.level || 'beginner',
        equipment: state.profile.equipment || ['machine', 'dumbbell', 'calisthenics'],
        injuries: state.profile.injuries || [],
        focusEquipment: 'balanced'
      },
      fb.days,
      [0, 2, 4],
      fb
    );
    await dbSet(userStateKey(uid), state);
  }

  const needsReOnboarding = (Number(state.profile.onboardingVersion) || 0) < CURRENT_ONBOARDING_VERSION;

  // Si es la primera vez que abre la cuenta (o no ha completado onboarding básico), abrir cuestionario
  if (!state.profile.onboardingCompleted && !state.profile.onboardingSkipped) {
    hideSplash();
    openOnboarding(0);
    return;
  }

  // Recuperación automática de sesión activa tras cierre forzado (<12 h) — solo en Móvil/APK
  if (!isDesktopMode() && pendingDraft?.exercises?.some((e) => e.sets?.some((s) => s.done))) {
    workoutDraft = pendingDraft;
    selectedDayIdx = workoutDraft.dayIndex ?? todayDayIndex();
    activeWorkoutExIdx = pendingDraftMeta.exIdx || 0;
    activeSetIdx = pendingDraftMeta.setIdx || 0;
    currentView = 'workout';
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === 'workout'));
    toast('Sesión en curso recuperada automáticamente.');
  } else if (isDesktopMode()) {
    currentView = 'analytics';
  }

  authGateEl.classList.add('hidden');
  authGateEl.innerHTML = '';
  document.body.classList.remove('auth-locked');
  toggleAdminNav();
  updateSyncBadge();
  ensureVoiceOrb();
  render();
  hideSplash();

  // Re-onboarding obligatorio UNA sola vez para cuentas existentes (onboarding_version < 4)
  if (needsReOnboarding && !document.getElementById('tfTutorial')) {
    setTimeout(() => {
      startDuolingoTutorial({
        setView,
        esc,
        onFinish: async () => {
          state.profile.onboardingVersion = CURRENT_ONBOARDING_VERSION;
          await saveState();
          toast('Guía completada. Ya puedes personalizar todo libremente.');
        }
      });
    }, 350);
  }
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

async function confirmLogout() {
  const uid = cloudSession?.user?.id;
  let pend = 0;
  try { pend = await getPendingSyncCount(uid); } catch {}
  if (pend > 0) {
    openModal(`
      <div class="stack" style="gap:10px">
        <strong style="font-size:16px">Cambios sin sincronizar</strong>
        <p class="small muted" style="margin:0">Tienes ${pend} ${pend === 1 ? 'cambio pendiente' : 'cambios pendientes'} en este dispositivo.</p>
        <div class="stack" style="gap:8px">
          ${navigator.onLine ? `<button type="button" class="btn btn-primary" id="loSyncExitBtn" style="min-height:44px">Sincronizar y salir</button>` : ''}
          <button type="button" class="btn btn-danger" id="loForceExitBtn" style="min-height:44px">Salir igual</button>
          <button type="button" class="btn btn-ghost" id="loCancelBtn" style="min-height:44px">Cancelar</button>
        </div>
      </div>
    `);
    document.getElementById('loCancelBtn')?.addEventListener('click', closeModal);
    document.getElementById('loForceExitBtn')?.addEventListener('click', () => { closeModal(); handleLogout(); });
    document.getElementById('loSyncExitBtn')?.addEventListener('click', async () => {
      try {
        const merged = await cloud.syncAll(state, computeStreak(state.workouts));
        state.workouts = merged.workouts;
        state.meals = merged.meals;
        if (merged.routine) state.routine = merged.routine;
        await dbSet(userStateKey(uid), state);
      } catch {}
      closeModal();
      await handleLogout();
    });
    return;
  }
  await handleLogout();
}

async function handleLogout() {
  releaseAllActiveGifs();
  const prevUid = cloudSession?.user?.id;
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  try { voiceOrb?.close(); } catch {}
  try { await cloud.signOut(state.cloud); } catch {}
  try { await cancelTimer(); } catch {}
  try {
    localStorage.removeItem(prevUid ? `tf_draft_mirror:${prevUid}` : 'tf_draft_mirror');
    sessionStorage.removeItem('tf_pending_code');
    localStorage.removeItem('tf_voice_expanded');
  } catch {}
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
  currentView = isDesktopMode() ? 'analytics' : 'home';
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === currentView));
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
      const msg = `Te invité a TwinFire${note ? ` (${note})` : ''}. Entra a https://twins-fire.vercel.app → "Tengo código" y usa tu código de un solo uso: ${code}`;
      if (navigator.share) {
        try { await navigator.share({ title: 'Invitación TwinFire', text: msg }); return; } catch {}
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

  // Wire source ⓘ popovers, visible Logoff buttons, and responsive platform switches
  bindSourceDelegation(document.body, openModal, closeModal, esc);
  document.getElementById('sidebarLogoutBtn')?.addEventListener('click', confirmLogout);
  document.getElementById('mobileLogoutBtn')?.addEventListener('click', confirmLogout);
  bindPlatformListener((isDesk) => {
    if (document.body.classList.contains('auth-locked')) return;
    if (isDesk && (currentView === 'workout' || currentView === 'home')) currentView = 'analytics';
    render();
  });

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

  window.addEventListener('online', () => { updateSyncBadge(); scheduleCloudSync(); });
  window.addEventListener('offline', () => { updateSyncBadge(); });
  window.addEventListener('pagehide', persistDraftSyncOnly);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persistDraftSyncOnly(); });

  const splashMsg = document.getElementById('tfSplashMsg');
  const splashLines = ['Cargando rutinas…', 'Preparando tu sesión…', 'Revisando postura…'];
  let sIdx = 0;
  const sTimer = setInterval(() => {
    sIdx = (sIdx + 1) % splashLines.length;
    if (splashMsg) splashMsg.textContent = splashLines[sIdx];
  }, 650);
  loadExerciseMediaMap().catch(() => {});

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

  try {
    if (cloud.isConfigured(state.cloud)) {
      codeAuthEnabled = await cloud.checkCodeAuthEnabled();
      document.body.classList.add('auth-locked');
      await verifyAccessAndBoot();
    } else {
      const saved = await dbGet('state', null);
      state = migrateState(saved, defaultState);
      if (state.routine === undefined) state.routine = null;
      const rawDraft = (await dbGet('activeSessionDraft', null)) || readDraftMirror(null);
      const snap = extractRestoredDraft(rawDraft);
      pendingDraft = snap ? snap.draft : null;
      pendingDraftMeta = snap ? { exIdx: snap.exIdx || 0, setIdx: snap.setIdx || 0, savedAt: snap.savedAt || 0 } : { exIdx: 0, setIdx: 0, savedAt: 0 };
      await restoreTimer();
      render();
    }
  } catch (err) {
    console.error('Boot error:', err);
    authError = 'Ocurrió un error al iniciar. Reintenta en un momento.';
    try { showAuthView('auth'); } catch {}
  } finally {
    hideSplash();
    clearInterval(sTimer);
  }
}

init();
