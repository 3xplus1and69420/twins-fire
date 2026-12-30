// Vercel Serverless Function — Login y registro EXCLUSIVAMENTE por código (TF-XXXX-XXXX) + contraseña
// Cero correos ni enlaces de confirmación Gmail.
// Acepta SUPABASE_SERVICE_ROLE_KEY (JWT legacy) o SUPABASE_SECRET_KEY (sb_secret_*) en Vercel; jamás se expone al cliente.
import crypto from 'node:crypto';

const RATE_BUCKETS = new Map();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 5 * 60 * 1000;

function checkRate(key) {
  const now = Date.now();
  const prev = (RATE_BUCKETS.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (prev.length >= MAX_ATTEMPTS) return false;
  prev.push(now);
  RATE_BUCKETS.set(key, prev);
  return true;
}

function normalizeCode(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const full = clean.length === 8 && !clean.startsWith('TF') ? `TF${clean}` : clean;
  if (full.length !== 10 || !full.startsWith('TF')) return '';
  return `${full.slice(0, 2)}-${full.slice(2, 6)}-${full.slice(6, 10)}`;
}

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function makeAdminHeaders(serviceKey) {
  if (serviceKey.startsWith('sb_secret_')) {
    return { 'Content-Type': 'application/json', 'apikey': serviceKey };
  }
  return {
    'Content-Type': 'application/json',
    'apikey': serviceKey,
    'Authorization': `Bearer ${serviceKey}`
  };
}

export default async function handler(req, res) {
  const sbUrl = process.env.SUPABASE_URL || 'https://warbgiixkzensssrasoz.supabase.co';
  const sbAnon = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_AhYHV5vLb5LrAYrv6JvGZA_LANkqVLi';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';

  // GET informa si el login directo por código+contraseña ya está activo (sin exponer secretos)
  if (req.method === 'GET') {
    return res.status(200).json({ codeAuthEnabled: Boolean(serviceKey) });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!serviceKey) {
    return res.status(503).json({
      error: 'CODE_AUTH_NOT_CONFIGURED',
      message: 'Falta agregar SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_SECRET_KEY) en Vercel → Environment Variables.'
    });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.status(400).json({ error: 'INVALID_JSON', message: 'Solicitud inválida.' });
  }

  const code = normalizeCode(body.code);
  const password = String(body.password || '');
  const alias = String(body.alias || '').trim().slice(0, 40);

  if (!code) {
    return res.status(400).json({ error: 'INVALID_FORMAT', message: 'El código debe tener formato TF-XXXX-XXXX.' });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: 'INVALID_PASSWORD', message: 'La contraseña debe tener al menos 6 caracteres.' });
  }

  const ip = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || 'local';
  const codeDigest = hashCode(code).slice(0, 12);
  if (!checkRate(`ip:${ip}`) || !checkRate(`code:${codeDigest}`)) {
    return res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Demasiados intentos seguidos. Espera 5 minutos e intenta de nuevo.'
    });
  }

  const adminHeaders = makeAdminHeaders(serviceKey);

  try {
    // 1. Buscar el código en invite_codes
    const qRes = await fetch(`${sbUrl}/rest/v1/invite_codes?code=eq.${encodeURIComponent(code)}&select=*&limit=1`, {
      headers: adminHeaders
    });
    if (!qRes.ok) {
      return res.status(502).json({ error: `DB_LOOKUP_${qRes.status}`, message: 'No se pudo consultar el código en la base de datos.' });
    }
    const rows = await qRes.json();
    const inv = rows?.[0];
    if (!inv) {
      return res.status(401).json({ error: 'CODE_INVALID', message: 'Código no válido. Revisa que esté bien escrito.' });
    }
    if (inv.revoked_at) {
      return res.status(403).json({ error: 'CODE_REVOKED', message: 'Este código fue revocado por el administrador.' });
    }
    if (!inv.used_by && inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now()) {
      return res.status(403).json({ error: 'CODE_EXPIRED', message: 'Este código venció. Pide uno nuevo al administrador.' });
    }

    let userId = inv.used_by || '';
    let userEmail = inv.used_by_email || '';
    let isNew = false;

    if (userId) {
      // Caso B: Cuenta existente — verificar membresía activa (funciona tanto para cuentas previas como nuevas)
      const mRes = await fetch(`${sbUrl}/rest/v1/app_members?user_id=eq.${encodeURIComponent(userId)}&select=user_id,email,display_name,role,status&limit=1`, {
        headers: adminHeaders
      });
      const members = mRes.ok ? await mRes.json() : [];
      const member = members?.[0];
      if (!member || member.status !== 'active') {
        return res.status(403).json({ error: 'ACCESS_REVOKED', message: 'Acceso suspendido por el administrador.' });
      }
      userEmail = member.email || userEmail;
      if (!userEmail) {
        return res.status(502).json({ error: 'MISSING_ACCOUNT', message: 'No se encontró la cuenta asociada a este código.' });
      }
    } else {
      // Caso A: Primer uso del código — crear cuenta al instante con la contraseña elegida (SIN correo ni Gmail)
      isNew = true;
      userEmail = `tf_${codeDigest}@code.twinsfire.local`;
      const displayName = alias || inv.note || 'Agente';

      const uRes = await fetch(`${sbUrl}/auth/v1/admin/users`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          email: userEmail,
          password,
          email_confirm: true,
          user_metadata: { display_name: displayName, code_auth: true }
        })
      });
      const uData = await uRes.json().catch(() => ({}));
      if (!uRes.ok || !uData?.id) {
        return res.status(502).json({ error: 'USER_CREATE_FAILED', message: uData?.msg || uData?.message || 'No se pudo crear tu acceso.' });
      }
      userId = uData.id;

      // Registrar membresía activa y marcar el código como usado por esta cuenta
      const memRes = await fetch(`${sbUrl}/rest/v1/app_members`, {
        method: 'POST',
        headers: { ...adminHeaders, 'Prefer': 'resolution=merge-duplicates' },
        body: JSON.stringify({
          user_id: userId,
          email: userEmail,
          display_name: displayName,
          role: inv.grants_role || 'member',
          status: 'active',
          invite_code: code
        })
      });
      if (!memRes.ok) {
        return res.status(502).json({ error: 'MEMBER_CREATE_FAILED', message: 'No se pudo activar la membresía del código.' });
      }

      const patchRes = await fetch(`${sbUrl}/rest/v1/invite_codes?id=eq.${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({
          used_by: userId,
          used_by_email: userEmail,
          used_at: new Date().toISOString()
        })
      });
      if (!patchRes.ok) {
        return res.status(502).json({ error: 'CODE_MARK_FAILED', message: 'No se pudo registrar el uso del código.' });
      }
    }

    // 2. Autenticar contra Supabase Auth con contraseña (sin enviar jamás correos ni exponer email al cliente)
    const loginRes = await fetch(`${sbUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': sbAnon },
      body: JSON.stringify({ email: userEmail, password })
    });
    const session = await loginRes.json().catch(() => ({}));
    if (!loginRes.ok || !session?.access_token || !session?.refresh_token) {
      return res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: isNew
          ? 'Se creó la cuenta pero no se pudo iniciar sesión. Intenta entrar de nuevo.'
          : 'Contraseña incorrecta para este código.'
      });
    }

    return res.status(200).json({
      isNew,
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user: session.user
    });
  } catch (err) {
    return res.status(500).json({ error: 'CODE_AUTH_ERROR', message: String(err?.message || err) });
  }
}
