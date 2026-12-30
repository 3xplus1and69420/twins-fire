// Vercel Serverless Function — Proxy seguro hacia USDA FoodData Central
// Prioriza Foundation y SR Legacy; usa USDA_FDC_API_KEY en Vercel o DEMO_KEY pública como respaldo.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (q.length < 2) {
    return res.status(400).json({ error: 'QUERY_TOO_SHORT', foods: [] });
  }
  const pageSize = Math.max(1, Math.min(12, Number(req.query?.max) || 8));
  const apiKey = process.env.USDA_FDC_API_KEY || 'DEMO_KEY';
  const usingDemoKey = !process.env.USDA_FDC_API_KEY;

  const pickNutrient = (arr, ids, nameMatch) => {
    for (const id of ids) {
      const hit = arr.find((n) => Number(n.nutrientId) === id);
      if (hit && Number.isFinite(Number(hit.value))) return Number(hit.value);
    }
    const byName = arr.find((n) => nameMatch.test(String(n.nutrientName || '')));
    return byName && Number.isFinite(Number(byName.value)) ? Number(byName.value) : 0;
  };

  try {
    const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(q)}&pageSize=${pageSize}&dataType=Foundation,SR%20Legacy,Survey%20(FNDDS)`;
    let r = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!r.ok && r.status === 400) {
      // Fallback amplio si algún subtipo no coincide
      const broadUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(q)}&pageSize=${pageSize}`;
      r = await fetch(broadUrl, { signal: AbortSignal.timeout(5500) });
    }
    if (!r.ok) {
      return res.status(r.status === 429 ? 429 : 502).json({
        error: r.status === 429 ? 'USDA_RATE_LIMITED' : `USDA_HTTP_${r.status}`,
        usingDemoKey,
        foods: []
      });
    }
    const data = await r.json();
    const foods = (data.foods || []).map((f) => {
      const nut = f.foodNutrients || [];
      const kcal = Math.round(pickNutrient(nut, [1008, 2047], /^energy$/i));
      const p = Math.round(pickNutrient(nut, [1003], /^protein$/i) * 10) / 10;
      const c = Math.round(pickNutrient(nut, [1005], /carbohydrate/i) * 10) / 10;
      const g = Math.round(pickNutrient(nut, [1004], /total lipid|^fat/i) * 10) / 10;
      const fib = Math.round(pickNutrient(nut, [1079], /fiber/i) * 10) / 10;
      const cat = p >= 14 && p >= c * 0.5 ? 'protein' : c >= 15 ? 'carb' : fib >= 2 ? 'veg' : 'extra';
      return {
        id: `fdc_${f.fdcId}`,
        fdcId: f.fdcId,
        name: String(f.description || '').trim(),
        cat,
        dataType: f.dataType || 'USDA',
        thirdG: 100,
        kcal: kcal || Math.round(p * 4 + c * 4 + g * 9),
        p, c, g, f: fib,
        unit: '100 g',
        source: 'usda_fdc',
        sourceUrl: `https://fdc.nal.usda.gov/food-details/${encodeURIComponent(f.fdcId)}/nutrients`
      };
    }).filter((x) => x.name && (x.kcal > 0 || x.p > 0 || x.c > 0 || x.g > 0));

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ query: q, usingDemoKey, foods });
  } catch (err) {
    return res.status(504).json({ error: 'USDA_TIMEOUT', usingDemoKey, detail: String(err?.message || err), foods: [] });
  }
}
