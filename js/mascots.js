// Sistema de 3 mascotas ilustradas (arte oficial de Cooper, Harry Truman y Bob)
// Cooper (biomecánica/técnica), Harry Truman (medicina del ejercicio), Bob (solo ante riesgo real).

export const MASCOT_ASSETS = {
  cooper: {
    avatar: './assets/mascots/cooper-avatar.png',
    full:   './assets/mascots/cooper-full.png',
    coffee: './assets/mascots/cooper-coffee.png',
    run:    './assets/mascots/cooper-run.png'
  },
  harry: {
    avatar: './assets/mascots/harry-avatar.png',
    full:   './assets/mascots/harry-full.png',
    run:    './assets/mascots/harry-run.png'
  },
  bob: {
    avatar:   './assets/mascots/bob-avatar.png',
    full:     './assets/mascots/bob-warn.png',
    warn:     './assets/mascots/bob-warn.png',
    deadlift: './assets/mascots/bob-deadlift.png',
    run:      './assets/mascots/bob-run.png'
  }
};

export const MASCOT_SVGS = {
  cooper: `<img class="mascot-img" src="${MASCOT_ASSETS.cooper.avatar}" alt="Cooper" decoding="async">`,
  harry:  `<img class="mascot-img" src="${MASCOT_ASSETS.harry.avatar}" alt="Harry Truman" decoding="async">`,
  bob:    `<img class="mascot-img" src="${MASCOT_ASSETS.bob.avatar}" alt="Bob" decoding="async">`
};

export const MASCOT_META = {
  cooper: { name: 'Cooper', role: 'Técnica y biomecánica' },
  harry:  { name: 'Harry Truman', role: 'Medicina del ejercicio' },
  bob:    { name: 'Bob', role: 'Alerta de riesgo' }
};

const PATTERN_CUES = {
  push_h:    'Escápulas retraídas y firmes contra el banco o suelo. Baja con control en 2 s y empuja sin bloquear los codos de golpe.',
  push_v:    'Costillas abajo y glúteos apretados para no arquear la zona lumbar. Antebrazos perpendiculares al suelo.',
  pull_v:    'Inicia deprimiendo los hombros antes de doblar los codos; lleva el pecho hacia la barra o el agarre.',
  pull_h:    'Estira el dorsal al frente sin redondear la espalda y tira llevando el codo cerca del costado.',
  push_iso:  'Mantén una ligera flexión fija en el codo y concéntrate en acercar los bíceps al centro.',
  pull_iso:  'Tira hacia la frente/orejas rotando los pulgares atrás; controla el regreso sin tirones.',
  delts_iso: 'Eleva con el brazo casi recto en plano escapular (~30° al frente), evitando encoger los trapecios.',
  biceps:    'Codos fijos pegados al costado; sube sin balancear la cadera y baja lento.',
  triceps:   'Codos apuntando quietos en el mismo ángulo; extiende por completo y evita mover el hombro.',
  squat:     'Rodillas siguiendo la punta de los pies, torso firme y profundidad controlada sin perder el talón.',
  hinge:     'Empuja la cadera hacia atrás manteniendo la espalda neutra y la carga rozando los muslos.',
  quad_iso:  'Pausa 1 segundo arriba con rodilla extendida y baja despacio sin golpear las placas.',
  ham_iso:   'Cadera pegada al asiento o banco; controla la vuelta para proteger la inserción distal.',
  calves:    'Pausa breve abajo para quitar el rebote y sube todo lo que permita tu tobillo.',
  core:      'Lleva el ombligo suavemente hacia la columna y exhala; evita arquear la zona lumbar.',
  cardio:    'Mantén cadencia constante y respiración fluida; si es intervalo, prioriza técnica en las últimas rondas.'
};

export function getCooperCue(ex, { isUnilateral = false, asymmetryPct = 0 } = {}) {
  const base = PATTERN_CUES[ex?.pat] || 'Controla la fase de bajada (2 s), respira continuo y evita compensaciones bruscas.';
  if (asymmetryPct > 15) {
    return `Detecto ${asymmetryPct}% de diferencia entre izquierda y derecha. Empieza cada serie con tu lado más débil e iguala las repeticiones con el otro.`;
  }
  if (isUnilateral) {
    return `${base} Al hacerlo unilateral, mantén el tronco cuadrado (sin girar) y descansa igual para ambos lados.`;
  }
  return base;
}

export function getHarryNote(ex, profile = {}) {
  const pats = new Set(profile?.pathologies || []);
  if (pats.has('hta') || pats.has('cardiac')) {
    return 'En hipertensión o cardiopatía, evita contener el aire (Valsalva): exhala al hacer esfuerzo y respeta descansos ≥90 s (ACSM / SciELO).';
  }
  if (pats.has('diabetes')) {
    return 'Combinar fuerza en grandes grupos musculares con trabajo aeróbico mejora la captación de glucosa y la sensibilidad a la insulina (OPS / LILACS).';
  }
  if (ex?.compound) {
    return `Multiarticular (${ex.rest || 90}s desc.): genera mayor reclutamiento neuromuscular. Descansar 90–120 s mantiene la calidad mecánica en cada serie (PubMed).`;
  }
  return 'Aislamiento seguro para acumular volumen efectivo con baja fatiga sistémica. Mantén 1–3 repeticiones en reserva (RIR) para progresar sin sobrecargar tendones.';
}

const PAIN_RE = /\b(dolor|punzante|pinchazo|agudo|mareo|mareado|hinchaz[oó]n|adormecimiento|hormigueo|lesi[oó]n|pecho me duele|falta de aire|desmayo)\b/i;

export function detectBobRisk(ex, set, profile = {}, lastPerf = null) {
  const inj = new Set((profile?.injuries || []).map((x) => (x === 'back' ? 'lower_back' : x)));
  const pats = new Set(profile?.pathologies || []);
  if (pats.has('hernia')) inj.add('lower_back');

  const note = String(set?.note || '');
  if (PAIN_RE.test(note)) {
    return {
      level: 'alert',
      title: 'Posible señal de lesión',
      message: 'Anotaste molestia aguda o síntoma de alarma. Baja la carga o cambia a una alternativa sin dolor; si persiste o hay mareo/hinchazón, pausa y consulta a un profesional.'
    };
  }

  const avoid = Array.isArray(ex?.avoid) ? ex.avoid : [];
  const clash = avoid.find((a) => inj.has(a));
  if (clash) {
    const label = clash === 'lower_back' ? 'zona lumbar' : (clash === 'shoulder' ? 'hombro' : 'rodilla');
    return {
      level: 'warn',
      title: `Cuidado con tu ${label}`,
      message: `Este movimiento exige mucho a tu ${label}. Usa menos rango/carga o pulsa "Cambiar" por una variante más amable.`
    };
  }

  if ((pats.has('hta') || pats.has('cardiac')) && ['Barbell_Deadlift', 'Barbell_Full_Squat', 'Handstand_Push-Ups'].includes(ex?.id)) {
    return {
      level: 'warn',
      title: 'Evita apnea y picos de presión',
      message: 'Cargas máximas o posturas invertidas elevan la presión arterial. Prefiere 10–15 reps moderadas exhalando al subir.'
    };
  }

  const prevW = Number(lastPerf?.best?.weight) || 0;
  const curW = set?.laterality === 'unilateral'
    ? Math.max(Number(set?.sides?.L?.weight) || 0, Number(set?.sides?.R?.weight) || 0)
    : (Number(set?.weight) || 0);
  if (prevW >= 10 && curW > prevW * 1.15) {
    const pct = Math.round(((curW - prevW) / prevW) * 100);
    return {
      level: 'warn',
      title: `Subida brusca de +${pct}%`,
      message: `Pasaste de ${prevW} a ${curW} respecto a tu última marca. Sube en pasos de 2.5–5% para cuidar tendones y técnica.`
    };
  }

  return null;
}

export function renderMascotPill(who, title, text, escFn, { open = false, actionHtml = '' } = {}) {
  const meta = MASCOT_META[who] || MASCOT_META.cooper;
  const isBob = who === 'bob';
  return `
    <details class="mascot-pill mascot-${who}" ${open || isBob ? 'open' : ''}>
      <summary>
        <span class="mascot-avatar">${MASCOT_SVGS[who] || MASCOT_SVGS.cooper}</span>
        <span class="mascot-head">
          <strong>${escFn(meta.name)}</strong>
          <span class="small muted">${escFn(title || meta.role)}</span>
        </span>
      </summary>
      <div class="mascot-body">
        <p>${escFn(text)}</p>
        ${actionHtml}
      </div>
    </details>
  `;
}

export function renderSplashSceneSVG() {
  return `
    <div class="tf-splash-chase" aria-hidden="true">
      <img class="tf-chase-sprite tf-runner-harry" src="${MASCOT_ASSETS.harry.run}" alt="">
      <img class="tf-chase-sprite tf-runner-cooper" src="${MASCOT_ASSETS.cooper.run}" alt="">
      <img class="tf-chase-sprite tf-runner-bob" src="${MASCOT_ASSETS.bob.run}" alt="">
      <div class="tf-chase-track"></div>
    </div>
  `;
}
