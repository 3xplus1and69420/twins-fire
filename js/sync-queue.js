// Cola offline-first de sincronización en segundo plano (IndexedDB + reintentos seguros)
import { dbGet, dbSet } from './db.js';

function queueKey(uid) {
  return uid ? `syncQueue:${uid}` : 'syncQueue';
}

export async function getSyncQueue(uid) {
  const list = await dbGet(queueKey(uid), []);
  return Array.isArray(list) ? list : [];
}

export async function getPendingSyncCount(uid) {
  const list = await getSyncQueue(uid);
  return list.length;
}

export async function enqueueSync(uid, entity = 'state') {
  const list = await getSyncQueue(uid);
  const now = new Date().toISOString();
  const idx = list.findIndex((x) => x.entity === entity);
  if (idx >= 0) {
    list[idx].updatedAt = now;
  } else {
    list.push({
      id: `sq_${Date.now().toString(36)}`,
      entity,
      updatedAt: now,
      retries: 0
    });
  }
  await dbSet(queueKey(uid), list);
  return list.length;
}

export async function clearSyncQueue(uid) {
  await dbSet(queueKey(uid), []);
}

export async function flushSyncQueue(uid, syncFn) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { flushed: false, pending: await getPendingSyncCount(uid) };
  const list = await getSyncQueue(uid);
  if (!list.length) return { flushed: true, pending: 0 };
  try {
    await syncFn();
    await clearSyncQueue(uid);
    return { flushed: true, pending: 0 };
  } catch (err) {
    const next = list.map((item) => ({ ...item, retries: (item.retries || 0) + 1 })).slice(-10);
    await dbSet(queueKey(uid), next);
    return { flushed: false, pending: next.length, error: err?.message || String(err) };
  }
}
