// Vercel Serverless Function — Proxy seguro para Gemini Vision
// Lee process.env.GEMINI_API_KEY (nunca se expone la clave en el navegador).

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Agrega GEMINI_API_KEY en Vercel → Settings → Environment Variables y redespliega.'
    });
  }

  // Verificar sesión y membresía activa en Supabase (evita que bots/usuarios suspendidos gasten cuota)
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Inicia sesión para identificar máquinas.' });
  }
  const sbUrl = process.env.SUPABASE_URL || 'https://warbgiixkzensssrasoz.supabase.co';
  const sbKey = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_AhYHV5vLb5LrAYrv6JvGZA_LANkqVLi';
  try {
    const accessRes = await fetch(`${sbUrl}/rest/v1/rpc/get_my_access`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': sbKey,
        'Authorization': `Bearer ${token}`
      },
      body: '{}'
    });
    if (!accessRes.ok) {
      return res.status(401).json({ error: 'INVALID_SESSION', message: 'Sesión inválida o expirada.' });
    }
    const access = await accessRes.json();
    if (!access || access.status !== 'active') {
      return res.status(403).json({ error: 'ACCESS_DENIED', message: 'Tu cuenta no tiene acceso activo.' });
    }
  } catch {
    return res.status(502).json({ error: 'AUTH_CHECK_FAILED', message: 'No se pudo verificar tu sesión.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { imageBase64, mimeType } = body;
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Falta la imagen.' });
    }
    if (imageBase64.length > 6_000_000) {
      return res.status(413).json({ error: 'Imagen demasiado grande (máx ~4 MB).' });
    }
    const allowedMime = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(mimeType || '') ? mimeType : 'image/jpeg';

    const prompt = `Identifica la máquina o equipo de gimnasio en esta foto. Responde SOLO en JSON válido sin markdown con este formato exacto:
{"name":"Nombre corto en español","muscle":"uno de: chest|lats|middle back|lower back|shoulders|biceps|triceps|quadriceps|hamstrings|glutes|calves|abdominals|cardio","keywords":["2 o 3 palabras en inglés o español para buscar ejercicios similares"],"tip":"Consejo breve de postura en 1 frase"}`;

    const apiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: allowedMime, data: imageBase64 } }
            ]
          }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
      }
    );

    if (!apiRes.ok) {
      const errTxt = await apiRes.text().catch(() => '');
      return res.status(502).json({ error: `Gemini error ${apiRes.status}`, detail: errTxt.slice(0, 320) });
    }

    const data = await apiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const clean = rawText.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = JSON.parse(clean);

    return res.status(200).json({
      name: parsed.name || 'Equipo no reconocido',
      muscle: parsed.muscle || 'chest',
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      tip: parsed.tip || ''
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error analizando la imagen', detail: String(err?.message || err) });
  }
}
