// Ejercicios curados en español enlazados a IDs reales de JahelCuadrado/ExerciseGymGifsDB (GIF + thumb.webp)
// con respaldo en yuhonas/free-exercise-db (Star_Jump reemplaza el 404 de Jumping_Jacks).
// Equipo: machine (máquina/polea), barbell (barra), dumbbell (mancuerna/kettlebell), calisthenics (peso corporal/bandas), cardio.
// avoid: lesiones que desaconsejan este movimiento ('shoulder', 'knee', 'lower_back').

export const EQUIPMENT_LABELS = {
  machine:      'Máquina / Polea',
  barbell:      'Barra',
  dumbbell:     'Mancuerna',
  calisthenics: 'Calistenia',
  cardio:       'Cardio'
};

export const MUSCLE_LABELS = {
  chest:        'Pecho',
  lats:         'Espalda',
  'middle back':'Espalda media',
  'lower back': 'Lumbar',
  shoulders:    'Hombros',
  biceps:       'Bíceps',
  triceps:      'Tríceps',
  quadriceps:   'Cuádriceps',
  hamstrings:   'Isquios',
  glutes:       'Glúteos',
  calves:       'Gemelos',
  abdominals:   'Core',
  cardio:       'Cardio'
};

export const CURATED_EXERCISES = [
  // PECHO
  { id: 'Barbell_Bench_Press_-_Medium_Grip', n: 'Press banca con barra', e: 'barbell', pat: 'push_h', m: 'chest', compound: true, reps: '6-10', rest: 120, avoid: ['shoulder'] },
  { id: 'Dumbbell_Bench_Press', n: 'Press banca con mancuernas', e: 'dumbbell', pat: 'push_h', m: 'chest', compound: true, reps: '8-12', rest: 90, avoid: [] },
  { id: 'Incline_Dumbbell_Press', n: 'Press inclinado con mancuernas', e: 'dumbbell', pat: 'push_h', m: 'chest', compound: true, reps: '8-12', rest: 90, avoid: ['shoulder'] },
  { id: 'Machine_Bench_Press', n: 'Press de pecho en máquina', e: 'machine', pat: 'push_h', m: 'chest', compound: true, reps: '10-12', rest: 90, avoid: [] },
  { id: 'Leverage_Incline_Chest_Press', n: 'Press inclinado en máquina', e: 'machine', pat: 'push_h', m: 'chest', compound: true, reps: '10-12', rest: 90, avoid: [] },
  { id: 'Butterfly', n: 'Aperturas / Pec deck en máquina', e: 'machine', pat: 'push_iso', m: 'chest', compound: false, reps: '12-15', rest: 60, avoid: ['shoulder'] },
  { id: 'Cable_Crossover', n: 'Cruce de poleas', e: 'machine', pat: 'push_iso', m: 'chest', compound: false, reps: '12-15', rest: 60, avoid: [] },
  { id: 'Pushups', n: 'Flexiones (Push-ups)', e: 'calisthenics', pat: 'push_h', m: 'chest', compound: true, reps: '8-20', rest: 75, avoid: [] },
  { id: 'Dips_-_Chest_Version', n: 'Fondos en paralelas (pecho)', e: 'calisthenics', pat: 'push_h', m: 'chest', compound: true, reps: '6-12', rest: 90, avoid: ['shoulder'] },
  { id: 'Incline_Push-Up', n: 'Flexiones inclinadas', e: 'calisthenics', pat: 'push_h', m: 'chest', compound: true, reps: '10-15', rest: 60, avoid: [] },

  // ESPALDA
  { id: 'Wide-Grip_Lat_Pulldown', n: 'Jalón al pecho en polea', e: 'machine', pat: 'pull_v', m: 'lats', compound: true, reps: '8-12', rest: 90, avoid: [] },
  { id: 'Seated_Cable_Rows', n: 'Remo sentado en polea', e: 'machine', pat: 'pull_h', m: 'middle back', compound: true, reps: '8-12', rest: 90, avoid: [] },
  { id: 'Leverage_Iso_Row', n: 'Remo en máquina', e: 'machine', pat: 'pull_h', m: 'middle back', compound: true, reps: '10-12', rest: 90, avoid: [], supportsUnilateral: true },
  { id: 'Bent_Over_Barbell_Row', n: 'Remo con barra inclinado', e: 'barbell', pat: 'pull_h', m: 'middle back', compound: true, reps: '6-10', rest: 120, avoid: ['lower_back'] },
  { id: 'One-Arm_Dumbbell_Row', n: 'Remo unilateral con mancuerna', e: 'dumbbell', pat: 'pull_h', m: 'lats', compound: true, reps: '8-12', rest: 75, avoid: [], supportsUnilateral: true },
  { id: 'Dumbbell_Incline_Row', n: 'Remo apoyado en banco (mancuernas)', e: 'dumbbell', pat: 'pull_h', m: 'middle back', compound: true, reps: '10-12', rest: 75, avoid: [] },
  { id: 'Pullups', n: 'Dominadas (Pull-ups)', e: 'calisthenics', pat: 'pull_v', m: 'lats', compound: true, reps: '5-12', rest: 120, avoid: ['shoulder'] },
  { id: 'Chin-Up', n: 'Dominadas supinas (Chin-ups)', e: 'calisthenics', pat: 'pull_v', m: 'lats', compound: true, reps: '6-12', rest: 120, avoid: [] },
  { id: 'Inverted_Row', n: 'Remo australiano / invertido', e: 'calisthenics', pat: 'pull_h', m: 'middle back', compound: true, reps: '8-15', rest: 75, avoid: [] },
  { id: 'Face_Pull', n: 'Face pull en polea', e: 'machine', pat: 'pull_iso', m: 'shoulders', compound: false, reps: '12-20', rest: 60, avoid: [] },

  // HOMBROS
  { id: 'Barbell_Shoulder_Press', n: 'Press militar con barra', e: 'barbell', pat: 'push_v', m: 'shoulders', compound: true, reps: '6-10', rest: 120, avoid: ['shoulder', 'lower_back'] },
  { id: 'Dumbbell_Shoulder_Press', n: 'Press de hombro con mancuernas', e: 'dumbbell', pat: 'push_v', m: 'shoulders', compound: true, reps: '8-12', rest: 90, avoid: ['shoulder'], supportsUnilateral: true },
  { id: 'Machine_Shoulder_Military_Press', n: 'Press de hombro en máquina', e: 'machine', pat: 'push_v', m: 'shoulders', compound: true, reps: '10-12', rest: 90, avoid: [], supportsUnilateral: true },
  { id: 'Side_Lateral_Raise', n: 'Elevaciones laterales con mancuernas', e: 'dumbbell', pat: 'delts_iso', m: 'shoulders', compound: false, reps: '12-20', rest: 60, avoid: [], supportsUnilateral: true },
  { id: 'Cable_Seated_Lateral_Raise', n: 'Elevación lateral en polea', e: 'machine', pat: 'delts_iso', m: 'shoulders', compound: false, reps: '12-18', rest: 60, avoid: [], supportsUnilateral: true },
  { id: 'Handstand_Push-Ups', n: 'Flexiones en pica / vertical (hombros)', e: 'calisthenics', pat: 'push_v', m: 'shoulders', compound: true, reps: '6-12', rest: 75, avoid: ['shoulder'] },

  // BRAZOS
  { id: 'Barbell_Curl', n: 'Curl con barra', e: 'barbell', pat: 'biceps', m: 'biceps', compound: false, reps: '8-12', rest: 60, avoid: [] },
  { id: 'EZ-Bar_Curl', n: 'Curl con barra Z', e: 'barbell', pat: 'biceps', m: 'biceps', compound: false, reps: '8-12', rest: 60, avoid: [] },
  { id: 'Dumbbell_Bicep_Curl', n: 'Curl alterno con mancuernas', e: 'dumbbell', pat: 'biceps', m: 'biceps', compound: false, reps: '10-12', rest: 60, avoid: [], supportsUnilateral: true },
  { id: 'Hammer_Curls', n: 'Curl martillo', e: 'dumbbell', pat: 'biceps', m: 'biceps', compound: false, reps: '10-12', rest: 60, avoid: [], supportsUnilateral: true },
  { id: 'Cable_Hammer_Curls_-_Rope_Attachment', n: 'Curl cuerda en polea', e: 'machine', pat: 'biceps', m: 'biceps', compound: false, reps: '12-15', rest: 60, avoid: [] },
  { id: 'Triceps_Pushdown', n: 'Extensión de tríceps en polea', e: 'machine', pat: 'triceps', m: 'triceps', compound: false, reps: '10-15', rest: 60, avoid: [] },
  { id: 'Lying_Triceps_Press', n: 'Press francés con barra', e: 'barbell', pat: 'triceps', m: 'triceps', compound: false, reps: '8-12', rest: 75, avoid: [] },
  { id: 'Dumbbell_One-Arm_Triceps_Extension', n: 'Extensión trasnuca con mancuerna', e: 'dumbbell', pat: 'triceps', m: 'triceps', compound: false, reps: '10-12', rest: 60, avoid: ['shoulder'], supportsUnilateral: true },
  { id: 'Bench_Dips', n: 'Fondos en banco (tríceps)', e: 'calisthenics', pat: 'triceps', m: 'triceps', compound: false, reps: '10-15', rest: 60, avoid: ['shoulder'] },
  { id: 'Push-Ups_-_Close_Triceps_Position', n: 'Flexiones diamante', e: 'calisthenics', pat: 'triceps', m: 'triceps', compound: true, reps: '8-15', rest: 60, avoid: [] },

  // PIERNAS — CUÁDRICEPS
  { id: 'Barbell_Full_Squat', n: 'Sentadilla trasera con barra', e: 'barbell', pat: 'squat', m: 'quadriceps', compound: true, reps: '6-10', rest: 150, avoid: ['knee', 'lower_back'] },
  { id: 'Goblet_Squat', n: 'Sentadilla goblet con mancuerna', e: 'dumbbell', pat: 'squat', m: 'quadriceps', compound: true, reps: '10-12', rest: 90, avoid: ['knee'] },
  { id: 'Dumbbell_Lunges', n: 'Zancadas con mancuernas', e: 'dumbbell', pat: 'squat', m: 'quadriceps', compound: true, reps: '10-12', rest: 90, avoid: ['knee'], supportsUnilateral: true },
  { id: 'Leg_Press', n: 'Prensa de piernas', e: 'machine', pat: 'squat', m: 'quadriceps', compound: true, reps: '8-12', rest: 120, avoid: ['knee'], supportsUnilateral: true },
  { id: 'Leg_Extensions', n: 'Extensión de cuádriceps en máquina', e: 'machine', pat: 'quad_iso', m: 'quadriceps', compound: false, reps: '12-15', rest: 60, avoid: ['knee'], supportsUnilateral: true },
  { id: 'Bodyweight_Squat', n: 'Sentadillas libres', e: 'calisthenics', pat: 'squat', m: 'quadriceps', compound: true, reps: '15-25', rest: 60, avoid: [] },
  { id: 'Bodyweight_Walking_Lunge', n: 'Zancadas caminando (calistenia)', e: 'calisthenics', pat: 'squat', m: 'quadriceps', compound: true, reps: '10-16', rest: 75, avoid: ['knee'], supportsUnilateral: true },

  // PIERNAS — CADENA POSTERIOR / GLÚTEOS / GEMELOS
  { id: 'Barbell_Deadlift', n: 'Peso muerto convencional', e: 'barbell', pat: 'hinge', m: 'hamstrings', compound: true, reps: '5-8', rest: 150, avoid: ['lower_back'] },
  { id: 'Romanian_Deadlift', n: 'Peso muerto rumano (barra)', e: 'barbell', pat: 'hinge', m: 'hamstrings', compound: true, reps: '8-12', rest: 120, avoid: ['lower_back'] },
  { id: 'Stiff-Legged_Dumbbell_Deadlift', n: 'Peso muerto rumano con mancuernas', e: 'dumbbell', pat: 'hinge', m: 'hamstrings', compound: true, reps: '10-12', rest: 90, avoid: ['lower_back'] },
  { id: 'Barbell_Hip_Thrust', n: 'Hip thrust con barra', e: 'barbell', pat: 'hinge', m: 'glutes', compound: true, reps: '8-12', rest: 120, avoid: [] },
  { id: 'Lying_Leg_Curls', n: 'Curl femoral en máquina', e: 'machine', pat: 'ham_iso', m: 'hamstrings', compound: false, reps: '10-15', rest: 75, avoid: [], supportsUnilateral: true },
  { id: 'Seated_Leg_Curl', n: 'Curl femoral sentado', e: 'machine', pat: 'ham_iso', m: 'hamstrings', compound: false, reps: '10-15', rest: 75, avoid: [], supportsUnilateral: true },
  { id: 'Butt_Lift_Bridge', n: 'Puente de glúteos', e: 'calisthenics', pat: 'hinge', m: 'glutes', compound: true, reps: '12-20', rest: 60, avoid: [] },
  { id: 'Standing_Calf_Raises', n: 'Elevación de gemelos de pie', e: 'machine', pat: 'calves', m: 'calves', compound: false, reps: '12-20', rest: 60, avoid: [], supportsUnilateral: true },
  { id: 'Standing_Dumbbell_Calf_Raise', n: 'Gemelos con mancuernas', e: 'dumbbell', pat: 'calves', m: 'calves', compound: false, reps: '15-20', rest: 45, avoid: [], supportsUnilateral: true },

  // CORE
  { id: 'Plank', n: 'Plancha abdominal (seg)', e: 'calisthenics', pat: 'core', m: 'abdominals', compound: false, reps: '30-60', rest: 45, avoid: [], timed: true },
  { id: 'Hanging_Leg_Raise', n: 'Elevación de piernas colgado', e: 'calisthenics', pat: 'core', m: 'abdominals', compound: false, reps: '8-15', rest: 60, avoid: ['lower_back'] },
  { id: 'Cable_Crunch', n: 'Crunch en polea alta', e: 'machine', pat: 'core', m: 'abdominals', compound: false, reps: '12-15', rest: 60, avoid: [] },
  { id: 'Dead_Bug', n: 'Dead bug (core controlado)', e: 'calisthenics', pat: 'core', m: 'abdominals', compound: false, reps: '10-14', rest: 45, avoid: [] },
  { id: 'Ab_Crunch_Machine', n: 'Crunch en máquina', e: 'machine', pat: 'core', m: 'abdominals', compound: false, reps: '12-15', rest: 60, avoid: [] },

  // CARDIO
  { id: 'Walking_Treadmill', n: 'Caminata rápida / inclinada (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '15-30', rest: 0, avoid: [], cardio: true },
  { id: 'Jogging_Treadmill', n: 'Trote continuo / Zona 2 (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '15-30', rest: 0, avoid: ['knee'], cardio: true },
  { id: 'Bicycling_Stationary', n: 'Bicicleta estática / spinning (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '15-30', rest: 0, avoid: [], cardio: true },
  { id: 'Rowing_Stationary', n: 'Remo ergómetro (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '10-20', rest: 0, avoid: ['lower_back'], cardio: true },
  { id: 'Rope_Jumping', n: 'Saltar la cuerda (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '8-15', rest: 0, avoid: ['knee'], cardio: true },
  { id: 'Elliptical_Trainer', n: 'Elíptica bajo impacto (min)', e: 'cardio', pat: 'cardio', m: 'cardio', compound: true, reps: '15-30', rest: 0, avoid: [], cardio: true },
  { id: 'Jumping_Jacks', n: 'Jumping jacks / HIIT en casa (min)', e: 'calisthenics', pat: 'cardio', m: 'cardio', compound: true, reps: '8-15', rest: 0, avoid: ['knee'], cardio: true }
];

const MEDIA_CDN = 'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@main/';
const FALLBACK_ID_MAP = { Jumping_Jacks: 'Star_Jump' };
let mediaCache = null;
let mediaLoadPromise = null;

export async function loadExerciseMediaMap() {
  if (mediaCache) return mediaCache;
  if (mediaLoadPromise) return mediaLoadPromise;
  mediaLoadPromise = fetch('./data/exercise-media.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      mediaCache = data?.exercises || {};
      return mediaCache;
    })
    .catch(() => {
      mediaCache = {};
      return mediaCache;
    });
  return mediaLoadPromise;
}

export function exerciseGifUrl(id) {
  const entry = mediaCache?.[id];
  if (entry?.gif) return `${MEDIA_CDN}${entry.gif}`;
  return '';
}

export function exerciseImageUrl(id) {
  const entry = mediaCache?.[id];
  if (entry?.gif) {
    const thumb = entry.gif.replace(/\.gif$/i, '.thumb.webp');
    return `${MEDIA_CDN}${thumb}`;
  }
  const safeId = FALLBACK_ID_MAP[id] || id;
  return `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${encodeURIComponent(safeId)}/0.jpg`;
}

export function exerciseSupportsUnilateral(id) {
  const entry = CURATED_EXERCISES.find((e) => e.id === id);
  if (entry && typeof entry.supportsUnilateral === 'boolean') return entry.supportsUnilateral;
  return Boolean(mediaCache?.[id]?.uni);
}

export async function cacheRoutineMediaOffline(routineOrDay) {
  if (typeof caches === 'undefined') return { cached: 0, total: 0 };
  await loadExerciseMediaMap();
  const days = routineOrDay?.days || (routineOrDay ? [routineOrDay] : []);
  const ids = new Set();
  for (const d of days) {
    for (const ex of d?.exercises || []) {
      if (ex?.id) ids.add(ex.id);
    }
  }
  const urls = [];
  for (const id of ids) {
    const img = exerciseImageUrl(id);
    const gif = exerciseGifUrl(id);
    if (img) urls.push(img);
    if (gif) urls.push(gif);
  }
  const cache = await caches.open('twinsfire-media-v1');
  let cached = 0;
  for (const u of urls) {
    try {
      const existing = await cache.match(u);
      if (existing) { cached += 1; continue; }
      const res = await fetch(u, { mode: 'cors' });
      if (res.ok) { await cache.put(u, res); cached += 1; }
    } catch {}
  }
  return { cached, total: urls.length };
}
