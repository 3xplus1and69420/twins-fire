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
