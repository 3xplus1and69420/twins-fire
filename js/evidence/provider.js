// EvidenceProvider v3 — Capa unificada de evidencia científica verificable
// Conecta: (1) Índice local offline con citas reales + (2) PubMed/NCBI (/api/pubmed)
// + (3) Europe PMC (/api/europepmc) + (4) USDA FoodData Central (/api/nutrition-fdc)
import { searchEvidenceBase as searchLocalRag } from '../voice/evidence-rag.js';

let commercialClinicalAdapter = null;

export function registerCommercialEvidenceAdapter(adapter) {
  commercialClinicalAdapter = typeof adapter?.search === 'function' ? adapter : null;
}

export async function queryLivePubMed(query, max = 3) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const url = `/api/pubmed?q=${encodeURIComponent(query)}&max=${Math.max(1, Math.min(5, max))}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.articles) ? data.articles.map((a) => ({
      id: `pmid_${a.pmid}`,
      title: a.title,
      authors: a.authors || '',
      journal: a.source || 'PubMed',
      year: a.year || '',
      code: a.pmid ? `PMID: ${a.pmid}` : '',
      domain: 'pubmed_live',
      summary: `${[a.authors, a.source, a.year].filter(Boolean).join(' · ')}.`,
      spoken: `En PubMed aparece "${a.title}", publicado en ${a.source || 'una revista médica'}.`,
      source: `${a.source || 'PubMed'} · ${a.year || ''}`.trim(),
      portal: a.url || `https://pubmed.ncbi.nlm.nih.gov/${a.pmid}/`
    })) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function queryEuropePMC(query, max = 3) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const url = `/api/europepmc?q=${encodeURIComponent(query)}&max=${Math.max(1, Math.min(5, max))}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.articles) ? data.articles.map((a) => ({
      id: `epmc_${a.id}`,
      title: a.title,
      authors: a.authors || '',
      journal: a.journal || 'Europe PMC',
      year: a.year || '',
      code: a.doi ? `DOI: ${a.doi}` : (a.pmid ? `PMID: ${a.pmid}` : a.pmcid || ''),
      citedByCount: a.citedByCount || 0,
      domain: 'europepmc_live',
      summary: `${[a.authors, a.journal, a.year].filter(Boolean).join(' · ')}${a.citedByCount ? ` · ${a.citedByCount} citas` : ''}.`,
      spoken: `En Europe PMC se encuentra "${a.title}" (${a.year || 's/f'}).`,
      source: `${a.journal || 'Europe PMC'} · ${a.year || ''}`.trim(),
      portal: a.url || 'https://europepmc.org/'
    })) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const USDA_CACHE_KEY = 'tf_usda_cache_v1';
const USDA_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const USDA_MAX_CACHED_QUERIES = 80;
const USDA_MAX_CACHED_DETAILS = 80;
let usdaSearchCtrl = null;

function readUsdaCache() {
  try {
    const raw = localStorage.getItem(USDA_CACHE_KEY);
    if (!raw) return { queries: {}, details: {} };
    const parsed = JSON.parse(raw);
    return {
      queries: parsed?.queries && typeof parsed.queries === 'object' ? parsed.queries : {},
      details: parsed?.details && typeof parsed.details === 'object' ? parsed.details : {}
    };
  } catch {
    return { queries: {}, details: {} };
  }
}

function writeUsdaCache(cache) {
  try {
    const qEntries = Object.entries(cache.queries || {}).sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0)).slice(0, USDA_MAX_CACHED_QUERIES);
    const dEntries = Object.entries(cache.details || {}).sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0)).slice(0, USDA_MAX_CACHED_DETAILS);
    localStorage.setItem(USDA_CACHE_KEY, JSON.stringify({
      queries: Object.fromEntries(qEntries),
      details: Object.fromEntries(dEntries)
    }));
  } catch {}
}

export async function searchUSDAFoods(query, max = 8) {
  const q = String(query || '').trim();
  if (q.length < 2) return { foods: [], usingDemoKey: false, cached: false, offline: false, error: null };
  const normKey = `${q.toLowerCase().replace(/\s+/g, ' ')}::${max}`;
  const cache = readUsdaCache();
  const hit = cache.queries[normKey];
  const isFresh = hit && Array.isArray(hit.foods) && (Date.now() - (hit.ts || 0)) < USDA_CACHE_TTL_MS;
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;

  if (isFresh) {
    return { foods: hit.foods, usingDemoKey: Boolean(hit.usingDemoKey), cached: true, offline, error: null };
  }
  if (offline) {
    if (hit && Array.isArray(hit.foods) && hit.foods.length) {
      return { foods: hit.foods, usingDemoKey: Boolean(hit.usingDemoKey), cached: true, offline: true, error: null };
    }
    return { foods: [], usingDemoKey: false, cached: false, offline: true, error: 'offline' };
  }

  if (usdaSearchCtrl) {
    try { usdaSearchCtrl.abort(); } catch {}
  }
  const ctrl = new AbortController();
  usdaSearchCtrl = ctrl;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 6500);
  try {
    const res = await fetch(`/api/nutrition-fdc?q=${encodeURIComponent(q)}&max=${max}`, { signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (hit && Array.isArray(hit.foods) && hit.foods.length) {
        return {
          foods: hit.foods,
          usingDemoKey: Boolean(hit.usingDemoKey),
          cached: true,
          offline: false,
          error: res.status === 429 ? 'rate_limited' : (data?.error || `HTTP_${res.status}`)
        };
      }
      return {
        foods: [],
        usingDemoKey: Boolean(data?.usingDemoKey),
        cached: false,
        offline: false,
        error: res.status === 429 ? 'rate_limited' : (data?.error || `HTTP_${res.status}`),
        status: res.status
      };
    }
    const foods = Array.isArray(data?.foods) ? data.foods : [];
    const usingDemoKey = Boolean(data?.usingDemoKey);
    if (foods.length) {
      cache.queries[normKey] = { foods, usingDemoKey, ts: Date.now() };
      writeUsdaCache(cache);
    }
    return { foods, usingDemoKey, cached: false, offline: false, error: null };
  } catch (err) {
    if (err?.name === 'AbortError' && !timedOut && usdaSearchCtrl !== ctrl) {
      return { foods: [], usingDemoKey: false, cached: false, offline: false, aborted: true, error: 'aborted' };
    }
    if (hit && Array.isArray(hit.foods) && hit.foods.length) {
      return { foods: hit.foods, usingDemoKey: Boolean(hit.usingDemoKey), cached: true, offline: false, error: 'timeout' };
    }
    return { foods: [], usingDemoKey: false, cached: false, offline: false, error: 'timeout' };
  } finally {
    clearTimeout(timer);
    if (usdaSearchCtrl === ctrl) usdaSearchCtrl = null;
  }
}

export async function getUSDAFoodDetail(fdcId) {
  const cleanId = String(fdcId || '').replace(/[^0-9]/g, '');
  if (!cleanId) return null;
  const cache = readUsdaCache();
  const hit = cache.details[cleanId];
  if (hit?.food && (Date.now() - (hit.ts || 0)) < USDA_CACHE_TTL_MS) {
    return hit.food;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return hit?.food || null;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`/api/nutrition-fdc?fdcId=${encodeURIComponent(cleanId)}`, { signal: ctrl.signal });
    if (!res.ok) return hit?.food || null;
    const data = await res.json().catch(() => ({}));
    if (!data?.food) return hit?.food || null;
    cache.details[cleanId] = { food: data.food, ts: Date.now() };
    writeUsdaCache(cache);
    return data.food;
  } catch {
    return hit?.food || null;
  } finally {
    clearTimeout(timer);
  }
}

// ==================== Open Food Facts ES/LatAm + Código de Barras + Caché Offline ====================
const OFF_CACHE_KEY = 'tf_off_cache_v1';
const OFF_MAX_QUERIES = 60;
const OFF_MAX_BARCODES = 60;
let offSearchCtrl = null;

function readOffCache() {
  try {
    const raw = localStorage.getItem(OFF_CACHE_KEY);
    if (!raw) return { queries: {}, barcodes: {} };
    const parsed = JSON.parse(raw);
    return {
      queries: parsed?.queries && typeof parsed.queries === 'object' ? parsed.queries : {},
      barcodes: parsed?.barcodes && typeof parsed.barcodes === 'object' ? parsed.barcodes : {}
    };
  } catch {
    return { queries: {}, barcodes: {} };
  }
}

function writeOffCache(cache) {
  try {
    const qEntries = Object.entries(cache.queries || {}).sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0)).slice(0, OFF_MAX_QUERIES);
    const bEntries = Object.entries(cache.barcodes || {}).sort((a, b) => (b[1]?.ts || 0) - (a[1]?.ts || 0)).slice(0, OFF_MAX_BARCODES);
    localStorage.setItem(OFF_CACHE_KEY, JSON.stringify({
      queries: Object.fromEntries(qEntries),
      barcodes: Object.fromEntries(bEntries)
    }));
  } catch {}
}

function normalizeOffProduct(p) {
  if (!p || !p.nutriments) return null;
  const baseName = String(p.product_name_es || p.product_name || '').trim();
  if (!baseName) return null;
  const n = p.nutriments;
  const prot = Number(n.proteins_100g);
  const carb = Number(n.carbohydrates_100g);
  const fat = Number(n.fat_100g);
  const hasAny = Number.isFinite(Number(n['energy-kcal_100g'])) || Number.isFinite(prot) || Number.isFinite(carb) || Number.isFinite(fat);
  if (!hasAny) return null;
  const pr = Number.isFinite(prot) ? Math.max(0, prot) : 0;
  const cb = Number.isFinite(carb) ? Math.max(0, carb) : 0;
  const ft = Number.isFinite(fat) ? Math.max(0, fat) : 0;
  const fib = Number.isFinite(Number(n.fiber_100g)) ? Math.max(0, Number(n.fiber_100g)) : 0;
  const kcalRaw = Number(n['energy-kcal_100g']);
  const kcal = Number.isFinite(kcalRaw) && kcalRaw > 0 ? Math.round(kcalRaw) : Math.round(pr * 4 + cb * 4 + ft * 9);
  if (kcal <= 0 && pr <= 0 && cb <= 0 && ft <= 0) return null;
  const brand = p.brands ? String(p.brands).split(',')[0].trim() : '';
  const cat = pr >= 10 && pr >= cb * 0.45 ? 'protein' : (fib >= 2.2 && kcal <= 85 ? 'veg' : (cb >= 12 ? 'carb' : 'extra'));
  const srv = Number(p.serving_quantity) > 0 && Number(p.serving_quantity) <= 400 ? Math.round(Number(p.serving_quantity)) : 0;
  const code = String(p.code || '').replace(/[^0-9]/g, '');

  return {
    id: 'off_' + (code || Math.random().toString(36).slice(2, 9)),
    code,
    brand,
    name: brand && !baseName.toLowerCase().includes(brand.toLowerCase()) ? `${baseName} · ${brand}` : baseName,
    cat,
    thirdG: srv || 100,
    unitG: srv || null,
    kcal,
    p: Math.round(pr * 10) / 10,
    c: Math.round(cb * 10) / 10,
    g: Math.round(ft * 10) / 10,
    f: Math.round(fib * 10) / 10,
    unit: '100 g',
    source: 'open_food_facts',
    sourceRef: `Open Food Facts${brand ? ` (${brand})` : ''}`,
    sourceUrl: code ? `https://es.openfoodfacts.org/producto/${encodeURIComponent(code)}` : 'https://es.openfoodfacts.org/'
  };
}

export async function searchOpenFoodFactsES(query, max = 6) {
  const q = String(query || '').trim();
  if (q.length < 2) return { foods: [], cached: false, offline: false, error: null };
  const normKey = `${q.toLowerCase().replace(/\s+/g, ' ')}::${max}`;
  const cache = readOffCache();
  const hit = cache.queries[normKey];
  const isFresh = hit && Array.isArray(hit.foods) && (Date.now() - (hit.ts || 0)) < USDA_CACHE_TTL_MS;
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;

  if (isFresh) {
    return { foods: hit.foods, cached: true, offline, error: null };
  }
  if (offline) {
    if (hit?.foods?.length) return { foods: hit.foods, cached: true, offline: true, error: null };
    return { foods: [], cached: false, offline: true, error: 'offline' };
  }

  if (offSearchCtrl) {
    try { offSearchCtrl.abort(); } catch {}
  }
  const ctrl = new AbortController();
  offSearchCtrl = ctrl;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 6500);

  const fields = 'code,product_name,product_name_es,brands,nutriments,serving_quantity';
  const fetchFrom = async (host) => {
    const url = `https://${host}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&lc=es&page_size=${Math.max(max, 8)}&fields=${fields}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const data = await res.json();
    return (data?.products || []).map(normalizeOffProduct).filter(Boolean).slice(0, max);
  };

  try {
    let foods = await fetchFrom('es.openfoodfacts.org').catch(() => []);
    if (!foods.length && !ctrl.signal.aborted) {
      foods = await fetchFrom('world.openfoodfacts.org').catch(() => []);
    }
    if (foods.length) {
      cache.queries[normKey] = { foods, ts: Date.now() };
      writeOffCache(cache);
    }
    return { foods, cached: false, offline: false, error: null };
  } catch (err) {
    if (err?.name === 'AbortError' && !timedOut && offSearchCtrl !== ctrl) {
      return { foods: [], cached: false, offline: false, aborted: true, error: 'aborted' };
    }
    if (hit?.foods?.length) return { foods: hit.foods, cached: true, offline: false, error: 'timeout' };
    return { foods: [], cached: false, offline: false, error: 'timeout' };
  } finally {
    clearTimeout(timer);
    if (offSearchCtrl === ctrl) offSearchCtrl = null;
  }
}

export async function lookupBarcodeOFF(rawCode) {
  const code = String(rawCode || '').replace(/[^0-9]/g, '');
  if (code.length < 8 || code.length > 14) {
    return { found: false, cached: false, error: 'invalid_code' };
  }
  const cache = readOffCache();
  const hit = cache.barcodes[code];
  if (hit?.food && (Date.now() - (hit.ts || 0)) < USDA_CACHE_TTL_MS) {
    return { found: true, food: hit.food, cached: true, error: null };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { found: false, cached: false, offline: true, error: 'offline' };
  }
  const fields = 'code,product_name,product_name_es,brands,nutriments,serving_quantity';
  for (const host of ['world.openfoodfacts.org', 'es.openfoodfacts.org']) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);
    try {
      const res = await fetch(`https://${host}/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`, { signal: ctrl.signal });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.status === 1 && data?.product) {
        const food = normalizeOffProduct({ ...data.product, code });
        if (food) {
          cache.barcodes[code] = { food, ts: Date.now() };
          writeOffCache(cache);
          return { found: true, food, cached: false, error: null };
        }
      }
    } catch {}
    finally { clearTimeout(timer); }
  }
  return { found: false, cached: false, error: 'not_found' };
}

export const EvidenceProvider = {
  async search({ query = '', domain = '', pathology_filter = '', include_live_pubmed = false, include_europe_pmc = true } = {}) {
    const local = await searchLocalRag({ query, domain, pathology_filter });
    let combined = [...(local.results || [])];

    if (include_live_pubmed && query.trim().length >= 3) {
      const [pm, epmc] = await Promise.all([
        queryLivePubMed(query, 2),
        include_europe_pmc ? queryEuropePMC(query, 2) : Promise.resolve([])
      ]);
      const seen = new Set(combined.map((r) => (r.title || '').toLowerCase().slice(0, 48)));
      for (const item of [...pm, ...epmc]) {
        const key = (item.title || '').toLowerCase().slice(0, 48);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        combined.push(item);
      }
      combined = combined.slice(0, 5);
    }

    if (commercialClinicalAdapter && !combined.length) {
      try {
        const ext = await commercialClinicalAdapter.search({ query, domain, pathology_filter });
        if (Array.isArray(ext) && ext.length) combined = ext.slice(0, 3);
      } catch {}
    }

    if (!combined.length) {
      return {
        found: false,
        provider: 'local+pubmed+europepmc',
        results: [],
        note: local.note || 'Sin evidencia exacta para esa consulta. No inventes cifras ni referencias.'
      };
    }

    return {
      found: true,
      provider: combined.some((r) => r.domain === 'pubmed_live' || r.domain === 'europepmc_live') ? 'live' : 'local-offline',
      results: combined
    };
  }
};
