// Gráficos SVG interactivos v3 — iOS + Notion, Light/Dark automático, tabular-nums, 0 dependencias externas

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcSlice(cx, cy, r, startAngle, endAngle) {
  const delta = endAngle - startAngle;
  if (delta >= 359.9) {
    return `M ${cx - r},${cy} a ${r},${r} 0 1,0 ${r * 2},0 a ${r},${r} 0 1,0 -${r * 2},0 Z`;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const large = delta <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y} Z`;
}

function niceTicks(minRaw, maxRaw, count = 4) {
  if (!Number.isFinite(minRaw) || !Number.isFinite(maxRaw)) return [0, 1];
  if (minRaw === maxRaw) {
    const pad = Math.max(1, Math.round(Math.abs(maxRaw) * 0.2));
    minRaw = Math.max(0, minRaw - pad);
    maxRaw = maxRaw + pad;
  }
  const range = maxRaw - minRaw;
  const rough = range / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  const step = norm <= 1.5 ? 1 * mag : norm <= 3 ? 2 * mag : norm <= 7 ? 5 * mag : 10 * mag;
  const start = Math.floor(minRaw / step) * step;
  const end = Math.ceil(maxRaw / step) * step;
  const out = [];
  for (let v = start; v <= end + step * 0.01; v += step) {
    out.push(Math.round(v * 100) / 100);
  }
  return out;
}

export function renderPlateSVG(shares) {
  const p = shares.protein || 0;
  const c = shares.carb || 0;
  const v = shares.veg || 0;
  const total = p + c + v;

  const slices = total <= 0
    ? [
        { frac: 1 / 3, color: 'var(--state-rest)' },
        { frac: 1 / 3, color: 'var(--border-strong)' },
        { frac: 1 / 3, color: 'var(--state-pr)' }
      ]
    : [
        { frac: p / total, color: 'var(--accent-primary)' },
        { frac: c / total, color: 'var(--state-warn)' },
        { frac: v / total, color: 'var(--state-pr)' }
      ];

  let angle = 0;
  const paths = slices.map((s) => {
    if (s.frac <= 0.001) return '';
    const end = angle + s.frac * 360;
    const d = arcSlice(100, 100, 82, angle, end);
    angle = end;
    return `<path d="${d}" fill="${s.color}" fill-opacity="${total <= 0 ? '0.32' : '0.88'}" stroke="var(--bg-card)" stroke-width="2.5"/>`;
  }).join('');

  return `
    <svg class="plate-svg" viewBox="0 0 200 200" aria-label="Plato dividido por proporciones">
      <circle cx="100" cy="100" r="92" fill="var(--bg-grouped)" stroke="var(--border-strong)" stroke-width="1.2"/>
      ${paths}
      <circle cx="100" cy="100" r="34" fill="var(--bg-card)" stroke="var(--border-hairline)" stroke-width="1"/>
      <text x="100" y="96" text-anchor="middle" fill="var(--text-primary)" font-size="10" font-weight="600" letter-spacing="1.4" font-family="var(--font-sans)">${total > 0 ? 'PLATO' : '⅓ · ⅓ · ⅓'}</text>
      <text x="100" y="111" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-sans)">${total > 0 ? 'ACTIVO' : 'VACÍO'}</text>
    </svg>
  `;
}

function arcStroke(cx, cy, r, startAngle, endAngle) {
  const delta = Math.max(0, Math.min(359.9, endAngle - startAngle));
  if (delta <= 0.1) return '';
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, startAngle + delta);
  const large = delta > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

// Plato proporcional de 3 tercios reales (Proteína, Carbohidratos, Vegetales) respecto a metas de la comida.
// Si !progress.ready, muestra 3 arcos neutros vacíos (cero porcentajes inventados).
export function renderThreeThirdsPlateSVG(progress) {
  const ready = Boolean(progress?.ready);
  const pct = ready ? (progress.pct || { protein: 0, carb: 0, veg: 0 }) : { protein: 0, carb: 0, veg: 0 };
  const cx = 100; const cy = 100; const r = 74;
  const span = 108; // 3 arcos de 108° + 3 separaciones de 12° = 360°
  const thirds = [
    { key: 'protein', label: 'Proteína', start: -54, color: 'var(--accent-primary)', val: Math.max(0, Math.min(100, Number(pct.protein) || 0)) },
    { key: 'carb',    label: 'Carbos',   start: 66,  color: 'var(--state-warn)',     val: Math.max(0, Math.min(100, Number(pct.carb) || 0)) },
    { key: 'veg',     label: 'Vegetales', start: 186, color: 'var(--state-pr)',      val: Math.max(0, Math.min(100, Number(pct.veg) || 0)) }
  ];

  const tracks = thirds.map((t) => {
    const bgD = arcStroke(cx, cy, r, t.start, t.start + span);
    const fgSpan = (t.val / 100) * span;
    const fgD = fgSpan > 0.6 ? arcStroke(cx, cy, r, t.start, t.start + fgSpan) : '';
    return `
      <path d="${bgD}" fill="none" stroke="var(--bg-hover)" stroke-width="18" stroke-linecap="round"/>
      <path d="${bgD}" fill="none" stroke="var(--border-strong)" stroke-width="1" stroke-opacity="0.45" stroke-linecap="round"/>
      ${fgD ? `<path d="${fgD}" fill="none" stroke="${t.color}" stroke-width="18" stroke-linecap="round"><title>${t.label}: ${t.val}%</title></path>` : ''}
    `;
  }).join('');

  const avg = Math.round((pct.protein + pct.carb + pct.veg) / 3);
  const centerTop = ready ? `${avg}%` : '⅓ · ⅓ · ⅓';
  const centerSub = ready ? 'DEL PLATO' : 'SIN META';

  return `
    <svg class="plate-svg" viewBox="0 0 200 200" aria-label="${ready ? `Plato al ${avg}% de la meta` : 'Completa tu perfil para calcular metas'}">
      <circle cx="100" cy="100" r="93" fill="var(--bg-grouped)" stroke="var(--border-hairline)" stroke-width="1"/>
      ${tracks}
      <circle cx="100" cy="100" r="52" fill="var(--bg-card)" stroke="var(--border-hairline)" stroke-width="1"/>
      <text x="100" y="96" text-anchor="middle" fill="var(--text-primary)" font-size="${ready ? '22' : '11'}" font-weight="600" font-family="var(--font-sans)" style="font-variant-numeric:tabular-nums">${centerTop}</text>
      <text x="100" y="113" text-anchor="middle" fill="var(--text-secondary)" font-size="9" letter-spacing="0.9" font-family="var(--font-sans)">${centerSub}</text>
    </svg>
  `;
}

export function renderDynamicPlateSVG(items) {
  const totalPct = (items || []).reduce((a, x) => a + (Number(x.pct) || 0), 0);
  const clamped = Math.min(100, totalPct);

  let angle = 0;
  const paths = (items || []).map((it) => {
    const pct = Math.max(0, Number(it.pct) || 0);
    if (pct <= 0.1) return '';
    const end = angle + (pct / 100) * 360;
    const d = arcSlice(100, 100, 86, angle, end);
    angle = end;
    return `<path d="${d}" fill="${it.color}" fill-opacity="0.9" stroke="var(--bg-card)" stroke-width="2.4"><title>${it.name}: ${pct}%</title></path>`;
  }).join('');

  const remain = Math.max(0, 100 - clamped);
  const remPath = remain > 0.2
    ? `<path d="${arcSlice(100, 100, 86, angle, 360)}" fill="var(--bg-hover)" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 4"/>`
    : '';

  return `
    <svg class="plate-svg" viewBox="0 0 200 200" aria-label="Plato interactivo">
      <circle cx="100" cy="100" r="95" fill="var(--bg-grouped)" stroke="var(--border-strong)" stroke-width="1.2"/>
      ${paths}${remPath}
      <circle cx="100" cy="100" r="36" fill="var(--bg-card)" stroke="var(--border-hairline)" stroke-width="1"/>
      <text x="100" y="96" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-weight="600" font-family="var(--font-sans)" style="font-variant-numeric:tabular-nums">${Math.round(clamped)}%</text>
      <text x="100" y="112" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font-sans)">${remain > 0 ? `LIBRE ${Math.round(remain)}%` : 'COMPLETO'}</text>
    </svg>
  `;
}

// Gráfica interactiva principal: soporta 'line' | 'bar', ticks limpios, estado 0/1/N puntos y scrubber con PR/delta
export function renderLineChartSVG(points, unitLabel = '', height = 210, opts = {}) {
  const mode = opts.mode === 'bar' ? 'bar' : 'line';
  if (!points || points.length === 0) {
    return `<div class="chart-empty"><div class="small muted">Sin datos en este rango todavía.</div></div>`;
  }

  // Estado 1 solo punto: barra de línea base + marca destacada (nunca un punto `o` perdido en el vacío)
  if (points.length === 1) {
    const pt = points[0];
    return `
      <div class="chart-single">
        <div class="chart-single-head">
          <div>
            <div class="small muted">Primera marca registrada · ${pt.label}</div>
            <div class="chart-single-val tabular">${pt.value} <span>${unitLabel}</span></div>
          </div>
          <span class="badge pine">Base</span>
        </div>
        <div class="chart-single-bar"><i style="width:60%"></i></div>
        <div class="small muted">Registra 1 sesión más para trazar la curva de evolución.</div>
      </div>
    `;
  }

  const w = 520;
  const h = height;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const vals = points.map((p) => Number(p.value) || 0);
  const peak = Math.max(...vals);
  const minRaw = mode === 'bar' ? 0 : Math.min(...vals);
  const ticks = niceTicks(minRaw, peak, 4);
  const minV = ticks[0];
  const maxV = ticks[ticks.length - 1];
  const span = Math.max(maxV - minV, 1);

  const yOf = (v) => padT + plotH - ((v - minV) / span) * plotH;
  const coords = points.map((p, i) => {
    const x = mode === 'bar'
      ? padL + ((i + 0.5) / points.length) * plotW
      : padL + (i / (points.length - 1)) * plotW;
    const prev = i > 0 ? vals[i - 1] : null;
    const delta = prev !== null ? Math.round((vals[i] - prev) * 10) / 10 : null;
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(yOf(vals[i]) * 10) / 10,
      value: vals[i],
      label: p.label,
      delta,
      isPR: vals[i] === peak && peak > 0 && i === vals.indexOf(peak)
    };
  });

  const gridLines = ticks.map((tv) => {
    const y = Math.round(yOf(tv) * 10) / 10;
    return `
      <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--border-hairline)" stroke-width="1"/>
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-icon)" font-size="10.5" font-family="var(--font-sans)" style="font-variant-numeric:tabular-nums">${tv}</text>
    `;
  }).join('');

  // Etiquetas X sin solaparse (máximo 5)
  const stepX = Math.max(1, Math.ceil(points.length / 5));
  const xLabels = coords.map((c, i) => {
    if (i !== 0 && i !== coords.length - 1 && i % stepX !== 0) return '';
    const anchor = i === 0 ? 'start' : (i === coords.length - 1 ? 'end' : 'middle');
    return `<text x="${c.x}" y="${h - 8}" text-anchor="${anchor}" fill="var(--text-icon)" font-size="10.5" font-family="var(--font-sans)">${c.label}</text>`;
  }).join('');

  const barW = Math.max(8, Math.min(34, (plotW / points.length) * 0.62));
  const gradId = 'tf-area-' + Math.floor(Math.random() * 1e6);

  const seriesMarkup = mode === 'bar'
    ? coords.map((c) => `
        <rect class="chart-bar-item" x="${(c.x - barW / 2).toFixed(1)}" y="${c.y}" width="${barW.toFixed(1)}" height="${Math.max(2, padT + plotH - c.y).toFixed(1)}" rx="4" fill="${c.isPR ? 'var(--accent-primary)' : 'var(--border-strong)'}" tabindex="0"
          data-sc-lbl="${c.label}" data-sc-val="${c.value} ${unitLabel}" data-sc-delta="${c.delta === null ? '' : (c.delta >= 0 ? '+' + c.delta : c.delta) + ' ' + unitLabel}" data-sc-pr="${c.isPR ? '1' : '0'}"/>
      `).join('')
    : `
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-primary)" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="var(--accent-primary)" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <polygon points="${coords[0].x},${padT + plotH} ${coords.map((c) => `${c.x},${c.y}`).join(' ')} ${coords[coords.length - 1].x},${padT + plotH}" fill="url(#${gradId})"/>
        <polyline points="${coords.map((c) => `${c.x},${c.y}`).join(' ')}" fill="none" stroke="var(--accent-primary)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${coords.map((c) => `
          <circle class="chart-dot" cx="${c.x}" cy="${c.y}" r="${c.isPR ? 5 : 4}" tabindex="0" fill="${c.isPR ? 'var(--accent-primary)' : 'var(--bg-card)'}" stroke="var(--accent-primary)" stroke-width="2"
            data-sc-lbl="${c.label}" data-sc-val="${c.value} ${unitLabel}" data-sc-delta="${c.delta === null ? '' : (c.delta >= 0 ? '+' + c.delta : c.delta) + ' ' + unitLabel}" data-sc-pr="${c.isPR ? '1' : '0'}"
            aria-label="${c.label}: ${c.value} ${unitLabel}"><title>${c.label}: ${c.value} ${unitLabel}</title></circle>
        `).join('')}
      `;

  const last = coords[coords.length - 1];
  const lastDelta = last.delta === null ? '' : ` · ${last.delta >= 0 ? '+' : ''}${last.delta} ${unitLabel}`;

  return `
    <div class="chart-wrap">
      <div class="chart-scrubber tabular" data-scrubber-out>
        <span><strong>${last.value} ${unitLabel}</strong> · ${last.label}${lastDelta}</span>
        ${last.isPR ? '<span class="badge pine">PR</span>' : ''}
      </div>
      <svg class="tf-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Gráfica de progreso">
        ${gridLines}
        <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="var(--border-strong)" stroke-width="1"/>
        ${seriesMarkup}
        ${xLabels}
      </svg>
    </div>
  `;
}
