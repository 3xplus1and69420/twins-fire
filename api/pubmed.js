// Vercel Serverless Function — Proxy seguro sin CORS hacia PubMed (NCBI E-utilities)
// Gratuito, sin API key requerida (3 req/s; con NCBI_API_KEY opcional hasta 10 req/s).
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = String(req.query?.q || '').trim().slice(0, 160);
  if (q.length < 3) {
    return res.status(400).json({ error: 'QUERY_TOO_SHORT', articles: [] });
  }
  const max = Math.max(1, Math.min(5, Number(req.query?.max) || 3));
  const email = process.env.NCBI_CONTACT_EMAIL || 'twinfire-app@example.com';
  const keyParam = process.env.NCBI_API_KEY ? `&api_key=${encodeURIComponent(process.env.NCBI_API_KEY)}` : '';

  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(q)}&retmax=${max}&sort=relevance&retmode=json&tool=TwinFire&email=${encodeURIComponent(email)}${keyParam}`;
    const sRes = await fetch(searchUrl, { signal: AbortSignal.timeout(4500) });
    if (!sRes.ok) return res.status(502).json({ error: 'PUBMED_SEARCH_FAILED', articles: [] });
    const sData = await sRes.json();
    const ids = sData?.esearchresult?.idlist || [];
    if (!ids.length) {
      res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({ query: q, articles: [] });
    }

    const sumUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json&tool=TwinFire&email=${encodeURIComponent(email)}${keyParam}`;
    const sumRes = await fetch(sumUrl, { signal: AbortSignal.timeout(4500) });
    if (!sumRes.ok) return res.status(502).json({ error: 'PUBMED_SUMMARY_FAILED', articles: [] });
    const sumData = await sumRes.json();

    const articles = ids.map((pmid) => {
      const a = sumData?.result?.[pmid];
      if (!a) return null;
      const authors = Array.isArray(a.authors)
        ? a.authors.slice(0, 3).map((au) => au.name).filter(Boolean).join(', ') + (a.authors.length > 3 ? ' et al.' : '')
        : '';
      const doiObj = Array.isArray(a.articleids) ? a.articleids.find((x) => x.idtype === 'doi') : null;
      return {
        pmid,
        doi: doiObj?.value || '',
        title: String(a.title || '').replace(/<[^>]+>/g, '').trim(),
        authors,
        source: a.fulljournalname || a.source || 'PubMed',
        year: String(a.pubdate || '').slice(0, 4),
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
      };
    }).filter(Boolean);

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ query: q, articles });
  } catch (err) {
    return res.status(504).json({ error: 'PUBMED_TIMEOUT', detail: String(err?.message || err), articles: [] });
  }
}
