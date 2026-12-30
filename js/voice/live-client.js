// Cliente unificado Gemini Live API (token efímero -> WebSocket BidiGenerateContent PCM 16/24 kHz)
// + reconexión con backoff + barge-in instantáneo + fallback automático a modo texto offline/RAG.
import { COACH_SYSTEM_INSTRUCTION } from './coach-prompt.js';
import { COACH_TOOL_DECLARATIONS, createToolHandlers } from './coach-tools.js';
import { LiveAudioIO } from './audio-worklet-pcm.js';
import { searchEvidenceBase } from './evidence-rag.js';

export class TwinFireLiveClient {
  constructor({ getToken, bridge, onState, onTranscript, onError }) {
    this.getToken = getToken;
    this.handlers = createToolHandlers(bridge);
    this.bridge = bridge;
    this.onState = onState;
    this.onTranscript = onTranscript;
    this.onError = onError;

    this.ws = null;
    this.audio = null;
    this.state = 'idle'; // idle | connecting | listening | thinking | speaking | text-fallback
    this.textOnly = false;
    this.reconnectAttempts = 0;
    this.closedByUser = false;
    this.idleTimer = null;
    this.modelTextBuf = '';
  }

  setState(next) {
    this.state = next;
    this.onState?.(next);
  }

  touchIdle() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    // Respeta timeout uniforme de 120s de inactividad en BidiGenerateContent
    this.idleTimer = setTimeout(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.onTranscript?.('sys', 'Sesión pausada por inactividad (2 min). Toca el orbe para retomar.');
        this.stop();
      }
    }, 115_000);
  }

  async start({ textOnly = false } = {}) {
    this.closedByUser = false;
    this.textOnly = textOnly;
    this.setState('connecting');

    if (!navigator.onLine) {
      this.setState('text-fallback');
      this.onTranscript?.('sys', 'Sin conexión. Modo texto local activo con la bibliografía científica offline.');
      return;
    }

    try {
      const jwt = await this.getToken();
      if (!jwt) throw new Error('NO_SESSION');

      const tkRes = await fetch('/api/live-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${jwt}`
        },
        body: JSON.stringify({ model: 'gemini-live-1', textOnly })
      });

      if (!tkRes.ok) {
        const err = await tkRes.json().catch(() => ({}));
        throw new Error(err.message || err.error || `TOKEN_${tkRes.status}`);
      }

      const tk = await tkRes.json();
      await this.connectWebSocket(tk, textOnly);
    } catch (e) {
      this.onError?.(e?.message || 'No se pudo iniciar voz en vivo.');
      this.setState('text-fallback');
      this.onTranscript?.('sys', 'Voz en vivo no disponible ahora. Puedes escribirme aquí (modo texto con base científica).');
    }
  }

  async connectWebSocket(tk, textOnly) {
    if (!textOnly) {
      this.audio = new LiveAudioIO({
        onPcmChunk: (b64) => {
          if (this.ws?.readyState === WebSocket.OPEN && this.state !== 'thinking') {
            this.ws.send(JSON.stringify({
              realtimeInput: { mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: b64 }] }
            }));
          }
        },
        onLocalSpeech: () => {
          this.setState('listening');
        }
      });
      try {
        await this.audio.startCapture();
      } catch {
        this.textOnly = true;
        this.audio?.release();
        this.audio = null;
        this.onTranscript?.('sys', 'Permiso de micrófono no concedido. Seguimos en modo texto.');
      }
    }

    let wsOpened = false;
    this.ws = new WebSocket(tk.wsUrl);
    this.ws.onopen = () => {
      wsOpened = true;
      this.reconnectAttempts = 0;
      this.touchIdle();
      this.ws.send(JSON.stringify({
        setup: {
          model: `models/${tk.model || 'gemini-live-1'}`,
          generationConfig: {
            responseModalities: this.textOnly ? ['TEXT'] : ['AUDIO'],
            speechConfig: this.textOnly ? undefined : {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } }
            }
          },
          systemInstruction: { parts: [{ text: COACH_SYSTEM_INSTRUCTION }] },
          tools: [{ functionDeclarations: COACH_TOOL_DECLARATIONS }]
        }
      }));
      this.setState(this.textOnly ? 'text-fallback' : 'listening');
    };

    this.ws.onmessage = async (ev) => {
      this.touchIdle();
      let msg;
      try {
        const raw = ev.data instanceof Blob ? await ev.data.text() : ev.data;
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.serverContent?.interrupted) {
        this.audio?.stopPlayback();
        this.modelTextBuf = '';
        this.setState('listening');
        return;
      }

      if (msg.serverContent?.modelTurn?.parts) {
        for (const p of msg.serverContent.modelTurn.parts) {
          if (p.inlineData?.data && !this.textOnly) {
            this.setState('speaking');
            this.audio?.playPcm24kBase64(p.inlineData.data);
          }
          if (p.text) {
            this.modelTextBuf += p.text;
          }
        }
      }

      if (msg.serverContent?.outputTranscription?.text) {
        this.modelTextBuf += msg.serverContent.outputTranscription.text;
      }

      if (msg.serverContent?.turnComplete) {
        const finalTxt = this.modelTextBuf.trim();
        if (finalTxt) this.onTranscript?.('coach', finalTxt);
        this.modelTextBuf = '';
        if (!this.textOnly) this.setState('listening');
      }

      if (msg.toolCall?.functionCalls?.length) {
        this.setState('thinking');
        const responses = [];
        for (const call of msg.toolCall.functionCalls) {
          const fn = this.handlers[call.name];
          let output = { error: 'Herramienta desconocida' };
          if (fn) {
            try { output = await fn(call.args || {}); } catch (err) { output = { error: String(err?.message || err) }; }
          }
          responses.push({ id: call.id, name: call.name, response: { output } });
        }
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
        }
      }
    };

    this.ws.onerror = () => {
      if (!this.closedByUser) this.setState('text-fallback');
    };

    this.ws.onclose = (ev) => {
      this.audio?.release();
      this.audio = null;
      if (this.closedByUser) {
        this.setState('idle');
        return;
      }
      // Si cerró antes de abrir o con error de protocolo/autorización, caer directo a modo texto sin bucles de "Conectando…"
      if (!wsOpened || ev?.code === 1007 || ev?.code === 1008 || ev?.code === 1003) {
        this.onError?.(`WS_${ev?.code || 0}${ev?.reason ? ':' + ev.reason : ''}`);
        this.setState('text-fallback');
        this.onTranscript?.('sys', 'Voz en vivo no disponible en este momento. Seguimos en modo texto con la base científica.');
        return;
      }
      if (this.reconnectAttempts < 1 && navigator.onLine) {
        this.reconnectAttempts += 1;
        this.setState('connecting');
        setTimeout(() => { if (!this.closedByUser) this.start({ textOnly: this.textOnly }); }, 1500);
      } else {
        this.setState('text-fallback');
      }
    };
  }

  interrupt() {
    this.audio?.stopPlayback();
    this.modelTextBuf = '';
    if (this.state === 'speaking') this.setState('listening');
  }

  async sendText(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    this.onTranscript?.('user', clean);
    this.touchIdle();

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.setState('thinking');
      this.ws.send(JSON.stringify({
        clientContent: {
          turns: [{ role: 'user', parts: [{ text: clean }] }],
          turnComplete: true
        }
      }));
      return;
    }

    // Fallback offline / sin sesión Live: saludos naturales + RAG científico local verificable
    const prevState = this.state;
    const stillConnecting = this.ws?.readyState === WebSocket.CONNECTING;
    if (!stillConnecting) this.setState('thinking');
    const low = clean.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (/^(hola|holi|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|que tal|como estas|saludos|epa)\b/.test(low)) {
      this.onTranscript?.('coach', '¡Hola! Soy el Coach de TwinFire. Ahora mismo estoy en modo texto rápido; pregúntame sobre técnica, descanso, hipertensión, diabetes o alguna molestia (ej. "dolor lumbar", "descanso entre series").');
      this.setState(stillConnecting ? prevState : 'text-fallback');
      return;
    }
    if (/^(gracias|muchas gracias|ok|okay|listo|genial|perfecto|dale|vale)\b/.test(low) && low.length < 30) {
      this.onTranscript?.('coach', '¡A la orden! Cuando quieras consultar otro ejercicio o molestia, escríbeme aquí.');
      this.setState(stillConnecting ? prevState : 'text-fallback');
      return;
    }
    if (/^(ayuda|que puedes hacer|opciones)\b/.test(low)) {
      this.onTranscript?.('coach', 'Puedes preguntarme cosas como:\n• "técnica de remo" o "press banca"\n• "cuánto descansar entre series"\n• "hipertensión y pesas" o "dolor lumbar"\n• "series semanales para hipertrofia"');
      this.setState(stillConnecting ? prevState : 'text-fallback');
      return;
    }

    const pathFilter = /hipertension|tension|presion|corazon|cardio/.test(low) ? 'hta'
      : /diabetes|insulina|glucosa/.test(low) ? 'diabetes'
      : /hernia|lumbar|ciatica/.test(low) ? 'hernia'
      : /asma|aire|ahogo/.test(low) ? 'asthma'
      : 'none';

    const hit = await searchEvidenceBase({ query: clean, pathology_filter: pathFilter });
    if (/pecho|torac|mareo|desmay|palpitac|entumec|hormigueo/.test(low)) {
      this.onTranscript?.('coach', 'Eso suena a una señal de precaución. Mejor pausa el esfuerzo intenso hoy y consúltalo con un médico antes de retomar.');
    } else if (hit.found) {
      const top = hit.results[0];
      this.onTranscript?.('coach', `${top.spoken}\n\nFuente: ${top.source}`);
    } else {
      this.onTranscript?.('coach', 'En modo texto local tengo fichas de hipertrofia, descanso, técnica, hipertensión, diabetes, asma y cuidado lumbar. Prueba una de esas palabras o abre Dudas & Guía para buscar en PubMed en vivo.');
    }
    this.setState(stillConnecting ? prevState : 'text-fallback');
  }

  stop() {
    this.closedByUser = true;
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
    this.audio?.release();
    this.audio = null;
    try { this.ws?.close(); } catch {}
    this.ws = null;
    this.modelTextBuf = '';
    this.setState('idle');
  }
}
