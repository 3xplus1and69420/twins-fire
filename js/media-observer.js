// Gestor de memoria para GIFs / animaciones de ejercicios (prevención de cierres / Android LMK / OOM)
// - Auto-reproduce solo los GIFs visibles en el viewport (IntersectionObserver).
// - Pool estricto: máximo 2 GIFs animados simultáneos (1 en Entrenar).
// - Al salir de pantalla, cambiar de vista o minimizar la app (visibilitychange/pagehide),
//   revierte al thumbnail estático (.thumb.webp) para liberar bitmaps descomprimidos en RAM.

const MAX_ACTIVE_GIFS = 2;
let activeObserver = null;
const activeSlots = new Set();
let lifecycleBound = false;

function stopSlot(slot) {
  if (!slot) return;
  const img = slot.querySelector('img[data-gif]');
  if (img && img.dataset.playing === '1') {
    const thumb = img.dataset.thumb || '';
    img.dataset.playing = '0';
    if (thumb) img.src = thumb;
    else img.removeAttribute('src');
  }
  const vid = slot.querySelector('video');
  if (vid) {
    try { vid.pause(); } catch {}
  }
  activeSlots.delete(slot);
}

function playSlot(slot) {
  if (!slot || document.hidden) return;
  const img = slot.querySelector('img[data-gif]');
  const gif = img?.dataset.gif || '';
  if (!img || !gif) return;
  if (img.dataset.playing === '1') return;

  // Limitar decodificadores simultáneos para evitar picos de RAM en Android
  while (activeSlots.size >= MAX_ACTIVE_GIFS) {
    const oldest = activeSlots.values().next().value;
    if (oldest) stopSlot(oldest);
    else break;
  }

  img.dataset.playing = '1';
  img.src = gif;
  activeSlots.add(slot);
}

export function releaseAllActiveGifs() {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
  [...activeSlots].forEach((s) => stopSlot(s));
  activeSlots.clear();
}

export function observeAutoGifs(root) {
  releaseAllActiveGifs();
  if (!lifecycleBound && typeof document !== 'undefined') {
    lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) [...activeSlots].forEach((s) => stopSlot(s));
    });
    window.addEventListener('pagehide', () => releaseAllActiveGifs());
  }

  const slots = root?.querySelectorAll?.('.auto-gif-slot') || [];
  if (!slots.length) return;

  const prefersReduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  if (prefersReduced || !('IntersectionObserver' in window)) {
    // Respeto a prefers-reduced-motion: solo thumbnail estático salvo toque directo
    slots.forEach((slot) => {
      slot.addEventListener('click', () => {
        const img = slot.querySelector('img[data-gif]');
        if (img?.dataset.playing === '1') stopSlot(slot);
        else playSlot(slot);
      });
    });
    return;
  }

  activeObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) playSlot(entry.target);
      else stopSlot(entry.target);
    }
  }, { rootMargin: '40px 0px', threshold: 0.25 });

  slots.forEach((slot) => activeObserver.observe(slot));
}
