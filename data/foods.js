// Base offline de alimentos calibrada con valores de USDA FoodData Central e INN Venezuela (por 100 g comestibles/cocidos).
// thirdG = peso aproximado de 1/3 de plato estándar (o porción habitual para snacks/extras) para registrar sin báscula.
import { LATAM_FOODS } from './foods-latam.js';

export const COOKING_METHODS = [
  { id: 'raw',      name: 'Crudo / Hervido / Vapor', kcal: 0,   p: 0, g: 0,   c: 0,  note: 'Sin grasa añadida' },
  { id: 'grilled',  name: 'Plancha / Horno / Airfryer', kcal: 25,  p: 0, g: 2.8, c: 0,  note: '≈ ½ cdta de aceite' },
  { id: 'sauteed',  name: 'Salteado (aceite)',       kcal: 60,  p: 0, g: 6.7, c: 0,  note: '≈ ½ cda de aceite' },
  { id: 'stew',     name: 'Guisado / Salsa casera',  kcal: 90,  p: 1, g: 5.5, c: 8,  note: 'Sofreído + salsa' },
  { id: 'butter',   name: 'Mantequilla / Crema',     kcal: 110, p: 0, g: 12,  c: 1,  note: '≈ 1 cda rasa' },
  { id: 'fried',    name: 'Frito / Rebozado',        kcal: 165, p: 0, g: 18,  c: 2,  note: 'Alta absorción de aceite' }
];

export const PORTION_OPTIONS = [
  { id: 'quarter', label: '¼ plato', mult: 0.75, frac: 0.25 },
  { id: 'third',   label: '⅓ plato', mult: 1.0,  frac: 0.333 },
  { id: 'half',    label: '½ plato', mult: 1.5,  frac: 0.5 },
  { id: 'two3',    label: '⅔ plato', mult: 2.0,  frac: 0.667 },
  { id: 'full',    label: '1 plato', mult: 3.0,  frac: 1.0 }
];

// Valores por 100g: { kcal, p (proteína), c (carbos), g (grasa), f (fibra) }
const CORE_FOODS_DB = [
  // PROTEÍNAS
  { id: 'chicken_breast', name: 'Pechuga de pollo',          cat: 'protein', thirdG: 140, kcal: 165, p: 31.0, c: 0,    g: 3.6,  f: 0,   unit: '140 g (≈ 1 filete)' },
  { id: 'chicken_thigh',  name: 'Muslo de pollo sin piel',   cat: 'protein', thirdG: 140, kcal: 179, p: 24.8, c: 0,    g: 8.2,  f: 0,   unit: '140 g' },
  { id: 'beef_lean',      name: 'Carne magra / bistec res',  cat: 'protein', thirdG: 140, kcal: 196, p: 28.0, c: 0,    g: 8.6,  f: 0,   unit: '140 g' },
  { id: 'beef_ground',    name: 'Carne molida (90/10)',      cat: 'protein', thirdG: 140, kcal: 217, p: 26.1, c: 0,    g: 11.7, f: 0,   unit: '140 g' },
  { id: 'pork_loin',      name: 'Lomo de cerdo magro',       cat: 'protein', thirdG: 140, kcal: 172, p: 27.3, c: 0,    g: 6.2,  f: 0,   unit: '140 g' },
  { id: 'tuna_water',     name: 'Atún en agua (escurrido)',  cat: 'protein', thirdG: 120, kcal: 116, p: 25.5, c: 0,    g: 0.8,  f: 0,   unit: '120 g (≈ 1 lata)' },
  { id: 'white_fish',     name: 'Pescado blanco / merluza',  cat: 'protein', thirdG: 150, kcal: 105, p: 22.8, c: 0,    g: 1.3,  f: 0,   unit: '150 g (1 filete)' },
  { id: 'salmon',         name: 'Salmón / pescado azul',     cat: 'protein', thirdG: 140, kcal: 206, p: 22.1, c: 0,    g: 12.4, f: 0,   unit: '140 g' },
  { id: 'eggs',           name: 'Huevos enteros',            cat: 'protein', thirdG: 150, kcal: 155, p: 12.6, c: 1.1,  g: 10.6, f: 0,   unit: '3 huevos (150 g)' },
  { id: 'egg_whites',     name: 'Claras de huevo',           cat: 'protein', thirdG: 165, kcal: 52,  p: 10.9, c: 0.7,  g: 0.2,  f: 0,   unit: '≈ 5 claras (165 g)' },
  { id: 'white_cheese',   name: 'Queso blanco fresco',       cat: 'protein', thirdG: 80,  kcal: 264, p: 18.0, c: 3.1,  g: 20.0, f: 0,   unit: '80 g' },
  { id: 'cottage',        name: 'Requesón / cottage',        cat: 'protein', thirdG: 140, kcal: 98,  p: 11.1, c: 3.4,  g: 4.3,  f: 0,   unit: '140 g' },
  { id: 'greek_yogurt',   name: 'Yogur griego natural',      cat: 'protein', thirdG: 170, kcal: 73,  p: 10.0, c: 3.6,  g: 2.0,  f: 0,   unit: '170 g (1 taza)' },
  { id: 'whey',           name: 'Proteína whey (1 scoop)',   cat: 'protein', thirdG: 32,  kcal: 380, p: 76.0, c: 9.0,  g: 5.0,  f: 0,   unit: '1 scoop (32 g)' },
  { id: 'tofu',           name: 'Tofu firme',                cat: 'protein', thirdG: 150, kcal: 144, p: 17.3, c: 2.8,  g: 8.7,  f: 2.3, unit: '150 g' },
  { id: 'shredded_beef',  name: 'Carne mechada',             cat: 'protein', thirdG: 130, kcal: 192, p: 27.5, c: 2.5,  g: 7.8,  f: 0.4, unit: '130 g' },

  // CARBOHIDRATOS / ENERGÍA
  { id: 'white_rice',     name: 'Arroz blanco cocido',       cat: 'carb',    thirdG: 150, kcal: 130, p: 2.7,  c: 28.2, g: 0.3,  f: 0.4, unit: '150 g (≈ 1 taza)' },
  { id: 'brown_rice',     name: 'Arroz integral cocido',     cat: 'carb',    thirdG: 150, kcal: 112, p: 2.6,  c: 23.5, g: 0.9,  f: 1.8, unit: '150 g (≈ 1 taza)' },
  { id: 'pasta',          name: 'Pasta cocida',              cat: 'carb',    thirdG: 150, kcal: 158, p: 5.8,  c: 30.9, g: 0.9,  f: 1.8, unit: '150 g' },
  { id: 'arepa',          name: 'Arepa de maíz (sin relleno)', cat: 'carb',  thirdG: 130, kcal: 218, p: 4.5,  c: 47.0, g: 1.2,  f: 3.1, unit: '1 arepa mediana' },
  { id: 'potato',         name: 'Papa cocida / al horno',    cat: 'carb',    thirdG: 180, kcal: 87,  p: 1.9,  c: 20.1, g: 0.1,  f: 1.8, unit: '180 g' },
  { id: 'sweet_potato',   name: 'Batata / camote cocido',    cat: 'carb',    thirdG: 180, kcal: 90,  p: 2.0,  c: 20.7, g: 0.2,  f: 3.3, unit: '180 g' },
  { id: 'plantain_ripe',  name: 'Plátano maduro cocido',     cat: 'carb',    thirdG: 130, kcal: 116, p: 0.8,  c: 31.2, g: 0.2,  f: 2.3, unit: '130 g (≈ ½ plátano)' },
  { id: 'yuca',           name: 'Yuca cocida',               cat: 'carb',    thirdG: 140, kcal: 160, p: 1.4,  c: 38.1, g: 0.3,  f: 1.8, unit: '140 g' },
  { id: 'black_beans',    name: 'Caraotas negras cocidas',   cat: 'carb',    thirdG: 140, kcal: 132, p: 8.9,  c: 23.7, g: 0.5,  f: 8.7, unit: '140 g (¾ taza)' },
  { id: 'lentils',        name: 'Lentejas cocidas',          cat: 'carb',    thirdG: 140, kcal: 116, p: 9.0,  c: 20.1, g: 0.4,  f: 7.9, unit: '140 g (¾ taza)' },
  { id: 'oats',           name: 'Avena en hojuelas (seca)',  cat: 'carb',    thirdG: 60,  kcal: 389, p: 16.9, c: 66.3, g: 6.9,  f: 10.6, unit: '60 g (≈ ½ taza)' },
  { id: 'bread_ww',       name: 'Pan integral (2 rebanadas)', cat: 'carb',   thirdG: 70,  kcal: 247, p: 13.0, c: 41.0, g: 3.4,  f: 7.0, unit: '70 g' },
  { id: 'casabe',         name: 'Casabe',                    cat: 'carb',    thirdG: 50,  kcal: 340, p: 2.0,  c: 81.0, g: 0.5,  f: 4.5, unit: '50 g (1 lámina)' },
  { id: 'banana',         name: 'Cambur / banana',           cat: 'carb',    thirdG: 120, kcal: 89,  p: 1.1,  c: 22.8, g: 0.3,  f: 2.6, unit: '1 unidad mediana' },
  { id: 'apple',          name: 'Manzana',                   cat: 'carb',    thirdG: 150, kcal: 52,  p: 0.3,  c: 13.8, g: 0.2,  f: 2.4, unit: '1 unidad mediana' },
  { id: 'berries',        name: 'Frutas mixtas / fresas',    cat: 'carb',    thirdG: 150, kcal: 46,  p: 0.8,  c: 11.2, g: 0.3,  f: 2.3, unit: '150 g (1 taza)' },

  // VEGETALES / FIBRA
  { id: 'salad_mix',      name: 'Ensalada mixta (lechuga, tomate, pepino)', cat: 'veg', thirdG: 150, kcal: 22, p: 1.2, c: 4.3, g: 0.2, f: 1.8, unit: '150 g' },
  { id: 'broccoli',       name: 'Brócoli',                   cat: 'veg',     thirdG: 150, kcal: 35,  p: 2.4,  c: 7.2,  g: 0.4,  f: 3.3, unit: '150 g' },
  { id: 'spinach',        name: 'Espinaca / acelga',         cat: 'veg',     thirdG: 120, kcal: 23,  p: 2.9,  c: 3.6,  g: 0.4,  f: 2.2, unit: '120 g' },
  { id: 'green_beans',    name: 'Vainitas / judías verdes',  cat: 'veg',     thirdG: 140, kcal: 35,  p: 1.9,  c: 7.9,  g: 0.3,  f: 3.2, unit: '140 g' },
  { id: 'zucchini',       name: 'Calabacín',                 cat: 'veg',     thirdG: 150, kcal: 17,  p: 1.2,  c: 3.1,  g: 0.3,  f: 1.0, unit: '150 g' },
  { id: 'cauliflower',    name: 'Coliflor',                  cat: 'veg',     thirdG: 150, kcal: 25,  p: 1.9,  c: 5.0,  g: 0.3,  f: 2.0, unit: '150 g' },
  { id: 'cabbage',        name: 'Repollo / col rallada',     cat: 'veg',     thirdG: 130, kcal: 25,  p: 1.3,  c: 5.8,  g: 0.1,  f: 2.5, unit: '130 g' },
  { id: 'mixed_veg',      name: 'Vegetales salteados mixtos', cat: 'veg',    thirdG: 150, kcal: 42,  p: 1.6,  c: 8.6,  g: 0.3,  f: 2.8, unit: '150 g' },
  { id: 'carrot',         name: 'Zanahoria',                 cat: 'veg',     thirdG: 120, kcal: 41,  p: 0.9,  c: 9.6,  g: 0.2,  f: 2.8, unit: '120 g' },
  { id: 'tomato_onion',   name: 'Tomate, cebolla y pimentón', cat: 'veg',    thirdG: 140, kcal: 27,  p: 1.0,  c: 6.1,  g: 0.2,  f: 1.5, unit: '140 g' },

  // GRASAS SALUDABLES Y EXTRAS
  { id: 'avocado',        name: 'Aguacate (½ unidad)',       cat: 'extra',   thirdG: 75,  kcal: 160, p: 2.0,  c: 8.5,  g: 14.7, f: 6.7, unit: '75 g' },
  { id: 'olive_oil',      name: 'Aceite de oliva (1 cda)',   cat: 'extra',   thirdG: 14,  kcal: 884, p: 0,    c: 0,    g: 100,  f: 0,   unit: '14 g' },
  { id: 'butter_pat',     name: 'Mantequilla (1 cdta)',      cat: 'extra',   thirdG: 7,   kcal: 717, p: 0.9,  c: 0.1,  g: 81.1, f: 0,   unit: '7 g' },
  { id: 'peanuts',        name: 'Maní / almendras (puñado)', cat: 'extra',   thirdG: 28,  kcal: 579, p: 21.2, c: 21.6, g: 49.9, f: 10.4, unit: '28 g' },
  { id: 'milk_skim',      name: 'Leche descremada (1 vaso)', cat: 'extra',   thirdG: 240, kcal: 34,  p: 3.4,  c: 5.0,  g: 0.1,  f: 0,   unit: '240 ml' },
  { id: 'black_coffee',   name: 'Café negro ("Damn fine")',  cat: 'extra',   thirdG: 240, kcal: 2,   p: 0.1,  c: 0,    g: 0,    f: 0,   unit: '1 taza' }
];

const seenIds = new Set();
export const FOODS_DB = [...CORE_FOODS_DB, ...LATAM_FOODS]
  .filter((item) => {
    if (!item?.id || seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  })
  .map((item) => ({
    ...item,
    source: item.source || 'usda_ref',
    sourceRef: item.sourceRef || 'USDA FoodData Central (SR Legacy)'
  }));
