// Generador individualizado de rutinas factibles según estilo de vida, equipo y limitaciones.
import { CURATED_EXERCISES } from '../data/exercises-es.js';
import { DAY_FULL } from './db.js';

const SPLIT_TEMPLATES = {
  full: {
    label: 'Full Body',
    patterns: ['squat', 'push_h', 'pull_v', 'hinge', 'pull_h', 'push_v', 'core', 'cardio']
  },
  upper: {
    label: 'Torso',
    patterns: ['push_h', 'pull_v', 'push_v', 'pull_h', 'delts_iso', 'biceps', 'triceps', 'core']
  },
  lower: {
    label: 'Pierna',
    patterns: ['squat', 'hinge', 'quad_iso', 'ham_iso', 'calves', 'core', 'cardio']
  },
  push: {
    label: 'Empuje (Push)',
    patterns: ['push_h', 'push_v', 'push_iso', 'delts_iso', 'triceps', 'core', 'cardio']
  },
  pull: {
    label: 'Tirón (Pull)',
    patterns: ['pull_v', 'pull_h', 'pull_iso', 'biceps', 'core', 'cardio']
  },
  legs: {
    label: 'Pierna + Glúteo',
    patterns: ['squat', 'hinge', 'quad_iso', 'ham_iso', 'calves', 'core']
  },
  cardio: {
    label: 'Cardio & Core',
    patterns: ['cardio', 'core', 'cardio']
  }
};

function assignSplit(activeIndices) {
  const n = activeIndices.length;
  if (n === 0) return [];
  if (n === 1) return ['full'];
  if (n === 2) return ['full', 'full'];
  if (n === 3) return ['full', 'full', 'full'];
  if (n === 4) return ['upper', 'lower', 'upper', 'lower'];
  if (n === 5) return ['upper', 'lower', 'push', 'pull', 'legs'];
  if (n === 6) return ['push', 'pull', 'legs', 'push', 'pull', 'legs'];
  return ['push', 'pull', 'legs', 'cardio', 'upper', 'lower', 'cardio'];
}

function estimateMinutes(items) {
  let total = 5; // calentamiento breve
  for (const it of items) {
    if (it.cardio) {
      total += parseInt(it.targetReps, 10) || 15;
    } else {
      const rest = it.rest || 75;
      total += it.targetSets * ((40 + rest) / 60);
    }
  }
  return Math.round(total);
}

function pickExerciseForPattern(pat, eqSet, injSet, usedIds, variantSeed) {
  const safe = (ex) => !ex.avoid.some((a) => injSet.has(a));
  let pool = CURATED_EXERCISES.filter((ex) => ex.pat === pat && eqSet.has(ex.e) && safe(ex));
  if (!pool.length) {
    // Fallback a calistenia segura o cualquier equipo permitido del mismo patrón
    pool = CURATED_EXERCISES.filter((ex) => ex.pat === pat && safe(ex) && ex.e === 'calisthenics');
  }
  if (!pool.length) {
    pool = CURATED_EXERCISES.filter((ex) => ex.pat === pat && eqSet.has(ex.e));
  }
  if (!pool.length) return null;

  // Variar entre días evitando repetir inmediatamente si hay opciones
  const fresh = pool.filter((ex) => !usedIds.has(ex.id));
  const finalPool = fresh.length ? fresh : pool;
  return finalPool[variantSeed % finalPool.length];
}

export function generateRoutine(profile, seedOffset = 0) {
  const eqSet = new Set(profile.equipment && profile.equipment.length ? profile.equipment : ['calisthenics']);
  const injSet = new Set(profile.injuries || []);
  const schedule = profile.schedule || [];
  const activeIndices = schedule.map((d, i) => (d.active && d.minutes >= 15 ? i : -1)).filter((i) => i >= 0);
  const splitKeys = assignSplit(activeIndices);

  const days = schedule.map((day, idx) => {
    const pos = activeIndices.indexOf(idx);
    if (pos === -1) {
      return {
        dayIndex: idx,
        dayName: DAY_FULL[idx],
        active: false,
        focus: 'Descanso / Movilidad',
        plannedMinutes: day.minutes || 0,
        energy: day.energy || 'low',
        exercises: []
      };
    }

    const splitKey = splitKeys[pos];
    const tpl = SPLIT_TEMPLATES[splitKey];
    const mins = Math.max(15, Number(day.minutes) || 40);
    const energy = day.energy || 'mid';

    // Ajustar volumen realista a minutos y energía del día
    let maxEx = mins <= 22 ? 3 : mins <= 32 ? 4 : mins <= 45 ? 5 : mins <= 60 ? 6 : 7;
    if (energy === 'low') maxEx = Math.max(3, maxEx - 1);

    let baseSets = profile.level === 'beginner' ? 3 : profile.level === 'advanced' ? 4 : 3;
    if (energy === 'low' || mins <= 25) baseSets = Math.max(2, baseSets - 1);
    if (profile.goal === 'gain' && energy === 'high' && mins >= 50) baseSets = Math.min(4, baseSets + 1);

    let restScale = energy === 'low' ? 0.85 : profile.goal === 'lose' ? 0.8 : 1.0;
    const includeFinisherCardio =
      (profile.goal === 'lose' || profile.goal === 'endurance') && eqSet.has('cardio') && mins >= 35;

    let patternList = [...tpl.patterns];
    if (!includeFinisherCardio && splitKey !== 'cardio') {
      patternList = patternList.filter((p) => p !== 'cardio');
    }

    const usedToday = new Set();
    const chosen = [];
    for (const pat of patternList) {
      if (chosen.length >= maxEx) break;
      const ex = pickExerciseForPattern(pat, eqSet, injSet, usedToday, pos + seedOffset + idx);
      if (!ex) continue;
      usedToday.add(ex.id);
      const isCardio = Boolean(ex.cardio);
      const sets = isCardio ? 1 : (ex.compound ? baseSets : Math.max(2, baseSets - 1));
      const targetReps = isCardio
        ? (mins <= 30 ? '12' : profile.goal === 'endurance' ? '25' : '15')
        : (profile.goal === 'gain' && ex.compound ? ex.reps : ex.reps);
      chosen.push({
        id: ex.id,
        n: ex.n,
        e: ex.e,
        m: ex.m,
        pat: ex.pat,
        compound: ex.compound,
        cardio: isCardio,
        timed: Boolean(ex.timed),
        targetSets: sets,
        targetReps,
        rest: isCardio ? 0 : Math.round((ex.rest || 75) * restScale / 5) * 5
      });
    }

    // Recortar si excede significativamente los minutos factibles
    while (chosen.length > 2 && estimateMinutes(chosen) > mins + 10) {
      chosen.pop();
    }

    return {
      dayIndex: idx,
      dayName: DAY_FULL[idx],
      active: true,
      focus: tpl.label,
      splitKey,
      plannedMinutes: mins,
      estimatedMinutes: estimateMinutes(chosen),
      energy,
      exercises: chosen
    };
  });

  return {
    createdAt: new Date().toISOString(),
    goal: profile.goal,
    level: profile.level,
    seedOffset,
    days
  };
}

export function getAlternatives(exercise, profile) {
  const eqSet = new Set(profile.equipment || ['calisthenics']);
  const injSet = new Set(profile.injuries || []);
  return CURATED_EXERCISES.filter((ex) =>
    ex.id !== exercise.id &&
    (ex.pat === exercise.pat || ex.m === exercise.m) &&
    !ex.avoid.some((a) => injSet.has(a))
  ).sort((a, b) => (eqSet.has(b.e) ? 1 : 0) - (eqSet.has(a.e) ? 1 : 0));
}

export function calcEpley1RM(weight, reps) {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

export function getLastExercisePerformance(exerciseId, workouts) {
  const sorted = [...(workouts || [])].sort((a, b) => b.date.localeCompare(a.date));
  for (const w of sorted) {
    const found = (w.exercises || []).find((ex) => ex.id === exerciseId);
    if (found && found.sets && found.sets.some((s) => s.done)) {
      const doneSets = found.sets.filter((s) => s.done);
      const best = doneSets.reduce((acc, s) => {
        const rm = calcEpley1RM(s.weight, s.reps);
        return rm > acc.rm ? { rm, weight: Number(s.weight) || 0, reps: Number(s.reps) || 0 } : acc;
      }, { rm: 0, weight: 0, reps: 0 });
      return { date: w.date, sets: doneSets, best };
    }
  }
  return null;
}

export function getProgressionTip(exercise, workouts, unit = 'kg') {
  if (exercise.cardio) return 'Intenta mantener ritmo constante o sumar +2 min esta semana.';
  const last = getLastExercisePerformance(exercise.id, workouts);
  if (!last) return 'Primera vez: empieza ligero para registrar tu marca base.';
  const topRep = parseInt(String(exercise.targetReps).split('-').pop(), 10) || 12;
  const hitAll = last.sets.every((s) => (Number(s.reps) || 0) >= topRep);
  const bump = unit === 'lb' ? 5 : 2.5;
  if (hitAll && last.best.weight > 0) {
    return `Lograste el techo (${topRep} reps) el ${last.date}. Prueba subir a ${last.best.weight + bump} ${unit}.`;
  }
  return `Última marca (${last.date}): ${last.best.weight} ${unit} × ${last.best.reps} reps (1RM est. ${last.best.rm} ${unit}).`;
}

export function computeStreak(workouts) {
  if (!workouts || !workouts.length) return 0;
  const dates = [...new Set(workouts.map((w) => w.date))].sort().reverse();
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  // Si aún no entrenaste hoy, permite empezar la racha desde ayer
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!dates.includes(iso(cursor))) cursor.setDate(cursor.getDate() - 1);
  // Una racha flexible para no castigar días de descanso: cuenta días seguidos registrados
  // O días de los últimos N que tengan sesión sin saltos > 2 días
  let prev = null;
  for (const dt of dates) {
    const dObj = new Date(dt + 'T00:00:00');
    if (prev === null) {
      const diffFromToday = Math.round((new Date(iso(new Date()) + 'T00:00:00') - dObj) / 86400000);
      if (diffFromToday > 2) return 0;
      streak = 1;
      prev = dObj;
    } else {
      const gap = Math.round((prev - dObj) / 86400000);
      if (gap <= 2) {
        streak += 1;
        prev = dObj;
      } else {
        break;
      }
    }
  }
  return streak;
}
