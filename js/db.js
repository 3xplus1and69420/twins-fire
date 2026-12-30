// Offline-first persistence (IndexedDB with localStorage fallback)

const DB_NAME = 'sycamore_db';
const DB_VER = 1;
const STORE = 'kv';
const LS_PREFIX = 'sycamore_v1_';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  if (!('indexedDB' in window)) return Promise.resolve(null);
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function dbGet(key, fallback = null) {
  const db = await openDB();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
        req.onerror = () => resolve(readLS(key, fallback));
      } catch {
        resolve(readLS(key, fallback));
      }
    });
  }
  return readLS(key, fallback);
}

export async function dbSet(key, value) {
  const db = await openDB();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(writeLS(key, value));
      } catch {
        resolve(writeLS(key, value));
      }
    });
  }
  return writeLS(key, value);
}

export async function dbClear() {
  const db = await openDB();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch { resolve(); }
    });
  }
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(LS_PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch {}
}

function readLS(key, fallback) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function writeLS(key, value) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DAY_FULL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayDayIndex() {
  // 0 = Lun .. 6 = Dom
  const js = new Date().getDay();
  return js === 0 ? 6 : js - 1;
}

export function defaultState() {
  return {
    profile: {
      name: 'Agente',
      sex: null,
      age: null,
      heightCm: null,
      weightKg: null,
      goal: 'recomp',
      level: 'intermediate',
      unit: 'kg',
      equipment: ['machine', 'barbell', 'dumbbell', 'calisthenics', 'cardio'],
      injuries: [],
      glassOpacity: 0.44,
      schedule: [
        { active: true,  minutes: 50, energy: 'high' }, // Lun
        { active: true,  minutes: 40, energy: 'mid'  }, // Mar
        { active: false, minutes: 20, energy: 'low'  }, // Mié
        { active: true,  minutes: 50, energy: 'high' }, // Jue
        { active: true,  minutes: 35, energy: 'mid'  }, // Vie
        { active: true,  minutes: 45, energy: 'high' }, // Sáb
        { active: false, minutes: 0,  energy: 'low'  }  // Dom
      ]
    },
    weightLog: [],
    routine: null,
    specialOverride: null,
    workouts: [],
    meals: [],
    customFoods: [],
    muscleFatigue: {},
    water: {},
    cloud: {
      url: 'https://warbgiixkzensssrasoz.supabase.co',
      anonKey: 'sb_publishable_AhYHV5vLb5LrAYrv6JvGZA_LANkqVLi',
      lastSync: null
    }
  };
}
