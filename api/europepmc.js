// Vercel Serverless Function — Proxy gratuito sin CORS hacia Europe PMC REST API
// No requiere API key; devuelve artículos científicos con autores, revista, DOI/PMID/PMCID y citas.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = String(req.query?.q || '').trim().slice(0, 180);
  if (q.length < 3) {
    return res.status(400).json({ error: 'QUERY_TOO_SHORT', articles: [] });
  }
  const max = Math.max(1, Math.min(5, Number(req.query?.max) || 3));

  try {
    // Europe PMC ordena por relevancia por defecto (no acepta sort=RELEVANCE)
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=${max}&resultType=lite`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) {
      return res.status(502).json({ error: 'EUROPEPMC_SEARCH_FAILED', articles: [] });
    }
    const data = await r.json();
    const list = data?.resultList?.result || [];
    const articles = list.map((item) => {
      const pmid = item.pmid || '';
      const pmcid = item.pmcid || '';
      const doi = item.doi || '';
      const articleUrl = pmcid
        ? `https://europepmc.org/article/PMC/${encodeURIComponent(pmcid)}`
        : pmid
          ? `https://europepmc.org/article/MED/${encodeURIComponent(pmid)}`
          : doi
            ? `https://doi.org/${encodeURIComponent(doi)}`
            : 'https://europepmc.org/';
      return {
        id: pmcid || pmid || doi || item.id,
        pmid,
        pmcid,
        doi,
        title: String(item.title || '').replace(/<[^>]+>/g, '').trim(),
        authors: String(item.authorString || '').trim(),
        journal: String(item.journalTitle || 'Europe PMC').trim(),
        year: String(item.pubYear || '').trim(),
        citedByCount: Number(item.citedByCount) || 0,
        url: articleUrl
      };
    }).filter((a) => a.title);

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ query: q, articles });
  } catch (err) {
    return res.status(504).json({ error: 'EUROPEPMC_TIMEOUT', detail: String(err?.message || err), articles: [] });
  }
}
