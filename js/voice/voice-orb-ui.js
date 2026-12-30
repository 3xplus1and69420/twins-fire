// Orbe flotante monocromático + Sheet colapsable para TwinFire Voice (Gemini Live API)
import { TwinFireLiveClient } from './live-client.js';

const STATE_LABELS = {
  idle: 'Listo',
  connecting: 'Conectando…',
  listening: 'Escuchando…',
  thinking: 'Pensando…',
  speaking: 'Hablando… (toca para interrumpir)',
  'text-fallback': 'Modo texto'
};

export function initVoiceOrb({ getToken, bridge, esc, toast }) {
  const orb = document.createElement('button');
  orb.id = 'voiceOrb';
  orb.className = 'voice-orb';
  orb.type = 'button';
  orb.dataset.state = 'idle';
  orb.setAttribute('aria-label', 'Abrir entrenador por voz TwinFire');
  orb.innerHTML = `<span class="orb-bars" aria-hidden="true"><i></i><i></i><i></i></span>`;
  document.body.appendChild(orb);

  const backdrop = document.createElement('div');
  backdrop.id = 'voiceSheetBackdrop';
  backdrop.className = 'voice-sheet-backdrop hidden';
  document.body.appendChild(backdrop);

  let isOpen = false;
  let expanded = false;
  try { expanded = localStorage.getItem('tf_voice_expanded') === '1'; } catch {}
  let messages = [];
  let pendingProposal = null;
  let liveState = 'idle';

  const client = new TwinFireLiveClient({
    getToken,
    bridge: {
      ...bridge,
      onProposal: (prop) => {
        pendingProposal = prop;
        renderSheet();
      }
    },
    onState: (s) => {
      liveState = s;
      orb.dataset.state = s;
      updateSheetStatus();
    },
    onTranscript: (role, text) => {
      messages.push({ role, text });
      if (messages.length > 40) messages = messages.slice(-40);
      if (isOpen) renderTranscript();
    },
    onError: (err) => {
      console.warn('Voice Live:', err);
    }
  });

  function syncOrbWithTimer() {
    const timer = document.getElementById('restTimer');
    const up = Boolean(timer && !timer.classList.contains('hidden'));
    orb.classList.toggle('timer-up', up);
  }
  const timerEl = document.getElementById('restTimer');
  if (timerEl && 'MutationObserver' in window) {
    new MutationObserver(syncOrbWithTimer).observe(timerEl, { attributes: true, attributeFilter: ['class'] });
  }
  syncOrbWithTimer();

  function updateSheetStatus() {
    const lbl = backdrop.querySelector('#vsStatusText');
    const dot = backdrop.querySelector('#vsStatusDot');
    if (lbl) lbl.textContent = STATE_LABELS[liveState] || 'Listo';
    if (dot) {
      dot.className = `voice-status-dot ${liveState === 'listening' || liveState === 'speaking' ? 'live' : (liveState === 'text-fallback' ? 'warn' : '')}`;
    }
  }

  function renderTranscript() {
    const box = backdrop.querySelector('#vsTranscript');
    if (!box) return;
    box.innerHTML = messages.length
      ? messages.map((m) => `<div class="vt-msg ${m.role}">${esc(m.text).replace(/\n/g, '<br>')}</div>`).join('')
      : `<div class="vt-msg sys">Cuéntame cómo dormiste, si tienes alguna molestia o cuántos minutos tienes hoy.</div>`;
    box.scrollTop = box.scrollHeight;
  }

  function renderSheet() {
    if (!isOpen) {
      backdrop.classList.add('hidden');
      backdrop.innerHTML = '';
      return;
    }
    backdrop.classList.remove('hidden');
    backdrop.innerHTML = `
      <div class="voice-sheet ${expanded ? 'expanded' : ''}" role="dialog" aria-label="Coach TwinFire">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="voice-sheet-head">
          <div class="row" style="gap:8px;align-items:center">
            <span id="vsStatusDot" class="voice-status-dot"></span>
            <strong style="font-size:14px">TwinFire Coach</strong>
            <span id="vsStatusText" class="small muted"></span>
          </div>
          <div class="row" style="gap:6px;flex-wrap:nowrap">
            <button type="button" class="btn btn-sm btn-ghost" id="vsExpandBtn" aria-label="Cambiar tamaño">${expanded ? 'Reducir' : 'Ampliar'}</button>
            <button type="button" class="btn btn-sm btn-ghost" id="vsCloseBtn" aria-label="Cerrar coach">Cerrar</button>
          </div>
        </div>

        <div id="vsTranscript" class="voice-transcript" aria-live="polite"></div>

        ${pendingProposal ? `
          <div class="voice-diff-card">
            <div class="row-between">
              <strong style="font-size:13.5px">${esc(pendingProposal.summary)}</strong>
              <span class="badge">${pendingProposal.scope === 'weekly_template' ? 'Plantilla' : 'Solo hoy'}</span>
            </div>
            <div class="small muted">${esc(pendingProposal.rationale)}</div>
            <div class="row" style="gap:8px">
              <button type="button" class="btn btn-sm btn-primary" style="flex:1;min-height:44px" id="vsApplyProp">Aplicar cambio</button>
              <button type="button" class="btn btn-sm btn-ghost" style="min-height:44px" id="vsDismissProp">Mantener actual</button>
            </div>
          </div>
        ` : ''}

        <form id="vsTextForm" class="voice-input-row">
          <button type="button" class="btn btn-sm btn-ghost" id="vsMicToggle" style="min-width:44px;min-height:44px" aria-label="Alternar voz">${liveState === 'listening' || liveState === 'speaking' ? '■' : '●'}</button>
          <input id="vsTextInp" type="text" placeholder="Escribe si estás en un sitio silencioso…" autocomplete="off">
          <button type="submit" class="btn btn-sm btn-primary" style="min-height:44px">Enviar</button>
        </form>
      </div>
    `;
    updateSheetStatus();
    renderTranscript();

    backdrop.querySelector('#vsCloseBtn')?.addEventListener('click', () => {
      isOpen = false;
      client.stop();
      renderSheet();
    });
    backdrop.querySelector('#vsExpandBtn')?.addEventListener('click', () => {
      expanded = !expanded;
      try { localStorage.setItem('tf_voice_expanded', expanded ? '1' : '0'); } catch {}
      renderSheet();
    });
    backdrop.querySelector('#vsMicToggle')?.addEventListener('click', () => {
      if (liveState === 'speaking') {
        client.interrupt();
      } else if (liveState === 'listening' || liveState === 'connecting') {
        client.stop();
      } else {
        client.start({ textOnly: false });
      }
    });
    backdrop.querySelector('#vsTextForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = backdrop.querySelector('#vsTextInp');
      const txt = inp?.value || '';
      if (!txt.trim()) return;
      inp.value = '';
      await client.sendText(txt);
    });
    backdrop.querySelector('#vsApplyProp')?.addEventListener('click', async () => {
      const p = pendingProposal;
      pendingProposal = null;
      await bridge.applyProposal(p);
      messages.push({ role: 'sys', text: 'Ajuste aplicado. Puedes usar Deshacer en pantalla si lo prefieres.' });
      renderSheet();
      toast('Ajuste aplicado.');
    });
    backdrop.querySelector('#vsDismissProp')?.addEventListener('click', () => {
      pendingProposal = null;
      messages.push({ role: 'sys', text: 'Se mantiene tu rutina actual.' });
      renderSheet();
    });
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      isOpen = false;
      client.stop();
      renderSheet();
    }
  });

  orb.addEventListener('click', () => {
    if (liveState === 'speaking' && isOpen) {
      client.interrupt();
      return;
    }
    if (!isOpen) {
      isOpen = true;
      renderSheet();
      client.start({ textOnly: false });
    } else {
      isOpen = false;
      client.stop();
      renderSheet();
    }
  });

  return {
    openTextMode: () => {
      isOpen = true;
      renderSheet();
      client.start({ textOnly: true });
    },
    close: () => {
      isOpen = false;
      client.stop();
      renderSheet();
    }
  };
}
