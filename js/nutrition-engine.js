// Motor de nutrición v3: estrictamente basado en fórmulas clínicas verificables (clinical-calc.js),
// USDA FoodData Central (/api/nutrition-fdc) y fallback regional etiquetado Open Food Facts.
import { COOKING_METHODS, PORTION_OPTIONS } from '../data/foods.js';
import { computeClinicalTargets } from './clinical-calc.js';
import { searchUSDAFoods, getUSDAFoodDetail, searchOpenFoodFactsES, lookupBarcodeOFF } from './evidence/provider.js';

export function computeTargets(profile) {
  return computeClinicalTargets(profile);
}

export function calcItemMacros(food, portionId) {
  const opt = PORTION_OPTIONS.find((o) => o.id === portionId) || PORTION_OPTIONS[1];
  const grams = Math.round((food.thirdG || 100) * opt.mult);
  const ratio = grams / 100;
  return {
    grams,
    portionLabel: opt.label,
    frac: opt.frac,
    kcal: Math.round((food.kcal || 0) * ratio),
    p: Math.round((food.p || 0) * ratio * 10) / 10,
    c: Math.round((food.c || 0) * ratio * 10) / 10,
    g: Math.round((food.g || 0) * ratio * 10) / 10,
    f: Math.round((food.f || 0) * ratio * 10) / 10
  };
}

export function calcPlateSummary(items, cookingId, oilMult = 1) {
  const cook = COOKING_METHODS.find((m) => m.id === cookingId) || COOKING_METHODS[0];
  let kcal = Math.round(cook.kcal * oilMult);
  let p = Math.round(cook.p * oilMult * 10) / 10;
  let c = Math.round(cook.c * oilMult * 10) / 10;
  let g = Math.round(cook.g * oilMult * 10) / 10;
  let f = 0;

  const shares = { protein: 0, carb: 0, veg: 0, extra: 0 };
  for (const it of items) {
    kcal += it.kcal;
    p += it.p;
    c += it.c;
    g += it.g;
    f += it.f;
    shares[it.cat] = (shares[it.cat] || 0) + (it.frac || 0.333);
  }

  return {
    kcal: Math.round(kcal),
    p: Math.round(p * 10) / 10,
    c: Math.round(c * 10) / 10,
    g: Math.round(g * 10) / 10,
    f: Math.round(f * 10) / 10,
    cookName: cook.name,
    cookKcal: Math.round(cook.kcal * oilMult),
    shares
  };
}

export function evaluatePlateAdvice(summary, profile) {
  const tips = [];
  const mainSum = (summary.shares.protein || 0) + (summary.shares.carb || 0) + (summary.shares.veg || 0);
  if (mainSum === 0) return [];

  const pFrac = (summary.shares.protein || 0) / mainSum;
  const cFrac = (summary.shares.carb || 0) / mainSum;
  const vFrac = (summary.shares.veg || 0) / mainSum;

  if (summary.p < 20) {
    tips.push({ level: 'warn', text: `Proteína baja (${summary.p} g). Suma una fuente proteica para alcanzar ~20–40 g por comida.` });
  } else {
    tips.push({ level: 'ok', text: `Aporte proteico adecuado (${summary.p} g).` });
  }

  if (profile.goal === 'lose' && vFrac < 0.35) {
    tips.push({ level: 'warn', text: 'Más vegetales/fibra ayudan a la saciedad con menor densidad calórica.' });
  } else if (profile.goal === 'gain' && cFrac < 0.33) {
    tips.push({ level: 'info', text: 'Añadir carbohidratos complejos facilita cubrir el superávit energético.' });
  } else if (vFrac < 0.25 || pFrac < 0.22) {
    tips.push({ level: 'info', text: 'Balancea proteína, carbohidrato y vegetales para cubrir fibra y micronutrientes.' });
  }
  return tips;
}

export function evaluateDayAdvice(dayTotals, targets, goal) {
  // Sin perfil completo jamás inventamos una meta
  if (!targets || !targets.ready) {
    return [{ level: 'info', text: 'Completa tu perfil para calcular IMC, gasto diario y metas reales.' }];
  }
  if (dayTotals.kcal === 0) return [];

  const remKcal = targets.kcal - dayTotals.kcal;
  const remProt = Math.round(targets.proteinG - dayTotals.p);
  const tips = [];

  if (remProt > 25) {
    tips.push({ level: 'warn', text: `Faltan ${remProt} g para tu referencia de proteína (${targets.proteinG} g).` });
  } else if (remProt <= 0) {
    tips.push({ level: 'ok', text: `Proteína alcanzada (${Math.round(dayTotals.p)} / ${targets.proteinG} g).` });
  }
  if (goal === 'lose' && remKcal < -200) {
    tips.push({ level: 'alert', text: `${Math.abs(remKcal)} kcal sobre el objetivo diario estimado.` });
  } else if (goal === 'gain' && remKcal > 400) {
    tips.push({ level: 'info', text: `${remKcal} kcal restantes para tu objetivo diario.` });
  }
  return tips;
}

export { searchUSDAFoods, getUSDAFoodDetail, searchOpenFoodFactsES, lookupBarcodeOFF };

export async function searchOpenFoodFacts(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,brands,nutriments`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    return (data.products || [])
      .filter((p) => p.product_name && p.nutriments && (p.nutriments['energy-kcal_100g'] || p.nutriments.proteins_100g !== undefined))
      .slice(0, 6)
      .map((p) => {
        const n = p.nutriments;
        const prot = Number(n.proteins_100g) || 0;
        const carb = Number(n.carbohydrates_100g) || 0;
        const fat = Number(n.fat_100g) || 0;
        const kcal = Math.round(Number(n['energy-kcal_100g']) || (prot * 4 + carb * 4 + fat * 9));
        const cat = prot >= 14 && prot >= carb * 0.5 ? 'protein' : carb >= 15 ? 'carb' : 'extra';
        return {
          id: 'off_' + (p.code || Math.random().toString(36).slice(2, 9)),
          name: `${p.product_name}${p.brands ? ' · ' + p.brands.split(',')[0] : ''}`,
          cat,
          thirdG: 100,
          kcal,
          p: Math.round(prot * 10) / 10,
          c: Math.round(carb * 10) / 10,
          g: Math.round(fat * 10) / 10,
          f: Math.round((Number(n.fiber_100g) || 0) * 10) / 10,
          unit: '100 g',
          source: 'open_food_facts',
          sourceUrl: p.code ? `https://world.openfoodfacts.org/product/${encodeURIComponent(p.code)}` : 'https://world.openfoodfacts.org/'
        };
      });
  } finally {
    clearTimeout(timer);
  }
}
