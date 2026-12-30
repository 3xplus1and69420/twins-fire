// Motor determinista de rutinas basado en evidencia científica (sin selección aleatoria).
// Fuentes consultadas: PubMed (Schoenfeld et al. 2017/2019; metaanálisis JRT), SciELO,
// Portal Regional BVS / LILACS, OPS (PAHO) / OMS (2020), Google Académico y ACSM/AHA.
import { CURATED_EXERCISES } from '../data/exercises-es.js';
import { DAY_FULL } from './db.js';

const REFERENCE_PORTALS = [
  { name: 'SciELO', url: 'https://scielo.org/es/' },
  { name: 'BVS / LILACS', url: 'https://pesquisa.bvsalud.org/portal/?lang=es' },
  { name: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/' },
  { name: 'Google Académico', url: 'https://scholar.google.es/' },
  { name: 'OPS / OMS', url: 'https://www.paho.org/es/temas/actividad-fisica' }
];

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
    patterns: ['squat', 'hinge', 'quad_iso', 'ham_iso', 'calves', 'core', 'cardio']
  },
  cardio: {
    label: 'Cardio & Core',
    patterns: ['cardio', 'core', 'cardio']
  }
};

// Orden de prioridad biomecánica basado en estímulo/fatiga (SFR), estabilidad y evidencia.
// Bloque A = selección principal óptima; Bloque B = variación biomecánica equivalente (nunca al azar).
const GOAL_PREFS = {
  gain: {
    label: 'Hipertrofia',
    repsCompound: '8-12',
    repsIso: '10-15',
    rir: '1–2 RIR',
    restScale: 1.0,
    sources: [
      'PubMed · Schoenfeld, Ogborn & Krieger (2017, J. Sports Sci.): relación dosis-respuesta (≥10 series/músculo/sem) para hipertrofia.',
      'PubMed · Schoenfeld, Grgic & Krieger (2019, J. Sports Sci.): a volumen equiparado, frecuencia 2–3×/sem distribuye mejor la fatiga.',
      'SciELO / BVS: revisiones de dosificación recomiendan 60–80% 1RM, 6–12 reps, 0–3 RIR y 2–3 min en básicos multiarticulares.',
      'OPS / OMS: ≥2 días/sem de fortalecimiento muscular involucrando grandes grupos.'
    ],
    priority: {
      push_h: ['Incline_Dumbbell_Press', 'Dumbbell_Bench_Press', 'Barbell_Bench_Press_-_Medium_Grip', 'Leverage_Incline_Chest_Press', 'Machine_Bench_Press', 'Pushups', 'Dips_-_Chest_Version'],
      push_v: ['Machine_Shoulder_Military_Press', 'Dumbbell_Shoulder_Press', 'Barbell_Shoulder_Press', 'Handstand_Push-Ups'],
      pull_v: ['Wide-Grip_Lat_Pulldown', 'Pullups', 'Chin-Up'],
      pull_h: ['Seated_Cable_Rows', 'Dumbbell_Incline_Row', 'Leverage_Iso_Row', 'One-Arm_Dumbbell_Row', 'Bent_Over_Barbell_Row', 'Inverted_Row'],
      push_iso: ['Cable_Crossover', 'Butterfly'],
      pull_iso: ['Face_Pull'],
      delts_iso: ['Cable_Seated_Lateral_Raise', 'Side_Lateral_Raise'],
      biceps: ['Cable_Hammer_Curls_-_Rope_Attachment', 'Dumbbell_Bicep_Curl', 'EZ-Bar_Curl', 'Hammer_Curls', 'Barbell_Curl'],
      triceps: ['Triceps_Pushdown', 'Dumbbell_One-Arm_Triceps_Extension', 'Lying_Triceps_Press', 'Push-Ups_-_Close_Triceps_Position', 'Bench_Dips'],
      squat: ['Leg_Press', 'Barbell_Full_Squat', 'Goblet_Squat', 'Dumbbell_Lunges', 'Bodyweight_Walking_Lunge', 'Bodyweight_Squat'],
      hinge: ['Romanian_Deadlift', 'Stiff-Legged_Dumbbell_Deadlift', 'Barbell_Hip_Thrust', 'Barbell_Deadlift', 'Butt_Lift_Bridge'],
      quad_iso: ['Leg_Extensions'],
      ham_iso: ['Seated_Leg_Curl', 'Lying_Leg_Curls'],
      calves: ['Standing_Calf_Raises', 'Standing_Dumbbell_Calf_Raise'],
      core: ['Cable_Crunch', 'Ab_Crunch_Machine', 'Hanging_Leg_Raise', 'Dead_Bug', 'Plank'],
      cardio: ['Walking_Treadmill', 'Bicycling_Stationary', 'Elliptical_Trainer', 'Rowing_Stationary', 'Rope_Jumping', 'Jogging_Treadmill', 'Jumping_Jacks']
    }
  },
  lose: {
    label: 'Pérdida de grasa',
    repsCompound: '8-12',
    repsIso: '12-15',
    rir: '2 RIR',
    restScale: 0.85,
    sources: [
      'OPS / OMS: fuerza muscular ≥2 días/sem + 150–300 min/sem aeróbicos moderados (o 75–150 min vigorosos) y menor sedentarismo.',
      'PubMed (J. Sports Sci.): metaanálisis sobre salto de cuerda reporta mejoras en aptitud cardiorrespiratoria y composición corporal.',
      'SciELO / LILACS: el entrenamiento combinado (fuerza + aeróbico) preserva masa magra y optimiza respuesta cardiometabólica.'
    ],
    priority: {
      push_h: ['Dumbbell_Bench_Press', 'Barbell_Bench_Press_-_Medium_Grip', 'Machine_Bench_Press', 'Pushups', 'Incline_Dumbbell_Press'],
      push_v: ['Dumbbell_Shoulder_Press', 'Machine_Shoulder_Military_Press', 'Barbell_Shoulder_Press', 'Handstand_Push-Ups'],
      pull_v: ['Wide-Grip_Lat_Pulldown', 'Chin-Up', 'Pullups'],
      pull_h: ['Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Bent_Over_Barbell_Row', 'Leverage_Iso_Row', 'Inverted_Row'],
      push_iso: ['Cable_Crossover', 'Butterfly'],
      pull_iso: ['Face_Pull'],
      delts_iso: ['Side_Lateral_Raise', 'Cable_Seated_Lateral_Raise'],
      biceps: ['Dumbbell_Bicep_Curl', 'Hammer_Curls', 'Barbell_Curl', 'Cable_Hammer_Curls_-_Rope_Attachment'],
      triceps: ['Triceps_Pushdown', 'Push-Ups_-_Close_Triceps_Position', 'Bench_Dips', 'Lying_Triceps_Press'],
      squat: ['Goblet_Squat', 'Leg_Press', 'Barbell_Full_Squat', 'Bodyweight_Walking_Lunge', 'Dumbbell_Lunges', 'Bodyweight_Squat'],
      hinge: ['Stiff-Legged_Dumbbell_Deadlift', 'Barbell_Hip_Thrust', 'Romanian_Deadlift', 'Butt_Lift_Bridge', 'Barbell_Deadlift'],
      quad_iso: ['Leg_Extensions'],
      ham_iso: ['Lying_Leg_Curls', 'Seated_Leg_Curl'],
      calves: ['Standing_Calf_Raises', 'Standing_Dumbbell_Calf_Raise'],
      core: ['Plank', 'Dead_Bug', 'Cable_Crunch', 'Hanging_Leg_Raise', 'Ab_Crunch_Machine'],
      cardio: ['Rope_Jumping', 'Rowing_Stationary', 'Walking_Treadmill', 'Bicycling_Stationary', 'Elliptical_Trainer', 'Jogging_Treadmill', 'Jumping_Jacks']
    }
  },
  recomp: {
    label: 'Recomposición',
    repsCompound: '8-12',
    repsIso: '12-15',
    rir: '1–2 RIR',
    restScale: 0.95,
    sources: [
      'PubMed · Schoenfeld et al. (2017, J. Strength Cond. Res.): hipertrofia equivalente en amplio espectro de cargas cerca del fallo (1–3 RIR).',
      'SciELO / BVS: progresión de carga/volumen en 8–12 reps con descansos de 75–120 s según complejidad articular.',
      'OPS / OMS: combinar fuerza de grandes grupos musculares con actividad aeróbica regular.'
    ],
    priority: {
      push_h: ['Dumbbell_Bench_Press', 'Incline_Dumbbell_Press', 'Barbell_Bench_Press_-_Medium_Grip', 'Machine_Bench_Press', 'Pushups'],
      push_v: ['Dumbbell_Shoulder_Press', 'Machine_Shoulder_Military_Press', 'Barbell_Shoulder_Press', 'Handstand_Push-Ups'],
      pull_v: ['Wide-Grip_Lat_Pulldown', 'Pullups', 'Chin-Up'],
      pull_h: ['Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Dumbbell_Incline_Row', 'Leverage_Iso_Row', 'Inverted_Row'],
      push_iso: ['Cable_Crossover', 'Butterfly'],
      pull_iso: ['Face_Pull'],
      delts_iso: ['Side_Lateral_Raise', 'Cable_Seated_Lateral_Raise'],
      biceps: ['Dumbbell_Bicep_Curl', 'Hammer_Curls', 'EZ-Bar_Curl', 'Cable_Hammer_Curls_-_Rope_Attachment'],
      triceps: ['Triceps_Pushdown', 'Push-Ups_-_Close_Triceps_Position', 'Dumbbell_One-Arm_Triceps_Extension', 'Lying_Triceps_Press'],
      squat: ['Goblet_Squat', 'Leg_Press', 'Barbell_Full_Squat', 'Bodyweight_Walking_Lunge', 'Bodyweight_Squat'],
      hinge: ['Romanian_Deadlift', 'Stiff-Legged_Dumbbell_Deadlift', 'Barbell_Hip_Thrust', 'Butt_Lift_Bridge'],
      quad_iso: ['Leg_Extensions'],
      ham_iso: ['Seated_Leg_Curl', 'Lying_Leg_Curls'],
      calves: ['Standing_Calf_Raises', 'Standing_Dumbbell_Calf_Raise'],
      core: ['Plank', 'Dead_Bug', 'Cable_Crunch', 'Hanging_Leg_Raise', 'Ab_Crunch_Machine'],
      cardio: ['Walking_Treadmill', 'Bicycling_Stationary', 'Rope_Jumping', 'Elliptical_Trainer', 'Rowing_Stationary', 'Jumping_Jacks']
    }
  },
  endurance: {
    label: 'Resistencia',
    repsCompound: '12-20',
    repsIso: '15-20',
    rir: '2–3 RIR',
    restScale: 0.72,
    sources: [
      'OPS / OMS: 150–300 min/sem aeróbicos moderados o 75–150 min vigorosos + fortalecimiento ≥2 días/sem.',
      'PubMed (J. Sports Sci.): protocolos continuos e interválicos con cuerda de saltar elevan VO2max y capacidad funcional.',
      'SciELO / LILACS & ACSM: 12–20 reps con pausas cortas (45–75 s) mejoran resistencia muscular local.'
    ],
    priority: {
      push_h: ['Pushups', 'Incline_Push-Up', 'Machine_Bench_Press', 'Dumbbell_Bench_Press'],
      push_v: ['Dumbbell_Shoulder_Press', 'Machine_Shoulder_Military_Press', 'Handstand_Push-Ups'],
      pull_v: ['Wide-Grip_Lat_Pulldown', 'Chin-Up', 'Pullups'],
      pull_h: ['Inverted_Row', 'Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Leverage_Iso_Row'],
      push_iso: ['Cable_Crossover', 'Butterfly'],
      pull_iso: ['Face_Pull'],
      delts_iso: ['Side_Lateral_Raise', 'Cable_Seated_Lateral_Raise'],
      biceps: ['Cable_Hammer_Curls_-_Rope_Attachment', 'Hammer_Curls', 'Dumbbell_Bicep_Curl'],
      triceps: ['Triceps_Pushdown', 'Bench_Dips', 'Push-Ups_-_Close_Triceps_Position'],
      squat: ['Bodyweight_Squat', 'Bodyweight_Walking_Lunge', 'Goblet_Squat', 'Leg_Press'],
      hinge: ['Butt_Lift_Bridge', 'Stiff-Legged_Dumbbell_Deadlift', 'Barbell_Hip_Thrust'],
      quad_iso: ['Leg_Extensions'],
      ham_iso: ['Seated_Leg_Curl', 'Lying_Leg_Curls'],
      calves: ['Standing_Dumbbell_Calf_Raise', 'Standing_Calf_Raises'],
      core: ['Plank', 'Dead_Bug', 'Cable_Crunch'],
      cardio: ['Rope_Jumping', 'Rowing_Stationary', 'Jogging_Treadmill', 'Bicycling_Stationary', 'Elliptical_Trainer', 'Walking_Treadmill', 'Jumping_Jacks']
    }
  }
};

function assignSplit(activeIndices) {
  const n = activeIndices.length;
  if (n === 0) return { keys: [], reason: 'Sin días activos seleccionados.' };
  if (n <= 3) {
    return {
      keys: Array(n).fill('full'),
      reason: `Frecuencia ${n}×/sem Full Body (PubMed · Schoenfeld et al. 2019 y OPS: distribuye volumen semanal con ~48 h de recuperación).`
    };
  }
  if (n === 4) {
    return {
      keys: ['upper', 'lower', 'upper', 'lower'],
      reason: 'Split Torso / Pierna 2×/sem: cada grupo muscular recibe estímulo dos veces por semana con bajo volumen basura.'
    };
  }
  if (n === 5) {
    return {
      keys: ['upper', 'lower', 'push', 'pull', 'legs'],
      reason: 'Split Torso/Pierna + PPL (2×/sem): distribuye 10–16 series semanales por grupo muscular.'
    };
  }
  if (n === 6) {
    return {
      keys: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
      reason: 'Split Push/Pull/Legs 2×/sem: alta frecuencia con recuperación de 72 h entre sesiones iguales.'
    };
  }
  return {
    keys: ['push', 'pull', 'legs', 'cardio', 'upper', 'lower', 'cardio'],
    reason: '6 días de fuerza alternada + 1 día de recuperación aeróbica (WHO 2020).'
  };
}

function normalizeInjuries(injuries = [], pathologies = []) {
  const s = new Set((injuries || []).map((x) => (x === 'back' ? 'lower_back' : x)));
  const patSet = new Set(pathologies || []);
  if (patSet.has('hernia')) s.add('lower_back');
  return s;
}

function buildClinicalProfile(profile) {
  const patSet = new Set(profile.pathologies || []);
  const notes = [];
  const hasCardioRisk = patSet.has('hta') || patSet.has('cardiac');
  const hasDiabetes = patSet.has('diabetes');
  const hasAsthma = patSet.has('asthma');
  const hasArthritis = patSet.has('arthritis');
  const hasHernia = patSet.has('hernia');
  const blockedIds = new Set();

  if (hasCardioRisk) {
    notes.push('HTA / Cardiopatía (SciELO/LILACS · AHA/ACSM): 10–15 reps al 50–70% 1RM, descansos ≥90–120 s, esfuerzo moderado (RIR 3) y prohibida la maniobra de Valsalva (exhala al levantar).');
    blockedIds.add('Handstand_Push-Ups');
    blockedIds.add('Barbell_Deadlift');
  }
  if (hasDiabetes) {
    notes.push('Diabetes / RI (SciELO/LILACS · ACSM): entrenamiento combinado (grandes grupos musculares + aeróbico) para mejorar captación de glucosa y HbA1c; vigila hipoglucemia si usas insulina o secretagogos.');
  }
  if (hasHernia) {
    notes.push('Hernia discal / lumbar: se evitan cargas axiales pesadas en columna y se priorizan máquinas con soporte o calistenia controlada.');
    blockedIds.add('Barbell_Full_Squat');
    blockedIds.add('Barbell_Deadlift');
    blockedIds.add('Romanian_Deadlift');
    blockedIds.add('Bent_Over_Barbell_Row');
    blockedIds.add('Barbell_Shoulder_Press');
    blockedIds.add('Hanging_Leg_Raise');
  }
  if (hasArthritis) {
    notes.push('Artrosis / articular: se priorizan movimientos guiados, estables y cardio de bajo impacto.');
  }
  if (hasAsthma) {
    notes.push('Asma / respiratoria: descansos ≥75 s y ritmo aeróbico progresivo con calentamiento previo.');
  }

  return { hasCardioRisk, hasDiabetes, hasAsthma, hasArthritis, hasHernia, blockedIds, notes };
}

function estimateMinutes(items) {
  let total = 5; // calentamiento breve
  for (const it of items) {
    if (it.cardio) {
      total += parseInt(it.targetReps, 10) || 12;
    } else {
      const rest = it.rest || 75;
      total += it.targetSets * ((40 + rest) / 60);
    }
  }
  return Math.round(total);
}

function isExerciseSafe(ex, injSet, clinical) {
  if (clinical.blockedIds.has(ex.id)) return false;
  if ((ex.avoid || []).some((a) => injSet.has(a))) return false;
  return true;
}

function scoreExercise(ex, { goalSpec, eqSet, level, clinical, preferredSet, focusEq }) {
  let score = 0;
  if (preferredSet.has(ex.id)) score += 1000;
  if (focusEq && focusEq !== 'balanced' && ex.e === focusEq) score += 85;

  // Prioridad científica explícita según objetivo y patrón
  const list = goalSpec.priority[ex.pat] || [];
  const idx = list.indexOf(ex.id);
  score += idx >= 0 ? (100 - idx * 10) : 10;

  // Preferencia por nivel (ACSM: principiante → mayor estabilidad; avanzado → peso libre/compuestos)
  if (level === 'beginner') {
    if (ex.e === 'machine' || ex.e === 'calisthenics') score += 8;
  } else if (level === 'advanced' && ex.compound) {
    score += 5;
  }

  // Adaptación clínica
  if (clinical.hasArthritis || clinical.hasCardioRisk) {
    if (ex.e === 'machine' || ex.id === 'Elliptical_Trainer' || ex.id === 'Bicycling_Stationary' || ex.id === 'Walking_Treadmill') score += 12;
  }
  if (clinical.hasDiabetes && ex.compound) {
    score += 8;
  }

  // Equipo estricto
  if (!eqSet.has(ex.e)) score -= 500;
  return score;
}

function pickExerciseForPattern(pat, ctx, usedIds, blockIdx) {
  const { eqSet, injSet, clinical, preferredSet } = ctx;
  // Filtro estricto por equipo del usuario (solo añade preferencia explícita si es segura)
  let pool = CURATED_EXERCISES.filter((ex) =>
    ex.pat === pat &&
    (eqSet.has(ex.e) || preferredSet.has(ex.id)) &&
    isExerciseSafe(ex, injSet, clinical)
  );
  // Si el usuario tiene lesiones y no hay opción en su equipo exacto, buscar solo calistenia segura
  if (!pool.length) {
    pool = CURATED_EXERCISES.filter((ex) =>
      ex.pat === pat &&
      ex.e === 'calisthenics' &&
      isExerciseSafe(ex, injSet, clinical)
    );
  }
  if (!pool.length) return null;

  const ranked = pool
    .filter((ex) => !usedIds.has(ex.id))
    .sort((a, b) => scoreExercise(b, ctx) - scoreExercise(a, ctx));
  const candidates = ranked.length ? ranked : pool.sort((a, b) => scoreExercise(b, ctx) - scoreExercise(a, ctx));

  // Bloque A (index 0) = mejor opción científica; Bloque B (index 1) = equivalente biomecánico (nunca random)
  const wantIdx = (preferredSet.has(candidates[0].id)) ? 0 : Math.min(blockIdx % 2, candidates.length - 1);
  return candidates[wantIdx];
}

function formatExerciseEntry(ex, { goalSpec, baseSets, mins, clinical, isPreferred, blockLabel }) {
  const isCardio = Boolean(ex.cardio);
  let sets = isCardio ? 1 : (ex.compound ? baseSets : Math.max(2, baseSets - 1));
  let targetReps = isCardio
    ? (mins <= 25 ? '10' : goalSpec.label === 'Resistencia' ? '20' : '12')
    : (ex.timed ? ex.reps : (ex.compound ? goalSpec.repsCompound : goalSpec.repsIso));

  let rest = isCardio ? 0 : Math.round((ex.rest || 75) * goalSpec.restScale / 5) * 5;
  if (clinical.hasCardioRisk && !isCardio) {
    targetReps = ex.timed ? '25-40' : '10-15';
    rest = Math.max(90, rest);
  }
  if (clinical.hasAsthma && !isCardio) {
    rest = Math.max(75, rest);
  }
  if (isPreferred && isCardio && mins <= 30) {
    targetReps = '10';
  }

  return {
    id: ex.id,
    n: ex.n,
    e: ex.e,
    m: ex.m,
    pat: ex.pat,
    compound: Boolean(ex.compound),
    cardio: isCardio,
    timed: Boolean(ex.timed),
    targetSets: sets,
    targetReps,
    rest,
    preferred: Boolean(isPreferred),
    block: blockLabel
  };
}

export function generateRoutine(profile, seedOffset = 0) {
  const blockIdx = Math.abs(Number(seedOffset) || 0) % 2; // 0 = Bloque A, 1 = Bloque B (determinista)
  const blockLabel = blockIdx === 0 ? 'A' : 'B';

  const rawEq = Array.isArray(profile.equipment) && profile.equipment.length ? profile.equipment : ['calisthenics'];
  const eqSet = new Set(rawEq);
  const injSet = normalizeInjuries(profile.injuries, profile.pathologies);
  const clinical = buildClinicalProfile(profile);
  const goalSpec = GOAL_PREFS[profile.goal] || GOAL_PREFS.recomp;
  const level = profile.level || 'intermediate';

  // Validar ejercicios explícitamente solicitados por voz/texto (ej. Saltar la cuerda)
  const rawPrefs = Array.isArray(profile.preferredExercises) ? profile.preferredExercises : [];
  const preferredObjs = [];
  const safetyWarnings = [];
  for (const id of rawPrefs) {
    const found = CURATED_EXERCISES.find((e) => e.id === id);
    if (!found) continue;
    if (!isExerciseSafe(found, injSet, clinical)) {
      safetyWarnings.push(`"${found.n}" fue omitido por seguridad articular/clínica (${[...injSet].join(', ') || 'antecedente'}). Puedes cambiarlo por una opción de bajo impacto.`);
      continue;
    }
    preferredObjs.push(found);
    if (found.e) eqSet.add(found.e);
  }
  const preferredSet = new Set(preferredObjs.map((e) => e.id));

  const schedule = profile.schedule || [];
  const activeIndices = schedule.map((d, i) => (d.active && d.minutes >= 15 ? i : -1)).filter((i) => i >= 0);
  const splitPlan = assignSplit(activeIndices);

  const pickCtx = { goalSpec, eqSet, injSet, level, clinical, preferredSet, focusEq: profile.focusEquipment || 'balanced' };
  const includedPrefNames = new Set();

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

    const splitKey = splitPlan.keys[pos];
    const tpl = SPLIT_TEMPLATES[splitKey];
    const mins = Math.max(15, Number(day.minutes) || 40);
    const energy = day.energy || 'mid';

    let maxEx = mins <= 22 ? 3 : mins <= 32 ? 4 : mins <= 45 ? 5 : mins <= 60 ? 6 : 7;
    if (energy === 'low') maxEx = Math.max(3, maxEx - 1);

    let baseSets = level === 'beginner' ? 3 : level === 'advanced' ? 4 : 3;
    if (clinical.hasCardioRisk) baseSets = Math.min(3, baseSets);
    if (energy === 'low' || mins <= 25) baseSets = Math.max(2, baseSets - 1);
    if (profile.goal === 'gain' && !clinical.hasCardioRisk && energy === 'high' && mins >= 50) baseSets = Math.min(4, baseSets + 1);

    const hasPreferredCardio = preferredObjs.some((e) => e.cardio);
    const includeFinisherCardio =
      splitKey === 'cardio' ||
      hasPreferredCardio ||
      clinical.hasDiabetes ||
      ((profile.goal === 'lose' || profile.goal === 'endurance') && eqSet.has('cardio') && mins >= 30);

    let patternList = [...tpl.patterns];
    if (!includeFinisherCardio) {
      patternList = patternList.filter((p) => p !== 'cardio');
    }

    const usedToday = new Set();
    const chosen = [];

    // 1. Insertar primero preferencias explícitas del usuario no-cardio que encajen con el día
    for (const pref of preferredObjs.filter((e) => !e.cardio)) {
      if (patternList.includes(pref.pat) && !usedToday.has(pref.id) && chosen.length < maxEx) {
        chosen.push(formatExerciseEntry(pref, { goalSpec, baseSets, mins, clinical, isPreferred: true, blockLabel }));
        usedToday.add(pref.id);
        includedPrefNames.add(pref.n);
      }
    }

    // 2. Completar patrones científicos del split (saltando cardio hasta el cierre)
    for (const pat of patternList) {
      if (pat === 'cardio') continue;
      if (chosen.length >= (includeFinisherCardio ? maxEx - 1 : maxEx)) break;
      if (chosen.some((c) => c.pat === pat)) continue;
      const ex = pickExerciseForPattern(pat, pickCtx, usedToday, blockIdx);
      if (!ex) continue;
      usedToday.add(ex.id);
      chosen.push(formatExerciseEntry(ex, { goalSpec, baseSets, mins, clinical, isPreferred: preferredSet.has(ex.id), blockLabel }));
      if (preferredSet.has(ex.id)) includedPrefNames.add(ex.n);
    }

    // 3. Cerrar con cardio si aplica (garantiza que "cuerda de saltar" SÍ aparezca en la rutina!)
    if (includeFinisherCardio) {
      const prefCardio = preferredObjs.find((e) => e.cardio);
      const cardioEx = prefCardio || pickExerciseForPattern('cardio', pickCtx, usedToday, blockIdx);
      if (cardioEx && !usedToday.has(cardioEx.id)) {
        chosen.push(formatExerciseEntry(cardioEx, { goalSpec, baseSets, mins, clinical, isPreferred: Boolean(prefCardio), blockLabel }));
        usedToday.add(cardioEx.id);
        if (prefCardio) includedPrefNames.add(prefCardio.n);
      }
    }

    // Recortar solo ejercicios no-preferidos si excede significativamente el tiempo factible
    while (chosen.length > 2 && estimateMinutes(chosen) > mins + 10) {
      let dropIdx = -1;
      for (let k = chosen.length - 1; k >= 0; k -= 1) {
        if (!chosen[k].preferred) { dropIdx = k; break; }
      }
      if (dropIdx === -1) break;
      chosen.splice(dropIdx, 1);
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

  // Estimar series semanales totales promedio para mostrar en Base científica
  const totalSets = days.reduce((acc, d) => acc + (d.exercises || []).filter((e) => !e.cardio).reduce((s, e) => s + e.targetSets, 0), 0);

  return {
    createdAt: new Date().toISOString(),
    goal: profile.goal,
    level,
    seedOffset: blockIdx,
    blockLabel,
    days,
    scienceMeta: {
      goalLabel: goalSpec.label,
      blockLabel,
      splitReason: splitPlan.reason,
      repRange: clinical.hasCardioRisk ? '10–15 reps (RIR 3, sin Valsalva)' : `${goalSpec.repsCompound} comp. · ${goalSpec.repsIso} ais. (${goalSpec.rir})`,
      totalWeeklySets: totalSets,
      equipmentUsed: [...eqSet],
      includedPreferences: [...includedPrefNames],
      clinicalNotes: clinical.notes,
      safetyWarnings,
      sources: goalSpec.sources,
      portals: REFERENCE_PORTALS
    }
  };
}

export function getAlternatives(exercise, profile) {
  const eqSet = new Set(profile.equipment || ['calisthenics']);
  const injSet = normalizeInjuries(profile.injuries, profile.pathologies);
  const clinical = buildClinicalProfile(profile);
  return CURATED_EXERCISES.filter((ex) =>
    ex.id !== exercise.id &&
    (ex.pat === exercise.pat || ex.m === exercise.m) &&
    isExerciseSafe(ex, injSet, clinical)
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

export { estimateMinutes as estimateSessionMinutes };

// Generador a medida desde el mini-cuestionario: respeta tiempo, enfoque (máquina/calistenia/etc.)
// y la cantidad EXACTA de ejercicios por grupo muscular, repartidos en los días elegidos.
export function generateCustomRoutine(config, profile) {
  const activeDays = (Array.isArray(config.activeDays) && config.activeDays.length ? config.activeDays : [0, 2, 4])
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  const mins = Math.max(20, Math.min(90, Number(config.minutes) || 45));
  const focusEq = config.focusEquipment || 'balanced';
  const rawEq = Array.isArray(config.equipment) && config.equipment.length
    ? [...config.equipment]
    : (focusEq !== 'balanced' ? [focusEq, 'calisthenics'] : ['machine', 'barbell', 'dumbbell', 'calisthenics', 'cardio']);
  if (focusEq !== 'balanced' && !rawEq.includes(focusEq)) rawEq.push(focusEq);
  const eqSet = new Set(rawEq);

  const injSet = normalizeInjuries(profile.injuries, profile.pathologies);
  const clinical = buildClinicalProfile(profile);
  const goalSpec = GOAL_PREFS[profile.goal] || GOAL_PREFS.recomp;
  const level = profile.level || 'intermediate';
  const baseSets = clinical.hasCardioRisk ? 3 : (level === 'beginner' ? 3 : level === 'advanced' ? 4 : 3);
  const preferredSet = new Set(profile.preferredExercises || []);
  const pickCtx = { goalSpec, eqSet, injSet, level, clinical, preferredSet, focusEq };

  const groupMap = {
    chest:     { label: 'Pecho',   muscles: ['chest'] },
    back:      { label: 'Espalda', muscles: ['lats', 'middle back'] },
    shoulders: { label: 'Hombros', muscles: ['shoulders'] },
    arms:      { label: 'Brazos',  muscles: ['biceps', 'triceps'] },
    legs:      { label: 'Pierna',  muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] },
    core:      { label: 'Core',    muscles: ['abdominals'] },
    cardio:    { label: 'Cardio',  muscles: ['cardio'] }
  };

  const counts = config.muscleCounts || {};
  const bucketed = [];
  for (const [key, meta] of Object.entries(groupMap)) {
    const want = Math.max(0, Math.min(5, Number(counts[key] ?? 0)));
    if (!want) continue;
    const mSet = new Set(meta.muscles);
    let pool = CURATED_EXERCISES.filter((ex) =>
      mSet.has(ex.m) && eqSet.has(ex.e) && isExerciseSafe(ex, injSet, clinical)
    );
    // Si el enfoque elegido dejó vacío algún grupo, permitir respaldo seguro de calistenia/cualquier equipo
    if (pool.length < want) {
      const backup = CURATED_EXERCISES.filter((ex) =>
        mSet.has(ex.m) && isExerciseSafe(ex, injSet, clinical) && !pool.some((p) => p.id === ex.id)
      );
      pool = [...pool, ...backup];
    }
    const ranked = pool.sort((a, b) => scoreExercise(b, pickCtx) - scoreExercise(a, pickCtx));
    const chosenGroup = ranked.slice(0, want).map((ex) =>
      formatExerciseEntry(ex, {
        goalSpec, baseSets, mins, clinical,
        isPreferred: focusEq !== 'balanced' && ex.e === focusEq ? false : preferredSet.has(ex.id),
        blockLabel: 'Custom'
      })
    );
    if (chosenGroup.length) bucketed.push({ key, label: meta.label, items: chosenGroup });
  }

  // Repartir grupos equilibradamente entre los días activos (estilo round-robin por grupo -> días)
  const dayBuckets = activeDays.map(() => ({ items: [], labels: new Set() }));
  let cursor = 0;
  for (const grp of bucketed) {
    if (grp.key === 'cardio') {
      // Cardio al final de los días activos en turno
      grp.items.forEach((it, idx) => {
        const slot = dayBuckets[idx % dayBuckets.length];
        slot.items.push(it);
        slot.labels.add('Cardio');
      });
      continue;
    }
    const targetDay = dayBuckets[cursor % dayBuckets.length];
    grp.items.forEach((it) => targetDay.items.push(it));
    targetDay.labels.add(grp.label);
    cursor += 1;
  }

  // Si un día quedó vacío y sobran ejercicios de un día con muchos, equilibrar
  for (let i = 0; i < dayBuckets.length; i += 1) {
    if (dayBuckets[i].items.length === 0) {
      const donor = dayBuckets.reduce((best, cur) => (cur.items.length > best.items.length ? cur : best), dayBuckets[0]);
      if (donor.items.length >= 2) {
        const moved = donor.items.pop();
        dayBuckets[i].items.push(moved);
        dayBuckets[i].labels.add(groupMap[Object.keys(groupMap).find((k) => groupMap[k].muscles.includes(moved.m))]?.label || 'Mixto');
      }
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => {
    const pos = activeDays.indexOf(i);
    if (pos === -1 || !dayBuckets[pos].items.length) {
      return {
        dayIndex: i,
        dayName: DAY_FULL[i],
        active: false,
        focus: 'Descanso / Movilidad',
        plannedMinutes: 0,
        energy: 'low',
        exercises: []
      };
    }
    const b = dayBuckets[pos];
    return {
      dayIndex: i,
      dayName: DAY_FULL[i],
      active: true,
      focus: [...b.labels].slice(0, 3).join(' + ') || 'Personalizada',
      plannedMinutes: mins,
      estimatedMinutes: estimateMinutes(b.items),
      energy: mins >= 50 ? 'high' : 'mid',
      exercises: b.items
    };
  });

  const totalSets = days.reduce((acc, d) => acc + (d.exercises || []).filter((e) => !e.cardio).reduce((s, e) => s + e.targetSets, 0), 0);
  const focusNames = { balanced: 'Balanceado', machine: 'Máquina / Polea', calisthenics: 'Calistenia', dumbbell: 'Mancuerna', barbell: 'Barra', cardio: 'Cardio' };

  return {
    createdAt: new Date().toISOString(),
    goal: profile.goal,
    level,
    seedOffset: 0,
    blockLabel: 'Custom',
    days,
    scienceMeta: {
      goalLabel: `${goalSpec.label} · Enfoque ${focusNames[focusEq] || focusEq}`,
      blockLabel: 'A medida',
      splitReason: `Generado a tu medida: ${activeDays.length} días × ~${mins} min priorizando ${focusNames[focusEq] || 'balance'}.`,
      repRange: clinical.hasCardioRisk ? '10–15 reps (RIR 3, sin Valsalva)' : `${goalSpec.repsCompound} comp. · ${goalSpec.repsIso} ais. (${goalSpec.rir})`,
      totalWeeklySets: totalSets,
      equipmentUsed: [...eqSet],
      includedPreferences: [...(profile.preferredExercises || [])].map((id) => CURATED_EXERCISES.find((e) => e.id === id)?.n).filter(Boolean),
      clinicalNotes: clinical.notes,
      safetyWarnings: [],
      sources: goalSpec.sources,
      portals: REFERENCE_PORTALS
    }
  };
}

export function generateSpecialSession(parsed, profile, dayIdx = 0) {
  const rawEq = Array.isArray(profile.equipment) && profile.equipment.length ? profile.equipment : ['calisthenics'];
  const eqSet = new Set(rawEq);
  const injSet = normalizeInjuries(profile.injuries, profile.pathologies);
  const clinical = buildClinicalProfile(profile);
  const goalSpec = GOAL_PREFS[profile.goal] || GOAL_PREFS.recomp;
  const level = profile.level || 'intermediate';
  const mins = Math.max(15, Math.min(90, Number(parsed.minutes) || 45));
  const maxEx = mins <= 22 ? 3 : mins <= 32 ? 4 : mins <= 45 ? 5 : 6;
  const baseSets = clinical.hasCardioRisk ? 3 : (level === 'beginner' ? 3 : level === 'advanced' ? 4 : 3);

  const preferredObjs = [];
  for (const id of parsed.preferredExercises || []) {
    const found = CURATED_EXERCISES.find((e) => e.id === id);
    if (found && isExerciseSafe(found, injSet, clinical)) {
      preferredObjs.push(found);
      if (found.e) eqSet.add(found.e);
    }
  }
  const preferredSet = new Set(preferredObjs.map((e) => e.id));
  const targetSet = new Set(parsed.targetMuscles || ['lats', 'middle back']);

  // Buscar ejercicios que coincidan con el músculo/enfoque pedido, ordenados por ciencia y equipo
  const pool = CURATED_EXERCISES.filter((ex) =>
    (targetSet.has(ex.m) || preferredSet.has(ex.id)) &&
    (eqSet.has(ex.e) || preferredSet.has(ex.id)) &&
    isExerciseSafe(ex, injSet, clinical)
  );
  // Si no hubo en equipo estricto, fallback a calistenia segura del mismo músculo
  const fallbackPool = pool.length ? pool : CURATED_EXERCISES.filter((ex) =>
    targetSet.has(ex.m) && isExerciseSafe(ex, injSet, clinical)
  );

  const pickCtx = { goalSpec, eqSet, injSet, level, clinical, preferredSet, focusEq: profile.focusEquipment || 'balanced' };
  const ranked = [...fallbackPool].sort((a, b) => scoreExercise(b, pickCtx) - scoreExercise(a, pickCtx));

  const chosen = [];
  const usedIds = new Set();
  for (const ex of ranked) {
    if (chosen.length >= maxEx) break;
    if (usedIds.has(ex.id)) continue;
    // Evitar repetir exactamente el mismo patrón si hay variedad suficiente
    if (!preferredSet.has(ex.id) && chosen.length < 3 && chosen.some((c) => c.pat === ex.pat)) continue;
    usedIds.add(ex.id);
    chosen.push(formatExerciseEntry(ex, {
      goalSpec, baseSets, mins, clinical,
      isPreferred: preferredSet.has(ex.id),
      blockLabel: 'Especial'
    }));
  }

  // Rellenar si el filtro de patrón dejó pocos ejercicios
  for (const ex of ranked) {
    if (chosen.length >= maxEx) break;
    if (usedIds.has(ex.id)) continue;
    usedIds.add(ex.id);
    chosen.push(formatExerciseEntry(ex, {
      goalSpec, baseSets, mins, clinical,
      isPreferred: preferredSet.has(ex.id),
      blockLabel: 'Especial'
    }));
  }

  while (chosen.length > 2 && estimateMinutes(chosen) > mins + 10) {
    let dropIdx = -1;
    for (let k = chosen.length - 1; k >= 0; k -= 1) {
      if (!chosen[k].preferred) { dropIdx = k; break; }
    }
    if (dropIdx === -1) break;
    chosen.splice(dropIdx, 1);
  }

  return {
    dayIndex: dayIdx,
    dayName: DAY_FULL[dayIdx] || 'Hoy',
    active: true,
    isSpecial: true,
    focus: `${parsed.focusLabel} (Especial)`,
    plannedMinutes: mins,
    estimatedMinutes: estimateMinutes(chosen),
    energy: mins >= 50 ? 'high' : 'mid',
    exercises: chosen
  };
}

export function getWeekMondayISO(dateISO) {
  const d = new Date(`${dateISO}T00:00:00`);
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Construye la vista efectiva de la semana SIN alterar jamás state.routine.
// Si hoy era Pecho y el usuario crea sesión especial de Espalda con shiftDays=true, Pecho pasa a mañana.
export function buildEffectiveWeek(routine, specialOverride, todayDateISO) {
  const baseDays = routine?.days
    ? routine.days.map((d) => ({ ...d, exercises: [...(d.exercises || [])] }))
    : Array.from({ length: 7 }, (_, i) => ({
        dayIndex: i,
        dayName: DAY_FULL[i],
        active: false,
        focus: 'Sin asignar',
        plannedMinutes: 0,
        exercises: []
      }));

  const isSameWeek = Boolean(
    specialOverride?.originDate &&
    todayDateISO &&
    getWeekMondayISO(specialOverride.originDate) === getWeekMondayISO(todayDateISO)
  );

  if (!isSameWeek || !specialOverride?.specialDay) {
    return { days: baseDays, hasSpecial: false, overflowNote: '', originalTodayFocus: '' };
  }

  const originIdx = Math.max(0, Math.min(6, Number(specialOverride.originDayIdx) || 0));
  const originalTodayFocus = baseDays[originIdx]?.active ? baseDays[originIdx].focus : '';
  const effDays = baseDays.map((d) => ({ ...d }));
  let overflowNote = '';

  if (specialOverride.shiftDays !== false && routine?.days) {
    // Correr todos los días desde hoy hasta el sábado → +1 día calendario
    if (baseDays[6]?.active) {
      overflowNote = `Tu sesión del domingo (${baseDays[6].focus}) se corre al próximo lunes.`;
    }
    for (let i = 6; i > originIdx; i -= 1) {
      const src = baseDays[i - 1];
      effDays[i] = {
        ...src,
        dayIndex: i,
        dayName: DAY_FULL[i],
        shiftedFrom: src?.active ? DAY_FULL[i - 1].slice(0, 3) : '',
        shiftedFromIdx: i - 1
      };
    }
  }

  effDays[originIdx] = {
    ...specialOverride.specialDay,
    dayIndex: originIdx,
    dayName: DAY_FULL[originIdx],
    isSpecial: true,
    originalFocus: originalTodayFocus
  };

  return { days: effDays, hasSpecial: true, overflowNote, originalTodayFocus };
}

export function getEffectiveDay(state, dayIdx, todayDateISO) {
  return buildEffectiveWeek(state?.routine, state?.specialOverride, todayDateISO).days[dayIdx] || null;
}

export function computeStreak(workouts) {
  if (!workouts || !workouts.length) return 0;
  const dates = [...new Set(workouts.map((w) => w.date))].sort().reverse();
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!dates.includes(iso(cursor))) cursor.setDate(cursor.getDate() - 1);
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
