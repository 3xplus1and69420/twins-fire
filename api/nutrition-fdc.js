// Vercel Serverless Function — Proxy seguro hacia USDA FoodData Central
// Soporta búsqueda (?q=...) con mapeo ES→EN ampliado (100+ términos LatAm/VE) y detalle (?fdcId=...) con USDA_API_KEY.
const ES_TO_EN = [
  // Embutidos y charcutería
  [/\bmortadela\s+de\s+pollo\b/, 'chicken bologna mortadella'],
  [/\bmortadela\b|\bbologna\b/, 'mortadella bologna'],
  [/\bjamon\s+de\s+pavo\b|\bpechuga\s+de\s+pavo\b/, 'turkey breast deli meat'],
  [/\bjamon\s+endiablado\b|\bdiablitos\b/, 'deviled ham'],
  [/\bjamon\s+serrano\b|\bprosciutto\b/, 'prosciutto ham'],
  [/\bjamon\b/, 'cooked ham'],
  [/\bsalchicha\s+de\s+pollo\b/, 'chicken frankfurter sausage'],
  [/\bsalchicha\b/, 'frankfurter sausage'],
  [/\bchorizo\b/, 'chorizo sausage'],
  [/\btocineta\b|\bbacon\b|\bpanceta\b/, 'pork bacon cooked'],
  [/\bsalami\b|\bsalchichon\b/, 'salami'],
  [/\bpepperoni\b/, 'pepperoni'],
  // Quesos y lácteos
  [/\bqueso\s+llanero\b|\bqueso\s+blanco\s+duro\b|\bqueso\s+duro\b/, 'queso fresco white cheese'],
  [/\bqueso\s+guayanes\b|\bqueso\s+telita\b|\bqueso\s+de\s+mano\b|\bqueso\s+paisa\b|\bqueso\s+blanco\b|\bqueso\s+fresco\b/, 'queso fresco cheese'],
  [/\bqueso\s+mozzarella\b|\bmozarella\b|\bmozzarella\b/, 'mozzarella cheese'],
  [/\bqueso\s+cheddar\b|\bqueso\s+amarillo\b/, 'cheddar cheese'],
  [/\bqueso\s+gouda\b/, 'gouda cheese'],
  [/\bqueso\s+parmesano\b/, 'parmesan cheese'],
  [/\bqueso\s+crema\b/, 'cream cheese'],
  [/\bqueso\b/, 'queso fresco cheese'],
  [/\brequeson\b|\bricotta\b|\bcottage\b/, 'cottage cheese'],
  [/\byogur\s+griego\b|\byogurt\s+griego\b/, 'greek yogurt plain'],
  [/\byogur\b|\byogurt\b/, 'yogurt plain'],
  [/\bkefir\b/, 'kefir'],
  [/\bleche\s+descremada\b/, 'milk skim nonfat'],
  [/\bleche\s+de\s+almendras?\b/, 'almond milk'],
  [/\bleche\s+de\s+soya\b|\bleche\s+de\s+soja\b/, 'soy milk'],
  [/\bleche\b/, 'milk whole'],
  [/\bnata\b|\bcrema\s+de\s+leche\b/, 'heavy cream'],
  [/\bsuero\s+de\s+leche\b/, 'buttermilk'],
  // Carnes, aves, pescados y huevos
  [/\bpechuga\s+de\s+pollo\b|\bpollo\b/, 'chicken breast cooked'],
  [/\bmuslo\s+de\s+pollo\b/, 'chicken thigh cooked'],
  [/\balas?\s+de\s+pollo\b|\balitas\b/, 'chicken wing cooked'],
  [/\bpavo\b/, 'turkey cooked'],
  [/\bhuevos?\s+fritos?\b/, 'egg whole cooked fried'],
  [/\bhuevos?\s+revueltos?\b|\bperico\b/, 'egg whole cooked scrambled'],
  [/\bhuevos?\s+duros?\b|\bhuevos?\s+hervidos?\b/, 'egg whole hard boiled'],
  [/\bclaras?\s+de\s+huevo\b|\bclaras?\b/, 'egg white'],
  [/\bhuevos?\s+enteros?\b|\bhuevos?\b/, 'egg whole cooked'],
  [/\batun\s+en\s+aceite\b/, 'tuna canned in oil'],
  [/\batun\b/, 'tuna canned in water'],
  [/\bsardinas?\b/, 'sardines canned'],
  [/\bsalmon\b/, 'salmon cooked'],
  [/\bpargo\b|\bcurvina\b|\bcorvina\b|\bmero\b/, 'snapper fish cooked'],
  [/\bpescado\b|\bmerluza\b/, 'white fish cooked'],
  [/\bcamaron\w*\b|\blangostinos?\b/, 'shrimp cooked'],
  [/\bcarne\s+molida\b/, 'ground beef 90% lean'],
  [/\bcarne\s+mechada\b/, 'beef shredded cooked'],
  [/\bhigado\b/, 'beef liver cooked'],
  [/\bcostilla\b/, 'pork ribs cooked'],
  [/\bchuleta\b/, 'pork chop cooked'],
  [/\blomito\b|\bsolomo\b|\bbistec\b|\bcarne\b/, 'beef steak lean cooked'],
  [/\bcerdo\b|\blomo\b/, 'pork loin cooked'],
  [/\btofu\b/, 'tofu firm'],
  // Cereales, legumbres, panes y platos LatAm
  [/\barroz\s+integral\b/, 'brown rice cooked'],
  [/\barroz\b/, 'white rice cooked'],
  [/\bavena\b/, 'oats rolled'],
  [/\bquinoa\b|\bquinua\b/, 'quinoa cooked'],
  [/\bharina\s+pan\b|\bharina\s+de\s+maiz\b|\bmasarepa\b/, 'corn flour masa harina'],
  [/\barepa\b/, 'arepa corn'],
  [/\bcachapa\b/, 'corn pancake'],
  [/\bempanada\b/, 'empanada'],
  [/\btequeno\b/, 'fried cheese stick'],
  [/\bpan\s+integral\b/, 'whole wheat bread'],
  [/\bpan\s+canilla\b|\bbaguette\b|\bpan\s+frances\b/, 'french baguette bread'],
  [/\bpan\s+de\s+hamburguesa\b/, 'hamburger bun'],
  [/\bpan\b/, 'white bread'],
  [/\btortilla\s+de\s+maiz\b/, 'corn tortilla'],
  [/\btortilla\b|\bwrap\b/, 'flour tortilla'],
  [/\bpasta\b|\bespagueti\b|\bmacarron\w*\b/, 'pasta cooked'],
  [/\bcaraotas?\b|\bfrijoles?\s+negros?\b/, 'black beans cooked'],
  [/\bfrijoles?\s+rojos?\b|\bfrijoles?\b/, 'red kidney beans cooked'],
  [/\blentejas?\b/, 'lentils cooked'],
  [/\bgarbanzos?\b/, 'chickpeas cooked'],
  [/\barvejas?\b|\bguisantes?\b/, 'split peas cooked'],
  [/\bmaiz\s+tierno\b|\bjojoto\b|\belote\b|\bchoclo\b/, 'sweet corn cooked'],
  // Tubérculos y plátano
  [/\byuca\s+frita\b/, 'cassava fried'],
  [/\byuca\b|\bmandioca\b/, 'cassava boiled'],
  [/\bocumo\b|\bmalanga\b|\btaro\b/, 'taro cooked'],
  [/\bname\b/, 'yam cooked'],
  [/\bpapa\b|\bpatata\b/, 'potato boiled'],
  [/\bbatata\b|\bcamote\b/, 'sweet potato cooked'],
  [/\btajadas?\b|\bplatano\s+frito\b/, 'plantain fried'],
  [/\btostones?\b|\bpatacon\b/, 'green plantain fried'],
  [/\bplatano\b/, 'plantain cooked'],
  // Frutas y vegetales
  [/\bcambur\b|\bbanana\b|\bbanano\b/, 'banana raw'],
  [/\blechoza\b|\bpapaya\b/, 'papaya raw'],
  [/\bparchita\b|\bmaracuya\b/, 'passion fruit raw'],
  [/\bpatilla\b|\bsandia\b/, 'watermelon raw'],
  [/\bmelon\b/, 'cantaloupe melon raw'],
  [/\bguayaba\b/, 'guava raw'],
  [/\bmango\b/, 'mango raw'],
  [/\bpina\b/, 'pineapple raw'],
  [/\bguanabana\b/, 'soursop raw'],
  [/\bnaranja\b/, 'orange raw'],
  [/\blimon\b/, 'lemon lime raw'],
  [/\bmanzana\b/, 'apple raw'],
  [/\bfresa\w*\b/, 'strawberry raw'],
  [/\buva\w*\b/, 'grapes raw'],
  [/\baguacate\b|\bpalta\b/, 'avocado raw'],
  [/\bauyama\b|\bcalabaza\b|\bzapallo\b/, 'pumpkin squash cooked'],
  [/\bremolacha\b|\bbetabel\b/, 'beets cooked'],
  [/\bberenjena\b/, 'eggplant cooked'],
  [/\bcalabacin\b/, 'zucchini cooked'],
  [/\bchayota\b|\bchayote\b/, 'chayote cooked'],
  [/\bpimenton\b|\bpimiento\b/, 'sweet bell pepper raw'],
  [/\bpepino\b/, 'cucumber raw'],
  [/\bzanahoria\b/, 'carrots raw'],
  [/\bcoliflor\b/, 'cauliflower cooked'],
  [/\brepollo\b/, 'cabbage raw'],
  [/\bespinaca\b/, 'spinach raw'],
  [/\bbrocoli\b/, 'broccoli cooked'],
  [/\bvainitas?\b|\bjudias\s+verdes\b/, 'green beans cooked'],
  [/\bcebolla\b/, 'onion raw'],
  [/\btomate\b|\bjitomate\b/, 'tomato raw'],
  [/\bensalada\b|\blechuga\b/, 'lettuce green salad raw'],
  // Grasas, salsas y extras
  [/\bmantequilla\s+de\s+mani\b|\bcrema\s+de\s+mani\b/, 'peanut butter'],
  [/\bmani\b|\bcacahuate\b/, 'peanuts'],
  [/\balmendra\w*\b/, 'almonds'],
  [/\bnuez\b|\bnueces\b/, 'walnuts'],
  [/\baceite\s+de\s+oliva\b|\baceite\b/, 'olive oil'],
  [/\bmantequilla\b/, 'butter'],
  [/\bmargarina\b/, 'margarine'],
  [/\bmayonesa\b/, 'mayonnaise'],
  [/\bketchup\b|\bcatsup\b|\bsalsa\s+de\s+tomate\b/, 'ketchup'],
  [/\bmostaza\b/, 'mustard'],
  [/\bsalsa\s+de\s+soya\b|\bsalsa\s+de\s+soja\b/, 'soy sauce'],
  [/\bmiel\b/, 'honey'],
  [/\bazucar\b/, 'sugar white'],
  [/\bchocolate\s+oscuro\b|\bchocolate\s+negro\b/, 'dark chocolate'],
  [/\bcafe\b/, 'coffee brewed']
];

function stripAccents(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function translateQuery(raw) {
  const clean = String(raw || '').trim();
  const norm = stripAccents(clean);
  for (const [re, en] of ES_TO_EN) {
    if (re.test(norm)) return { apiQuery: en, translated: true };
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
