// Buscador local rápido (<5 ms, offline-first) sobre data/evidence-index.json
// Fuentes: SciELO, Portal Regional BVS/LILACS, PubMed, Google Académico, OPS/OMS, ACSM/AHA.

let corpus = null;
let loadPromise = null;

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
}

export async function loadEvidenceIndex() {
  if (corpus) return corpus;
  if (loadPromise) return loadPromise;
  loadPromise = fetch('./data/evidence-index.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((data) => {
      corpus = Array.isArray(data) ? data : [];
      return corpus;
    })
    .catch(() => {
      corpus = [];
      return corpus;
    });
  return loadPromise;
}

export async function searchEvidenceBase({ query = '', domain = '', pathology_filter = '' } = {}) {
  const docs = await loadEvidenceIndex();
  const qNorm = norm(query);
  const terms = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const pathClean = pathology_filter && pathology_filter !== 'none' ? pathology_filter : '';

  const scored = docs.map((d) => {
    const hay = norm(`${d.title} ${d.summary} ${(d.keywords || []).join(' ')} ${d.source}`);
    let score = 0;

    if (domain && d.domain === domain) score += 4;
    if (pathClean && (d.pathologies || []).includes(pathClean)) score += 7;

    for (const term of terms) {
      if ((d.keywords || []).some((k) => norm(k).includes(term))) score += 5;
      if (norm(d.title).includes(term)) score += 4;
      if (hay.includes(term)) score += 1.5;
    }

    return { doc: d, score };
  });

  const hits = scored
    .filter((x) => x.score >= 2.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ doc }) => ({
      id: doc.id,
      title: doc.title,
      domain: doc.domain,
      summary: doc.summary,
      spoken: doc.spoken,
      source: doc.source,
      portal: doc.portal
    }));

  if (!hits.length) {
    return {
      found: false,
      results: [],
      note: 'No encontré un fragmento exacto en la base local para esa consulta. Sé honesto con el usuario y no inventes citas ni cifras.'
    };
  }
  return { found: true, results: hits };
}
