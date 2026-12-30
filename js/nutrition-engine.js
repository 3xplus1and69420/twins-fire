// Motor de nutrición: Mifflin-St Jeor, Regla de los Tercios, cocción y API Open Food Facts.
import { COOKING_METHODS, PORTION_OPTIONS } from '../data/foods.js';

export function computeTargets(profile) {
  const w = Number(profile.weightKg) || 75;
  const h = Number(profile.heightCm) || 175;
  const a = Number(profile.age) || 24;
  const sexOffset = profile.sex === 'female' ? -161 : 5;
  const bmr = 10 * w + 6.25 * h - 5 * a + sexOffset;

  const activeDays = (profile.schedule || []).filter((d) => d.active && d.minutes >= 15).length;
  const baseByWork = { sedentary: 1.24, mixed: 1.34, active: 1.46, heavy: 1.60 };
  const workBase = baseByWork[profile.workDemand] || 1.30;
  const exerciseBonus = Math.min(0.32, activeDays * 0.055);
  const factor = Math.min(1.90, Math.round((workBase + exerciseBonus) * 100) / 100);
  const tdee = Math.round(bmr * factor);

  const bmi = Math.round((w / Math.pow(h / 100, 2)) * 10) / 10;
  const bmiLabel = bmi < 18.5 ? 'Bajo peso' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Sobrepeso' : 'Obesidad';
  const whtr = profile.waistCm ? Math.round((Number(profile.waistCm) / h) * 100) / 100 : null;

  const goalMap = {
    lose:      { delta: -400, pPerKg: 2.0, label: 'Perder grasa',   plate: { protein: 0.25, carb: 0.25, veg: 0.50 }, plateText: '½ vegetales · ¼ proteína · ¼ carbos' },
    gain:      { delta:  250, pPerKg: 1.8, label: 'Ganar masa',     plate: { protein: 0.333, carb: 0.467, veg: 0.20 }, plateText: '⅓ proteína · ~½ carbos · resto vegetales' },
    recomp:    { delta:    0, pPerKg: 2.0, label: 'Recomposición',  plate: { protein: 0.333, carb: 0.333, veg: 0.334 }, plateText: '⅓ proteína · ⅓ carbos · ⅓ vegetales' },
    endurance: { delta:  100, pPerKg: 1.6, label: 'Resistencia',    plate: { protein: 0.25, carb: 0.50, veg: 0.25 }, plateText: '½ carbos · ¼ proteína · ¼ vegetales' }
  };

  const g = goalMap[profile.goal] || goalMap.recomp;
  const kcal = Math.max(1300, Math.round(tdee + g.delta));
  const proteinG = Math.round(w * g.pPerKg);
  const fatG = Math.round((kcal * 0.27) / 9);
  const carbsG = Math.max(60, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));

  return { bmr: Math.round(bmr), tdee, kcal, proteinG, carbsG, fatG, bmi, bmiLabel, whtr, activityFactor: factor, ...g };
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
  if (mainSum === 0) return [{ level: 'info', text: 'Elige alimentos por tercios para evaluar tu plato en tiempo real.' }];

  const pFrac = (summary.shares.protein || 0) / mainSum;
  const cFrac = (summary.shares.carb || 0) / mainSum;
  const vFrac = (summary.shares.veg || 0) / mainSum;

  if (summary.p < 22) {
    tips.push({ level: 'warn', text: `Proteína baja en este plato (${summary.p} g). Suma pollo, huevo, atún, requesón o caraotas para cuidar masa muscular.` });
  } else {
    tips.push({ level: 'ok', text: `Buen aporte proteico (${summary.p} g).` });
  }

  if (profile.goal === 'lose') {
    if (vFrac < 0.35) tips.push({ level: 'warn', text: 'Para perder grasa, intenta llevar vegetales/fibra hacia ½ del plato para saciedad sin calorías extra.' });
    if (summary.cookKcal >= 110) tips.push({ level: 'alert', text: `La cocción (${summary.cookName}) añade ~${summary.cookKcal} kcal ocultas. Alterna a plancha, airfryer o vapor para ahorrar déficit sin pasar hambre.` });
  } else if (profile.goal === 'gain') {
    if (cFrac < 0.33) tips.push({ level: 'warn', text: 'Para ganar masa, añade ⅓–½ plato de carbohidratos de calidad (arroz, pasta, papa, plátano, avena).' });
    if (summary.kcal < 450) tips.push({ level: 'info', text: 'Plato ligero para volumen. Un extra de aguacate, aceite de oliva o frutos secos suma energía densa y sana.' });
  } else {
    if (vFrac < 0.25) tips.push({ level: 'warn', text: 'Regla de los tercios: te faltan vegetales/fibra en este plato para equilibrar micronutrientes y glucemia.' });
    if (pFrac < 0.22) tips.push({ level: 'warn', text: 'El tercio proteico se quedó corto frente a los carbohidratos.' });
    if (summary.cookKcal >= 140) tips.push({ level: 'warn', text: `Ojo con la cocción (${summary.cookName}): añade ~${summary.cookKcal} kcal en grasa. Plancha o airfryer te deja mejor margen.` });
  }

  if (summary.cookKcal === 0 && summary.g < 6) {
    tips.push({ level: 'info', text: 'Grasas muy bajas en esta comida: ½ aguacate o 1 cdta de aceite de oliva mejora absorción de vitaminas liposolubles.' });
  }
  return tips;
}

export function evaluateDayAdvice(dayTotals, targets, goal) {
  const remKcal = targets.kcal - dayTotals.kcal;
  const remProt = Math.round(targets.proteinG - dayTotals.p);
  const tips = [];

  if (dayTotals.kcal === 0) {
    return [{ level: 'info', text: `Meta del día: ~${targets.kcal} kcal y ${targets.proteinG} g de proteína (${targets.plateText}).` }];
  }
  if (remProt > 25) {
    tips.push({ level: 'warn', text: `Te faltan ~${remProt} g de proteína hoy. Prioriza un tercio proteico alto en tu próxima comida.` });
  } else if (remProt <= 0) {
    tips.push({ level: 'ok', text: `Meta de proteína cumplida (${Math.round(dayTotals.p)} / ${targets.proteinG} g).` });
  }

  if (goal === 'lose' && remKcal < -180) {
    tips.push({ level: 'alert', text: `Vas ${Math.abs(remKcal)} kcal sobre la meta de déficit. No compenses dejando de comer: prioriza vegetales + proteína magra mañana.` });
  } else if (goal === 'gain' && remKcal > 400) {
    tips.push({ level: 'info', text: `Aún tienes ~${remKcal} kcal disponibles para alcanzar tu superávit ligero (ej. avena, cambur y yogur griego).` });
  } else if (remKcal >= -120 && remKcal <= 220) {
    tips.push({ level: 'ok', text: `Excelente precisión calórica para ${targets.label.toLowerCase()}.` });
  }
  return tips;
}

export async function searchOpenFoodFacts(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=10&fields=code,product_name,brands,nutriments`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    return (data.products || [])
      .filter((p) => p.product_name && p.nutriments && (p.nutriments['energy-kcal_100g'] || p.nutriments.proteins_100g !== undefined))
      .slice(0, 8)
      .map((p) => {
        const n = p.nutriments;
        const prot = Number(n.proteins_100g) || 0;
        const carb = Number(n.carbohydrates_100g) || 0;
        const fat  = Number(n.fat_100g) || 0;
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
          unit: '100 g (Open Food Facts)',
          source: 'off'
        };
      });
  } finally {
    clearTimeout(timer);
  }
}
