// Vercel Serverless Function — Emisor seguro de tokens efímeros para Gemini Live API
// Verifica JWT de Supabase + membresía activa + rate limit por user_id.
// GEMINI_API_KEY NUNCA se expone al navegador.

const RATE_BUCKETS = new Map();
const MAX_PER_MIN = 8;

function checkRate(userId) {
  const now = Date.now();
  const prev = (RATE_BUCKETS.get(userId) || []).filter((t) => now - t < 60_000);
  if (prev.length >= MAX_PER_MIN) return false;
  prev.push(now);
  RATE_BUCKETS.set(userId, prev);
  return true;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Agrega GEMINI_API_KEY en Vercel → Environment Variables.'
    });
  }

  // 1. Verificar sesión y membresía activa en Supabase
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!jwt) {
    return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Inicia sesión para usar el coach de voz.' });
  }

  const sbUrl = process.env.SUPABASE_URL || 'https://warbgiixkzensssrasoz.supabase.co';
  const sbKey = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_AhYHV5vLb5LrAYrv6JvGZA_LANkqVLi';

  let userId = '';
  try {
    const accessRes = await fetch(`${sbUrl}/rest/v1/rpc/get_my_access`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': sbKey,
        'Authorization': `Bearer ${jwt}`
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
    userId = access.user_id || 'anon';
  } catch {
    return res.status(502).json({ error: 'AUTH_CHECK_FAILED', message: 'No se pudo verificar tu sesión.' });
  }

  if (!checkRate(userId)) {
    return res.status(429).json({ error: 'RATE_LIMITED', message: 'Demasiadas sesiones de voz por minuto. Espera unos segundos.' });
  }

  // 2. Acuñar token efímero (1 uso, expira en 20 min, ventana de inicio 2 min)
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const requestedModel = body.model === 'gemini-4-live' ? 'gemini-4-live' : 'gemini-live-1';
  const expireTime = new Date(Date.now() + 20 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  try {
    const tokenRes = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        uses: 1,
        expireTime,
        newSessionExpireTime,
        bidiGenerateContentSetup: {
          model: `models/${requestedModel}`,
          generationConfig: {
            responseModalities: body.textOnly ? ['TEXT'] : ['AUDIO']
          }
        }
      })
    });

    if (!tokenRes.ok) {
      const errTxt = await tokenRes.text().catch(() => '');
      // Reintento ligero sin bidiGenerateContentSetup por si la variante no acepta subcampo config
      const fallbackRes = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({ uses: 1, expireTime, newSessionExpireTime })
      });
      if (!fallbackRes.ok) {
        const fbTxt = await fallbackRes.text().catch(() => '');
        return res.status(502).json({
          error: `TOKEN_MINT_FAILED_${tokenRes.status}`,
          detail: (fbTxt || errTxt).slice(0, 260)
        });
      }
      const fbData = await fallbackRes.json();
      const tokenVal = fbData?.name || fbData?.token || '';
      if (!tokenVal) return res.status(502).json({ error: 'EMPTY_EPHEMERAL_TOKEN' });
      return res.status(200).json({
        token: tokenVal,
        model: requestedModel,
        transport: 'ws',
        wsUrl: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tokenVal)}`,
        expiresAt: expireTime
      });
    }

    const data = await tokenRes.json();
    const tokenVal = data?.name || data?.token || '';
    if (!tokenVal) return res.status(502).json({ error: 'EMPTY_EPHEMERAL_TOKEN' });

    return res.status(200).json({
      token: tokenVal,
      model: requestedModel,
      transport: 'ws',
      wsUrl: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tokenVal)}`,
      expiresAt: expireTime
    });
  } catch (err) {
    return res.status(500).json({ error: 'LIVE_TOKEN_ERROR', detail: String(err?.message || err) });
  }
}
