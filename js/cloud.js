// Adaptador real Supabase (Auth + Sync PC↔Android + Ligas privadas).
// Lazy-loaded solo cuando el usuario introduce su Project URL + Anon Key (0 KB en modo local).

let client = null;
let loadedKey = '';

export function isConfigured(cloud) {
  return Boolean(cloud && cloud.url && cloud.anonKey && cloud.url.startsWith('https://'));
}

async function getClient(cloud) {
  if (!isConfigured(cloud)) throw new Error('Supabase no está configurado aún.');
  const sig = `${cloud.url}|${cloud.anonKey}`;
  if (client && loadedKey === sig) return client;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  client = createClient(cloud.url.trim(), cloud.anonKey.trim(), {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  loadedKey = sig;
  return client;
}

export async function getSession(cloud) {
  if (!isConfigured(cloud)) return null;
  const sb = await getClient(cloud);
  const { data } = await sb.auth.getSession();
  return data.session || null;
}

export async function signUp(cloud, email, password, displayName) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/`,
      data: { display_name: displayName || 'Agente' }
    }
  });
  if (error) throw error;
  return data;
}

export async function signIn(cloud, email, password) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data;
}

export async function checkCodeAuthEnabled() {
  try {
    const res = await fetch('/api/code-auth');
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.codeAuthEnabled);
  } catch {
    return false;
  }
}

export async function signInWithCode(cloud, code, password, alias = '') {
  const res = await fetch('/api/code-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, password, alias })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token || !data?.refresh_token) {
    throw new Error(data?.message || data?.error || 'Código o contraseña inválidos.');
  }
  const sb = await getClient(cloud);
  const { data: setRes, error } = await sb.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token
  });
  if (error) throw error;
  return { session: setRes.session, isNew: Boolean(data.isNew) };
}

export async function signOut(cloud) {
  const sb = await getClient(cloud);
  await sb.auth.signOut();
}

export async function syncAll(state, streak) {
  const sb = await getClient(state.cloud);
  const { data: sessionData } = await sb.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) throw new Error('Inicia sesión para sincronizar.');

  // 1. Perfil (incluye onboarding_version para re-onboarding único de cuentas existentes)
  {
    const { error } = await sb.from('profiles').upsert({
      id: user.id,
      display_name: state.profile.name || 'Agente',
      weight_kg: Number(state.profile.weightKg) || 75,
      goal: state.profile.goal || 'recomp',
      streak_days: streak || 0,
      onboarding_version: Number(state.profile.onboardingVersion) || 0,
      updated_at: new Date().toISOString()
    });
    if (error) throw error;
  }

  // Leer onboarding_version remoto más reciente (si se completó en otro dispositivo)
  let remoteOnboardingVersion = 0;
  try {
    const { data: profRow } = await sb.from('profiles').select('onboarding_version').eq('id', user.id).maybeSingle();
    remoteOnboardingVersion = Number(profRow?.onboarding_version) || 0;
  } catch {}

  // 2. Routine + specialOverride sync (pull-first para no sobrescribir datos más recientes entre PC ↔ Android)
  const { data: remoteR, error: rErr } = await sb.from('routines').select('payload,updated_at').maybeSingle();
  if (rErr) throw rErr;
  const localObTs = state.routine?.meta?.onboardingProfile?.onboardingUpdatedAt || '';
  const remoteObTs = remoteR?.payload?.meta?.onboardingProfile?.onboardingUpdatedAt || '';
  const useRemoteRoutine = Boolean(
    remoteR?.payload && (
      !state.routine
      || (remoteObTs && !localObTs)
      || (remoteObTs && localObTs && remoteObTs > localObTs)
      || (!localObTs && !remoteObTs && remoteR.updated_at && (!state.routine.createdAt || remoteR.updated_at > state.routine.createdAt))
    )
  );
  const mergedRoutine = useRemoteRoutine ? remoteR.payload : state.routine;
  const remoteSp = remoteR?.payload?.meta?.specialOverride || null;
  const localSp = state.specialOverride || null;
  const mergedSpecial = (remoteSp && (!localSp || (remoteSp.createdAt || '') > (localSp.createdAt || '')))
    ? remoteSp
    : localSp;
  if ((!useRemoteRoutine && state.routine) || mergedSpecial) {
    const payloadToSave = mergedRoutine
      ? { ...mergedRoutine, meta: { ...(mergedRoutine.meta || {}), specialOverride: mergedSpecial || null } }
      : { createdAt: new Date().toISOString(), days: [], meta: { specialOverride: mergedSpecial } };
    const { error } = await sb.from('routines').upsert({
      user_id: user.id,
      payload: payloadToSave,
      updated_at: new Date().toISOString()
    });
    if (error) throw error;
  }

  // 3. Push workouts (últimos 120)
  if (state.workouts.length) {
    const rows = state.workouts.slice(-120).map((w) => ({
      id: w.id,
      user_id: user.id,
      date: w.date,
      label: w.label || 'Sesión',
      duration_min: Math.round(w.durationMin || 0),
      total_volume: Math.round((w.totalVolume || 0) * 10) / 10,
      cardio_min: Math.round(w.cardioMin || 0),
      sets_completed: w.setsCompleted || 0,
      exercises: w.exercises || [],
      updated_at: w.updatedAt || new Date().toISOString()
    }));
    const { error } = await sb.from('workouts').upsert(rows);
    if (error) throw error;
  }

  // 4. Push meals (últimas 200)
  if (state.meals.length) {
    const mRows = state.meals.slice(-200).map((m) => ({
      id: m.id,
      user_id: user.id,
      date: m.date,
      meal_type: m.mealType || 'Comida',
      kcal: Math.round(m.kcal || 0),
      protein_g: Math.round((m.p || 0) * 10) / 10,
      carbs_g: Math.round((m.c || 0) * 10) / 10,
      fat_g: Math.round((m.g || 0) * 10) / 10,
      payload: m,
      updated_at: m.updatedAt || new Date().toISOString()
    }));
    const { error } = await sb.from('meals').upsert(mRows);
    if (error) throw error;
  }

  // 5. Pull merge workouts & meals desde otros dispositivos (Android ↔ PC)
  const { data: remoteW, error: wErr } = await sb.from('workouts').select('*').order('date', { ascending: true }).limit(200);
  if (wErr) throw wErr;
  const wMap = new Map(state.workouts.map((w) => [w.id, w]));
  for (const rw of remoteW || []) {
    const local = wMap.get(rw.id);
    if (!local || (rw.updated_at && (!local.updatedAt || rw.updated_at > local.updatedAt))) {
      wMap.set(rw.id, {
        id: rw.id,
        date: rw.date,
        label: rw.label,
        durationMin: rw.duration_min,
        totalVolume: Number(rw.total_volume) || 0,
        cardioMin: rw.cardio_min || 0,
        setsCompleted: rw.sets_completed || 0,
        exercises: rw.exercises || [],
        updatedAt: rw.updated_at
      });
    }
  }

  const { data: remoteM, error: mErr } = await sb.from('meals').select('*').order('date', { ascending: true }).limit(300);
  if (mErr) throw mErr;
  const mMap = new Map(state.meals.map((m) => [m.id, m]));
  for (const rm of remoteM || []) {
    const local = mMap.get(rm.id);
    if (!local || (rm.updated_at && (!local.updatedAt || rm.updated_at > local.updatedAt))) {
      mMap.set(rm.id, rm.payload || {
        id: rm.id,
        date: rm.date,
        mealType: rm.meal_type,
        kcal: rm.kcal,
        p: Number(rm.protein_g) || 0,
        c: Number(rm.carbs_g) || 0,
        g: Number(rm.fat_g) || 0,
        items: [],
        updatedAt: rm.updated_at
      });
    }
  }

  return {
    workouts: [...wMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    meals: [...mMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    routine: mergedRoutine?.days?.length ? mergedRoutine : null,
    specialOverride: mergedSpecial || null,
    onboardingVersion: Math.max(Number(state.profile.onboardingVersion) || 0, remoteOnboardingVersion),
    lastSync: new Date().toISOString()
  };
}

export async function getAccessToken(cloud) {
  if (!isConfigured(cloud)) return '';
  const sb = await getClient(cloud);
  const { data } = await sb.auth.getSession();
  return data.session?.access_token || '';
}

export async function getMyAccess(cloud) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('get_my_access');
  if (error) throw error;
  return data;
}

export async function redeemInviteCode(cloud, code, displayName) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('redeem_invite_code', {
    p_code: code,
    p_display_name: displayName || null
  });
  if (error) throw error;
  return data;
}

export async function adminListInvites(cloud) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_list_invites');
  if (error) throw error;
  return data || [];
}

export async function adminGenerateInvite(cloud, note = '', expiresDays = null) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_generate_invite', {
    p_note: note,
    p_expires_days: expiresDays ? Number(expiresDays) : null
  });
  if (error) throw error;
  return data;
}

export async function adminRevokeInvite(cloud, id) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_revoke_invite', { p_id: id });
  if (error) throw error;
  return data;
}

export async function adminListMembers(cloud) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_list_members');
  if (error) throw error;
  return data || [];
}

export async function adminSetMemberStatus(cloud, userId, status) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_set_member_status', {
    p_user_id: userId,
    p_status: status
  });
  if (error) throw error;
  return data;
}

export async function adminRemoveMember(cloud, userId, wipeData = false) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('admin_remove_member', {
    p_user_id: userId,
    p_wipe_data: Boolean(wipeData)
  });
  if (error) throw error;
  return data;
}

export async function listMyLeagues(cloud) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.from('leagues').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createLeague(cloud, name) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('create_league', { p_name: name });
  if (error) throw error;
  return data;
}

export async function joinLeagueByCode(cloud, code) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('join_league_by_code', { p_code: code });
  if (error) throw error;
  return data;
}

export async function getLeaderboard(cloud, leagueId, days = 7) {
  const sb = await getClient(cloud);
  const { data, error } = await sb.rpc('get_league_leaderboard', { p_league_id: leagueId, p_days: days });
  if (error) throw error;
  return data || [];
}
