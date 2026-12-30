// Presets simples + entrevista guiada por voz (Web Speech API) + parser local de texto en español.

export const ROUTINE_PRESETS = [
  {
    id: 'express3',
    title: 'Express · 3 días',
    desc: '30 min · Full Body · Gimnasio',
    apply: {
      goal: 'recomp',
      level: 'beginner',
      equipment: ['machine', 'dumbbell', 'calisthenics'],
      schedule: [
        { active: true,  minutes: 30, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: true,  minutes: 30, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: true,  minutes: 30, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: false, minutes: 0,  energy: 'low' }
      ]
    }
  },
  {
    id: 'mass4',
    title: 'Fuerza & Masa · 4 días',
    desc: '50 min · Torso / Pierna',
    apply: {
      goal: 'gain',
      level: 'intermediate',
      equipment: ['machine', 'barbell', 'dumbbell', 'calisthenics'],
      schedule: [
        { active: true,  minutes: 50, energy: 'high' },
        { active: true,  minutes: 50, energy: 'high' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: true,  minutes: 50, energy: 'high' },
        { active: true,  minutes: 50, energy: 'high' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: false, minutes: 0,  energy: 'low' }
      ]
    }
  },
  {
    id: 'cut5',
    title: 'Definición · 5 días',
    desc: '40 min · Híbrido + cardio',
    apply: {
      goal: 'lose',
      level: 'intermediate',
      equipment: ['machine', 'barbell', 'dumbbell', 'calisthenics', 'cardio'],
      schedule: [
        { active: true,  minutes: 40, energy: 'high' },
        { active: true,  minutes: 40, energy: 'mid' },
        { active: true,  minutes: 35, energy: 'mid' },
        { active: true,  minutes: 40, energy: 'high' },
        { active: true,  minutes: 35, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: false, minutes: 0,  energy: 'low' }
      ]
    }
  },
  {
    id: 'home3',
    title: 'En casa · 3 días',
    desc: '25 min · Solo calistenia',
    apply: {
      goal: 'recomp',
      level: 'beginner',
      equipment: ['calisthenics', 'cardio'],
      schedule: [
        { active: true,  minutes: 25, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: true,  minutes: 25, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: true,  minutes: 25, energy: 'mid' },
        { active: false, minutes: 0,  energy: 'low' },
        { active: false, minutes: 0,  energy: 'low' }
      ]
    }
  }
];

export const VOICE_QUESTIONS = [
  { key: 'goal',      q: '¿Cuál es tu meta principal? Por ejemplo: ganar masa, perder grasa, mantenerte o resistencia.', hint: 'Di: "ganar masa" / "perder grasa" / "mantenerme"' },
  { key: 'time',      q: '¿Cuántos días a la semana puedes entrenar y cuántos minutos por día?', hint: 'Di: "4 días, 40 minutos" o los días exactos' },
  { key: 'equipment', q: '¿Qué equipo tienes o qué ejercicios te gustan? (ej. cuerda de saltar, mancuernas, bici, gimnasio).', hint: 'Di: "en casa con cuerda de saltar y mancuernas"' },
  { key: 'injuries',  q: '¿Tienes alguna molestia en hombro, rodilla o espalda baja?', hint: 'Di: "ninguna" o la zona que quieres cuidar' }
];

// Mapeo de frases reales en español → IDs verificados en CURATED_EXERCISES
const EXERCISE_KEYWORDS = [
  { id: 'Rope_Jumping', eq: 'cardio', rx: /\b(cuerda( de saltar)?|comba|soga|jump ?rope|saltar la cuerda|quiero saltar|saltos? de cuerda)\b/ },
  { id: 'Pullups', eq: 'calisthenics', rx: /\b(dominadas?|pull ?ups?|barra fija)\b/ },
  { id: 'Chin-Up', eq: 'calisthenics', rx: /\b(chin ?ups?|dominadas? supinas?)\b/ },
  { id: 'Dips_-_Chest_Version', eq: 'calisthenics', rx: /\b(fondos? en paralelas?|dips?)\b/ },
  { id: 'Pushups', eq: 'calisthenics', rx: /\b(flexiones|lagartijas|push ?ups?|pechadas)\b/ },
  { id: 'Bicycling_Stationary', eq: 'cardio', rx: /\b(bici(cleta)?|spinning|ciclo|estatica)\b/ },
  { id: 'Jogging_Treadmill', eq: 'cardio', rx: /\b(correr|trotar|cinta|caminadora|zona 2)\b/ },
  { id: 'Walking_Treadmill', eq: 'cardio', rx: /\b(caminar|caminata)\b/ },
  { id: 'Elliptical_Trainer', eq: 'cardio', rx: /\b(eliptica)\b/ },
  { id: 'Rowing_Stationary', eq: 'cardio', rx: /\b(maquina de remo|remo ergometro)\b/ },
  { id: 'Jumping_Jacks', eq: 'calisthenics', rx: /\b(jumping jacks?|polichinelas?|saltos? tijera)\b/ },
  { id: 'Barbell_Hip_Thrust', eq: 'barbell', rx: /\b(hip ?thrust|empuje de cadera)\b/ },
  { id: 'Butt_Lift_Bridge', eq: 'calisthenics', rx: /\b(puente de gluteos?)\b/ },
  { id: 'Goblet_Squat', eq: 'dumbbell', rx: /\b(sentadilla goblet|goblet squat)\b/ },
  { id: 'Barbell_Full_Squat', eq: 'barbell', rx: /\b(sentadilla con barra|back squat)\b/ },
  { id: 'Romanian_Deadlift', eq: 'barbell', rx: /\b(peso muerto rumano|rdl)\b/ },
  { id: 'Barbell_Deadlift', eq: 'barbell', rx: /\b(peso muerto)\b/ },
  { id: 'Barbell_Bench_Press_-_Medium_Grip', eq: 'barbell', rx: /\b(press (de )?banca|bench press)\b/ },
  { id: 'Incline_Dumbbell_Press', eq: 'dumbbell', rx: /\b(press inclinado)\b/ },
  { id: 'Leg_Press', eq: 'machine', rx: /\b(prensa( de piernas?)?)\b/ },
  { id: 'Plank', eq: 'calisthenics', rx: /\b(plancha|plank)\b/ },
  { id: 'Dead_Bug', eq: 'calisthenics', rx: /\b(dead ?bug)\b/ },
  { id: 'Face_Pull', eq: 'machine', rx: /\b(face ?pull)\b/ },
  { id: 'Hammer_Curls', eq: 'dumbbell', rx: /\b(curl martillo)\b/ },
  { id: 'Side_Lateral_Raise', eq: 'dumbbell', rx: /\b(elevaciones? laterales?)\b/ }
];

export function parseNaturalRoutine(text, currentProfile) {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const next = JSON.parse(JSON.stringify(currentProfile));

  // Objetivo
  if (/(perder|bajar|definir|secar|quemar|grasa|adelgazar|deficit)/.test(t)) next.goal = 'lose';
  else if (/(ganar|masa|volumen|hipertrofia|crecer|subir|musculo)/.test(t)) next.goal = 'gain';
  else if (/(resistencia|correr|cardio|aguante|maraton)/.test(t)) next.goal = 'endurance';
  else if (/(mantener|recomp|tonificar|equilibrio)/.test(t)) next.goal = 'recomp';

  // Minutos
  const minMatch = t.match(/(\d{2,3})\s*(min|minutos|m\b)/);
  const hourMatch = t.match(/1\s*hora/);
  const mins = minMatch ? Math.max(15, Math.min(90, Number(minMatch[1]))) : (hourMatch ? 60 : 40);

  // Días explícitos
  const dayMap = [
    [0, /\blun(es)?\b/],
    [1, /\bmar(tes)?\b/],
    [2, /\bmie(rcoles)?\b/],
    [3, /\bjue(ves)?\b/],
    [4, /\bvie(rnes)?\b/],
    [5, /\bsab(ado)?\b/],
    [6, /\bdom(ingo)?\b/]
  ];
  const explicit = dayMap.filter(([, rx]) => rx.test(t)).map(([idx]) => idx);
  let activeDays = explicit;

  if (!activeDays.length) {
    const nMatch = t.match(/\b([1-6])\s*dias?\b/);
    const count = nMatch ? Number(nMatch[1]) : 4;
    const patterns = {
      1: [0],
      2: [0, 3],
      3: [0, 2, 4],
      4: [0, 1, 3, 4],
      5: [0, 1, 2, 3, 4],
      6: [0, 1, 2, 3, 4, 5]
    };
    activeDays = patterns[count] || patterns[4];
  }

  next.schedule = Array.from({ length: 7 }, (_, i) => ({
    active: activeDays.includes(i),
    minutes: activeDays.includes(i) ? mins : 0,
    energy: mins >= 50 ? 'high' : (mins <= 25 ? 'low' : 'mid')
  }));

  // Ejercicios favoritos explícitos (ej. "me gusta la cuerda de saltar, quiero saltar")
  const preferred = new Set();
  for (const item of EXERCISE_KEYWORDS) {
    if (item.rx.test(t)) preferred.add(item.id);
  }
  next.preferredExercises = [...preferred];

  // Equipo: detectar equipo explícito PRIMERO (así "en casa con mancuernas y cuerda" NO borra las mancuernas ni la cuerda)
  const eq = new Set();
  if (/(gimnasio|gym|completo)/.test(t)) {
    ['machine', 'barbell', 'dumbbell', 'calisthenics', 'cardio'].forEach((e) => eq.add(e));
  }
  if (/maquina|polea|cable|prensa/.test(t) && !/sin maquinas?|no tengo maquinas?/.test(t)) eq.add('machine');
  if (/\bbarra\b/.test(t) && !/sin barra|no tengo barra|barra fija/.test(t)) eq.add('barbell');
  if (/mancuerna|kettlebell|pesa rusa/.test(t) && !/sin mancuernas?|no tengo mancuernas?/.test(t)) eq.add('dumbbell');
  if (/calistenia|peso corporal|solo cuerpo|en casa|sin equipo|dominada|flexion|lagartija|fondo/.test(t)) eq.add('calisthenics');
  if (/cardio|correr|trotar|bici|cinta|caminadora|eliptica|cuerda|comba|soga|saltar/.test(t)) eq.add('cardio');

  // Asegurar que el equipo de cualquier ejercicio solicitado explícitamente esté incluido
  for (const item of EXERCISE_KEYWORDS) {
    if (preferred.has(item.id)) eq.add(item.eq);
  }

  // Exclusiones explícitas ("sin barra", "no tengo máquinas")
  if (/sin barra|no tengo barra/.test(t)) eq.delete('barbell');
  if (/sin maquinas?|no tengo maquinas?|no hay maquinas?/.test(t)) eq.delete('machine');
  if (/sin mancuernas?|no tengo mancuernas?/.test(t)) eq.delete('dumbbell');

  if (eq.size) next.equipment = [...eq];
  else if (/(casa|sin equipo|solo cuerpo)/.test(t)) next.equipment = ['calisthenics'];

  // Lesiones
  const inj = [];
  if (/hombro/.test(t)) inj.push('shoulder');
  if (/rodilla/.test(t)) inj.push('knee');
  if (/espalda|lumbar|cintura/.test(t)) inj.push('lower_back');
  if (/(ningun|ninguna|no tengo|nada|sano)/.test(t)) next.injuries = [];
  else if (inj.length) next.injuries = inj;

  return next;
}

// Parser de sesión especial de un día: "hoy quiero hacer espalda, 40 min", "pecho y tríceps", etc.
export function parseSpecialSession(text, currentProfile) {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const minMatch = t.match(/(\d{2,3})\s*(min|minutos|m\b)/);
  const hourMatch = t.match(/1\s*hora/);
  const minutes = minMatch ? Math.max(15, Math.min(90, Number(minMatch[1]))) : (hourMatch ? 60 : 45);

  const muscles = new Set();
  const labels = [];
  const add = (list, lbl) => {
    list.forEach((m) => muscles.add(m));
    if (!labels.includes(lbl)) labels.push(lbl);
  };

  if (/\b(espalda|dorsal(es)?|lats|pull|tiron|jalon)\b/.test(t)) add(['lats', 'middle back'], 'Espalda');
  if (/\b(pecho|pectoral(es)?|banca|push|empuje)\b/.test(t)) add(['chest'], 'Pecho');
  if (/\b(hombros?|deltoides?)\b/.test(t)) add(['shoulders'], 'Hombros');
  if (/\b(brazos?)\b/.test(t)) add(['biceps', 'triceps'], 'Brazos');
  else {
    if (/\b(biceps?|curl)\b/.test(t)) add(['biceps'], 'Bíceps');
    if (/\b(triceps?)\b/.test(t)) add(['triceps'], 'Tríceps');
  }
  if (/\b(piernas?|legs?|cuadriceps|sentadilla)\b/.test(t)) add(['quadriceps', 'hamstrings', 'glutes', 'calves'], 'Pierna');
  else {
    if (/\b(isquios?|femorales?)\b/.test(t)) add(['hamstrings'], 'Isquios');
    if (/\b(gluteos?|hip ?thrust)\b/.test(t)) add(['glutes'], 'Glúteos');
    if (/\b(gemelos?|pantorrillas?)\b/.test(t)) add(['calves'], 'Gemelos');
  }
  if (/\b(core|abdomen|abdominales|abs|plancha)\b/.test(t)) add(['abdominals'], 'Core');
  if (/\b(full ?body|cuerpo completo|todo el cuerpo)\b/.test(t)) add(['chest', 'lats', 'quadriceps', 'hamstrings', 'shoulders', 'abdominals'], 'Full Body');
  if (/\b(torso|upper|tren superior)\b/.test(t)) add(['chest', 'lats', 'middle back', 'shoulders', 'biceps', 'triceps'], 'Torso');

  const preferred = [];
  for (const item of EXERCISE_KEYWORDS) {
    if (item.rx.test(t)) preferred.push(item.id);
  }
  if (/\b(cardio|cuerda|comba|soga|saltar|bici(cleta)?|correr|trotar|eliptica|caminar|hiit)\b/.test(t)) {
    add(['cardio'], /\b(cuerda|comba|soga|saltar)\b/.test(t) ? 'Cuerda / Cardio' : 'Cardio');
  }

  // Fallback si no detectó un músculo explícito: cuerpo completo
  if (!muscles.size) add(['chest', 'lats', 'quadriceps', 'shoulders', 'abdominals'], 'Sesión libre');

  const shiftDays = !/(solo hoy|sin correr|no corras|sin mover)/.test(t);

  return {
    promptText: String(text || '').trim(),
    focusLabel: labels.slice(0, 3).join(' + '),
    targetMuscles: [...muscles],
    preferredExercises: [...new Set(preferred)],
    minutes,
    shiftDays,
    profileEquipment: Array.isArray(currentProfile?.equipment) ? [...currentProfile.equipment] : ['calisthenics']
  };
}
