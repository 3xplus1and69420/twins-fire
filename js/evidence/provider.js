// EvidenceProvider — Capa unificada de evidencia científica para Mascotas y Gemini Live
// Combina: (1) Índice local offline (<5 ms) + (2) Proxy serverless PubMed (/api/pubmed) + (3) Slot API clínica comercial futura.
import { searchEvidenceBase as searchLocalRag } from '../voice/evidence-rag.js';

let commercialClinicalAdapter = null;

export function registerCommercialEvidenceAdapter(adapter) {
  commercialClinicalAdapter = typeof adapter?.search === 'function' ? adapter : null;
}

export async function queryLivePubMed(query, max = 3) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const url = `/api/pubmed?q=${encodeURIComponent(query)}&max=${Math.max(1, Math.min(5, max))}`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.articles) ? data.articles.map((a) => ({
      id: `pmid_${a.pmid}`,
      title: a.title,
      domain: 'pubmed_live',
      summary: `${a.source || 'PubMed'} (${a.year || 's/f'}) · PMID ${a.pmid}.`,
      spoken: `En PubMed aparece "${a.title}", publicado en ${a.source || 'una revista médica'}.`,
      source: `${a.source || 'PubMed'} · ${a.year || ''}`.trim(),
      portal: `https://pubmed.ncbi.nlm.nih.gov/${a.pmid}/`
    })) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const EvidenceProvider = {
  async search({ query = '', domain = '', pathology_filter = '', include_live_pubmed = false } = {}) {
    const local = await searchLocalRag({ query, domain, pathology_filter });
    let combined = [...(local.results || [])];

    if (include_live_pubmed && combined.length < 3 && query.trim().length >= 3) {
      const live = await queryLivePubMed(query, 2);
      combined = [...combined, ...live].slice(0, 4);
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
        provider: 'local+pubmed',
        results: [],
        note: local.note || 'No encontré evidencia exacta para esa consulta. No inventes citas ni cifras.'
      };
    }

    return {
      found: true,
      provider: combined.some((r) => r.domain === 'pubmed_live') ? 'local+pubmed-live' : 'local-offline',
      results: combined
    };
  }
};
