// Vista Estadísticas & Anatomía v3 — Protagonista en PC, limpia y escaneable en Móvil
// Incluye: IMC/TMB/TDEE reales con ⓘ (o "Completa tu perfil"), mapa anatómico Light/Dark,
// gráfica interactiva (Línea/Barras, filtros rango/métrica, estado 0/1/N), volumen semanal e historial expandible.
import { computeMuscleRecovery, renderBodyMapSVG } from '../body-map.js';
import { renderLineChartSVG } from '../charts.js';
import { renderFatiguePanel } from '../views-v2.js';
import { computeClinicalTargets, getEpleyProvenance } from '../clinical-calc.js';
import { calcEpley1RM } from '../routine-engine.js';
import { renderInfoButton } from '../ui/source-popover.js';
import { icon } from '../ui/icons.js';

function getWeeklyVolumePoints(workouts, weeks = 8) {
  const buckets = [];
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const mondayOffset = (now.getDay() + 6) % 7;
  const thisMonday = new Date(now);
  thisMonday.setDate(now.getDate() - mondayOffset);

  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisMonday);
    start.setDate(thisMonday.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const lbl = `${String(start.getDate()).padStart(2, '0')}/${String(start.getMonth() + 1).padStart(2, '0')}`;
    const startIso = start.toISOString().slice(0, 10);
    const endIso = end.toISOString().slice(0, 10);
    const vol = (workouts || []).reduce((acc, w) => {
      if (w.date >= startIso && w.date <= endIso) return acc + (Number(w.totalVolume) || 0);
      return acc;
    }, 0);
    buckets.push({ label: lbl, value: Math.round(vol) });
  }
  return buckets.some((b) => b.value > 0) ? buckets : [];
}

function buildExerciseIndex(workouts) {
  const map = new Map();
  for (const w of workouts || []) {
    for (const ex of w.exercises || []) {
      if (ex.cardio) continue;
      const done = (ex.sets || []).filter((s) => s.done);
      if (!done.length) continue;
      const entry = map.get(ex.id) || { id: ex.id, n: ex.n || ex.id, sessions: [] };
      const maxW = Math.max(...done.map((s) => Number(s.weight) || 0));
      const bestSet = done.reduce((b, s) => (calcEpley1RM(s.weight, s.reps) > calcEpley1RM(b.weight, b.reps) ? s : b), done[0]);
      const bestRM = Math.round(calcEpley1RM(bestSet.weight, bestSet.reps) * 10) / 10;
      const sesVol = Math.round(done.reduce((a, s) => a + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0));
      entry.sessions.push({ date: w.date, maxW, bestRM, bestW: bestSet.weight, bestR: bestSet.reps, sesVol, sets: done.length });
      map.set(ex.id, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.sessions.length - a.sessions.length);
}

export function renderAnalyticsView(ctx) {
  const { mainEl, state, esc, saveState, setView, toast } = ctx;
  const unit = state.profile.unit || 'kg';
  const recovery = computeMuscleRecovery(state.workouts, state.muscleFatigue);
  const clinical = computeClinicalTargets(state.profile);
  const selectedMuscle = ctx.getSelectedMuscle();
  const metric = ctx.getAnalyticsMetric();
  const chartMode = ctx.getAnalyticsMode();
  const rangeKey = ctx.getAnalyticsRange();
  const histVis = ctx.getHistoryVisible();
  const expandedId = ctx.getExpandedWorkoutId();

  const exList = buildExerciseIndex(state.workouts);
  let activeEx = exList.find((x) => x.id === ctx.getSelectedAnalyticsEx()) || exList[0] || null;
  if (activeEx && activeEx.id !== ctx.getSelectedAnalyticsEx()) ctx.setSelectedAnalyticsEx(activeEx.id);

  const cutDate = rangeKey === '4w'
    ? ctx.isoDaysAgo(27)
    : rangeKey === '3m'
      ? ctx.isoDaysAgo(89)
      : '0000-01-01';

  const metricMeta = {
    rm:   { label: '1RM est.', unit },
    maxW: { label: 'Peso máx', unit },
    vol:  { label: 'Volumen',  unit }
  };

  const rawPoints = activeEx
    ? activeEx.sessions
        .filter((s) => s.date >= cutDate)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((s) => ({
          label: s.date.slice(5),
          value: metric === 'rm' ? s.bestRM : (metric === 'maxW' ? s.maxW : s.sesVol)
        }))
    : [];

  const peakSession = activeEx?.sessions?.length
    ? activeEx.sessions.reduce((b, s) => (s.bestRM > b.bestRM ? s : b), activeEx.sessions[0])
    : null;

  const weeklyPoints = getWeeklyVolumePoints(state.workouts, 8);
  const weightPoints = (state.weightLog || [])
    .filter((w) => Number(w.kg) > 20)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-16)
    .map((w) => ({ label: w.date.slice(5), value: Number(w.kg) }));

  const cur30 = ctx.computePeriodStats(ctx.isoDaysAgo(29), ctx.todayISO());

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Estadísticas</h1>
      </div>
      <div class="row" style="gap:6px">
        <span class="badge">${cur30.sessions} ses. / 30 d</span>
      </div>
    </div>

    <!-- KPIs clínicos reales (nunca inventados) -->
    <div class="grid-3" style="margin-bottom:16px">
      ${clinical.ready ? `
        <div class="card card-tight">
          <div class="row-between">
            <span class="kpi-label" style="margin:0">IMC · OMS</span>
            ${renderInfoButton(clinical.provenance.bmi, 'Ver fórmula de IMC (OMS)')}
          </div>
          <div class="kpi-val tabular">${clinical.bmi}<span class="kpi-unit">${esc(clinical.bmiLabel)}</span></div>
        </div>
        <div class="card card-tight">
          <div class="row-between">
            <span class="kpi-label" style="margin:0">Gasto diario (TDEE)</span>
            ${renderInfoButton(clinical.provenance.tdee, 'Ver fórmula Mifflin-St Jeor y PAL')}
          </div>
          <div class="kpi-val tabular">${clinical.tdee}<span class="kpi-unit">kcal</span></div>
        </div>
        <div class="card card-tight">
          <div class="row-between">
            <span class="kpi-label" style="margin:0">Proteína objetivo</span>
            ${renderInfoButton(clinical.provenance.protein, 'Ver rango g/kg y fuentes')}
          </div>
          <div class="kpi-val tabular">${clinical.proteinMinG}–${clinical.proteinMaxG}<span class="kpi-unit">g/día</span></div>
        </div>
      ` : `
        <div class="card card-tight row-between" style="grid-column:1 / -1;gap:12px;flex-wrap:wrap">
          <div class="row" style="gap:10px;align-items:center">
            ${icon('info', 18)}
            <div>
              <strong style="font-size:14px">Completa tu perfil para calcular</strong>
              <div class="small muted">Falta: ${esc(clinical.missing.join(', '))}. No mostramos metas estimadas sin tus datos reales.</div>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="anGoProfileBtn">Ir a Ajustes</button>
        </div>
      `}
    </div>

    <!-- Gráfica interactiva principal -->
    <section class="card stack" style="margin-bottom:16px">
      <div class="row-between" style="gap:10px;flex-wrap:wrap">
        <div class="row" style="gap:8px;align-items:center">
          <strong style="font-size:15px">Progreso</strong>
          ${peakSession ? renderInfoButton(getEpleyProvenance(peakSession.bestW, peakSession.bestR, unit), 'Ver fórmula de 1RM (Epley)') : ''}
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap">
          <div class="seg-inline" role="tablist" aria-label="Rango temporal">
            ${[['4w', '4 sem'], ['3m', '3 m'], ['all', 'Todo']].map(([k, l]) => `<button type="button" class="chip ${rangeKey === k ? 'active' : ''}" data-an-range="${k}">${l}</button>`).join('')}
          </div>
          <div class="seg-inline" role="tablist" aria-label="Tipo de gráfica">
            <button type="button" class="chip ${chartMode === 'line' ? 'active' : ''}" data-an-mode="line" aria-label="Línea">${icon('chart', 14)}</button>
            <button type="button" class="chip ${chartMode === 'bar' ? 'active' : ''}" data-an-mode="bar" aria-label="Barras">${icon('bars', 14)}</button>
          </div>
        </div>
      </div>

      ${activeEx ? `
        <div class="row-between" style="gap:10px;flex-wrap:wrap">
          <select id="anExSelect" style="max-width:280px">
            ${exList.map((x) => `<option value="${esc(x.id)}" ${x.id === activeEx.id ? 'selected' : ''}>${esc(x.n)} (${x.sessions.length})</option>`).join('')}
          </select>
          <div class="row" style="gap:6px">
            ${Object.entries(metricMeta).map(([k, m]) => `<button type="button" class="chip ${metric === k ? 'active' : ''}" data-an-metric="${k}">${m.label}</button>`).join('')}
          </div>
        </div>
        ${renderLineChartSVG(rawPoints, metricMeta[metric].unit, 210, { mode: chartMode })}
        <div class="grid-4" style="gap:8px">
          <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px 10px">
            <span class="kpi-label" style="margin:0">Sesiones</span><strong class="tabular">${activeEx.sessions.length}</strong>
          </div>
          <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px 10px">
            <span class="kpi-label" style="margin:0">Series</span><strong class="tabular">${activeEx.sessions.reduce((a, s) => a + s.sets, 0)}</strong>
          </div>
          <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px 10px">
            <span class="kpi-label" style="margin:0">Máx</span><strong class="tabular">${Math.max(...activeEx.sessions.map((s) => s.maxW))} ${unit}</strong>
          </div>
          <div class="list-item" style="flex-direction:column;align-items:flex-start;padding:8px 10px">
            <span class="kpi-label" style="margin:0">1RM est.</span><strong class="tabular">${peakSession ? `${peakSession.bestRM} ${unit}` : '—'}</strong>
          </div>
        </div>
      ` : `<div class="chart-empty"><div class="small muted">Aún no hay ejercicios completados.</div></div>`}
    </section>

    <!-- Volumen semanal + Peso/IMC -->
    <div class="grid-2" style="margin-bottom:16px">
      <section class="card stack">
        <div class="card-title" style="margin-bottom:0"><span>Volumen semanal</span><span class="small dim">8 sem</span></div>
        ${renderLineChartSVG(weeklyPoints, unit, 165, { mode: 'bar' })}
      </section>
      <section class="card stack">
        <div class="row-between">
          <strong style="font-size:15px">Peso corporal</strong>
          ${clinical.ready ? renderInfoButton(clinical.provenance.bmi, 'Ver IMC OMS') : ''}
        </div>
        ${weightPoints.length
          ? renderLineChartSVG(weightPoints, 'kg', 165, { mode: 'line' })
          : `<div class="chart-empty"><div class="small muted">Actualiza tu peso para seguir su evolución.</div></div>`}
        <form id="quickWeightForm" class="row" style="gap:8px;flex-wrap:nowrap">
          <input id="quickWeightInp" type="number" step="0.1" min="25" max="300" placeholder="Peso hoy (kg)" style="flex:1">
          <button type="submit" class="btn btn-sm btn-primary" style="min-height:44px">Guardar</button>
        </form>
      </section>
    </div>

    <!-- Mapa muscular anatómico -->
    <section class="card" style="margin-bottom:16px">
      <div class="card-title"><span>Mapa muscular</span><span class="small dim">Toca un grupo</span></div>
      <div class="bodymap-grid">
        ${renderBodyMapSVG(recovery, selectedMuscle, false)}
        ${renderFatiguePanel(recovery, selectedMuscle, unit, esc)}
      </div>
    </section>

    <!-- Historial expandible estilo Notion Ledger -->
    <section class="card stack">
      <div class="card-title" style="margin-bottom:0"><span>Historial</span><span class="small dim tabular">${state.workouts.length}</span></div>
      ${state.workouts.length ? state.workouts.slice().reverse().slice(0, histVis).map((w) => {
        const isOpen = expandedId === w.id;
        return `
          <div class="hist-row ${isOpen ? 'open' : ''}">
            <button type="button" class="hist-head" data-hist-toggle="${esc(w.id)}" aria-expanded="${isOpen}">
              <div style="text-align:left;min-width:0">
                <strong style="font-size:14px">${esc(w.label)}</strong>
                <div class="small muted tabular">${esc(w.date)} · ${w.setsCompleted || 0} series · ${w.durationMin || 0} min</div>
              </div>
              <div class="row" style="gap:8px;flex-wrap:nowrap">
                <span class="badge tabular">${Math.round(w.totalVolume || 0)} ${esc(w.unit || unit)}</span>
                ${icon('chevronDown', 15, isOpen ? 'rot-180' : '')}
              </div>
            </button>
            ${isOpen ? `
              <div class="hist-body">
                ${(w.exercises || []).map((ex) => {
                  const done = (ex.sets || []).filter((s) => s.done);
                  if (!done.length) return '';
                  const summary = ex.cardio
                    ? `${done.reduce((a, s) => a + (Number(s.reps) || 0), 0)} min`
                    : done.map((s) => s.laterality === 'unilateral'
                      ? `I:${s.sides?.L?.weight || 0}×${s.sides?.L?.reps || 0} D:${s.sides?.R?.weight || 0}×${s.sides?.R?.reps || 0}`
                      : `${s.weight || 0}×${s.reps || 0}`).join(' · ');
                  return `<div class="hist-ex"><span>${esc(ex.n)}</span><span class="small muted tabular">${esc(summary)}</span></div>`;
                }).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }).join('') : '<div class="empty small">Sin sesiones aún.</div>'}
      ${state.workouts.length > histVis ? `<button type="button" class="btn btn-sm btn-ghost" id="showMoreHistBtn">Ver más (${state.workouts.length - histVis})</button>` : ''}
    </section>
  `;

  // Scrubber interactivo en barras y puntos
  mainEl.querySelectorAll('.chart-dot, .chart-bar-item').forEach((el) => {
    const update = () => {
      const out = el.closest('.chart-wrap')?.querySelector('[data-scrubber-out]');
      if (!out) return;
      const delta = el.dataset.scDelta ? ` · ${el.dataset.scDelta}` : '';
      out.innerHTML = `<span><strong>${esc(el.dataset.scVal)}</strong> · ${esc(el.dataset.scLbl)}${esc(delta)}</span>${el.dataset.scPr === '1' ? '<span class="badge pine">PR</span>' : ''}`;
    };
    el.addEventListener('pointerenter', update);
    el.addEventListener('click', update);
    el.addEventListener('focus', update);
  });

  document.getElementById('anGoProfileBtn')?.addEventListener('click', () => setView('settings'));
  document.getElementById('anExSelect')?.addEventListener('change', (e) => { ctx.setSelectedAnalyticsEx(e.target.value); renderAnalyticsView(ctx); });
  mainEl.querySelectorAll('[data-an-metric]').forEach((b) => b.addEventListener('click', () => { ctx.setAnalyticsMetric(b.dataset.anMetric); renderAnalyticsView(ctx); }));
  mainEl.querySelectorAll('[data-an-range]').forEach((b) => b.addEventListener('click', () => { ctx.setAnalyticsRange(b.dataset.anRange); renderAnalyticsView(ctx); }));
  mainEl.querySelectorAll('[data-an-mode]').forEach((b) => b.addEventListener('click', () => { ctx.setAnalyticsMode(b.dataset.anMode); renderAnalyticsView(ctx); }));
  mainEl.querySelectorAll('[data-hist-toggle]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.histToggle;
    ctx.setExpandedWorkoutId(expandedId === id ? '' : id);
    renderAnalyticsView(ctx);
  }));
  document.getElementById('showMoreHistBtn')?.addEventListener('click', () => { ctx.moreHistory(); renderAnalyticsView(ctx); });

  document.getElementById('quickWeightForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = Number(document.getElementById('quickWeightInp')?.value);
    if (!Number.isFinite(val) || val < 25 || val > 300) return toast('Ingresa un peso válido (25–300 kg).');
    state.profile.weightKg = Math.round(val * 10) / 10;
    state.weightLog = Array.isArray(state.weightLog) ? state.weightLog : [];
    const today = ctx.todayISO();
    const idx = state.weightLog.findIndex((x) => x.date === today);
    if (idx >= 0) state.weightLog[idx].kg = state.profile.weightKg;
    else state.weightLog.push({ date: today, kg: state.profile.weightKg });
    await saveState();
    toast(`Peso guardado: ${state.profile.weightKg} kg`);
    renderAnalyticsView(ctx);
  });

  mainEl.querySelectorAll('[data-muscle]').forEach((g) => {
    g.addEventListener('click', () => { ctx.setSelectedMuscle(g.dataset.muscle); renderAnalyticsView(ctx); });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.setSelectedMuscle(g.dataset.muscle); renderAnalyticsView(ctx); }
    });
  });
  mainEl.querySelectorAll('[data-set-fatigue]').forEach((b) => b.addEventListener('click', async () => {
    const [muscle, level] = b.dataset.setFatigue.split(':');
    state.muscleFatigue = state.muscleFatigue || {};
    state.muscleFatigue[muscle] = { level, updatedAt: new Date().toISOString() };
    await saveState();
    toast('Fatiga actualizada.');
    renderAnalyticsView(ctx);
  }));
}
