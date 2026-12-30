// Vercel Serverless Function — Proxy seguro hacia USDA FoodData Central
// Soporta búsqueda (?q=...) y detalle (?fdcId=...) con USDA_API_KEY (fallback USDA_FDC_API_KEY / DEMO_KEY).
const ES_TO_EN = [
  [/\bpechuga\s+de\s+pollo\b|\bpollo\b/i, 'chicken breast cooked'],
  [/\bmuslo\s+de\s+pollo\b/i, 'chicken thigh cooked'],
  [/\bhuevos?\s+enteros?\b|\bhuevos?\b/i, 'egg whole cooked'],
  [/\bclaras?\s+de\s+huevo\b|\bclaras?\b/i, 'egg white'],
  [/\barroz\s+integral\b/i, 'brown rice cooked'],
  [/\barroz\b/i, 'white rice cooked'],
  [/\bat[uú]n\b/i, 'tuna canned in water'],
  [/\bsalm[oó]n\b/i, 'salmon cooked'],
  [/\bpescado\b|\bmerluza\b/i, 'white fish cooked'],
  [/\bcarne\s+molida\b/i, 'ground beef 90% lean'],
  [/\bcarne\b|\bbistec\b/i, 'beef steak lean cooked'],
  [/\bcerdo\b|\blomo\b/i, 'pork loin cooked'],
  [/\bavena\b/i, 'oats rolled'],
  [/\bpapa\b|\bpatata\b/i, 'potato boiled'],
  [/\bbatata\b|\bcamote\b/i, 'sweet potato cooked'],
  [/\bpl[aá]tano\b/i, 'plantain cooked'],
  [/\bcambur\b|\bbanana\b|\bpl[aá]tano\s+maduro\b/i, 'banana raw'],
  [/\baguacate\b|\bpalta\b/i, 'avocado raw'],
  [/\byogur\s+griego\b|\byogurt\b/i, 'greek yogurt plain'],
  [/\bleche\b/i, 'milk whole'],
  [/\bqueso\s+blanco\b|\bqueso\b/i, 'queso fresco cheese'],
  [/\breques[oó]n\b|\bcottage\b/i, 'cottage cheese'],
  [/\bpan\s+integral\b/i, 'whole wheat bread'],
  [/\bpan\b/i, 'white bread'],
  [/\bpasta\b|\bespagueti\b/i, 'pasta cooked'],
  [/\bcaraotas?\b|\bfrijoles?\s+negros?\b/i, 'black beans cooked'],
  [/\blentejas?\b/i, 'lentils cooked'],
  [/\bensalada\b|\blechuga\b/i, 'lettuce green salad raw'],
  [/\bbr[oó]coli\b/i, 'broccoli cooked'],
  [/\btomate\b/i, 'tomato raw'],
  [/\baceite\s+de\s+oliva\b|\baceite\b/i, 'olive oil'],
  [/\bmantequilla\b/i, 'butter'],
  [/\bmayonesa\b/i, 'mayonnaise']
];

function translateQuery(raw) {
  const clean = String(raw || '').trim();
  for (const [re, en] of ES_TO_EN) {
    if (re.test(clean)) return { apiQuery: en, translated: true };
  }
  return { apiQuery: clean, translated: false };
}

function pickNutrient(arr, ids, nameMatch) {
  for (const id of ids) {
    const hit = arr.find((n) => Number(n.nutrientId || n.nutrient?.id) === id);
    const val = hit?.value ?? hit?.amount;
    if (hit && Number.isFinite(Number(val))) return Number(val);
  }
  const byName = arr.find((n) => nameMatch.test(String(n.nutrientName || n.nutrient?.name || '')));
  const val = byName?.value ?? byName?.amount;
  return byName && Number.isFinite(Number(val)) ? Number(val) : 0;
}

function classifyCat(p, c, g, fib, desc = '') {
  const d = String(desc || '').toLowerCase();
  if (/\b(oil|butter|mayonnaise|lard|cream)\b/.test(d)) return 'extra';
  if (p >= 10 && p >= c * 0.45) return 'protein';
  if (/\b(lettuce|broccoli|spinach|tomato|cucumber|salad|vegetable|carrot|pepper|zucchini|onion)\b/.test(d)) return 'veg';
  if (fib >= 2.2 && (p * 4 + c * 4 + g * 9) <= 85) return 'veg';
  if (c >= 12) return 'carb';
  return p >= 6 ? 'protein' : 'extra';
}

function normalizeFood(f) {
  const nut = f.foodNutrients || [];
  const rawKcal = Math.round(pickNutrient(nut, [1008, 2047], /^energy$/i));
  const p = Math.round(pickNutrient(nut, [1003], /^protein$/i) * 10) / 10;
  const c = Math.round(pickNutrient(nut, [1005], /carbohydrate/i) * 10) / 10;
  const g = Math.round(pickNutrient(nut, [1004], /total lipid|^fat/i) * 10) / 10;
  const fib = Math.round(pickNutrient(nut, [1079], /fiber/i) * 10) / 10;
  const kcal = rawKcal || Math.round(p * 4 + c * 4 + g * 9);
  const portions = Array.isArray(f.foodPortions)
    ? f.foodPortions
        .filter((pt) => Number(pt.gramWeight) > 0)
        .slice(0, 6)
        .map((pt) => ({
          label: pt.modifier || pt.portionDescription || pt.measureUnit?.name || 'Porción',
          grams: Math.round(Number(pt.gramWeight))
        }))
    : [];
  const firstUnitG = portions[0]?.grams || (Number(f.servingSize) > 0 && /g/i.test(f.servingSizeUnit || '') ? Math.round(Number(f.servingSize)) : 0);

  return {
    id: `fdc_${f.fdcId}`,
    fdcId: f.fdcId,
    name: String(f.description || '').trim(),
    cat: classifyCat(p, c, g, fib, f.description),
    dataType: f.dataType || 'USDA',
    thirdG: firstUnitG > 0 ? firstUnitG : 100,
    unitG: firstUnitG > 0 ? firstUnitG : null,
    portions,
    kcal, p, c, g, f: fib,
    unit: '100 g',
    source: 'usda_fdc',
    sourceUrl: `https://fdc.nal.usda.gov/food-details/${encodeURIComponent(f.fdcId)}/nutrients`
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.USDA_API_KEY || process.env.USDA_FDC_API_KEY || 'DEMO_KEY';
  const usingDemoKey = !(process.env.USDA_API_KEY || process.env.USDA_FDC_API_KEY);

  // Ruta de detalle: /api/nutrition-fdc?fdcId=123456
  const fdcId = String(req.query?.fdcId || '').replace(/[^0-9]/g, '');
  if (fdcId) {
    try {
      const dRes = await fetch(`https://api.nal.usda.gov/fdc/v1/food/${encodeURIComponent(fdcId)}?api_key=${encodeURIComponent(apiKey)}`, {
        signal: AbortSignal.timeout(6000)
      });
      if (!dRes.ok) {
        return res.status(dRes.status === 429 ? 429 : 502).json({
          error: dRes.status === 429 ? 'USDA_RATE_LIMITED' : `USDA_HTTP_${dRes.status}`,
          usingDemoKey
        });
      }
      const food = normalizeFood(await dRes.json());
      res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
      return res.status(200).json({ usingDemoKey, food });
    } catch (err) {
      return res.status(504).json({ error: 'USDA_TIMEOUT', usingDemoKey, detail: String(err?.message || err) });
    }
  }

  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (q.length < 2) {
    return res.status(400).json({ error: 'QUERY_TOO_SHORT', foods: [] });
  }
  const pageSize = Math.max(1, Math.min(12, Number(req.query?.max) || 8));
  const { apiQuery, translated } = translateQuery(q);

  try {
    const base = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(apiQuery)}&pageSize=${pageSize}`;
    let r = await fetch(`${base}&dataType=Foundation,SR%20Legacy`, { signal: AbortSignal.timeout(6500) });
    let data = r.ok ? await r.json() : null;
    if (!r.ok || !(data?.foods?.length)) {
      if (r.status === 429) {
        return res.status(429).json({ error: 'USDA_RATE_LIMITED', message: 'Límite temporal de USDA alcanzado.', usingDemoKey, foods: [] });
      }
      r = await fetch(`${base}&dataType=Survey%20(FNDDS),Foundation,SR%20Legacy`, { signal: AbortSignal.timeout(6500) });
      if (!r.ok) {
        return res.status(r.status === 429 ? 429 : 502).json({
          error: r.status === 429 ? 'USDA_RATE_LIMITED' : `USDA_HTTP_${r.status}`,
          usingDemoKey,
          foods: []
        });
      }
      data = await r.json();
    }

    const foods = (data?.foods || [])
      .map(normalizeFood)
      .filter((x) => x.name && (x.kcal > 0 || x.p > 0 || x.c > 0 || x.g > 0));

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ query: q, apiQuery, translated, usingDemoKey, foods });
  } catch (err) {
    return res.status(504).json({ error: 'USDA_TIMEOUT', usingDemoKey, detail: String(err?.message || err), foods: [] });
  }
}
