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
  { key: 'equipment', q: '¿Dónde entrenas o qué equipo tienes?', hint: 'Di: "gimnasio completo", "mancuernas" o "en casa"' },
  { key: 'injuries',  q: '¿Tienes alguna molestia en hombro, rodilla o espalda baja?', hint: 'Di: "ninguna" o la zona que quieres cuidar' }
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

  // Equipo
  if (/(casa|sin equipo|solo cuerpo|calistenia|peso corporal)/.test(t)) {
    next.equipment = ['calisthenics', 'cardio'];
  } else if (/(gimnasio|gym|maquinas?|completo)/.test(t)) {
    next.equipment = ['machine', 'barbell', 'dumbbell', 'calisthenics', 'cardio'];
  } else {
    const eq = [];
    if (/maquina|polea/.test(t)) eq.push('machine');
    if (/barra/.test(t)) eq.push('barbell');
    if (/mancuerna|pesa/.test(t)) eq.push('dumbbell');
    if (/calistenia|cuerpo|casa/.test(t)) eq.push('calisthenics');
    if (/cardio|correr|bici|cinta/.test(t)) eq.push('cardio');
    if (eq.length) next.equipment = eq;
  }

  // Lesiones
  const inj = [];
  if (/hombro/.test(t)) inj.push('shoulder');
  if (/rodilla/.test(t)) inj.push('knee');
  if (/espalda|lumbar|cintura/.test(t)) inj.push('lower_back');
  if (/(ningun|ninguna|no tengo|nada|sano)/.test(t)) next.injuries = [];
  else if (inj.length) next.injuries = inj;

  return next;
}
