// Popover / Bottom-sheet discreto de trazabilidad científica (ícono ⓘ)
// Muestra fórmula exacta, datos reales del usuario y referencia verificable (título, autores/año, enlace).
import { icon } from './icons.js';

const REGISTRY = new Map();
let seq = 0;

export function clearSourceRegistry() {
  REGISTRY.clear();
}

export function renderInfoButton(payload, label = 'Ver fórmula y fuente') {
  const id = `src_${++seq}`;
  REGISTRY.set(id, payload);
  return `<button type="button" class="info-btn" data-src-id="${id}" aria-label="${label}" title="${label}">${icon('info', 14)}</button>`;
}

export function openSourcePopover(payload, openModal, closeModal, esc) {
  if (!payload) return;
  const inputsHtml = Array.isArray(payload.inputs) && payload.inputs.length
    ? `<div class="src-kv">${payload.inputs.map(([k, v]) => `<div><span>${esc(k)}</span><strong class="tabular">${esc(v)}</strong></div>`).join('')}</div>`
    : '';
  const refs = Array.isArray(payload.references) ? payload.references : (payload.reference ? [payload.reference] : []);
  const refsHtml = refs.length
    ? refs.map((r) => `
        <div class="src-ref">
          <div class="small" style="color:var(--text-primary);font-weight:500">${esc(r.title || '')}</div>
          <div class="small muted">${esc([r.authors, r.journal, r.year].filter(Boolean).join(' · '))}${r.code ? ` · ${esc(r.code)}` : ''}</div>
          ${r.url ? `<a class="small src-link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Abrir fuente ${icon('external', 12)}</a>` : ''}
        </div>
      `).join('')
    : '<div class="small muted">Sin fuente verificada asociada.</div>';

  openModal(`
    <div class="src-sheet">
      <div class="row-between" style="margin-bottom:10px">
        <div class="row" style="gap:8px;align-items:center">
          ${icon('info', 16)}
          <strong style="font-size:15px">${esc(payload.title || 'Origen del cálculo')}</strong>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="srcCloseBtn" aria-label="Cerrar">${icon('x', 16)}</button>
      </div>
      ${payload.value ? `<div class="src-val tabular">${esc(payload.value)}</div>` : ''}
      ${payload.formula ? `
        <div class="src-block">
          <div class="src-lbl">Fórmula</div>
          <div class="mono small">${esc(payload.formula)}</div>
        </div>
      ` : ''}
      ${inputsHtml ? `
        <div class="src-block">
          <div class="src-lbl">Tus datos</div>
          ${inputsHtml}
        </div>
      ` : ''}
      ${payload.note ? `<p class="small muted" style="margin:8px 0 0">${esc(payload.note)}</p>` : ''}
      <div class="src-block">
        <div class="src-lbl">Referencia científica</div>
        <div class="stack" style="gap:8px">${refsHtml}</div>
      </div>
    </div>
  `);
  document.getElementById('srcCloseBtn')?.addEventListener('click', closeModal);
}

export function bindSourceDelegation(root, openModal, closeModal, esc) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-src-id]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const payload = REGISTRY.get(btn.dataset.srcId);
    if (payload) openSourcePopover(payload, openModal, closeModal, esc);
  });
}
