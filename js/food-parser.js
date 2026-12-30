// Parser rápido de alimentos en español ("2 huevos", "150 g pollo", "1 taza arroz")
// + unidades comunes, conversión a gramos y correlación proporcional con los 3 tercios reales.

export const FOOD_UNITS = [
  { id: 'u',    label: 'u',    full: 'Unidad(es)' },
  { id: 'g',    label: 'g',    full: 'Gramos (g)' },
  { id: 'ml',   label: 'ml',   full: 'Mililitros (ml)' },
  { id: 'taza', label: 'taza', full: 'Taza' },
  { id: 'cda',  label: 'cda',  full: 'Cucharada' },
  { id: 'reb',  label: 'reb',  full: 'Rebanada' }
];

// Equivalencias de referencia en gramos por unidad cuando USDA no provee foodPortions específico
const UNIT_DEFAULT_G = {
  egg:      50,  // 1 huevo mediano-grande ~50 g
  arepa:    130,
  banana:   118,
  plantain: 100,
  bread:    30,
  cheese:   35,
  tuna:     120,
  scoop:    32
};

export function inferUnitGrams(food) {
  if (!food) return 100;
  if (Number(food.unitG) > 0) return Number(food.unitG);
  const n = String(food.name || '').toLowerCase();
  if (/huevo|\begg\b/.test(n)) return UNIT_DEFAULT_G.egg;
  if (/arepa/.test(n)) return UNIT_DEFAULT_G.arepa;
  if (/cambur|banana/.test(n)) return UNIT_DEFAULT_G.banana;
  if (/pl[aá]tano|plantain/.test(n)) return UNIT_DEFAULT_G.plantain;
  if (/\bpan\b|bread/.test(n)) return UNIT_DEFAULT_G.bread;
  if (/whey|scoop/.test(n)) return UNIT_DEFAULT_G.scoop;
  if (Number(food.thirdG) > 0 && Number(food.thirdG) <= 180) return Number(food.thirdG);
  return 100;
}

export function unitToGrams(food, qty, unitId) {
  const q = Math.max(0.1, Number(qty) || 1);
  if (unitId === 'g' || unitId === 'ml') return Math.round(q);
  if (unitId === 'cda') return Math.round(q * 15);
  if (unitId === 'taza') return Math.round(q * 158);
  if (unitId === 'reb') return Math.round(q * 30);
  return Math.round(q * inferUnitGrams(food));
}

export function parseQuickFoodInput(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  const m = txt.match(/^(\d+(?:[.,]\d+)?)\s*(g|gr|gramos?|ml|cc|tazas?|cups?|cdas?|cucharadas?|reb|rebanadas?|unidades?|u|piezas?)?\s+(?:de\s+)?(.+)$/i);
  if (!m) {
    return { qty: 1, unit: null, query: txt, parsed: false };
  }
  const qty = Math.max(0.25, parseFloat(m[1].replace(',', '.')) || 1);
  const uRaw = String(m[2] || '').toLowerCase();
  let unit = 'u';
  if (/^(g|gr|gramos?)$/.test(uRaw)) unit = 'g';
  else if (/^(ml|cc)$/.test(uRaw)) unit = 'ml';
  else if (/^(tazas?|cups?)$/.test(uRaw)) unit = 'taza';
  else if (/^(cdas?|cucharadas?)$/.test(uRaw)) unit = 'cda';
  else if (/^(reb|rebanadas?)$/.test(uRaw)) unit = 'reb';
  return { qty, unit, query: m[3].trim(), parsed: true };
}

export function classifyPlateThird(food) {
  if (!food) return 'extra';
  if (food.cat === 'protein' || food.cat === 'carb' || food.cat === 'veg') return food.cat;
  const p = Number(food.p) || 0;
  const c = Number(food.c) || 0;
  const g = Number(food.g) || 0;
  const f = Number(food.f) || 0;
  const kcal = Number(food.kcal) || (p * 4 + c * 4 + g * 9);
  if (p >= 10 && p >= c * 0.45) return 'protein';
  if (f >= 2 && kcal <= 85) return 'veg';
  if (c >= 12) return 'carb';
  return 'extra';
}

export const MEAL_SHARE = {
  Desayuno: 0.25,
  Almuerzo: 0.35,
  Cena:     0.30,
  Snack:    0.10
};

// Calcula el llenado real proporcional de los 3 tercios respecto a la meta de ESTA comida.
// Si no hay perfil completo (!targets.ready), devuelve ready:false (cero porcentajes inventados).
export function computeThreeThirdsProgress(computedItems, targets, mealType = 'Almuerzo') {
  if (!targets || !targets.ready) {
    return {
      ready: false,
      filled: { protein: 0, carb: 0, veg: 0 },
      goals: null,
      pct: { protein: 0, carb: 0, veg: 0 }
    };
  }
  const share = MEAL_SHARE[mealType] || 0.30;
  const goalP = Math.max(15, Math.round(targets.proteinG * share));
  const goalC = Math.max(20, Math.round(targets.carbsG * share));
  const goalVegG = Math.round(400 * share); // Referencia OMS: ≥400 g/día frutas y vegetales

  let curP = 0; let curC = 0; let curVegG = 0;
  for (const it of computedItems || []) {
    const third = classifyPlateThird(it.food);
    if (third === 'protein') curP += Number(it.p) || 0;
    else if (third === 'carb') curC += Number(it.c) || 0;
    else if (third === 'veg') curVegG += Number(it.grams) || 0;
  }

  return {
    ready: true,
    share,
    filled: {
      protein: Math.round(curP * 10) / 10,
      carb: Math.round(curC * 10) / 10,
      veg: Math.round(curVegG)
    },
    goals: { protein: goalP, carb: goalC, veg: goalVegG },
    pct: {
      protein: Math.min(100, Math.round((curP / goalP) * 100)),
      carb: Math.min(100, Math.round((curC / goalC) * 100)),
      veg: Math.min(100, Math.round((curVegG / goalVegG) * 100))
    }
  };
}
