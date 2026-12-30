// Vercel Serverless Function — Sugerencia científica de split y músculos día por día (Gemini + EvidenceProvider)
// Verifica JWT de Supabase y membresía activa; GEMINI_API_KEY nunca se expone al navegador.

const ALLOWED_MUSCLES = new Set([
  'chest', 'shoulders', 'biceps', 'abdominals', 'quadriceps',
  'lats', 'middle back', 'triceps', 'lower back', 'glutes', 'hamstrings', 'calves'
]);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'GEMINI_NOT_CONFIGURED', fallback: true });
  }

  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'AUTH_REQUIRED' });
  }

  const sbUrl = process.env.SUPABASE_URL || 'https://warbgiixkzensssrasoz.supabase.co';
  const sbKey = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_AhYHV5vLb5LrAYrv6JvGZA_LANkqVLi';
  try {
    const accessRes = await fetch(`${sbUrl}/rest/v1/rpc/get_my_access`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': sbKey, 'Authorization': `Bearer ${token}` },
      body: '{}'
    });
    if (!accessRes.ok) return res.status(401).json({ error: 'INVALID_SESSION' });
    const access = await accessRes.json();
    if (!access || access.status !== 'active') return res.status(403).json({ error: 'ACCESS_DENIED' });
  } catch {
    return res.status(502).json({ error: 'AUTH_CHECK_FAILED' });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.status(400).json({ error: 'INVALID_JSON' });
  }

  const daysCount = Math.max(2, Math.min(6, Number(body.daysCount) || 3));
  const minutes = Math.max(20, Math.min(90, Number(body.minutes) || 40));
  const goal = String(body.goal || 'recomp');
  const level = String(body.level || 'intermediate');
  const equipment = Array.isArray(body.equipment) ? body.equipment.slice(0, 6) : ['machine', 'dumbbell'];
  const injuries = Array.isArray(body.injuries) ? body.injuries.slice(0, 6) : [];
  const evidenceHints = Array.isArray(body.evidenceHints) ? body.evidenceHints.slice(0, 4) : [];

  const prompt = `Diseña un split semanal de gimnasio basado en evidencia científica (frecuencia óptima por músculo según días disponibles, recuperación ≥48h entre sesiones del mismo grupo, evitando sobrecargar lesiones).
Datos del usuario:
- Objetivo: ${goal}
- Días/semana: ${daysCount}
- Minutos/sesión: ${minutes}
- Nivel: ${level}
- Equipo real: ${equipment.join(', ')}
- Lesiones/molestias: ${injuries.length ? injuries.join(', ') : 'ninguna'}
- Evidencia de referencia: ${evidenceHints.join(' | ') || 'Schoenfeld 2017 PMID 27433992 (≥10 series/músculo/sem); frecuencia 2x/sem recomendada'}

Responde SOLO JSON válido (sin markdown) con EXACTAMENTE ${daysCount} días:
{"splitLabel":"nombre corto","rationale":"1 frase concisa en español","days":[{"focus":"ej. Empuje","muscles":["chest","shoulders","triceps"]}]}.
Cada muscle DEBE ser uno de: chest, shoulders, biceps, abdominals, quadriceps, lats, middle back, triceps, lower back, glutes, hamstrings, calves. Entre 2 y 5 músculos por día.`;

  try {
    const apiRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.25, responseMimeType: 'application/json' }
        }),
        signal: AbortSignal.timeout(7000)
      }
    );
    if (!apiRes.ok) {
      return res.status(502).json({ error: `GEMINI_${apiRes.status}`, fallback: true });
    }
    const data = await apiRes.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, '').trim());
    if (!Array.isArray(parsed.days) || !parsed.days.length) {
      return res.status(502).json({ error: 'EMPTY_DAYS', fallback: true });
    }
    const cleanDays = parsed.days.slice(0, daysCount).map((d, i) => ({
      focus: String(d.focus || `Día ${i + 1}`).slice(0, 28),
      muscles: Array.isArray(d.muscles)
        ? [...new Set(d.muscles.map((m) => String(m || '').toLowerCase()).filter((m) => ALLOWED_MUSCLES.has(m)))].slice(0, 6)
        : ['chest', 'lats', 'quadriceps']
    }));
    return res.status(200).json({
      splitLabel: String(parsed.splitLabel || `${daysCount} días`).slice(0, 40),
      rationale: String(parsed.rationale || 'Distribución equilibrada para frecuencia y recuperación.').slice(0, 180),
      source: 'gemini+evidence',
      days: cleanDays
    });
  } catch (err) {
    return res.status(502).json({ error: 'SUGGEST_FAILED', detail: String(err?.message || err), fallback: true });
  }
}
