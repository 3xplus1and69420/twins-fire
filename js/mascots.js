// Sistema de 3 mascotas minimalistas (estilo Duolingo monocromático iOS + Notion)
// Cooper (biomecánica/técnica), Harry Truman (medicina del ejercicio), Bob (solo ante riesgo real).

const SVG_BASE = 'viewBox="0 0 64 64" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export const MASCOT_SVGS = {
  cooper: `<svg ${SVG_BASE}>
    <circle cx="32" cy="32" r="24" fill="currentColor" fill-opacity="0.06"/>
    <path d="M21 24c1-8 21-9 22 0"/>
    <path d="M22 21c3-4 15-4 19 0" fill="currentColor" fill-opacity="0.18"/>
    <circle cx="26" cy="31" r="1.8" fill="currentColor" stroke="none"/>
    <circle cx="38" cy="31" r="1.8" fill="currentColor" stroke="none"/>
    <path d="M27 38c3 2.5 7 2.5 10 0"/>
    <path d="M22 49l10-6 10 6"/>
    <path d="M32 43v7"/>
  </svg>`,
  harry: `<svg ${SVG_BASE}>
    <circle cx="32" cy="32" r="24" fill="currentColor" fill-opacity="0.06"/>
    <path d="M18 23h28"/>
    <path d="M22 23c1-8 19-8 20 0" fill="currentColor" fill-opacity="0.14"/>
    <circle cx="26" cy="32" r="1.8" fill="currentColor" stroke="none"/>
    <circle cx="38" cy="32" r="1.8" fill="currentColor" stroke="none"/>
    <path d="M26 39h12"/>
    <path d="M30 15h4M32 13v4" stroke="var(--state-warn)" stroke-width="2.2"/>
  </svg>`,
  bob: `<svg ${SVG_BASE} style="color:var(--state-alert)">
    <circle cx="32" cy="32" r="24" fill="currentColor" fill-opacity="0.10"/>
    <path d="M20 26l6-3M44 26l-6-3"/>
    <circle cx="26" cy="32" r="2" fill="currentColor" stroke="none"/>
    <circle cx="38" cy="32" r="2" fill="currentColor" stroke="none"/>
    <path d="M25 42c2-3 12-3 14 0"/>
    <path d="M47 18l3-5M51 23h5" stroke-width="2"/>
  </svg>`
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

// SVG inline de la pantalla de carga: Bob huyendo de Cooper y Harry Truman
export function renderSplashSceneSVG() {
  return `
    <svg class="tf-splash-stage" viewBox="0 0 260 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <line class="tf-track-scroll" x1="8" y1="60" x2="252" y2="60" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="10 14" stroke-linecap="round"/>

      <!-- Polvo detrás de corredores -->
      <circle class="tf-dust" cx="30" cy="54" r="2.2" fill="currentColor" fill-opacity="0.28"/>
      <circle class="tf-dust" cx="88" cy="55" r="2" fill="currentColor" fill-opacity="0.25" style="animation-delay:0.2s"/>
      <circle class="tf-dust" cx="178" cy="54" r="2.6" fill="currentColor" fill-opacity="0.3" style="animation-delay:0.1s"/>

      <!-- Harry Truman (atrás) -->
      <g class="tf-runner-harry" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="54" cy="24" r="8.5" fill="var(--bg-grouped)"/>
        <path d="M44 21h20"/>
        <path d="M47 21c1-6 13-6 14 0" fill="currentColor" fill-opacity="0.16"/>
        <circle cx="57" cy="24" r="1.2" fill="currentColor" stroke="none"/>
        <path d="M53 33l-3 14"/>
        <path d="M52 38l10-2"/>
        <path d="M50 47l-8 10M50 47l10 8"/>
      </g>

      <!-- Cooper (centro) -->
      <g class="tf-runner-cooper" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="112" cy="22" r="9" fill="var(--bg-grouped)"/>
        <path d="M104 18c2-5 14-5 16 0" fill="currentColor" fill-opacity="0.2"/>
        <circle cx="116" cy="22" r="1.2" fill="currentColor" stroke="none"/>
        <path d="M111 31l-2 15"/>
        <path d="M110 36l12-3M110 36l-7 5"/>
        <path d="M109 46l-9 11M109 46l11 9"/>
      </g>

      <!-- Bob (adelante, nervioso) -->
      <g class="tf-runner-bob" stroke="var(--state-alert)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="204" cy="23" r="9" fill="var(--bg-grouped)"/>
        <path d="M196 19l5-2M211 19l-5-2"/>
        <circle cx="200" cy="23" r="1.3" fill="var(--state-alert)" stroke="none"/>
        <path d="M203 32l2 14"/>
        <path d="M204 37l-10-4M204 37l9-5"/>
        <path d="M205 46l-10 11M205 46l9 9"/>
        <path d="M220 14l4-4M224 20h5" stroke-width="1.8"/>
      </g>
    </svg>
  `;
}
