// Sistema de 3 mascotas stickman vectoriales minimalistas (SVG puro, fondo transparente, Light/Dark)
// Cooper (técnica y biomecánica), Harry Truman (medicina del ejercicio), Bob (solo alertas de riesgo real).

const BASE_ATTR = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

function cooperAvatarSVG() {
  return `<svg class="stickman-svg" viewBox="0 0 48 48" ${BASE_ATTR} aria-hidden="true">
    <path d="M18 15c2-4 10-5 13-1"/>
    <circle cx="24" cy="21" r="7"/>
    <path d="M21.5 20.5h.01M26.5 20.5h.01"/>
    <path d="M21.5 24c1.4 1.3 3.6 1.3 5 0"/>
    <path d="M24 28v11M16 33l8-3 8 3M19 44l5-5 5 5"/>
    <rect x="31" y="29" width="7" height="7" rx="1.5"/>
    <path d="M38 31h1.5a1.5 1.5 0 0 1 0 3H38"/>
  </svg>`;
}

function harryAvatarSVG() {
  return `<svg class="stickman-svg" viewBox="0 0 48 48" ${BASE_ATTR} aria-hidden="true">
    <path d="M12 18h24"/>
    <path d="M17 18l1.6-7.5c.4-1.5 2-2.2 3.4-1.7l2 .7 2-.7c1.4-.5 3 .2 3.4 1.7L31 18"/>
    <circle cx="24" cy="24.5" r="6.2"/>
    <path d="M21.8 24h.01M26.2 24h.01"/>
    <path d="M21.8 27.2c1.3 1 3.1 1 4.4 0"/>
    <path d="M24 30.7v9.3M16.5 36l7.5-3 7.5 3"/>
    <circle cx="26.8" cy="35" r="2" fill="var(--state-pr)" stroke="none"/>
  </svg>`;
}

function bobAvatarSVG() {
  return `<svg class="stickman-svg" viewBox="0 0 48 48" ${BASE_ATTR} aria-hidden="true">
    <path d="M15 21c-2-5 1-10 4-9 1-4 8-4 10 0 4-1 7 4 4 10"/>
    <path d="M14 25c-1 2 0 4 1 5M34 25c1 2 0 4-1 5"/>
    <circle cx="24" cy="23" r="6.5"/>
    <circle cx="21.6" cy="22" r="0.8" fill="currentColor" stroke="none"/>
    <circle cx="26.4" cy="22" r="0.8" fill="currentColor" stroke="none"/>
    <path d="M21 26.5c1.8-1.4 4.2-1.4 6 0"/>
    <path d="M24 29.5v10.5M16 35l8-3 5-2"/>
    <path d="M37 14l6 11H31l6-11z" stroke="var(--state-alert)" fill="var(--state-alert-bg)"/>
    <path d="M37 18v3.2M37 23.2h.01" stroke="var(--state-alert)"/>
  </svg>`;
}

export const MASCOT_SVGS = {
  cooper: cooperAvatarSVG(),
  harry:  harryAvatarSVG(),
  bob:    bobAvatarSVG()
};

export const MASCOT_HERO_SVGS = {
  cooper: `<svg class="stickman-hero" viewBox="0 0 72 96" ${BASE_ATTR} aria-label="Cooper">
    <path d="M26 17c3-6 14-7 19-2"/>
    <circle cx="35" cy="25" r="9.5"/>
    <path d="M31.5 24h.01M38.5 24h.01M31.5 29c2 1.7 5 1.7 7 0"/>
    <path d="M35 34.5V62M35 62L25 88M35 62l10 26"/>
    <path d="M35 42l-13 9 2 10"/>
    <path d="M35 42l14 4 4-3"/>
    <rect x="52" y="38" width="9" height="10" rx="2"/>
    <path d="M61 40.5h2a2 2 0 0 1 0 4h-2"/>
    <path d="M55 34c0-2 2-2 2-4M58.5 34c0-2 2-2 2-4" stroke-opacity="0.55" stroke-width="1.5"/>
  </svg>`,
  harry: `<svg class="stickman-hero" viewBox="0 0 72 96" ${BASE_ATTR} aria-label="Harry Truman">
    <path d="M18 22h36"/>
    <path d="M25 22l2.4-11c.5-2.1 2.7-3.1 4.6-2.4l4 1.2 4-1.2c1.9-.7 4.1.3 4.6 2.4L47 22"/>
    <circle cx="36" cy="31" r="9"/>
    <path d="M32.5 30h.01M39.5 30h.01M32.5 34.5c2 1.5 5 1.5 7 0"/>
    <path d="M36 40v24M36 64L27 88M36 64l9 24"/>
    <path d="M36 47l-14 6 2 8"/>
    <path d="M36 47l14-4 5-5"/>
    <rect x="13" y="54" width="12" height="15" rx="2" fill="var(--bg-grouped)"/>
    <path d="M16 59h6M16 63h4" stroke-width="1.5"/>
    <polygon points="41,49 42,51.2 44.4,51.4 42.6,53 43.1,55.3 41,54.1 38.9,55.3 39.4,53 37.6,51.4 40,51.2" fill="var(--state-pr)" stroke="none"/>
  </svg>`,
  bob: `<svg class="stickman-hero" viewBox="0 0 78 96" ${BASE_ATTR} aria-label="Bob">
    <path d="M21 26c-3-7 2-14 6-13 2-5 11-5 13 0 5-1 10 5 6 13"/>
    <path d="M19 31c-2 3-1 6 1 8M45 31c2 3 1 6-1 8"/>
    <circle cx="32" cy="28" r="9"/>
    <circle cx="28.5" cy="27" r="1.1" fill="currentColor" stroke="none"/>
    <circle cx="35.5" cy="27" r="1.1" fill="currentColor" stroke="none"/>
    <path d="M28 33c2.4-1.9 5.6-1.9 8 0"/>
    <path d="M32 37v25M32 62L22 88M32 62l10 26"/>
    <path d="M32 45l16-6 7-8M32 45l-13 8"/>
    <path d="M58 14l14 24H44L58 14z" stroke="var(--state-alert)" fill="var(--state-alert-bg)"/>
    <path d="M58 22v8M58 33.5h.01" stroke="var(--state-alert)" stroke-width="2.4"/>
  </svg>`
};

export const BOB_BAD_DEADLIFT_SVG = `<svg class="stickman-demo" viewBox="0 0 180 120" ${BASE_ATTR} aria-label="Postura incorrecta con espalda redondeada">
  <line x1="20" y1="106" x2="160" y2="106" stroke-opacity="0.2" stroke-dasharray="4 4"/>
  <!-- Barra -->
  <line x1="24" y1="88" x2="156" y2="88" stroke-width="3"/>
  <rect x="30" y="70" width="9" height="36" rx="2" fill="var(--bg-hover)"/>
  <rect x="141" y="70" width="9" height="36" rx="2" fill="var(--bg-hover)"/>
  <!-- Bob stickman espalda redondeada -->
  <path d="M72 62c10-22 28-24 40-10" stroke="var(--state-alert)" stroke-width="2.6"/>
  <path d="M72 62L62 104M72 62l14 24-4 18"/>
  <path d="M112 52L108 88M104 54L92 88"/>
  <circle cx="122" cy="40" r="8.5"/>
  <path d="M119 39h.01M125 39h.01M119 43.5c2-1.2 4-1.2 6 0"/>
  <path d="M114 33c1-4 7-6 11-3 3-1 6 3 4 7" stroke-width="1.6"/>
  <path d="M84 36l-4-8M92 31l-1-9M100 32l4-8" stroke="var(--state-alert)" stroke-width="1.5" stroke-opacity="0.75"/>
</svg>`;

function runnerStickmanSVG(kind) {
  if (kind === 'harry') {
    return `<svg class="tf-chase-svg tf-runner-harry" viewBox="0 0 64 76" ${BASE_ATTR}>
      <path d="M22 14h24"/><path d="M27 14l2-7.5c.4-1.4 2-2 3.3-1.4l1.7.7 1.7-.7c1.3-.6 2.9 0 3.3 1.4L41 14"/>
      <circle cx="34" cy="21" r="6.5"/>
      <polygon points="33,33 34,35 36.2,35.2 34.5,36.6 35,38.8 33,37.6 31,38.8 31.5,36.6 29.8,35.2 32,35" fill="var(--state-pr)" stroke="none"/>
      <path d="M32 27.5L26 48M30 34l14-4 5-6M30 34l-12 6 2 8"/>
      <path d="M26 48l16 7 4 13M26 48l-13 6-6 13"/>
    </svg>`;
  }
  if (kind === 'cooper') {
    return `<svg class="tf-chase-svg tf-runner-cooper" viewBox="0 0 64 76" ${BASE_ATTR}>
      <path d="M27 14c3-4 11-5 14-1"/>
      <circle cx="34" cy="20" r="6.5"/>
      <path d="M32 26.5L26 47M30 33l15-3 4-7M30 33l-12 7 3 8"/>
      <path d="M26 47l16 8 3 13M26 47l-13 7-5 13"/>
    </svg>`;
  }
  return `<svg class="tf-chase-svg tf-runner-bob" viewBox="0 0 70 76" ${BASE_ATTR}>
    <path d="M24 18c-5-2-6-6-2-8 2-4 9-5 12-1 4-2 8 1 6 6"/>
    <path d="M20 22l-6-1M19 25l-5 2"/>
    <circle cx="34" cy="19" r="6.8"/>
    <circle cx="36" cy="18" r="0.8" fill="currentColor" stroke="none"/>
    <path d="M33 22.5c1.5-1 3-1 4 0"/>
    <path d="M31 25.8L25 46M29 32l17-7 4-6M29 32l-13 4-3 7"/>
    <path d="M25 46l18 6 7 15M25 46l-13 8-4 14"/>
    <path d="M54 9l8 14H46L54 9z" stroke="var(--state-alert)" fill="var(--state-alert-bg)"/>
    <path d="M54 14v4.2M54 20.5h.01" stroke="var(--state-alert)" stroke-width="1.9"/>
  </svg>`;
}

export const MASCOT_META = {
  cooper: { name: 'Cooper', role: 'Técnica y biomecánica' },
  harry:  { name: 'Harry Truman', role: 'Medicina del ejercicio' },
  bob:    { name: 'Bob', role: 'Alerta de riesgo' }
};

const PATTERN_CUES = {
  push_h:    'Escápulas firmes contra el banco. Baja en 2 s y empuja sin bloquear codos.',
  push_v:    'Costillas abajo y glúteos activos. Antebrazos perpendiculares al suelo.',
  pull_v:    'Deprime hombros antes de flexionar codos; lleva el pecho hacia el agarre.',
  pull_h:    'Estira el dorsal sin redondear la espalda y tira con el codo cerca del costado.',
  push_iso:  'Ligera flexión fija en el codo; acerca los bíceps al centro con control.',
  pull_iso:  'Tira hacia la frente rotando los pulgares atrás; regresa despacio.',
  delts_iso: 'Eleva en plano escapular (~30° al frente) sin encoger trapecios.',
  biceps:    'Codos quietos al costado; evita balancear la cadera.',
  triceps:   'Codos fijos en el mismo ángulo; extiende sin mover el hombro.',
  squat:     'Rodillas siguiendo la punta de los pies, torso firme y talón apoyado.',
  hinge:     'Empuja la cadera atrás con espalda neutra y carga cerca de los muslos.',
  quad_iso:  'Pausa 1 s arriba y baja con control sin golpear placas.',
  ham_iso:   'Cadera pegada al asiento; controla la vuelta.',
  calves:    'Pausa breve abajo para eliminar el rebote.',
  core:      'Exhala llevando el ombligo suavemente hacia la columna.',
  cardio:    'Cadencia constante y respiración fluida.'
};

export function getCooperCue(ex, { isUnilateral = false, asymmetryPct = 0 } = {}) {
  const base = PATTERN_CUES[ex?.pat] || 'Controla la bajada (2 s), respira continuo y evita compensaciones.';
  if (asymmetryPct > 15) {
    return `Diferencia de ${asymmetryPct}% entre lados. Inicia cada serie con el lado más débil e iguala reps.`;
  }
  if (isUnilateral) return `${base} En unilateral mantén el tronco cuadrado sin rotar.`;
  return base;
}

export function getHarryNote(ex, profile = {}) {
  const pats = new Set(profile?.pathologies || []);
  if (pats.has('hta') || pats.has('cardiac')) {
    return 'Evita apnea (Valsalva): exhala al hacer esfuerzo y descansa ≥90 s.';
  }
  if (pats.has('diabetes')) {
    return 'Combinar fuerza en grandes grupos con trabajo aeróbico mejora la sensibilidad a la insulina.';
  }
  if (ex?.compound) {
    return `Ejercicio multiarticular: descansar ${ex.rest || 90}–120 s sostiene la calidad mecánica.`;
  }
  return 'Aislamiento para sumar volumen efectivo con baja fatiga. Deja 1–3 reps en reserva (RIR).';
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
      message: 'Anotaste dolor agudo o síntoma de alarma. Baja carga o detén la sesión y consulta a un profesional.'
    };
  }
  const avoid = Array.isArray(ex?.avoid) ? ex.avoid : [];
  const clash = avoid.find((a) => inj.has(a));
  if (clash) {
    const label = clash === 'lower_back' ? 'zona lumbar' : (clash === 'shoulder' ? 'hombro' : 'rodilla');
    return {
      level: 'warn',
      title: `Cuidado con ${label}`,
      message: `Alta exigencia para tu ${label}. Usa menos rango/carga o elige una alternativa.`
    };
  }
  if ((pats.has('hta') || pats.has('cardiac')) && ['Barbell_Deadlift', 'Barbell_Full_Squat', 'Handstand_Push-Ups'].includes(ex?.id)) {
    return {
      level: 'warn',
      title: 'Evita apnea y picos de presión',
      message: 'Prefiere cargas moderadas (10–15 reps) exhalando en cada esfuerzo.'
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
      title: `Subida brusca (+${pct}%)`,
      message: `Pasaste de ${prevW} a ${curW}. Sube en pasos de 2.5–5% para cuidar tendones.`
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
    <div class="tf-splash-stage" aria-hidden="true">
      <svg class="tf-peaks-bg" viewBox="0 0 360 196" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <path d="M0 130 L52 72 L96 108 L148 34 L208 106 L254 52 L316 112 L360 80" stroke-opacity="0.24" stroke-width="1.4"/>
        <path d="M126 65 L148 34 L172 64 L158 58 L148 64 L138 58 Z" stroke-opacity="0.28" stroke-width="1.1"/>
        <path d="M235 76 L254 52 L274 76 L262 71 L254 76 L246 71 Z" stroke-opacity="0.24" stroke-width="1.1"/>
        <g stroke-opacity="0.30" stroke-width="1.2">
          <path d="M24 130 L24 108 M16 124 L24 112 L32 124 M18 117 L24 106 L30 117"/>
          <path d="M44 130 L44 114 M38 126 L44 116 L50 126"/>
          <path d="M88 130 L88 110 M81 124 L88 113 L95 124 M83 118 L88 108 L93 118"/>
          <path d="M312 130 L312 108 M304 124 L312 112 L320 124 M306 117 L312 106 L318 117"/>
          <path d="M336 130 L336 114 M330 126 L336 116 L342 126"/>
        </g>
        <g transform="translate(116,74)">
          <line x1="14" y1="36" x2="14" y2="56" stroke-opacity="0.45" stroke-width="1.8"/>
          <line x1="114" y1="36" x2="114" y2="56" stroke-opacity="0.45" stroke-width="1.8"/>
          <rect x="0" y="0" width="128" height="38" rx="4" fill="var(--bg-grouped)" stroke="currentColor" stroke-opacity="0.48" stroke-width="1.2"/>
          <text x="64" y="10.5" text-anchor="middle" fill="currentColor" fill-opacity="0.72" stroke="none" font-size="6.4" font-family="var(--font-sans)" letter-spacing="0.9">WELCOME TO</text>
          <text x="64" y="22.5" text-anchor="middle" fill="currentColor" fill-opacity="0.92" stroke="none" font-size="9.5" font-weight="600" font-family="var(--font-display)" letter-spacing="1.4">TWIN PEAKS</text>
          <text x="64" y="32" text-anchor="middle" fill="currentColor" fill-opacity="0.62" stroke="none" font-size="5.6" font-family="var(--font-sans)" letter-spacing="0.6">POPULATION 51,201</text>
        </g>
      </svg>
      <div class="tf-splash-chase">
        ${runnerStickmanSVG('harry')}
        ${runnerStickmanSVG('cooper')}
        ${runnerStickmanSVG('bob')}
        <div class="tf-chase-track"></div>
      </div>
    </div>
  `;
}
