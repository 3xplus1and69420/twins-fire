// Vista dedicada "Dudas & Biomecánica" con los 3 personajes visibles:
// Cooper (biomecánica/GIFs), Harry Truman (medicina del ejercicio + PubMed en vivo) y Bob (prevención y señales de alarma).
import { CURATED_EXERCISES, MUSCLE_LABELS, EQUIPMENT_LABELS, exerciseGifUrl, exerciseImageUrl, exerciseSupportsUnilateral } from '../../data/exercises-es.js';
import { MASCOT_SVGS, MASCOT_ASSETS, getCooperCue, getHarryNote, detectBobRisk } from '../mascots.js';
import { EvidenceProvider } from '../evidence/provider.js';

const CHAR_CARDS = [
  { id: 'cooper', name: 'Cooper', role: 'Biomecánica y técnica' },
  { id: 'harry',  name: 'Harry Truman', role: 'Medicina del ejercicio' },
  { id: 'bob',    name: 'Bob', role: 'Riesgos y prevención' }
];

const QUICK_TOPICS = {
  cooper: ['press banca', 'sentadilla', 'remo', 'dominadas', 'peso muerto'],
  harry:  ['hipertrofia series semanales', 'hipertensión ejercicio', 'descanso entre series', 'diabetes fuerza', 'recuperación sueño'],
  bob:    ['dolor lumbar peso muerto', 'dolor hombro press', 'mareo ejercicio', 'maniobra de Valsalva']
};

export function renderDoubtsView(ctx) {
  const { mainEl, state, esc, toast } = ctx;
  const activeChar = ctx.getDoubtsChar?.() || 'cooper';
  const setChar = (c) => { ctx.setDoubtsChar?.(c); renderDoubtsView(ctx); };
  const activeExId = ctx.getDoubtsExId?.() || (CURATED_EXERCISES[0]?.id || 'Dumbbell_Bench_Press');
  const setExId = (id) => { ctx.setDoubtsExId?.(id); renderDoubtsView(ctx); };

  const curEx = CURATED_EXERCISES.find((e) => e.id === activeExId) || CURATED_EXERCISES[0];
  const gifUrl = curEx ? exerciseGifUrl(curEx.id) : '';
  const thumbUrl = curEx ? exerciseImageUrl(curEx.id) : '';
  const p = state.profile || {};
  const injSet = new Set((p.injuries || []).map((x) => (x === 'back' ? 'lower_back' : x)));
  if ((p.pathologies || []).includes('hernia')) injSet.add('lower_back');

  const cautionEx = CURATED_EXERCISES.filter((ex) => Boolean(detectBobRisk(ex, null, p, null)));

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <div class="eyebrow">TWINS FIRE // BIOMECÁNICA &amp; CIENCIA</div>
        <h1 class="view-title">Dudas &amp; Guía</h1>
        <p class="view-sub">Consulta técnica con Cooper, evidencia médica con Harry Truman y prevención de lesiones con Bob.</p>
      </div>
    </div>

    <!-- Los 3 personajes siempre visibles -->
    <div class="grid-3 doubts-chars" style="margin-bottom:16px">
      ${CHAR_CARDS.map((c) => `
        <button type="button" class="char-card ${activeChar === c.id ? 'active' : ''} char-${c.id}" data-doubt-char="${c.id}">
          <span class="char-avatar">${MASCOT_SVGS[c.id]}</span>
          <div style="text-align:left;min-width:0">
            <strong>${esc(c.name)}</strong>
            <div class="small muted">${esc(c.role)}</div>
          </div>
        </button>
      `).join('')}
    </div>

    <!-- Buscador directo conectado a EvidenceProvider (RAG offline + PubMed en vivo) -->
    <section class="card card-tight stack" style="gap:10px;margin-bottom:16px">
      <div class="card-title" style="margin-bottom:0">
        <span>Pregúntale a ${esc(CHAR_CARDS.find((x) => x.id === activeChar)?.name || 'Cooper')}</span>
        <span class="small dim">Offline RAG + PubMed en vivo</span>
      </div>
      <form id="doubtSearchForm" class="row" style="gap:8px;flex-wrap:nowrap">
        <input id="doubtInp" type="text" placeholder="Ej. técnica de remo, hipertensión, dolor de hombro…" style="flex:1" autocomplete="off">
        <button type="submit" class="btn btn-primary" style="min-height:44px">Buscar</button>
      </form>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${(QUICK_TOPICS[activeChar] || []).map((q) => `<button type="button" class="chip" style="padding:5px 10px;font-size:12px" data-doubt-quick="${esc(q)}">${esc(q)}</button>`).join('')}
      </div>
      <div id="doubtAnswerBox" class="stack" style="gap:8px"></div>
    </section>

    ${activeChar === 'cooper' ? `
      <section class="card stack" style="gap:12px">
        <div class="row-between" style="flex-wrap:wrap;gap:10px">
          <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center">
            <img class="char-hero-img" src="${MASCOT_ASSETS.cooper.coffee}" alt="Cooper">
            <div>
              <strong>Cooper · Desglose biomecánico</strong>
              <div class="small muted">Elige cualquier ejercicio para ver su ejecución en bucle, ángulos y modo L/R.</div>
            </div>
          </div>
          <select id="doubtExSelect" style="max-width:260px">
            ${CURATED_EXERCISES.map((ex) => `<option value="${esc(ex.id)}" ${ex.id === curEx.id ? 'selected' : ''}>${esc(ex.n)}</option>`).join('')}
          </select>
        </div>

        <div class="grid-2" style="align-items:start;gap:14px">
          <div class="tech-gif-box" style="max-height:280px">
            <img src="${gifUrl || thumbUrl}" alt="${esc(curEx.n)}" loading="eager" decoding="async" onerror="this.src='${thumbUrl}'">
          </div>
          <div class="stack" style="gap:10px">
            <div>
              <h2 style="margin:0;font-size:18px;font-weight:600">${esc(curEx.n)}</h2>
              <div class="small muted">${esc(MUSCLE_LABELS[curEx.m] || curEx.m)} · ${esc(EQUIPMENT_LABELS[curEx.e] || curEx.e)} · Descanso ref. ${curEx.rest || 75}s${exerciseSupportsUnilateral(curEx.id) ? ' · Soporta unilateral (L/R)' : ''}</div>
            </div>
            <div class="mascot-body" style="padding:10px 12px;border:1px solid var(--border-hairline);border-radius:var(--radius-block);background:var(--bg-grouped)">
              <strong>Postura y ejecución</strong>
              <p style="margin-top:4px">${esc(getCooperCue(curEx, { isUnilateral: exerciseSupportsUnilateral(curEx.id) }))}</p>
            </div>
            <div class="mascot-body" style="padding:10px 12px;border:1px solid var(--border-hairline);border-radius:var(--radius-block);background:var(--bg-grouped)">
              <strong>Respiración y ritmo</strong>
              <p style="margin-top:4px">Baja en 2 segundos controlados, pausa breve en el punto de mayor estiramiento e inhala al bajar / exhala al empujar o tirar sin bloquear articulaciones.</p>
            </div>
            ${curEx.avoid?.length ? `
              <div class="small" style="color:var(--state-alert)">
                <strong>Precaución articular:</strong> exige más cuidado en ${curEx.avoid.map((a) => a === 'lower_back' ? 'zona lumbar' : a === 'shoulder' ? 'hombro' : 'rodilla').join(', ')}.
              </div>
            ` : '<div class="small" style="color:var(--state-pr)">Movimiento generalmente bien tolerado si mantienes rango sin dolor.</div>'}
          </div>
        </div>
      </section>
    ` : ''}

    ${activeChar === 'harry' ? `
      <section class="card stack" style="gap:12px">
        <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center">
          <img class="char-hero-img" src="${MASCOT_ASSETS.harry.full}" alt="Harry Truman">
          <div>
            <strong>Harry Truman · Fisiología y medicina del ejercicio</strong>
            <div class="small muted">Basado en SciELO, BVS/LILACS, PubMed (en vivo), Google Académico, OPS/OMS y ACSM/AHA.</div>
          </div>
        </div>
        <div class="grid-2" style="gap:10px">
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <strong style="font-size:14px">Dosis de hipertrofia</strong>
            <p class="small muted" style="margin:6px 0 0">Al menos 10 series efectivas por músculo a la semana repartidas en 2 días suelen superar el trabajo concentrado en una sola sesión (PubMed · Schoenfeld 2017/2019).</p>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <strong style="font-size:14px">Descanso entre series</strong>
            <p class="small muted" style="margin:6px 0 0">En básicos multiarticulares, descansar 90–120 s mantiene el reclutamiento mecánico y la calidad técnica sin desplomar las repeticiones.</p>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <strong style="font-size:14px">Adaptación para tu perfil</strong>
            <p class="small muted" style="margin:6px 0 0">${esc(getHarryNote(curEx, p))}</p>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <strong style="font-size:14px">Portales oficiales</strong>
            <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">
              <a class="chip" style="padding:4px 9px;font-size:11.5px;text-decoration:none" href="https://scielo.org/es/" target="_blank" rel="noopener noreferrer">SciELO ↗</a>
              <a class="chip" style="padding:4px 9px;font-size:11.5px;text-decoration:none" href="https://pesquisa.bvsalud.org/portal/?lang=es" target="_blank" rel="noopener noreferrer">BVS/LILACS ↗</a>
              <a class="chip" style="padding:4px 9px;font-size:11.5px;text-decoration:none" href="https://pubmed.ncbi.nlm.nih.gov/" target="_blank" rel="noopener noreferrer">PubMed ↗</a>
              <a class="chip" style="padding:4px 9px;font-size:11.5px;text-decoration:none" href="https://www.paho.org/es/temas/actividad-fisica" target="_blank" rel="noopener noreferrer">OPS/OMS ↗</a>
            </div>
          </div>
        </div>
      </section>
    ` : ''}

    ${activeChar === 'bob' ? `
      <section class="card stack" style="gap:12px;border-color:var(--state-alert)">
        <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center">
          <img class="char-hero-img" src="${MASCOT_ASSETS.bob.warn}" alt="Bob alerta">
          <div>
            <strong>Bob · Alertas de riesgo y señales de alarma</strong>
            <div class="small muted">Bob solo interviene cuando detecta una posible sobrecarga, lesión o conflicto con tus antecedentes.</div>
          </div>
        </div>
        <div class="grid-2" style="align-items:center;gap:12px">
          <div class="card card-tight" style="background:var(--state-alert-bg);border-color:var(--state-alert)">
            <strong style="font-size:13.5px">Banderas rojas — detén la serie si sientes:</strong>
            <div class="small" style="margin-top:6px;line-height:1.55">
              • Dolor torácico, palpitaciones sostenidas, falta de aire desproporcionada o mareo.<br>
              • Dolor articular agudo/punzante con hinchazón o pérdida súbita de fuerza.<br>
              • Hormigueo o entumecimiento irradiado desde la espalda hacia brazos o piernas.<br>
              • Síntomas de hipoglucemia (temblor, sudoración fría, confusión).
            </div>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped);text-align:center">
            <img src="${MASCOT_ASSETS.bob.deadlift}" alt="Ejemplo de postura incorrecta con espalda redondeada" style="max-height:140px;margin:0 auto;object-fit:contain">
            <div class="small muted" style="margin-top:6px">Ejemplo de lo que evitamos: espalda redondeada y carga excesiva.</div>
          </div>
        </div>
        <div>
          <strong style="font-size:14px">Ejercicios con precaución según tu perfil actual (${cautionEx.length})</strong>
          ${cautionEx.length ? `
            <div class="stack" style="gap:6px;margin-top:8px">
              ${cautionEx.map((ex) => {
                const r = detectBobRisk(ex, null, p, null);
                return `
                  <div class="code-row">
                    <div>
                      <strong>${esc(ex.n)}</strong>
                      <div class="small muted">${esc(r?.message || '')}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="small muted" style="margin-top:6px">No tienes lesiones ni patologías conflictivas marcadas en tu perfil. Bob se activará solo si anotas dolor o subes más de 15% de golpe.</div>'}
        </div>
      </section>
    ` : ''}
  `;

  mainEl.querySelectorAll('[data-doubt-char]').forEach((b) => b.addEventListener('click', () => setChar(b.dataset.doubtChar)));
  document.getElementById('doubtExSelect')?.addEventListener('change', (e) => setExId(e.target.value));

  const runSearch = async (rawQ) => {
    const q = String(rawQ || '').trim();
    const box = document.getElementById('doubtAnswerBox');
    if (!q || !box) return;
    const inp = document.getElementById('doubtInp');
    if (inp) inp.value = q;
    box.innerHTML = '<div class="small muted">Consultando bibliografía local y PubMed…</div>';

    // Si coincide con un ejercicio en modo Cooper, actualizar el desglose visual automáticamente
    const matchedEx = CURATED_EXERCISES.find((e) => e.n.toLowerCase().includes(q.toLowerCase()));
    if (matchedEx && activeChar === 'cooper') {
      ctx.setDoubtsExId?.(matchedEx.id);
    }

    const res = await EvidenceProvider.search({
      query: q,
      pathology_filter: (p.pathologies || [])[0] || 'none',
      include_live_pubmed: true
    });

    if (!res.found) {
      box.innerHTML = `<div class="small muted">${esc(res.note || 'Sin resultados exactos.')}</div>`;
      return;
    }

    box.innerHTML = res.results.map((r) => `
      <div class="card card-tight" style="background:var(--bg-grouped);border-color:var(--border-hairline)">
        <div class="row-between" style="gap:8px;flex-wrap:wrap">
          <strong style="font-size:13.5px">${esc(r.title)}</strong>
          <span class="badge">${esc(r.domain === 'pubmed_live' ? 'PubMed en vivo' : (r.portal || 'Local'))}</span>
        </div>
        <div class="small muted" style="margin-top:4px;line-height:1.45">${esc(r.summary)}</div>
        ${r.portal && r.portal.startsWith('http') ? `<a class="small" style="display:inline-block;margin-top:4px;color:var(--text-primary)" href="${esc(r.portal)}" target="_blank" rel="noopener noreferrer">Ver fuente ↗</a>` : ''}
      </div>
    `).join('');
  };

  document.getElementById('doubtSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch(document.getElementById('doubtInp')?.value || '');
  });
  mainEl.querySelectorAll('[data-doubt-quick]').forEach((b) => b.addEventListener('click', () => {
    runSearch(b.dataset.doubtQuick);
  }));
}
