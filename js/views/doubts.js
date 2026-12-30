// Vista dedicada "Dudas & Guía" con stickmans vectoriales sin fondo (Light/Dark):
// Cooper (biomecánica + diagrama vectorial / GIF opcional), Harry Truman (medicina del ejercicio + Europe PMC/PubMed) y Bob (riesgo).
import { CURATED_EXERCISES, MUSCLE_LABELS, EQUIPMENT_LABELS, exerciseGifUrl, exerciseImageUrl, exerciseSupportsUnilateral } from '../../data/exercises-es.js';
import { MASCOT_SVGS, MASCOT_HERO_SVGS, BOB_BAD_DEADLIFT_SVG, getCooperCue, getHarryNote, detectBobRisk } from '../mascots.js';
import { renderEquipmentDiagramSVG } from '../diagrams.js';
import { EvidenceProvider } from '../evidence/provider.js';
import { renderInfoButton } from '../ui/source-popover.js';
import { icon } from '../ui/icons.js';

const CHAR_CARDS = [
  { id: 'cooper', name: 'Cooper',       role: 'Técnica y biomecánica' },
  { id: 'harry',  name: 'Harry Truman', role: 'Medicina del ejercicio' },
  { id: 'bob',    name: 'Bob',          role: 'Riesgos y prevención' }
];

const QUICK_TOPICS = {
  cooper: ['press banca', 'sentadilla', 'remo', 'dominadas', 'peso muerto'],
  harry:  ['hipertrofia', 'hipertensión', 'descanso series', 'diabetes fuerza', 'recuperación sueño'],
  bob:    ['dolor lumbar', 'dolor hombro', 'mareo ejercicio', 'Valsalva']
};

export function renderDoubtsView(ctx) {
  const { mainEl, state, esc } = ctx;
  const activeChar = ctx.getDoubtsChar?.() || 'cooper';
  const setChar = (c) => { ctx.setDoubtsChar?.(c); renderDoubtsView(ctx); };
  const activeExId = ctx.getDoubtsExId?.() || (CURATED_EXERCISES[0]?.id || 'Dumbbell_Bench_Press');
  const setExId = (id) => { ctx.setDoubtsExId?.(id); renderDoubtsView(ctx); };

  const curEx = CURATED_EXERCISES.find((e) => e.id === activeExId) || CURATED_EXERCISES[0];
  const gifUrl = curEx ? exerciseGifUrl(curEx.id) : '';
  const thumbUrl = curEx ? exerciseImageUrl(curEx.id) : '';
  const p = state.profile || {};
  const cautionEx = CURATED_EXERCISES.filter((ex) => Boolean(detectBobRisk(ex, null, p, null)));

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Dudas &amp; Guía</h1>
      </div>
    </div>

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

    <section class="card card-tight stack" style="gap:10px;margin-bottom:16px">
      <form id="doubtSearchForm" class="row" style="gap:8px;flex-wrap:nowrap">
        <input id="doubtInp" type="text" placeholder="Buscar evidencia o ejercicio…" style="flex:1" autocomplete="off">
        <button type="submit" class="btn btn-primary" style="min-height:44px" aria-label="Buscar">${icon('search', 16)}</button>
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
            <span class="hero-stickman">${MASCOT_HERO_SVGS.cooper}</span>
            <div>
              <strong>Cooper · Desglose biomecánico</strong>
              <div class="small muted">${esc(MUSCLE_LABELS[curEx.m] || curEx.m)} · ${esc(EQUIPMENT_LABELS[curEx.e] || curEx.e)}</div>
            </div>
          </div>
          <select id="doubtExSelect" style="max-width:250px">
            ${CURATED_EXERCISES.map((ex) => `<option value="${esc(ex.id)}" ${ex.id === curEx.id ? 'selected' : ''}>${esc(ex.n)}</option>`).join('')}
          </select>
        </div>

        <div class="grid-2" style="align-items:start;gap:14px">
          <div class="biomech-diagram-box">
            <div class="biomech-vector">${renderEquipmentDiagramSVG(curEx.e)}</div>
            <div class="small muted">${esc(curEx.n)}${exerciseSupportsUnilateral(curEx.id) ? ' · L/R' : ''}</div>
            ${gifUrl ? `
              <details class="biomech-gif-toggle">
                <summary class="chip" style="padding:5px 12px;font-size:12px;list-style:none;cursor:pointer">Ver animación de referencia</summary>
                <div class="biomech-gif-frame">
                  <img src="${gifUrl}" alt="${esc(curEx.n)}" loading="lazy" decoding="async" onerror="this.src='${thumbUrl}'">
                </div>
              </details>
            ` : ''}
          </div>
          <div class="stack" style="gap:10px">
            <div class="mascot-body" style="padding:12px;border:1px solid var(--border-hairline);border-radius:var(--radius-block);background:var(--bg-grouped)">
              <div class="row-between" style="margin-bottom:4px">
                <strong style="font-size:13.5px">Ejecución</strong>
                ${renderInfoButton({
                  title: curEx.n,
                  note: getCooperCue(curEx, { isUnilateral: exerciseSupportsUnilateral(curEx.id) }),
                  references: [{ title: 'Progression Models in Resistance Training for Healthy Adults', authors: 'ACSM Position Stand', journal: 'Med Sci Sports Exerc', year: '2009', code: 'PMID: 19204579', url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/' }]
                }, 'Ver referencia biomecánica')}
              </div>
              <p style="margin:0">${esc(getCooperCue(curEx, { isUnilateral: exerciseSupportsUnilateral(curEx.id) }))}</p>
            </div>
            <div class="mascot-body" style="padding:12px;border:1px solid var(--border-hairline);border-radius:var(--radius-block);background:var(--bg-grouped)">
              <strong style="font-size:13.5px">Ritmo y respiración</strong>
              <p style="margin:4px 0 0">Baja en ~2 s controlados, exhala al empujar o tirar sin bloquear articulaciones.</p>
            </div>
          </div>
        </div>
      </section>
    ` : ''}

    ${activeChar === 'harry' ? `
      <section class="card stack" style="gap:12px">
        <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center">
          <span class="hero-stickman">${MASCOT_HERO_SVGS.harry}</span>
          <div>
            <strong>Harry Truman · Medicina del ejercicio</strong>
            <div class="small muted">Cada recomendación incluye fuente verificable.</div>
          </div>
        </div>
        <div class="grid-2" style="gap:10px">
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <div class="row-between">
              <strong style="font-size:13.5px">Volumen semanal</strong>
              ${renderInfoButton({
                title: 'Dosis-respuesta para hipertrofia',
                note: '≥10 series efectivas por músculo a la semana repartidas en ≥2 días muestran mayores ganancias que dosis menores.',
                references: [{ title: 'Dose-response relationship between weekly resistance training volume and increases in muscle mass', authors: 'Schoenfeld BJ, Ogborn D, Krieger JW', journal: 'J Sports Sci', year: '2017', code: 'PMID: 27433992', url: 'https://pubmed.ncbi.nlm.nih.gov/27433992/' }]
              })}
            </div>
            <p class="small muted" style="margin:6px 0 0">≥10 series efectivas por músculo/semana, repartidas en 2 días.</p>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped)">
            <div class="row-between">
              <strong style="font-size:13.5px">Descanso entre series</strong>
              ${renderInfoButton({
                title: 'Intervalos de descanso en hipertrofia',
                note: 'Descansos más largos (≥90–180 s) en multiarticulares permiten sostener volumen y fuerza total.',
                references: [{ title: 'Longer interset rest periods enhance muscle strength and hypertrophy', authors: 'Schoenfeld BJ et al.', journal: 'J Strength Cond Res', year: '2016', code: 'PMID: 26605807', url: 'https://pubmed.ncbi.nlm.nih.gov/26605807/' }]
              })}
            </div>
            <p class="small muted" style="margin:6px 0 0">90–120 s en multiarticulares para sostener calidad mecánica.</p>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped);grid-column:1 / -1">
            <strong style="font-size:13.5px">Nota para tu perfil</strong>
            <p class="small muted" style="margin:6px 0 0">${esc(getHarryNote(curEx, p))}</p>
          </div>
        </div>
      </section>
    ` : ''}

    ${activeChar === 'bob' ? `
      <section class="card stack" style="gap:12px;border-color:var(--state-alert)">
        <div class="row" style="gap:12px;flex-wrap:nowrap;align-items:center">
          <span class="hero-stickman">${MASCOT_HERO_SVGS.bob}</span>
          <div>
            <strong>Bob · Riesgos y prevención</strong>
            <div class="small muted">Aparece solo ante dolor, sobrecarga o conflicto con tu perfil.</div>
          </div>
        </div>
        <div class="grid-2" style="align-items:center;gap:12px">
          <div class="card card-tight" style="background:var(--state-alert-bg);border-color:var(--state-alert)">
            <strong style="font-size:13.5px">Detén la serie si sientes:</strong>
            <div class="small" style="margin-top:6px;line-height:1.55">
              • Dolor torácico, palpitaciones, ahogo o mareo.<br>
              • Dolor articular agudo, hinchazón o pérdida súbita de fuerza.<br>
              • Hormigueo irradiado desde la espalda.<br>
              • Temblor o sudoración fría (hipoglucemia).
            </div>
          </div>
          <div class="card card-tight" style="background:var(--bg-grouped);text-align:center">
            ${BOB_BAD_DEADLIFT_SVG}
            <div class="small muted" style="margin-top:4px">Evitar: espalda redondeada bajo carga.</div>
          </div>
        </div>
        ${cautionEx.length ? `
          <div class="stack" style="gap:6px">
            <strong style="font-size:13.5px">Precaución según tu perfil (${cautionEx.length})</strong>
            ${cautionEx.map((ex) => {
              const r = detectBobRisk(ex, null, p, null);
              return `<div class="code-row"><div><strong>${esc(ex.n)}</strong><div class="small muted">${esc(r?.message || '')}</div></div></div>`;
            }).join('')}
          </div>
        ` : '<div class="small muted">Sin conflictos articulares marcados en tu perfil.</div>'}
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
    box.innerHTML = '<div class="small muted">Consultando literatura científica…</div>';

    const matchedEx = CURATED_EXERCISES.find((e) => e.n.toLowerCase().includes(q.toLowerCase()));
    if (matchedEx && activeChar === 'cooper') ctx.setDoubtsExId?.(matchedEx.id);

    const res = await EvidenceProvider.search({
      query: q,
      pathology_filter: (p.pathologies || [])[0] || 'none',
      include_live_pubmed: true,
      include_europe_pmc: true
    });

    if (!res.found) {
      box.innerHTML = `<div class="small muted">${esc(res.note || 'Sin resultados exactos.')}</div>`;
      return;
    }

    box.innerHTML = res.results.map((r) => `
      <div class="card card-tight" style="background:var(--bg-grouped);border-color:var(--border-hairline)">
        <div class="row-between" style="gap:8px;flex-wrap:wrap">
          <strong style="font-size:13.5px">${esc(r.title)}</strong>
          ${renderInfoButton({
            title: r.title,
            note: r.summary,
            references: [{
              title: r.title,
              authors: r.authors || '',
              journal: r.journal || r.source || '',
              year: r.year || '',
              code: r.code || '',
              url: r.portal && r.portal.startsWith('http') ? r.portal : ''
            }]
          }, 'Ver cita completa')}
        </div>
        <div class="small muted" style="margin-top:4px;line-height:1.45">${esc(r.summary)}</div>
      </div>
    `).join('');
  };

  document.getElementById('doubtSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch(document.getElementById('doubtInp')?.value || '');
  });
  mainEl.querySelectorAll('[data-doubt-quick]').forEach((b) => b.addEventListener('click', () => runSearch(b.dataset.doubtQuick)));
}
