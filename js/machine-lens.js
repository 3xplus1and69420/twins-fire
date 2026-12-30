// Identificador de máquinas con foto: usa el proxy seguro de Vercel (/api/identify-machine) primero
// y como respaldo permite una clave local opcional en Ajustes (solo para uso offline/local).

async function fileToBase64(file) {
  // Comprimir en canvas si la foto es grande (>1280px) para ahorrar datos en Android y subir rápido
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = dataUrl;
    });
    const maxDim = 1024;
    if (img.width > maxDim || img.height > maxDim) {
      const scale = Math.min(maxDim / img.width, maxDim / img.height);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', 0.82);
      return { mimeType: 'image/jpeg', imageBase64: out.split(',')[1] };
    }
  } catch {}

  const mime = (String(dataUrl).match(/^data:([^;]+);base64,/) || [])[1] || file.type || 'image/jpeg';
  return { mimeType: mime, imageBase64: String(dataUrl).split(',')[1] || '' };
}

export async function identifyMachineWithGemini(file, localApiKey = '', authToken = '') {
  const { mimeType, imageBase64 } = await fileToBase64(file);

  // 1. Intentar primero proxy serverless seguro en Vercel (cero clave expuesta en el navegador)
  if (location.protocol === 'https:' || location.hostname === 'localhost') {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const proxyRes = await fetch('/api/identify-machine', {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageBase64, mimeType })
      });
      if (proxyRes.ok) return await proxyRes.json();
      if (proxyRes.status !== 503 && proxyRes.status !== 404) {
        const err = await proxyRes.json().catch(() => ({}));
        throw new Error(err.message || err.error || `Error ${proxyRes.status}`);
      }
    } catch (e) {
      if (!localApiKey) throw e;
    }
  }

  // 2. Respaldo opcional con clave local guardada en el dispositivo
  const key = String(localApiKey || '').trim();
  if (!key) throw new Error('NO_KEY');

  const prompt = `Identifica la máquina o equipo de gimnasio en esta foto. Responde SOLO en JSON válido sin markdown con este formato exacto:
{"name":"Nombre corto en español","muscle":"uno de: chest|lats|middle back|lower back|shoulders|biceps|triceps|quadriceps|hamstrings|glutes|calves|abdominals|cardio","keywords":["2 o 3 palabras en inglés o español para buscar ejercicios similares"],"tip":"Consejo breve de postura en 1 frase"}`;

  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: imageBase64 } }
          ]
        }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
      })
    }
  );
  if (!res.ok) throw new Error(`API ${res.status}`);
  const json = await res.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(rawText.replace(/^```json\s*|\s*```$/g, '').trim());
  return {
    name: parsed.name || 'Equipo no reconocido',
    muscle: parsed.muscle || 'chest',
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    tip: parsed.tip || ''
  };
}
