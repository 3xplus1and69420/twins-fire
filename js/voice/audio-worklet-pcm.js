// Captura y reproducción PCM 16-bit LE para Gemini Live API (entrada 16 kHz, salida 24 kHz)
// Incluye AEC/NS/AGC, detector RMS de barge-in y liberación limpia del micrófono en Android/PC.

export class LiveAudioIO {
  constructor({ onPcmChunk, onLocalSpeech }) {
    this.onPcmChunk = onPcmChunk;
    this.onLocalSpeech = onLocalSpeech;
    this.stream = null;
    this.inCtx = null;
    this.outCtx = null;
    this.processor = null;
    this.source = null;
    this.nextPlayTime = 0;
    this.activeSources = new Set();
    this.muted = false;
    this.speechFrames = 0;
  }

  async startCapture() {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('NO_MIC_API');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      }
    });

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.inCtx = new AudioCtx({ sampleRate: 16000 });
    if (this.inCtx.state === 'suspended') await this.inCtx.resume();
    this.source = this.inCtx.createMediaStreamSource(this.stream);

    // ScriptProcessor fallback universal (WebView Android + Desktop); buffer 2048 (~128ms @ 16kHz)
    this.processor = this.inCtx.createScriptProcessor(2048, 1, 1);
    this.processor.onaudioprocess = (ev) => {
      if (this.muted) return;
      const input = ev.inputBuffer.getChannelData(0);
      const ratio = this.inCtx.sampleRate / 16000;
      const outLen = Math.floor(input.length / ratio);
      const pcm = new Int16Array(outLen);

      let sumSq = 0;
      for (let i = 0; i < outLen; i++) {
        const idx = Math.min(input.length - 1, Math.floor(i * ratio));
        const s = Math.max(-1, Math.min(1, input[idx]));
        sumSq += s * s;
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      const rms = Math.sqrt(sumSq / Math.max(1, outLen));
      if (rms > 0.045) {
        this.speechFrames += 1;
        if (this.speechFrames === 2 && this.activeSources.size > 0) {
          this.stopPlayback();
          this.onLocalSpeech?.();
        }
      } else {
        this.speechFrames = 0;
      }

      this.onPcmChunk?.(pcmToBase64(pcm));
    };

    this.source.connect(this.processor);
    // Necesario en algunos navegadores para mantener activo el grafo sin reproducir eco local
    const muteGain = this.inCtx.createGain();
    muteGain.gain.value = 0;
    this.processor.connect(muteGain);
    muteGain.connect(this.inCtx.destination);
  }

  ensureOutCtx() {
    if (!this.outCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.outCtx = new AudioCtx({ sampleRate: 24000 });
    }
    if (this.outCtx.state === 'suspended') this.outCtx.resume().catch(() => {});
    return this.outCtx;
  }

  playPcm24kBase64(b64) {
    if (!b64) return;
    const ctx = this.ensureOutCtx();
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const view = new DataView(bytes.buffer);
    const samples = Math.floor(bytes.byteLength / 2);
    if (!samples) return;

    const floatBuf = new Float32Array(samples);
    for (let i = 0; i < samples; i++) floatBuf[i] = view.getInt16(i * 2, true) / 32768;

    const audioBuf = ctx.createBuffer(1, samples, 24000);
    audioBuf.copyToChannel(floatBuf, 0);

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.02, this.nextPlayTime);
    this.nextPlayTime = startAt + audioBuf.duration;
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
    };
    src.start(startAt);
  }

  // Barge-in instantáneo (<50 ms)
  stopPlayback() {
    for (const src of this.activeSources) {
      try { src.stop(); } catch {}
    }
    this.activeSources.clear();
    if (this.outCtx) this.nextPlayTime = this.outCtx.currentTime;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
  }

  // Libera micrófono inmediatamente para devolver control a Spotify/música de fondo
  release() {
    this.stopPlayback();
    try { this.processor?.disconnect(); } catch {}
    try { this.source?.disconnect(); } catch {}
    if (this.stream) {
      this.stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      this.stream = null;
    }
    try { this.inCtx?.close(); } catch {}
    try { this.outCtx?.close(); } catch {}
    this.inCtx = null;
    this.outCtx = null;
    this.processor = null;
    this.source = null;
  }
}

function pcmToBase64(int16Arr) {
  const bytes = new Uint8Array(int16Arr.buffer);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
