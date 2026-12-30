// TWINS FIRE — Onboarding inicial personalizado (rutina, alimentación, profesión, antecedentes y fisionomía)
// Minimal, iOS-calm, 1 foco por paso, controles táctiles >=44px, estrictamente privado del usuario.

const HABITS_OPTS = [
  ['none', 'Ninguno'],
  ['smoking', 'Tabaco / vape'],
  ['alcohol', 'Alcohol frecuente'],
  ['sedentary', 'Mucho tiempo sentado']
];

const WORK_DEMAND_OPTS = [
  ['sedentary', 'Sentado / oficina'],
  ['mixed', 'Mixto (de pie y sentado)'],
  ['active', 'Activo / caminata'],
  ['heavy', 'Trabajo físico pesado']
];

const SHIFT_OPTS = [
  ['day', 'Diurno'],
  ['rotating', 'Nocturno / rotativo'],
  ['flexible', 'Flexible']
];

const STRESS_OPTS = [
  ['low', 'Bajo'],
  ['mid', 'Moderado'],
  ['high', 'Alto']
];

const GOAL_OPTS = [
  ['lose', 'Perder grasa'],
  ['recomp', 'Recomposición'],
  ['gain', 'Ganar masa'],
  ['endurance', 'Resistencia']
];

const LEVEL_OPTS = [
  ['beginner', 'Principiante'],
  ['intermediate', 'Intermedio'],
  ['advanced', 'Avanzado']
];

const EQUIP_OPTS = [
  ['machine', 'Máquina / Polea'],
  ['barbell', 'Barra'],
  ['dumbbell', 'Mancuerna'],
  ['calisthenics', 'Calistenia'],
  ['cardio', 'Cardio']
];

const DIET_OPTS = [
  ['omnivore', 'Omnívoro'],
  ['vegetarian', 'Vegetariano'],
  ['vegan', 'Vegano'],
  ['gluten_free', 'Sin gluten'],
  ['lactose_free', 'Sin lactosa']
];

const COOK_HABIT_OPTS = [
  ['grilled', 'Plancha / horno'],
  ['varied', 'Variada'],
  ['stew', 'Sancocho / guisos'],
  ['fried', 'Fritos frecuentes']
];

const PATHOLOGY_OPTS = [
  ['none', 'Ninguna conocida'],
  ['hta', 'Hipertensión arterial'],
  ['diabetes', 'Diabetes / resist. insulina'],
  ['dyslipidemia', 'Colesterol / triglicéridos'],
  ['thyroid', 'Tiroides'],
  ['asthma', 'Asma / respiratoria'],
  ['cardiac', 'Cardiopatía / arritmia'],
  ['hernia', 'Hernia discal / lumbar'],
  ['arthritis', 'Artrosis / articular']
];

const INJURY_OPTS = [
  ['shoulder', 'Hombro sensible'],
  ['knee', 'Rodilla sensible'],
  ['lower_back', 'Lumbar sensible']
];

const FAMILY_HX_OPTS = [
  ['none', 'Ninguno'],
  ['diabetes', 'Diabetes'],
  ['hta', 'Hipertensión'],
  ['cardiac', 'Cardiopatía'],
  ['cancer', 'Cáncer']
];

const DAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TOTAL_STEPS = 5; // pasos de preguntas: 1..5 (0 es bienvenida)

function toggleInList(arr, val, noneVal = 'none') {
  const cur = new Set(Array.isArray(arr) ? arr : []);
  if (val === noneVal) {
    return cur.has(noneVal) ? [] : [noneVal];
  }
  cur.delete(noneVal);
  if (cur.has(val)) cur.delete(val);
  else cur.add(val);
  return [...cur];
}

function obSliderHTML({ id, valId, label, value, unit, min, max, step }) {
  const pct = Math.max(0, Math.min(100, ((Number(value) - Number(min)) / (Number(max) - Number(min))) * 100));
  return `
    <div class="ob-slider-wrap">
      <div class="row-between">
        <span class="field-lbl">${label}</span>
        <strong class="ob-slider-val tabular" id="${valId}">${value} ${unit}</strong>
      </div>
      <div class="ob-slider-row">
        <button type="button" class="nudge-btn ob-nudge" data-ob-step="${id}" data-dir="-1" aria-label="Disminuir ${label}">−</button>
        <input type="range" class="syc-slider ob-range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" style="--pct:${pct.toFixed(1)}%" aria-label="${label}">
        <button type="button" class="nudge-btn ob-nudge" data-ob-step="${id}" data-dir="1" aria-label="Aumentar ${label}">+</button>
      </div>
    </div>
  `;
}

function chipsHTML(opts, selectedArr, dataAttr, multi = true) {
  const set = new Set(Array.isArray(selectedArr) ? selectedArr : [selectedArr]);
  return `<div class="ob-chips">${opts.map(([v, label]) => `
    <button type="button" class="chip ob-chip ${set.has(v) ? 'active' : ''}" ${dataAttr}="${v}" aria-pressed="${set.has(v)}">${label}</button>
  `).join('')}</div>`;
}

export function buildOnboardingDraft(profile) {
  const activeDays = (profile.schedule || [])
    .map((d, i) => (d.active ? i : -1))
    .filter((i) => i >= 0);
  const avgMins = activeDays.length
    ? Math.round(activeDays.reduce((a, i) => a + (Number(profile.schedule[i]?.minutes) || 40), 0) / activeDays.length)
    : 40;

  return {
    sex: profile.sex || 'male',
    age: Number(profile.age) || 24,
    heightCm: Number(profile.heightCm) || 175,
    weightKg: Number(profile.weightKg) || 75,
    waistCm: profile.waistCm ? Number(profile.waistCm) : 84,
    knowsWaist: Boolean(profile.waistCm),
    sleepHours: profile.sleepHours || '7-8',
    habits: Array.isArray(profile.habits) ? [...profile.habits] : [],
    profession: profile.profession || '',
    workDemand: profile.workDemand || 'mixed',
    shiftType: profile.shiftType || 'day',
    stressLevel: profile.stressLevel || 'mid',
    goal: profile.goal || 'recomp',
    level: profile.level || 'intermediate',
    activeDays: activeDays.length ? activeDays : [0, 1, 3, 4],
    sessionMinutes: Math.min(90, Math.max(20, avgMins)),
    equipment: Array.isArray(profile.equipment) && profile.equipment.length ? [...profile.equipment] : ['machine', 'dumbbell', 'calisthenics', 'cardio'],
    dietPattern: profile.dietPattern || 'omnivore',
    mealsPerDay: Number(profile.mealsPerDay) || 3,
    eatLocation: profile.eatLocation || 'mixed',
    waterHabit: profile.waterHabit || '1-2',
    foodAvoid: profile.foodAvoid || '',
    cookHabit: profile.cookHabit || 'grilled',
    pathologies: Array.isArray(profile.pathologies) ? [...profile.pathologies] : [],
    injuries: Array.isArray(profile.injuries) ? [...profile.injuries] : [],
    medications: profile.medications || '',
    familyHistory: Array.isArray(profile.familyHistory) ? [...profile.familyHistory] : []
  };
}

export function applyOnboardingToProfile(baseProfile, d) {
  const daysSet = new Set(d.activeDays.length ? d.activeDays : [0, 2, 4]);
  const mins = Math.min(90, Math.max(20, Number(d.sessionMinutes) || 40));
  const schedule = Array.from({ length: 7 }, (_, i) => ({
    active: daysSet.has(i),
    minutes: daysSet.has(i) ? mins : 0,
    energy: daysSet.has(i) ? (d.stressLevel === 'high' ? 'mid' : 'high') : 'low'
  }));

  const cleanList = (arr) => (Array.isArray(arr) ? arr.filter((x) => x !== 'none') : []);

  return {
    ...baseProfile,
    sex: d.sex,
    age: Number(d.age) || 24,
    heightCm: Number(d.heightCm) || 175,
    weightKg: Number(d.weightKg) || 75,
    waistCm: d.knowsWaist ? (Number(d.waistCm) || null) : null,
    sleepHours: d.sleepHours,
    habits: cleanList(d.habits),
    profession: String(d.profession || '').trim().slice(0, 60),
    workDemand: d.workDemand,
    shiftType: d.shiftType,
    stressLevel: d.stressLevel,
    goal: d.goal,
    level: d.level,
    equipment: d.equipment.length ? d.equipment : ['calisthenics'],
    schedule,
    dietPattern: d.dietPattern,
    mealsPerDay: Number(d.mealsPerDay) || 3,
    eatLocation: d.eatLocation,
    waterHabit: d.waterHabit,
    foodAvoid: String(d.foodAvoid || '').trim().slice(0, 140),
    cookHabit: d.cookHabit,
    pathologies: cleanList(d.pathologies),
    injuries: Array.isArray(d.injuries) ? [...d.injuries] : [],
    medications: String(d.medications || '').trim().slice(0, 200),
    familyHistory: cleanList(d.familyHistory),
    onboardingCompleted: true,
    onboardingSkipped: false,
    onboardingUpdatedAt: new Date().toISOString()
  };
}

export function renderOnboardingScreen({
  root, esc, userName, step, draft, onStep, onComplete, onSkip
}) {
  root.classList.remove('hidden');
  const displayName = userName || 'Agente';
  const bmi = draft.weightKg / Math.pow(draft.heightCm / 100, 2);
  const bmiTxt = Number.isFinite(bmi) ? bmi.toFixed(1) : '—';
  const whtr = draft.knowsWaist && draft.heightCm ? (draft.waistCm / draft.heightCm).toFixed(2) : null;
  const hasHighRiskPath = draft.pathologies.some((p) => ['hta', 'diabetes', 'cardiac', 'hernia', 'asthma'].includes(p));

  const pct = step === 0 ? 0 : Math.round((step / TOTAL_STEPS) * 100);
  const titles = [
    '',
    'Datos fisionómicos',
    'Profesión y ritmo diario',
    'Tu rutina ideal',
    'Alimentación',
    'Antecedentes y salud'
  ];

  let bodyHTML = '';
  if (step === 0) {
    bodyHTML = `
      <div class="ob-welcome">
        <img src="./assets/logo.svg" alt="Twins Fire" class="ob-logo">
        <h1 class="ob-greeting">Hola, ${esc(displayName)}</h1>
        <p class="ob-lead">Voy a hacerte una serie de preguntas cortas para armar tu rutina, tu alimentación y cuidar tu salud desde el primer día.</p>
        <div class="ob-topics">
          <span>Rutina</span><span>Alimentación</span><span>Profesión</span><span>Patologías</span><span>Fisionomía</span>
        </div>
        <div class="ob-privacy">
          Tus datos de salud y antecedentes son <strong>estrictamente privados</strong>: solo los ves tú en tu cuenta (ni el administrador ni tus ligas tienen acceso).
        </div>
      </div>
      <div class="stack" style="gap:8px;margin-top:6px">
        <button type="button" class="btn btn-primary" style="width:100%;min-height:48px" id="obStartBtn">Comenzar</button>
        <button type="button" class="btn btn-ghost" style="width:100%;min-height:44px" id="obSkipBtn">Omitir por ahora</button>
      </div>
    `;
  } else if (step === 1) {
    bodyHTML = `
      <div class="stack" style="gap:14px">
        <label class="field">Sexo biológico (para cálculo metabólico)
          ${chipsHTML([['male', 'Hombre'], ['female', 'Mujer']], draft.sex, 'data-ob-sex', false)}
        </label>
        ${obSliderHTML({ id: 'obAge', valId: 'obAgeVal', label: 'Edad', value: draft.age, unit: 'años', min: 14, max: 85, step: 1 })}
        ${obSliderHTML({ id: 'obHeight', valId: 'obHeightVal', label: 'Estatura', value: draft.heightCm, unit: 'cm', min: 140, max: 215, step: 1 })}
        ${obSliderHTML({ id: 'obWeight', valId: 'obWeightVal', label: 'Peso actual', value: draft.weightKg, unit: 'kg', min: 35, max: 180, step: 0.5 })}
        <div class="ob-metric-strip">
          <span>IMC estimado: <strong class="tabular" id="obBmiVal">${bmiTxt}</strong></span>
          <span class="small muted" id="obWhtrWrap">${whtr ? `Cintura/talla: <strong class="tabular" id="obWhtrVal">${whtr}</strong>` : 'Perímetro opcional'}</span>
        </div>
        <div class="stack" style="gap:6px">
          <div class="row-between">
            <span class="field-lbl">Perímetro de cintura</span>
            <button type="button" class="btn btn-sm btn-ghost" id="obWaistToggle">${draft.knowsWaist ? 'No lo sé ahora' : 'Añadir cintura'}</button>
          </div>
          ${draft.knowsWaist ? obSliderHTML({ id: 'obWaist', valId: 'obWaistVal', label: 'Cintura', value: draft.waistCm, unit: 'cm', min: 55, max: 145, step: 1 }) : ''}
        </div>
        <label class="field">Sueño habitual por noche
          ${chipsHTML([['<6', '< 6 h'], ['6-7', '6–7 h'], ['7-8', '7–8 h'], ['>8', '> 8 h']], draft.sleepHours, 'data-ob-sleep', false)}
        </label>
        <label class="field">Hábitos epidemiológicos
          ${chipsHTML(HABITS_OPTS, draft.habits.length ? draft.habits : [], 'data-ob-habit', true)}
        </label>
      </div>
    `;
  } else if (step === 2) {
    bodyHTML = `
      <div class="stack" style="gap:14px">
        <label class="field">¿A qué te dedicas? (profesión u ocupación)
          <input id="obProfession" type="text" maxlength="60" value="${esc(draft.profession)}" placeholder="Ej. Médico, estudiante, programador, obra…">
        </label>
        <label class="field">Demanda física en tu jornada
          ${chipsHTML(WORK_DEMAND_OPTS, draft.workDemand, 'data-ob-work', false)}
        </label>
        <label class="field">Tipo de turno
          ${chipsHTML(SHIFT_OPTS, draft.shiftType, 'data-ob-shift', false)}
        </label>
        <label class="field">Nivel de estrés habitual
          ${chipsHTML(STRESS_OPTS, draft.stressLevel, 'data-ob-stress', false)}
        </label>
        <div class="small muted">Usamos tu demanda laboral para ajustar calorías diarias reales (NEAT) y el volumen de tus sesiones.</div>
      </div>
    `;
  } else if (step === 3) {
    bodyHTML = `
      <div class="stack" style="gap:14px">
        <label class="field">Objetivo principal
          ${chipsHTML(GOAL_OPTS, draft.goal, 'data-ob-goal', false)}
        </label>
        <label class="field">Experiencia entrenando
          ${chipsHTML(LEVEL_OPTS, draft.level, 'data-ob-level', false)}
        </label>
        <label class="field">Días disponibles
          <div class="ob-chips">${DAY_SHORT.map((dn, i) => `
            <button type="button" class="chip ob-chip ${draft.activeDays.includes(i) ? 'active' : ''}" data-ob-day="${i}" aria-pressed="${draft.activeDays.includes(i)}">${dn}</button>
          `).join('')}</div>
        </label>
        ${obSliderHTML({ id: 'obMins', valId: 'obMinVal', label: 'Tiempo real por sesión', value: draft.sessionMinutes, unit: 'min', min: 20, max: 90, step: 5 })}
        <label class="field">Equipo disponible
          ${chipsHTML(EQUIP_OPTS, draft.equipment, 'data-ob-eq', true)}
        </label>
      </div>
    `;
  } else if (step === 4) {
    bodyHTML = `
      <div class="stack" style="gap:14px">
        <label class="field">Patrón de alimentación
          ${chipsHTML(DIET_OPTS, draft.dietPattern, 'data-ob-diet', false)}
        </label>
        <label class="field">Comidas al día
          ${chipsHTML([['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+']], String(draft.mealsPerDay), 'data-ob-meals', false)}
        </label>
        <label class="field">¿Dónde sueles comer?
          ${chipsHTML([['home', 'Casa'], ['outside', 'Fuera / trabajo'], ['mixed', 'Mixto']], draft.eatLocation, 'data-ob-eatloc', false)}
        </label>
        <label class="field">Cocción más frecuente
          ${chipsHTML(COOK_HABIT_OPTS, draft.cookHabit, 'data-ob-cook', false)}
        </label>
        <label class="field">Agua al día
          ${chipsHTML([['<1', '< 1 L'], ['1-2', '1–2 L'], ['2-3', '2–3 L'], ['>3', '> 3 L']], draft.waterHabit, 'data-ob-water', false)}
        </label>
        <label class="field">Alergias o alimentos que evitas (opcional)
          <input id="obAvoid" type="text" maxlength="140" value="${esc(draft.foodAvoid)}" placeholder="Ej. maní, mariscos, lácteos…">
        </label>
      </div>
    `;
  } else if (step === 5) {
    bodyHTML = `
      <div class="stack" style="gap:14px">
        <label class="field">Patologías o antecedentes de base
          ${chipsHTML(PATHOLOGY_OPTS, draft.pathologies, 'data-ob-path', true)}
        </label>
        <label class="field">Zonas o lesiones a proteger en la rutina
          ${chipsHTML(INJURY_OPTS, draft.injuries, 'data-ob-inj', true)}
        </label>
        <label class="field">Antecedentes familiares relevantes (opcional)
          ${chipsHTML(FAMILY_HX_OPTS, draft.familyHistory, 'data-ob-fhx', true)}
        </label>
        <label class="field">Medicación actual o nota médica (opcional)
          <textarea id="obMeds" rows="2" maxlength="200" placeholder="Ej. Losartán 50 mg, inhalador…">${esc(draft.medications)}</textarea>
        </label>
        ${hasHighRiskPath ? `
          <div class="ob-alert">
            Según lo marcado, evita llegar al fallo extremo o contener la respiración al levantar peso. <strong>Twins Fire no sustituye valoración médica.</strong>
          </div>
        ` : `<div class="small dim">Esta información se usa para evitar ejercicios que puedan empeorar una lesión o condición. No sustituye valoración médica.</div>`}
      </div>
    `;
  }

  root.innerHTML = `
    <div class="auth-card ob-card" role="region" aria-label="Configuración inicial">
      ${step > 0 ? `
        <div class="ob-head">
          <div class="row-between" style="margin-bottom:8px">
            <span class="small muted tabular">Paso ${step} de ${TOTAL_STEPS}</span>
            <span class="small muted">${esc(displayName)}</span>
          </div>
          <div class="ob-prog"><i style="width:${pct}%"></i></div>
          <h2 class="ob-title">${titles[step]}</h2>
        </div>
      ` : ''}

      <div class="ob-body">${bodyHTML}</div>

      ${step > 0 ? `
        <div class="row ob-foot" style="gap:8px;margin-top:8px">
          <button type="button" class="btn btn-ghost" style="min-height:46px;min-width:96px" id="obBackBtn">Atrás</button>
          <button type="button" class="btn btn-primary" style="flex:1;min-height:46px" id="obNextBtn">
            ${step === TOTAL_STEPS ? 'Generar mi plan y entrar' : 'Siguiente'}
          </button>
        </div>
      ` : ''}
    </div>
  `;

  const syncInputs = () => {
    const prof = root.querySelector('#obProfession');
    if (prof) draft.profession = prof.value;
    const av = root.querySelector('#obAvoid');
    if (av) draft.foodAvoid = av.value;
    const meds = root.querySelector('#obMeds');
    if (meds) draft.medications = meds.value;
  };

  root.querySelector('#obStartBtn')?.addEventListener('click', () => onStep(1));
  root.querySelector('#obSkipBtn')?.addEventListener('click', onSkip);
  root.querySelector('#obBackBtn')?.addEventListener('click', () => { syncInputs(); onStep(step - 1); });
  root.querySelector('#obNextBtn')?.addEventListener('click', () => {
    syncInputs();
    if (step < TOTAL_STEPS) onStep(step + 1);
    else onComplete();
  });

  // Live slider bindings using explicit IDs + −/+ nudge buttons (zero DOM traversal bugs!)
  const updateBodyMetrics = () => {
    const bmiEl = root.querySelector('#obBmiVal');
    if (bmiEl) bmiEl.textContent = (draft.weightKg / Math.pow(draft.heightCm / 100, 2)).toFixed(1);
    const wWrap = root.querySelector('#obWhtrWrap');
    if (wWrap) {
      wWrap.innerHTML = (draft.knowsWaist && draft.heightCm)
        ? `Cintura/talla: <strong class="tabular" id="obWhtrVal">${(draft.waistCm / draft.heightCm).toFixed(2)}</strong>`
        : 'Perímetro opcional';
    }
  };

  const sliderSpecs = {
    obAge:    { key: 'age',            valId: 'obAgeVal',    unit: 'años' },
    obHeight: { key: 'heightCm',       valId: 'obHeightVal', unit: 'cm', after: updateBodyMetrics },
    obWeight: { key: 'weightKg',       valId: 'obWeightVal', unit: 'kg', after: updateBodyMetrics },
    obWaist:  { key: 'waistCm',        valId: 'obWaistVal',  unit: 'cm', after: updateBodyMetrics },
    obMins:   { key: 'sessionMinutes', valId: 'obMinVal',    unit: 'min' }
  };

  const applySliderVal = (id, nextRaw) => {
    const spec = sliderSpecs[id];
    const inp = root.querySelector(`#${id}`);
    if (!spec || !inp) return;
    const min = Number(inp.min);
    const max = Number(inp.max);
    const stepVal = Number(inp.step) || 1;
    const clamped = Math.min(max, Math.max(min, Number(nextRaw)));
    const rounded = Math.round(clamped / stepVal) * stepVal;
    const val = Number.isInteger(stepVal) ? Math.round(rounded) : Math.round(rounded * 10) / 10;
    inp.value = String(val);
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    inp.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    draft[spec.key] = val;
    const out = root.querySelector(`#${spec.valId}`);
    if (out) out.textContent = `${val} ${spec.unit}`;
    if (spec.after) spec.after();
  };

  Object.keys(sliderSpecs).forEach((id) => {
    const inp = root.querySelector(`#${id}`);
    if (!inp) return;
    inp.addEventListener('input', (e) => applySliderVal(id, e.target.value));
    inp.addEventListener('change', (e) => applySliderVal(id, e.target.value));
  });

  root.querySelectorAll('[data-ob-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.obStep;
      const inp = root.querySelector(`#${id}`);
      if (!inp) return;
      const stepVal = Number(inp.step) || 1;
      const dir = Number(btn.dataset.dir) || 1;
      applySliderVal(id, Number(inp.value) + dir * stepVal);
    });
  });

  root.querySelector('#obWaistToggle')?.addEventListener('click', () => {
    draft.knowsWaist = !draft.knowsWaist;
    onStep(step);
  });

  // Chip handlers
  root.querySelectorAll('[data-ob-sex]').forEach((b) => b.addEventListener('click', () => { draft.sex = b.dataset.obSex; onStep(step); }));
  root.querySelectorAll('[data-ob-sleep]').forEach((b) => b.addEventListener('click', () => { draft.sleepHours = b.dataset.obSleep; onStep(step); }));
  root.querySelectorAll('[data-ob-habit]').forEach((b) => b.addEventListener('click', () => { draft.habits = toggleInList(draft.habits, b.dataset.obHabit); onStep(step); }));
  root.querySelectorAll('[data-ob-work]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.workDemand = b.dataset.obWork; onStep(step); }));
  root.querySelectorAll('[data-ob-shift]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.shiftType = b.dataset.obShift; onStep(step); }));
  root.querySelectorAll('[data-ob-stress]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.stressLevel = b.dataset.obStress; onStep(step); }));
  root.querySelectorAll('[data-ob-goal]').forEach((b) => b.addEventListener('click', () => { draft.goal = b.dataset.obGoal; onStep(step); }));
  root.querySelectorAll('[data-ob-level]').forEach((b) => b.addEventListener('click', () => { draft.level = b.dataset.obLevel; onStep(step); }));
  root.querySelectorAll('[data-ob-day]').forEach((b) => b.addEventListener('click', () => {
    const idx = Number(b.dataset.obDay);
    const set = new Set(draft.activeDays);
    if (set.has(idx) && set.size > 1) set.delete(idx);
    else set.add(idx);
    draft.activeDays = [...set].sort((a, b2) => a - b2);
    onStep(step);
  }));
  root.querySelectorAll('[data-ob-eq]').forEach((b) => b.addEventListener('click', () => {
    const set = new Set(draft.equipment);
    const val = b.dataset.obEq;
    if (set.has(val) && set.size > 1) set.delete(val);
    else set.add(val);
    draft.equipment = [...set];
    onStep(step);
  }));
  root.querySelectorAll('[data-ob-diet]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.dietPattern = b.dataset.obDiet; onStep(step); }));
  root.querySelectorAll('[data-ob-meals]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.mealsPerDay = Number(b.dataset.obMeals); onStep(step); }));
  root.querySelectorAll('[data-ob-eatloc]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.eatLocation = b.dataset.obEatloc; onStep(step); }));
  root.querySelectorAll('[data-ob-cook]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.cookHabit = b.dataset.obCook; onStep(step); }));
  root.querySelectorAll('[data-ob-water]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.waterHabit = b.dataset.obWater; onStep(step); }));
  root.querySelectorAll('[data-ob-path]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.pathologies = toggleInList(draft.pathologies, b.dataset.obPath); onStep(step); }));
  root.querySelectorAll('[data-ob-inj]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.injuries = toggleInList(draft.injuries, b.dataset.obInj, '__none__'); onStep(step); }));
  root.querySelectorAll('[data-ob-fhx]').forEach((b) => b.addEventListener('click', () => { syncInputs(); draft.familyHistory = toggleInList(draft.familyHistory, b.dataset.obFhx); onStep(step); }));
}
