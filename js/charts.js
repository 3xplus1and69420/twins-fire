// Gráficos SVG editoriales — Obsidian + Razor Crimson + Bone Ivory (0 dependencias externas)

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

export function renderPlateSVG(shares) {
  const p = shares.protein || 0;
  const c = shares.carb || 0;
  const v = shares.veg || 0;
  const total = p + c + v;

  // Paleta seria Red Room / Pierce & Pierce: carmesí (proteína), hueso-platino (carbos), ámbar humo (vegetales/fibra)
  const slices = total <= 0
    ? [
        { frac: 1 / 3, color: 'rgba(46,94,166,0.38)' },
        { frac: 1 / 3, color: 'rgba(240,237,230,0.2)' },
        { frac: 1 / 3, color: 'rgba(207,138,69,0.26)' }
      ]
    : [
        { frac: p / total, color: '#2e5ea6' },
        { frac: c / total, color: '#d8d4ce' },
        { frac: v / total, color: '#b57b42' }
      ];

  let angle = 0;
  const paths = slices.map((s) => {
    if (s.frac <= 0.001) return '';
    const end = angle + s.frac * 360;
    const d = arcSlice(100, 100, 82, angle, end);
    angle = end;
    return `<path d="${d}" fill="${s.color}" fill-opacity="0.88" stroke="#080608" stroke-width="2.5"/>`;
  }).join('');

  return `
    <svg class="plate-svg" viewBox="0 0 200 200" aria-label="Plato dividido por la regla de los tercios">
      <circle cx="100" cy="100" r="92" fill="rgba(240,237,230,0.03)" stroke="rgba(240,237,230,0.22)" stroke-width="1.2"/>
      ${paths}
      <circle cx="100" cy="100" r="34" fill="#090709" stroke="rgba(240,237,230,0.16)" stroke-width="1"/>
      <text x="100" y="96" text-anchor="middle" fill="#f2f4f7" font-size="10" font-weight="700" letter-spacing="1.8">${total > 0 ? 'PLATO' : 'REGLA'}</text>
      <text x="100" y="111" text-anchor="middle" fill="#9ba3af" font-size="8.5" font-family="ui-monospace,Consolas,monospace">${total > 0 ? 'ACTIVO' : '1/3·1/3·1/3'}</text>
    </svg>
  `;
}

export function renderDynamicPlateSVG(items) {
  const palette = ['#2e5ea6', '#d8d4ce', '#cfa06e', '#7ec4a2', '#b85a6f', '#8d8580'];
  const totalPct = (items || []).reduce((a, x) => a + (Number(x.pct) || 0), 0);
  const clamped = Math.min(100, totalPct);

  let angle = 0;
  const paths = (items || []).map((it, i) => {
    const pct = Math.max(0, Number(it.pct) || 0);
    if (pct <= 0.1) return '';
    const end = angle + (pct / 100) * 360;
    const d = arcSlice(100, 100, 86, angle, end);
    angle = end;
    const col = it.color || palette[i % palette.length];
    return `<path d="${d}" fill="${col}" fill-opacity="0.9" stroke="#0b0d10" stroke-width="2.4"><title>${it.name}: ${pct}%</title></path>`;
  }).join('');

  const remain = Math.max(0, 100 - clamped);
  const remPath = remain > 0.2
    ? `<path d="${arcSlice(100, 100, 86, angle, 360)}" fill="rgba(241,236,233,0.05)" stroke="rgba(241,236,233,0.14)" stroke-width="1" stroke-dasharray="4 4"/>`
    : '';

  return `
    <svg class="plate-svg" viewBox="0 0 200 200" aria-label="Plato interactivo">
      <circle cx="100" cy="100" r="95" fill="rgba(241,236,233,0.03)" stroke="rgba(241,236,233,0.2)" stroke-width="1.2"/>
      ${paths}${remPath}
      <circle cx="100" cy="100" r="36" fill="#0b0d10" stroke="rgba(241,236,233,0.16)" stroke-width="1"/>
      <text x="100" y="96" text-anchor="middle" fill="#f2f4f7" font-size="14" font-weight="700">${Math.round(clamped)}%</text>
      <text x="100" y="112" text-anchor="middle" fill="#9ba3af" font-size="8.5" font-family="ui-monospace,Consolas,monospace">${remain > 0 ? `LIBRE ${Math.round(remain)}%` : 'COMPLETO'}</text>
    </svg>
  `;
}

export function renderLineChartSVG(points, unitLabel = '', height = 148) {
  if (!points || points.length === 0) {
    return `<div class="empty small">Sin registros todavía. Completa una sesión para trazar la curva.</div>`;
  }
  const w = 440;
  const h = height;
  const padX = 30;
  const padY = 20;
  const vals = points.map((p) => p.value);
  const maxV = Math.max(...vals, 1);
  const minV = Math.min(...vals, 0);
  const span = Math.max(maxV - minV, 1);

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * (w - padX * 2);
    const y = h - padY - ((p.value - minV) / span) * (h - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...p };
  });

  const line = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const area = `${coords[0].x},${h - padY} ${line} ${coords[coords.length - 1].x},${h - padY}`;
  const gridY = [0.25, 0.5, 0.75].map((f) => {
    const y = Math.round((h - padY - f * (h - padY * 2)) * 10) / 10;
    return `<line x1="${padX}" y1="${y}" x2="${w - padX}" y2="${y}" stroke="rgba(240,237,230,0.06)" stroke-width="1"/>`;
  }).join('');

  const dots = coords.map((c, idx) =>
    `<circle class="chart-dot" cx="${c.x}" cy="${c.y}" r="4" tabindex="0" fill="var(--bg-grouped)" stroke="var(--accent-primary)" stroke-width="2.2" data-sc-lbl="${c.label}" data-sc-val="${c.value} ${unitLabel}" aria-label="${c.label}: ${c.value} ${unitLabel}"><title>${c.label}: ${c.value} ${unitLabel}</title></circle>`
  ).join('');

  const gradId = 'syc-carea-' + Math.floor(Math.random() * 10000);
  return `
    <div class="chart-wrap">
      <div class="chart-scrubber" data-scrubber-out>Toca o pasa sobre un punto · Último: ${points[points.length - 1].label} → ${points[points.length - 1].value} ${unitLabel}</div>
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px;display:block" role="img" aria-label="Curva de progreso">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-primary)" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="var(--accent-primary)" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridY}
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="var(--border-hairline)" stroke-width="1"/>
        <polygon points="${area}" fill="url(#${gradId})"/>
        <polyline points="${line}" fill="none" stroke="var(--accent-primary)" stroke-width="2.2" stroke-linejoin="round"/>
        ${dots}
        <text x="${padX}" y="12" fill="var(--text-secondary)" font-size="9.5" font-family="ui-monospace,Consolas,monospace">MAX ${maxV} ${unitLabel}</text>
        <text x="${w - padX}" y="12" text-anchor="end" fill="var(--text-dim)" font-size="9.5" font-family="ui-monospace,Consolas,monospace">MIN ${minV}</text>
        <text x="${padX}" y="${h - 4}" fill="var(--text-dim)" font-size="9" font-family="ui-monospace,Consolas,monospace">${points[0].label}</text>
        <text x="${w - padX}" y="${h - 4}" text-anchor="end" fill="var(--text-secondary)" font-size="9" font-family="ui-monospace,Consolas,monospace">${points[points.length - 1].label}</text>
      </svg>
    </div>
  `;
}
