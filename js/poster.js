// Exportador de póster semanal editorial (1080×1350 PNG) — estilo Black Lodge / Heat 2006 / brutalista.

export function downloadWeeklyPoster({ profile, workouts, streak, unit = 'kg' }) {
  const now = new Date();
  const since = new Date(now);
  since.setDate(now.getDate() - 6);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sinceStr = iso(since);

  const weekW = (workouts || []).filter((w) => w.date >= sinceStr);
  const sessions = weekW.length;
  const totalVol = Math.round(weekW.reduce((a, w) => a + (w.totalVolume || 0), 0));
  const totalMin = Math.round(weekW.reduce((a, w) => a + (w.durationMin || 0), 0));
  const totalSets = weekW.reduce((a, w) => a + (w.setsCompleted || 0), 0);

  // Top exercise by volume
  const exMap = {};
  for (const w of weekW) {
    for (const ex of w.exercises || []) {
      if (ex.cardio) continue;
      const done = (ex.sets || []).filter((s) => s.done);
      const v = done.reduce((a, s) => a + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
      if (!exMap[ex.n]) exMap[ex.n] = { vol: 0, sets: 0 };
      exMap[ex.n].vol += v;
      exMap[ex.n].sets += done.length;
    }
  }
  const topList = Object.entries(exMap).sort((a, b) => b[1].sets - a[1].sets || b[1].vol - a[1].vol).slice(0, 5);
  const topName = topList[0]?.[0] || '—';

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Obsidian nocturnal canvas
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f1217');
  bg.addColorStop(0.55, '#0b0d10');
  bg.addColorStop(1, '#0b0d10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Vino tinto lateral glass glow
  const glow = ctx.createRadialGradient(W * 0.08, H * 0.42, 40, W * 0.08, H * 0.42, 620);
  glow.addColorStop(0, 'rgba(46, 94, 166, 0.24)');
  glow.addColorStop(1, 'rgba(10, 6, 8, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const glowR = ctx.createRadialGradient(W * 0.96, H * 0.48, 40, W * 0.96, H * 0.48, 560);
  glowR.addColorStop(0, 'rgba(46, 94, 166, 0.2)');
  glowR.addColorStop(1, 'rgba(10, 6, 8, 0)');
  ctx.fillStyle = glowR;
  ctx.fillRect(0, 0, W, H);

  // Outer frame hairline
  ctx.strokeStyle = 'rgba(240, 237, 230, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  // Razor crimson vertical bar (editorial signature)
  ctx.fillStyle = '#2e5ea6';
  ctx.fillRect(48, 48, 16, 220);

  // Eyebrow
  ctx.fillStyle = '#2e5ea6';
  ctx.font = '700 28px "Bahnschrift", "Segoe UI", sans-serif';
  ctx.fillText('TWINS FIRE  ·  INFORME SEMANAL', 96, 118);

  ctx.fillStyle = '#9ba3af';
  ctx.font = '500 26px Consolas, "Courier New", monospace';
  ctx.fillText(`${sinceStr}  —  ${iso(now)}`, 96, 162);

  // Huge hero numeral
  ctx.fillStyle = '#f2f4f7';
  ctx.font = '800 218px "Bahnschrift Condensed", "Bahnschrift", "Arial Narrow", sans-serif';
  const volFormatted = totalVol.toLocaleString('es-VE');
  ctx.fillText(volFormatted, 84, 405);

  ctx.fillStyle = '#2e5ea6';
  ctx.font = '700 34px "Bahnschrift", "Segoe UI", sans-serif';
  ctx.fillText(`${unit.toUpperCase()} MOVIDOS  ·  ${sessions} SESIONES  ·  ${totalSets} SERIES`, 92, 462);

  // Hairline rule
  const drawRule = (y) => {
    ctx.strokeStyle = 'rgba(240, 237, 230, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(92, y); ctx.lineTo(W - 92, y); ctx.stroke();
  };

  drawRule(510);

  // Top exercise block
  ctx.fillStyle = '#9ba3af';
  ctx.font = '600 22px Consolas, monospace';
  ctx.fillText('EJERCICIO DOMINANTE', 92, 560);
  ctx.fillStyle = '#f2f4f7';
  ctx.font = '700 54px "Bahnschrift", "Segoe UI", sans-serif';
  ctx.fillText(topName.slice(0, 30), 92, 622);

  drawRule(665);

  // 2-col stats
  const statPairs = [
    ['TIEMPO TOTAL', `${totalMin} MIN`],
    ['RACHA ACTIVA', `${streak} SES.`]
  ];
  statPairs.forEach(([k, v], i) => {
    const x = i === 0 ? 92 : 560;
    ctx.fillStyle = '#9ba3af';
    ctx.font = '600 22px Consolas, monospace';
    ctx.fillText(k, x, 718);
    ctx.fillStyle = '#f2f4f7';
    ctx.font = '700 66px "Bahnschrift", "Segoe UI", sans-serif';
    ctx.fillText(v, x, 786);
  });

  drawRule(828);

  // Breakdown bars
  ctx.fillStyle = '#9ba3af';
  ctx.font = '600 22px Consolas, monospace';
  ctx.fillText('DISTRIBUCIÓN POR EJERCICIO (SERIES)', 92, 882);

  const maxSets = Math.max(...topList.map((x) => x[1].sets), 1);
  topList.forEach(([name, info], idx) => {
    const y = 940 + idx * 54;
    ctx.fillStyle = '#f2f4f7';
    ctx.font = '500 26px "Segoe UI", sans-serif';
    ctx.fillText(name.slice(0, 26), 92, y);
    const barX = 480;
    const barW = 420;
    ctx.fillStyle = 'rgba(240, 237, 230, 0.08)';
    ctx.fillRect(barX, y - 20, barW, 18);
    ctx.fillStyle = idx === 0 ? '#2e5ea6' : '#d8d4ce';
    ctx.fillRect(barX, y - 20, Math.max(12, (info.sets / maxSets) * barW), 18);
    ctx.fillStyle = '#9ba3af';
    ctx.font = '600 24px Consolas, monospace';
    ctx.fillText(String(info.sets), barX + barW + 22, y);
  });

  // Footer: Agent name + Twin Peaks crimson chevron mark
  drawRule(1218);
  ctx.fillStyle = '#9ba3af';
  ctx.font = '600 24px Consolas, monospace';
  ctx.fillText(`${(profile?.name || 'COOPER').toUpperCase()}  //  NO EXCUSES`, 92, 1268);

  // Mini chevron
  ctx.strokeStyle = '#2e5ea6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W - 220, 1260);
  ctx.lineTo(W - 196, 1246);
  ctx.lineTo(W - 172, 1266);
  ctx.lineTo(W - 148, 1246);
  ctx.lineTo(W - 124, 1266);
  ctx.lineTo(W - 100, 1254);
  ctx.stroke();

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `twins-fire-semanal-${iso(now)}.png`;
  a.click();
}
