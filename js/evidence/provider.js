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

export async function searchUSDAFoods(query, max = 8) {
  const q = String(query || '').trim();
  if (q.length < 2) return { foods: [], usingDemoKey: false, error: null };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { foods: [], usingDemoKey: false, error: 'offline' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch(`/api/nutrition-fdc?q=${encodeURIComponent(q)}&max=${max}`, { signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { foods: [], usingDemoKey: Boolean(data?.usingDemoKey), error: data?.error || `HTTP_${res.status}` };
    }
    return { foods: Array.isArray(data?.foods) ? data.foods : [], usingDemoKey: Boolean(data?.usingDemoKey), error: null };
  } catch {
    return { foods: [], usingDemoKey: false, error: 'timeout' };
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
