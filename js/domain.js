// Skill #8 (workout-domain-modeling) + #10 (offline-first-storage) + #11 (multi-device-sync)
export const SCHEMA_VERSION = 2;

export function getDeviceId() {
  try {
    let id = localStorage.getItem('twinsfire_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('twinsfire_device_id', id);
    }
    return id;
  } catch {
    return 'dev_local';
  }
}

export function normalizeSet(s, exercise) {
  const type = s?.type || (exercise?.cardio ? 'interval-rounds' : (exercise?.timed ? 'time-hold' : 'reps-load'));
  if (type === 'time-hold') {
    return {
      type: 'time-hold',
      holdSec: Number(s?.holdSec ?? s?.reps ?? 45) || 45,
      rpe: s?.rpe ?? null,
      note: s?.note || '',
      done: Boolean(s?.done)
    };
  }
  if (type === 'interval-rounds') {
    return {
      type: 'interval-rounds',
      rounds: Number(s?.rounds ?? 4) || 4,
      workSec: Number(s?.workSec ?? 45) || 45,
      restSec: Number(s?.restSec ?? 30) || 30,
      reps: Number(s?.reps ?? Math.max(5, Math.round(((Number(s?.rounds ?? 4) * (Number(s?.workSec ?? 45) + Number(s?.restSec ?? 30))) / 60)))) || 10,
      rpe: s?.rpe ?? null,
      note: s?.note || '',
      done: Boolean(s?.done)
    };
  }
  return {
    type: 'reps-load',
    weight: Number(s?.weight ?? 0) || 0,
    reps: Number(s?.reps ?? 10) || 10,
    rpe: s?.rpe ?? null,
    note: s?.note || '',
    done: Boolean(s?.done)
  };
}

// Migra estado v1 → v2 separando RoutineTemplate de WorkoutSession sin perder historial
export function migrateState(raw, defaultStateFn) {
  const base = defaultStateFn();
  const s = {
    ...base,
    ...(raw || {}),
    schemaVersion: SCHEMA_VERSION,
    deviceId: raw?.deviceId || getDeviceId(),
    profile: { ...base.profile, ...(raw?.profile || {}) },
    cloud: { ...base.cloud, ...(raw?.cloud || {}) },
    muscleFatigue: raw?.muscleFatigue || {},
    water: raw?.water || {},
    customFoods: Array.isArray(raw?.customFoods) ? raw.customFoods : [],
    ui: {
      theme: 'dark',
      showGuide: false,
      historyPageSize: 5,
      lastView: 'home',
      ...(raw?.ui || {})
    }
  };

  // Templates separados del historial
  if (!Array.isArray(s.templates)) s.templates = [];
  if (s.routine && !s.templates.some((t) => t.id === (s.routine.id || 'tpl_default'))) {
    s.templates.push({
      id: s.routine.id || 'tpl_default',
      name: s.routine.name || 'Rutina principal',
      goal: s.routine.goal || s.profile.goal,
      level: s.routine.level || s.profile.level,
      seedOffset: s.routine.seedOffset || 0,
      days: s.routine.days || [],
      deviceId: s.deviceId,
      updatedAt: s.routine.createdAt || new Date().toISOString()
    });
  }
  s.activeTemplateId = s.activeTemplateId || s.templates[0]?.id || null;

  // Normalizar sesiones históricas con unidad, deviceId y tipo de serie explícito
  const workouts = Array.isArray(s.workouts) ? s.workouts : [];
  s.workouts = workouts.map((w) => ({
    ...w,
    unit: w.unit || s.profile.unit || 'kg',
    deviceId: w.deviceId || s.deviceId,
    updatedAt: w.updatedAt || (w.date ? `${w.date}T18:00:00.000Z` : new Date().toISOString()),
    exercises: (w.exercises || []).map((ex) => ({
      ...ex,
      setMode: ex.setMode || (ex.cardio ? 'interval-rounds' : (ex.timed ? 'time-hold' : 'reps-load')),
      sets: (ex.sets || []).map((st) => normalizeSet(st, ex))
    }))
  }));

  s.meals = (Array.isArray(s.meals) ? s.meals : []).map((m) => ({
    ...m,
    deviceId: m.deviceId || s.deviceId,
    updatedAt: m.updatedAt || (m.date ? `${m.date}T12:00:00.000Z` : new Date().toISOString())
  }));

  return s;
}

// Merge seguro sin sobrescribir registros más recientes de otro dispositivo
export function mergeByIdTimestamp(localArr = [], remoteArr = []) {
  const map = new Map();
  for (const item of localArr) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const rem of remoteArr) {
    if (!rem || !rem.id) continue;
    const loc = map.get(rem.id);
    if (!loc || (rem.updatedAt && (!loc.updatedAt || rem.updatedAt > loc.updatedAt))) {
      map.set(rem.id, rem);
    }
  }
  return [...map.values()];
}

// Exportación CSV RFC-4180 para entrenamientos y comidas
function csvCell(v) {
  const str = String(v ?? '');
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function workoutsToCSV(workouts = []) {
  const header = ['session_id', 'date', 'label', 'unit', 'exercise', 'muscle', 'set_index', 'set_type', 'weight', 'reps', 'hold_sec', 'rounds', 'work_sec', 'rest_sec', 'rpe', 'note', 'done'];
  const rows = [header.join(',')];
  for (const w of workouts) {
    for (const ex of w.exercises || []) {
      (ex.sets || []).forEach((s, i) => {
        rows.push([
          w.id, w.date, w.label, w.unit || 'kg', ex.n, ex.m || '', i + 1,
          s.type || 'reps-load', s.weight ?? '', s.reps ?? '', s.holdSec ?? '',
          s.rounds ?? '', s.workSec ?? '', s.restSec ?? '', s.rpe ?? '', s.note || '', s.done ? 1 : 0
        ].map(csvCell).join(','));
      });
    }
  }
  return rows.join('\n');
}

export function mealsToCSV(meals = []) {
  const header = ['meal_id', 'date', 'meal_type', 'cooking', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'items'];
  const rows = [header.join(',')];
  for (const m of meals) {
    const itemsStr = (m.items || []).map((i) => `${i.name} (${i.portionLabel})`).join(' | ');
    rows.push([
      m.id, m.date, m.mealType, m.cookName || '', m.kcal || 0,
      m.p || 0, m.c || 0, m.g || 0, m.f || 0, itemsStr
    ].map(csvCell).join(','));
  }
  return rows.join('\n');
}
