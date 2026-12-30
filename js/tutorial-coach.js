// Tutorial interactivo estilo Duolingo (5 pasos con spotlight, Cooper guiando y onboarding_version)
import { MASCOT_SVGS } from './mascots.js';

export const CURRENT_ONBOARDING_VERSION = 4;

const STEPS = [
  {
    selector: '#newRoutineBtn',
    view: 'routine',
    title: 'Crea tu rutina',
    text: 'Toca "Nueva rutina" para responder unas preguntas rápidas y armar tu semana.'
  },
  {
    selector: '#quickAdjustBtn',
    view: 'routine',
    title: 'Cuestionario y enfoque',
    text: 'Eliges objetivo, días, equipo y molestias. Si luego quieres cambiar el enfoque, toca aquí.'
  },
  {
    selector: '.day-strip',
    view: 'routine',
    title: 'Día por día en el cuerpo',
    text: 'Dentro de "Nueva rutina" tocas cada músculo en el mapa anatómico para armar cada día.'
  },
  {
    selector: '.rt-ex-gif-toggle',
    view: 'routine',
    title: 'GIF y biomecánica',
    text: 'Cada ejercicio trae animación en bucle y consejos de Cooper, Harry Truman y Bob.'
  },
  {
    selector: '[data-swap-ex]',
    view: 'routine',
    title: 'Cambio rápido',
    text: '¿Una máquina ocupada o quieres variar? Toca ⇄ para cambiar sin perder tu historial.'
  }
];

export function startDuolingoTutorial({ setView, onFinish, esc }) {
  let idx = 0;
  const wrap = document.createElement('div');
  wrap.id = 'tfTutorial';
  document.body.appendChild(wrap);

  const cleanup = async (skipped = false) => {
    wrap.remove();
    await onFinish?.({ skipped });
  };

  const renderStep = () => {
    const st = STEPS[idx];
    if (!st) return cleanup(false);
    setView?.(st.view);

    requestAnimationFrame(() => {
      const target = document.querySelector(st.selector);
      const rect = target?.getBoundingClientRect();
      const hasSpot = Boolean(rect && rect.width > 0 && rect.height > 0);
      const spotStyle = hasSpot
        ? `top:${Math.max(4, rect.top - 5)}px;left:${Math.max(4, rect.left - 5)}px;width:${Math.min(window.innerWidth - 8, rect.width + 10)}px;height:${rect.height + 10}px;`
        : '';

      wrap.innerHTML = `
        ${hasSpot ? `<div class="tut-spotlight" style="${spotStyle}"></div>` : `<div class="tut-backdrop"></div>`}
        <div class="tut-card" role="dialog" aria-label="Tutorial paso ${idx + 1} de ${STEPS.length}">
          <div class="row-between">
            <div class="row" style="gap:8px;align-items:center">
              <span class="mascot-avatar">${MASCOT_SVGS.cooper}</span>
              <strong style="font-size:15px">${esc(st.title)}</strong>
            </div>
            <span class="small muted tabular">${idx + 1}/${STEPS.length}</span>
          </div>
          <p class="small muted" style="margin:0;line-height:1.45">${esc(st.text)}</p>
          <div class="tut-dots">${STEPS.map((_, i) => `<i class="${i === idx ? 'active' : ''}"></i>`).join('')}</div>
          <div class="row-between" style="margin-top:2px">
            <button type="button" class="btn btn-sm btn-ghost" id="tutSkipBtn">Omitir</button>
            <button type="button" class="btn btn-sm btn-primary" id="tutNextBtn" style="min-height:42px;padding:0 18px">${idx === STEPS.length - 1 ? '¡Listo!' : 'Siguiente'}</button>
          </div>
        </div>
      `;

      wrap.querySelector('#tutSkipBtn')?.addEventListener('click', () => cleanup(true));
      wrap.querySelector('#tutNextBtn')?.addEventListener('click', () => {
        idx += 1;
        if (idx >= STEPS.length) cleanup(false);
        else renderStep();
      });
    });
  };

  renderStep();
}
