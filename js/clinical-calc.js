// Cálculos clínicos y nutricionales estrictos basados en literatura revisada por pares.
// PROHIBIDO inventar valores por defecto: si faltan mediciones reales, retorna { ready: false, missing }.

const REFS = {
  whoBmi: {
    title: 'Obesity: preventing and managing the global epidemic',
    authors: 'World Health Organization (WHO)',
    journal: 'WHO Technical Report Series 894',
    year: '2000',
    url: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight'
  },
  mifflin: {
    title: 'A new predictive equation for resting energy expenditure in healthy individuals',
    authors: 'Mifflin MD, St Jeor ST, Hill LA et al.',
    journal: 'Am J Clin Nutr 51(2):241-247',
    year: '1990',
    code: 'PMID: 2305711',
    url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/'
  },
  faoPal: {
    title: 'Human energy requirements: Report of a Joint FAO/WHO/UNU Expert Consultation',
    authors: 'FAO / WHO / UNU',
    journal: 'Food and Nutrition Technical Report Series 1',
    year: '2001',
    url: 'https://www.fao.org/3/y5686e/y5686e00.htm'
  },
  morton: {
    title: 'A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains',
    authors: 'Morton RW, Murphy KT, McKellar SR et al.',
    journal: 'Br J Sports Med 52(6):376-384',
    year: '2018',
    code: 'PMID: 28698222',
    url: 'https://pubmed.ncbi.nlm.nih.gov/28698222/'
  },
  issnProt: {
    title: 'International Society of Sports Nutrition Position Stand: protein and exercise',
    authors: 'Jäger R, Kerksick CM, Campbell BI et al.',
    journal: 'J Int Soc Sports Nutr 14:20',
    year: '2017',
    code: 'PMID: 28642676',
    url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/'
  },
  garthe: {
    title: 'Effect of nutritional intervention on body composition and performance in elite athletes',
    authors: 'Garthe I, Raastad T, Refsnes PE, Sundgot-Borgen J',
    journal: 'Eur J Sport Sci 13(3):295-303',
    year: '2013',
    code: 'PMID: 23679146',
    url: 'https://pubmed.ncbi.nlm.nih.gov/23679146/'
  },
  amdr: {
    title: 'Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids',
    authors: 'National Academies of Sciences / Institute of Medicine',
    journal: 'AMDR (20-35% grasas)',
    year: '2005',
    url: 'https://nap.nationalacademies.org/catalog/10490/'
  },
  epley: {
    title: 'Poundage chart (ecuación predictiva submáxima de 1RM)',
    authors: 'Epley B',
    journal: 'Boyd Epley Workout · estimación de campo',
    year: '1985',
    note: 'Estimación orientativa más precisa entre 2 y 10 repeticiones.'
  }
};

const PAL_LABELS = {
  sedentary: { label: 'Sedentario / oficina', base: 1.25 },
  mixed:     { label: 'Mixto (sentado y de pie)', base: 1.38 },
  active:    { label: 'Activo / caminata', base: 1.50 },
  heavy:     { label: 'Físico pesado', base: 1.65 }
};

const GOAL_META = {
  lose: {
    label: 'Pérdida de grasa',
    pctDelta: -0.175, // rango conservador -15% a -20% (Garthe 2013)
    pctRangeText: '−15% a −20% del TDEE',
    pMin: 1.6, pMax: 2.2, pMid: 1.9,
    fatPct: 0.25,
    plate: { protein: 0.25, carb: 0.25, veg: 0.50 },
    plateText: '½ vegetales · ¼ proteína · ¼ carbos'
  },
  recomp: {
    label: 'Recomposición',
    pctDelta: 0,
    pctRangeText: 'Mantenimiento (0%)',
    pMin: 1.6, pMax: 2.2, pMid: 1.8,
    fatPct: 0.27,
    plate: { protein: 0.333, carb: 0.333, veg: 0.334 },
    plateText: '⅓ proteína · ⅓ carbos · ⅓ vegetales'
  },
  gain: {
    label: 'Ganancia muscular',
    pctDelta: 0.08, // rango conservador +5% a +10%
    pctRangeText: '+5% a +10% del TDEE',
    pMin: 1.6, pMax: 2.0, pMid: 1.8,
    fatPct: 0.25,
    plate: { protein: 0.30, carb: 0.48, veg: 0.22 },
    plateText: '½ carbos · ⅓ proteína · resto vegetales'
  },
  endurance: {
    label: 'Resistencia',
    pctDelta: 0.05,
    pctRangeText: '0% a +10% según volumen',
    pMin: 1.4, pMax: 1.8, pMid: 1.6,
    fatPct: 0.25,
    plate: { protein: 0.25, carb: 0.50, veg: 0.25 },
    plateText: '½ carbos · ¼ proteína · ¼ vegetales'
  }
};

export function hasCompleteBiometrics(profile) {
  const missing = [];
  const w = Number(profile?.weightKg);
  const h = Number(profile?.heightCm);
  const a = Number(profile?.age);
  if (!Number.isFinite(w) || w < 25 || w > 300) missing.push('peso');
  if (!Number.isFinite(h) || h < 120 || h > 235) missing.push('talla');
  if (!Number.isFinite(a) || a < 14 || a > 105) missing.push('edad');
  if (profile?.sex !== 'male' && profile?.sex !== 'female') missing.push('sexo');
  return { ok: missing.length === 0, missing };
}

export function computeBMI(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 25 || h < 120) return null;
  const m = h / 100;
  const value = Math.round((w / (m * m)) * 10) / 10;
  const category = value < 18.5 ? 'Bajo peso'
    : value < 25 ? 'Normal'
    : value < 30 ? 'Sobrepeso'
    : 'Obesidad';
  return {
    value,
    category,
    provenance: {
      title: 'IMC (OMS)',
      value: `${value} kg/m² · ${category}`,
      formula: `IMC = peso / (talla_m)² = ${w} / (${m.toFixed(2)})²`,
      inputs: [['Peso', `${w} kg`], ['Talla', `${h} cm`], ['Categoría OMS', category]],
      references: [REFS.whoBmi]
    }
  };
}

export function computeClinicalTargets(profile) {
  const check = hasCompleteBiometrics(profile);
  if (!check.ok) {
    return { ready: false, missing: check.missing };
  }

  const w = Number(profile.weightKg);
  const h = Number(profile.heightCm);
  const a = Number(profile.age);
  const sex = profile.sex;
  const sexOffset = sex === 'female' ? -161 : 5;
  const sexLabel = sex === 'female' ? 'Mujer' : 'Hombre';
  const bmrRaw = 10 * w + 6.25 * h - 5 * a + sexOffset;
  const bmr = Math.round(bmrRaw);

  const palMeta = PAL_LABELS[profile.workDemand] || PAL_LABELS.sedentary;
  const activeDays = (profile.schedule || []).filter((d) => d.active && (Number(d.minutes) || 0) >= 15).length;
  const exerciseBonus = Math.min(0.30, activeDays * 0.05);
  const activityFactor = Math.min(1.90, Math.round((palMeta.base + exerciseBonus) * 100) / 100);
  const tdee = Math.round(bmr * activityFactor);

  const goalKey = GOAL_META[profile.goal] ? profile.goal : 'recomp';
  const g = GOAL_META[goalKey];
  const rawKcal = Math.round(tdee * (1 + g.pctDelta));
  const minFloor = sex === 'female' ? 1200 : 1500;
  const kcal = Math.max(minFloor, rawKcal);

  const proteinMinG = Math.round(w * g.pMin);
  const proteinMaxG = Math.round(w * g.pMax);
  const proteinG = Math.round(w * g.pMid);
  const fatG = Math.round((kcal * g.fatPct) / 9);
  const carbsG = Math.max(40, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));

  const bmiObj = computeBMI(w, h);
  const whtr = Number(profile.waistCm) > 40 ? Math.round((Number(profile.waistCm) / h) * 100) / 100 : null;

  return {
    ready: true,
    bmi: bmiObj.value,
    bmiLabel: bmiObj.category,
    whtr,
    bmr,
    tdee,
    kcal,
    proteinG,
    proteinMinG,
    proteinMaxG,
    carbsG,
    fatG,
    activityFactor,
    label: g.label,
    plate: g.plate,
    plateText: g.plateText,
    provenance: {
      bmi: bmiObj.provenance,
      bmr: {
        title: 'Tasa Metabólica Basal (TMB)',
        value: `${bmr} kcal/día`,
        formula: `10×${w} + 6.25×${h} − 5×${a} ${sexOffset >= 0 ? '+ 5' : '− 161'} = ${bmr}`,
        inputs: [['Peso', `${w} kg`], ['Talla', `${h} cm`], ['Edad', `${a} años`], ['Sexo', sexLabel]],
        references: [REFS.mifflin]
      },
      tdee: {
        title: 'Gasto energético diario (TDEE)',
        value: `${tdee} kcal/día`,
        formula: `TMB × PAL = ${bmr} × ${activityFactor}`,
        inputs: [['TMB', `${bmr} kcal`], ['Actividad base', `${palMeta.label} (${palMeta.base})`], ['Días activos/sem', `${activeDays} (+${exerciseBonus.toFixed(2)})`]],
        references: [REFS.mifflin, REFS.faoPal]
      },
      kcal: {
        title: `Objetivo calórico (${g.label})`,
        value: `${kcal} kcal/día`,
        formula: `TDEE × (1 ${g.pctDelta >= 0 ? '+' : '−'} ${Math.abs(g.pctDelta * 100).toFixed(1)}%) = ${rawKcal}${rawKcal < minFloor ? ` (límite seguro ${minFloor})` : ''}`,
        inputs: [['TDEE', `${tdee} kcal`], ['Ajuste', g.pctRangeText]],
        references: [REFS.mifflin, REFS.garthe]
      },
      protein: {
        title: 'Proteína diaria recomendada',
        value: `${proteinG} g (rango ${proteinMinG}–${proteinMaxG} g)`,
        formula: `${w} kg × ${g.pMid} g/kg (rango ${g.pMin}–${g.pMax} g/kg)`,
        inputs: [['Peso', `${w} kg`], ['Objetivo', g.label]],
        references: [REFS.morton, REFS.issnProt]
      },
      macros: {
        title: 'Distribución de macronutrientes',
        value: `${proteinG} g P · ${carbsG} g C · ${fatG} g G`,
        formula: `Grasas = ${(g.fatPct * 100).toFixed(0)}% kcal ÷ 9 · Carbos = resto ÷ 4`,
        inputs: [['Calorías', `${kcal} kcal`], ['Rango grasas AMDR', '20–35% kcal']],
        references: [REFS.amdr, REFS.morton]
      }
    }
  };
}

export function getEpleyProvenance(weight, reps, unit = 'kg') {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  const rm = r <= 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10;
  return {
    title: '1RM estimado (Epley)',
    value: `${rm} ${unit}`,
    formula: r <= 1 ? `${w}` : `${w} × (1 + ${r}/30) = ${rm}`,
    inputs: [['Carga', `${w} ${unit}`], ['Repeticiones', `${r}`]],
    note: REFS.epley.note,
    references: [REFS.epley]
  };
}

export const CLINICAL_REFS = REFS;
