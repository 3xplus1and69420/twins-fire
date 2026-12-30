// TWINS FIRE — Gate de Login por invitación + Panel de Administración

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short' });
  } catch {
    return '—';
  }
}

function formatInviteCode(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (clean.length <= 2) return clean;
  if (clean.length <= 6) return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  return `${clean.slice(0, 2)}-${clean.slice(2, 6)}-${clean.slice(6)}`;
}

function normalizeInviteOnSubmit(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 8 && !clean.startsWith('TF')) return formatInviteCode('TF' + clean);
  return formatInviteCode(clean);
}

function bindInviteMask(inp) {
  if (!inp) return;
  const apply = () => {
    const prevEnd = inp.selectionStart ?? inp.value.length;
    const prevLen = inp.value.length;
    const next = formatInviteCode(inp.value);
    if (inp.value !== next) {
      inp.value = next;
      const diff = next.length - prevLen;
      const pos = Math.max(0, Math.min(next.length, prevEnd + (diff > 0 ? diff : 0)));
      try { inp.setSelectionRange(pos, pos); } catch {}
    }
  };
  inp.addEventListener('input', apply);
  inp.addEventListener('paste', () => setTimeout(apply, 0));
}

export function renderAuthGate({
  root, esc, pendingCode, codeAuthEnabled = false, onCodeLogin, onLogin, busy, errorMsg
}) {
  root.classList.remove('hidden');
  root.innerHTML = `
    <div class="auth-card" role="region" aria-label="Acceso a Twins Fire con código y contraseña">
      <div class="auth-brand">
        <img src="./assets/logo.svg" alt="Twins Fire">
        <div>
          <div class="brand-title" style="font-size:24px">TWINS FIRE</div>
          <div class="small muted">Acceso privado · código y contraseña</div>
        </div>
      </div>

      <form id="codeAuthForm" class="stack" style="gap:12px" novalidate>
        <label class="field">Código de acceso
          <input id="authCode" type="text" class="mono" maxlength="12" autocapitalize="characters" spellcheck="false" style="text-transform:uppercase;letter-spacing:0.08em;font-size:17px;text-align:center" placeholder="TF-XXXX-XXXX" value="${esc(formatInviteCode(pendingCode || ''))}" autocomplete="off" required>
          <span class="small dim" style="text-transform:none;letter-spacing:0;margin-top:2px">Escribe corrido; los guiones se ponen solos.</span>
        </label>

        <label class="field">Contraseña
          <div class="row" style="gap:6px;flex-wrap:nowrap">
            <input id="authCodePassword" type="password" autocomplete="current-password" placeholder="Mínimo 6 caracteres" style="flex:1;min-height:44px" required>
            <button type="button" class="btn btn-sm btn-ghost" id="toggleCodePass" style="min-height:44px;min-width:60px" aria-label="Mostrar u ocultar contraseña">Ver</button>
          </div>
          <span class="small dim" style="text-transform:none;letter-spacing:0;margin-top:2px">Si el código es nuevo, esa será tu contraseña.</span>
        </label>

        <label class="field">Alias (opcional, solo la primera vez)
          <input id="authAlias" type="text" maxlength="40" autocomplete="nickname" placeholder="Ej. Cooper">
        </label>

        ${!codeAuthEnabled ? `
          <div class="small" style="padding:9px 11px;border-radius:var(--radius-block);border:1px solid var(--border-strong);background:var(--bg-grouped);color:var(--text-secondary)">
            Falta activar <strong>SUPABASE_SERVICE_ROLE_KEY</strong> (o <strong>SUPABASE_SECRET_KEY</strong>) en Vercel para habilitar el acceso directo sin correo.
          </div>
        ` : ''}

        ${errorMsg ? `<div class="auth-error" role="alert">${esc(errorMsg)}</div>` : ''}

        <button type="submit" class="btn btn-primary" style="width:100%;min-height:46px" ${busy ? 'disabled' : ''}>
          ${busy ? 'Verificando…' : 'Entrar'}
        </button>
      </form>

      <p class="small dim" style="margin:0;text-align:center">
        Sin correos ni links de confirmación. Usa el mismo código y contraseña en PC y Android.
      </p>

      ${!codeAuthEnabled ? `
        <details style="margin-top:4px;border-top:1px solid var(--border-hairline);padding-top:10px">
          <summary class="small muted" style="cursor:pointer;text-align:center;list-style:none">Acceso temporal (cuentas ya creadas con correo)</summary>
          <form id="legacyLoginForm" class="stack" style="gap:10px;margin-top:10px" novalidate>
            <label class="field">Correo
              <input id="authEmail" type="email" autocomplete="email" placeholder="tu@correo.com" required>
            </label>
            <label class="field">Contraseña
              <input id="authPassword" type="password" autocomplete="current-password" placeholder="••••••" required>
            </label>
            <button type="submit" class="btn btn-ghost" style="width:100%;min-height:44px" ${busy ? 'disabled' : ''}>Iniciar sesión temporal</button>
          </form>
        </details>
      ` : ''}
    </div>
  `;

  bindInviteMask(root.querySelector('#authCode'));
  root.querySelector('#toggleCodePass')?.addEventListener('click', (e) => {
    const inp = root.querySelector('#authCodePassword');
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? 'Ocultar' : 'Ver';
  });
  root.querySelector('#codeAuthForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = normalizeInviteOnSubmit(root.querySelector('#authCode')?.value || '');
    const password = root.querySelector('#authCodePassword')?.value || '';
    const alias = root.querySelector('#authAlias')?.value.trim() || '';
    onCodeLogin?.({ code, password, alias });
  });
  root.querySelector('#legacyLoginForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = root.querySelector('#authEmail')?.value.trim() || '';
    const password = root.querySelector('#authPassword')?.value || '';
    onLogin?.({ email, password });
  });
}

export function renderAccessStatusGate({
  root, esc, access, pendingCode, busy, errorMsg, onRedeem, onSignOut
}) {
  root.classList.remove('hidden');
  const revoked = access?.status === 'revoked';
  root.innerHTML = `
    <div class="auth-card" role="region" aria-label="Estado de acceso">
      <div class="auth-brand">
        <img src="./assets/logo.svg" alt="Twins Fire">
        <div>
          <div class="brand-title" style="font-size:22px">TWINS FIRE</div>
          <div class="small muted">${esc(access?.email || '')}</div>
        </div>
      </div>

      ${revoked ? `
        <div class="auth-error" role="alert">
          <strong>Acceso suspendido.</strong><br>
          El administrador desactivó esta cuenta. Si crees que es un error, avísale para que te reactive.
        </div>
        <button class="btn btn-ghost" style="width:100%;min-height:46px" id="gateLogoutBtn">Cerrar sesión</button>
      ` : `
        <p class="muted" style="margin:0">Tu correo está registrado, pero aún necesitas canjear un código de invitación de un solo uso para entrar.</p>
        <form id="redeemForm" class="stack" style="gap:12px">
          <label class="field">Tu alias / nombre
            <input id="redeemAlias" type="text" maxlength="40" value="${esc(access?.display_name && access.display_name !== 'Agente' ? access.display_name : '')}" placeholder="Ej. Carlos">
          </label>
          <label class="field">Código de invitación
            <input id="redeemCode" type="text" class="mono" maxlength="12" autocapitalize="characters" spellcheck="false" style="text-transform:uppercase;letter-spacing:0.08em" value="${esc(formatInviteCode(pendingCode || ''))}" placeholder="TF-XXXX-XXXX" required>
            <span class="small dim" style="text-transform:none;letter-spacing:0;margin-top:2px">Escribe corrido; los guiones se añaden solos.</span>
          </label>
          ${errorMsg ? `<div class="auth-error" role="alert">${esc(errorMsg)}</div>` : ''}
          <button type="submit" class="btn btn-primary" style="width:100%;min-height:46px" ${busy ? 'disabled' : ''}>
            ${busy ? 'Validando…' : 'Activar acceso'}
          </button>
        </form>
        <button class="btn btn-ghost" style="width:100%;min-height:44px" id="gateLogoutBtn">Cerrar sesión</button>
      `}
    </div>
  `;

  bindInviteMask(root.querySelector('#redeemCode'));
  root.querySelector('#gateLogoutBtn')?.addEventListener('click', onSignOut);
  root.querySelector('#redeemForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = normalizeInviteOnSubmit(root.querySelector('#redeemCode')?.value || '');
    const alias = root.querySelector('#redeemAlias')?.value.trim() || '';
    onRedeem({ code, alias });
  });
}

export function renderAdminView({
  mainEl, esc, invites, members, myUserId, loading,
  onRefresh, onGenerateInvite, onRevokeInvite, onCopyInvite, onShareInvite,
  onToggleStatus, onRemoveMember
}) {
  const nowMs = Date.now();
  const activeCount = members.filter((m) => m.status === 'active').length;
  const revokedCount = members.filter((m) => m.status === 'revoked').length;
  const freeInvites = invites.filter((i) => !i.used_at && !i.revoked_at && (!i.expires_at || new Date(i.expires_at).getTime() > nowMs)).length;

  const inviteStatus = (inv) => {
    if (inv.used_at) return { label: 'Usado', cls: 'pine' };
    if (inv.revoked_at) return { label: 'Revocado', cls: 'danger-badge' };
    if (inv.expires_at && new Date(inv.expires_at).getTime() <= nowMs) return { label: 'Vencido', cls: 'amber' };
    return { label: 'Disponible', cls: 'crimson' };
  };

  mainEl.innerHTML = `
    <div class="view-header">
      <div>
        <h1 class="view-title">Administración</h1>
        <p class="view-sub">Códigos de un solo uso y control de quién entra o sale de Twins Fire.</p>
      </div>
      <button class="btn btn-ghost" id="adminRefreshBtn">${loading ? 'Actualizando…' : 'Actualizar'}</button>
    </div>

    <div class="grid-3 admin-kpi-row" style="margin-bottom:16px">
      <div class="card admin-kpi">
        <span class="small muted">Usuarios activos</span>
        <strong class="tabular">${activeCount}</strong>
      </div>
      <div class="card admin-kpi">
        <span class="small muted">Códigos libres</span>
        <strong class="tabular">${freeInvites}</strong>
      </div>
      <div class="card admin-kpi">
        <span class="small muted">Suspendidos</span>
        <strong class="tabular">${revokedCount}</strong>
      </div>
    </div>

    <div class="grid-2" style="align-items:start">
      <section class="card stack">
        <div class="card-title"><span>Códigos de un solo uso</span><span class="badge crimson">${invites.length} total</span></div>
        <form id="genInviteForm" class="stack" style="gap:10px">
          <label class="field">Para quién es (nota opcional)
            <input id="invNote" type="text" maxlength="80" placeholder="Ej. Néstor">
          </label>
          <div class="row" style="gap:8px;align-items:end">
            <label class="field" style="flex:1">Vigencia
              <select id="invExpiry">
                <option value="7">7 días</option>
                <option value="30">30 días</option>
                <option value="0">Sin vencer</option>
              </select>
            </label>
            <button type="submit" class="btn btn-primary" style="min-height:44px">+ Generar código</button>
          </div>
        </form>

        <div class="stack" style="gap:8px;margin-top:6px">
          ${invites.length ? invites.map((inv) => {
            const st = inviteStatus(inv);
            const free = !inv.used_at && !inv.revoked_at && (!inv.expires_at || new Date(inv.expires_at).getTime() > nowMs);
            return `
              <div class="code-row">
                <div style="min-width:0;flex:1">
                  <div class="row" style="gap:8px;align-items:center">
                    <span class="mono code-pill tabular">${esc(inv.code)}</span>
                    <span class="badge ${st.cls}">${st.label}${inv.grants_role === 'admin' ? ' · Admin' : ''}</span>
                  </div>
                  <div class="small muted" style="margin-top:4px">
                    ${inv.note ? `<strong>${esc(inv.note)}</strong> · ` : ''}
                    ${inv.used_at
                      ? `Usado por ${esc(inv.used_by_email || 'usuario')} (${fmtDate(inv.used_at)})`
                      : (inv.expires_at ? `Vence ${fmtDate(inv.expires_at)}` : 'No vence hasta usarse')}
                  </div>
                </div>
                ${free ? `
                  <div class="row" style="gap:6px;flex-wrap:nowrap">
                    <button class="btn btn-sm btn-ghost" data-copy-inv="${esc(inv.code)}" aria-label="Copiar ${esc(inv.code)}">Copiar</button>
                    <button class="btn btn-sm btn-amber" data-share-inv="${esc(inv.code)}" data-share-note="${esc(inv.note || '')}" aria-label="Compartir ${esc(inv.code)}">Enviar</button>
                    <button class="btn btn-sm btn-danger" data-revoke-inv="${esc(inv.id)}" aria-label="Revocar ${esc(inv.code)}">✕</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('') : '<div class="empty small">Genera tu primer código para invitar a un amigo.</div>'}
        </div>
      </section>

      <section class="card stack">
        <div class="card-title"><span>Usuarios registrados</span><span class="badge">${members.length}</span></div>
        <div class="stack" style="gap:8px">
          ${members.length ? members.map((m) => {
            const isMe = m.user_id === myUserId;
            const badgeCls = m.status === 'active' ? (m.role === 'admin' ? 'crimson' : 'pine') : 'danger-badge';
            const badgeLabel = m.status === 'active' ? (m.role === 'admin' ? 'Admin' : 'Activo') : (m.status === 'revoked' ? 'Suspendido' : 'Sin código');
            return `
              <div class="member-row">
                <div style="min-width:0;flex:1">
                  <div class="row" style="gap:8px;align-items:center">
                    <strong>${esc(m.display_name)}</strong>
                    <span class="badge ${badgeCls}">${badgeLabel}</span>
                    ${isMe ? '<span class="small dim">(tú)</span>' : ''}
                  </div>
                  <div class="small muted">${esc(m.email)}</div>
                  <div class="small dim tabular" style="margin-top:2px">
                    ${m.sessions_count || 0} ses. · Últ. entreno: ${m.last_workout_date ? esc(m.last_workout_date) : 'sin datos'}${m.invite_code ? ` · Código ${esc(m.invite_code)}` : ''}
                  </div>
                </div>
                ${!isMe ? `
                  <div class="row" style="gap:6px;flex-wrap:nowrap">
                    ${m.status === 'active'
                      ? `<button class="btn btn-sm btn-ghost" data-toggle-mem="${esc(m.user_id)}" data-next-status="revoked" data-mem-name="${esc(m.display_name)}">Suspender</button>`
                      : `<button class="btn btn-sm btn-primary" data-toggle-mem="${esc(m.user_id)}" data-next-status="active" data-mem-name="${esc(m.display_name)}">Reactivar</button>`}
                    <button class="btn btn-sm btn-danger" data-del-mem="${esc(m.user_id)}" data-mem-name="${esc(m.display_name)}" aria-label="Quitar acceso a ${esc(m.display_name)}">Quitar</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('') : '<div class="empty small">Aún no hay usuarios registrados.</div>'}
        </div>
        <div class="small dim">Por privacidad, aquí solo ves estado de acceso y cantidad de sesiones — nunca las comidas privadas de cada usuario.</div>
      </section>
    </div>
  `;

  mainEl.querySelector('#adminRefreshBtn')?.addEventListener('click', onRefresh);
  mainEl.querySelector('#genInviteForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const note = mainEl.querySelector('#invNote')?.value.trim() || '';
    const days = Number(mainEl.querySelector('#invExpiry')?.value || 0);
    onGenerateInvite({ note, expiresDays: days > 0 ? days : null });
  });
  mainEl.querySelectorAll('[data-copy-inv]').forEach((b) => b.addEventListener('click', () => onCopyInvite(b.dataset.copyInv)));
  mainEl.querySelectorAll('[data-share-inv]').forEach((b) => b.addEventListener('click', () => onShareInvite(b.dataset.shareInv, b.dataset.shareNote)));
  mainEl.querySelectorAll('[data-revoke-inv]').forEach((b) => b.addEventListener('click', () => onRevokeInvite(b.dataset.revokeInv)));
  mainEl.querySelectorAll('[data-toggle-mem]').forEach((b) => b.addEventListener('click', () => onToggleStatus(b.dataset.toggleMem, b.dataset.nextStatus, b.dataset.memName)));
  mainEl.querySelectorAll('[data-del-mem]').forEach((b) => b.addEventListener('click', () => onRemoveMember(b.dataset.delMem, b.dataset.memName)));
}
