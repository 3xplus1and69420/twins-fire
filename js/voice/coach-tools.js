// Esquemas JSON exactos de las 4 herramientas del Coach TwinFire + handlers locales
import { CURATED_EXERCISES } from '../../data/exercises-es.js';
import { EvidenceProvider } from '../evidence/provider.js';
import { generateRoutine } from '../routine-engine.js';
import { computeTargets } from '../nutrition-engine.js';
import { todayDayIndex, todayISO } from '../db.js';

export const COACH_TOOL_DECLARATIONS = [
  {
    name: 'search_evidence_base',
    description: 'Consulta la bibliografía médica y científica integrada en TwinFire (SciELO, Portal Regional BVS/LILACS, PubMed, Google Académico, OPS/OMS, ACSM/AHA) antes de dar recomendaciones de dosificación, biomecánica, nutrición o patologías. Nunca inventes citas ni cifras.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Consulta concisa en español o inglés sobre el tema.'
        },
        domain: {
          type: 'STRING',
          enum: ['hypertrophy', 'strength', 'fat_loss', 'endurance', 'biomechanics', 'recovery', 'nutrition', 'clinical_safety'],
          description: 'Dominio temático para acotar la búsqueda.'
        },
        pathology_filter: {
          type: 'STRING',
          enum: ['none', 'hta', 'diabetes', 'dyslipidemia', 'thyroid', 'asthma', 'cardiac', 'hernia', 'arthritis'],
          description: 'Filtra por condición clínica si el usuario mencionó una.'
        },
        include_live_pubmed: {
          type: 'BOOLEAN',
          description: 'Si true y hay red, consulta también PubMed en vivo vía /api/pubmed.'
        }
      },
      required: ['query']
    }
  },
  {
    name: 'get_user_training_context',
    description: 'Obtiene el contexto actual del usuario autenticado: rutina activa del día, historial reciente, lesiones/patologías reportadas en el onboarding, sueño/estrés, equipo disponible y ejercicios favoritos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        include_recent_days: {
          type: 'INTEGER',
          description: 'Cantidad de días recientes de historial (1 a 30, por defecto 14).'
        },
        include_health_profile: {
          type: 'BOOLEAN',
          description: 'Incluir antecedentes, patologías, lesiones y demanda laboral (por defecto true).'
        }
      }
    }
  },
  {
    name: 'propose_workout_adjustment',
    description: 'Propone cambios concretos a la sesión del día o a la plantilla semanal (ej. acortar a 35 min, sustituir ejercicio por dolor de hombro, bajar volumen por mal sueño). NUNCA sobrescribe la rutina sin confirmación verbal o toque del usuario en el Sheet.',
    parameters: {
      type: 'OBJECT',
      properties: {
        scope: {
          type: 'STRING',
          enum: ['today_only', 'weekly_template']
        },
        summary: {
          type: 'STRING',
          description: 'Resumen breve en 1 frase legible para el usuario.'
        },
        rationale: {
          type: 'STRING',
          description: 'Explicación corta y cercana del porqué, basada en contexto y evidencia.'
        },
        changes: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              action: {
                type: 'STRING',
                enum: ['replace', 'remove', 'add', 'adjust_sets_reps', 'adjust_rest', 'cap_duration', 'toggle_unilateral']
              },
              target_exercise_id: { type: 'STRING' },
              new_exercise_id: { type: 'STRING' },
              target_sets: { type: 'INTEGER' },
              target_reps: { type: 'STRING' },
              rest_sec: { type: 'INTEGER' },
              max_minutes: { type: 'INTEGER' }
            },
            required: ['action']
          }
        },
        requires_confirmation: {
          type: 'BOOLEAN',
          description: 'Siempre true para aplicar cambios sobre la rutina.'
        }
      },
      required: ['scope', 'summary', 'rationale', 'changes', 'requires_confirmation']
    }
  },
  {
    name: 'log_quick_note_or_set',
    description: 'Registra inmediatamente una serie completada (reps-load, time-hold o interval-rounds) o una nota rápida de fatiga/molestia en el almacenamiento local del usuario, con soporte de Deshacer en pantalla.',
    parameters: {
      type: 'OBJECT',
      properties: {
        exercise: {
          type: 'STRING',
          description: 'ID o nombre del ejercicio mencionado.'
        },
        set_mode: {
          type: 'STRING',
          enum: ['reps-load', 'time-hold', 'interval-rounds', 'note_only']
        },
        laterality: { type: 'STRING', enum: ['bilateral', 'unilateral'] },
        side: { type: 'STRING', enum: ['both', 'L', 'R'] },
        weight: { type: 'NUMBER' },
        unit: { type: 'STRING', enum: ['kg', 'lb'] },
        reps: { type: 'INTEGER' },
        hold_sec: { type: 'INTEGER' },
        rounds: { type: 'INTEGER' },
        rpe: { type: 'NUMBER' },
        notes: { type: 'STRING' },
        start_rest_timer_sec: { type: 'INTEGER' }
      },
      required: ['exercise', 'set_mode']
    }
  }
];

function normStr(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

export function resolveExerciseByNameOrId(q) {
  if (!q) return null;
  const exact = CURATED_EXERCISES.find((e) => e.id === q);
  if (exact) return exact;
  const n = normStr(q);
  return CURATED_EXERCISES.find((e) => normStr(e.n) === n)
    || CURATED_EXERCISES.find((e) => normStr(e.n).includes(n) || n.includes(normStr(e.n).split(' ')[0]))
    || null;
}

export function createToolHandlers(bridge) {
  return {
    async search_evidence_base(args = {}) {
      return await EvidenceProvider.search(args);
    },

    async get_user_training_context(args = {}) {
      const state = bridge.getState();
      const daysBack = Math.min(30, Math.max(1, Number(args.include_recent_days) || 14));
      const sinceDate = new Date(Date.now() - daysBack * 86400000).toISOString().slice(0, 10);
      const recentWorkouts = (state.workouts || [])
        .filter((w) => w.date >= sinceDate)
        .slice(-8)
        .map((w) => ({
          date: w.date,
          label: w.label,
          sets_completed: w.setsCompleted,
          duration_min: w.durationMin
        }));

      const todayIdx = todayDayIndex();
      const todayPlan = state.routine?.days?.[todayIdx] || null;
      const targets = computeTargets(state.profile);
      const p = state.profile || {};

      const ctx = {
        name: p.name || 'Agente',
        goal: p.goal,
        level: p.level,
        unit: p.unit || 'kg',
        kcal_target: targets.ready ? targets.kcal : null,
        protein_g_target: targets.ready ? targets.proteinG : null,
        bmi: targets.ready ? targets.bmi : null,
        equipment: p.equipment || [],
        preferred_exercises: p.preferredExercises || [],
        today_plan: todayPlan ? {
          day: todayPlan.dayName,
          active: todayPlan.active,
          focus: todayPlan.focus,
          planned_minutes: todayPlan.plannedMinutes,
          exercises: (todayPlan.exercises || []).map((e) => ({
            id: e.id, name: e.n, sets: e.targetSets, reps: e.targetReps, rest_sec: e.rest, cardio: e.cardio
          }))
        } : null,
        recent_workouts: recentWorkouts
      };

      if (args.include_health_profile !== false) {
        ctx.health_profile = {
          age: p.age,
          sex: p.sex,
          sleep_hours: p.sleepHours || null,
          stress_level: p.stressLevel || null,
          profession: p.profession || '',
          work_demand: p.workDemand || 'mixed',
          pathologies: p.pathologies || [],
          injuries: p.injuries || [],
          medications: p.medications || ''
        };
      }
      return ctx;
    },

    async propose_workout_adjustment(args = {}) {
      const proposal = {
        id: `prop_${Date.now().toString(36)}`,
        scope: args.scope === 'weekly_template' ? 'weekly_template' : 'today_only',
        summary: String(args.summary || 'Ajuste sugerido para tu sesión.'),
        rationale: String(args.rationale || ''),
        changes: Array.isArray(args.changes) ? args.changes : [],
        requires_confirmation: true
      };
      bridge.onProposal(proposal);
      return {
        status: 'pending_user_confirmation',
        proposal_id: proposal.id,
        message: 'Propuesta mostrada en pantalla. Espera confirmación del usuario antes de asumir que ya se aplicó.'
      };
    },

    async log_quick_note_or_set(args = {}) {
      const res = await bridge.onLogSetOrNote(args);
      return res;
    }
  };
}

export function applyWorkoutProposal(state, proposal) {
  const dayIdx = todayDayIndex();
  const prevRoutine = JSON.parse(JSON.stringify(state.routine || {}));
  const day = state.routine?.days?.[dayIdx];
  if (!day || !Array.isArray(day.exercises)) {
    return { applied: false, prevRoutine };
  }

  for (const ch of proposal.changes || []) {
    if (ch.action === 'replace' && ch.target_exercise_id && ch.new_exercise_id) {
      const idx = day.exercises.findIndex((e) => e.id === ch.target_exercise_id);
      const nextEx = resolveExerciseByNameOrId(ch.new_exercise_id);
      if (idx >= 0 && nextEx) {
        day.exercises[idx] = {
          ...day.exercises[idx],
          id: nextEx.id, n: nextEx.n, e: nextEx.e, m: nextEx.m, pat: nextEx.pat,
          cardio: Boolean(nextEx.cardio), timed: Boolean(nextEx.timed)
        };
      }
    } else if (ch.action === 'remove' && ch.target_exercise_id) {
      day.exercises = day.exercises.filter((e) => e.id !== ch.target_exercise_id);
    } else if (ch.action === 'add' && ch.new_exercise_id) {
      const addEx = resolveExerciseByNameOrId(ch.new_exercise_id);
      if (addEx && !day.exercises.some((e) => e.id === addEx.id)) {
        day.exercises.push({
          id: addEx.id, n: addEx.n, e: addEx.e, m: addEx.m, pat: addEx.pat,
          compound: Boolean(addEx.compound), cardio: Boolean(addEx.cardio), timed: Boolean(addEx.timed),
          targetSets: Number(ch.target_sets) || (addEx.cardio ? 1 : 3),
          targetReps: String(ch.target_reps || addEx.reps || '10-12'),
          rest: addEx.cardio ? 0 : (Number(ch.rest_sec) || addEx.rest || 75)
        });
      }
    } else if (ch.action === 'adjust_sets_reps' && ch.target_exercise_id) {
      const ex = day.exercises.find((e) => e.id === ch.target_exercise_id);
      if (ex) {
        if (ch.target_sets) ex.targetSets = Math.max(1, Math.min(8, Number(ch.target_sets)));
        if (ch.target_reps) ex.targetReps = String(ch.target_reps);
      }
    } else if (ch.action === 'adjust_rest' && ch.target_exercise_id && ch.rest_sec) {
      const ex = day.exercises.find((e) => e.id === ch.target_exercise_id);
      if (ex) ex.rest = Math.max(30, Math.min(240, Number(ch.rest_sec)));
    } else if (ch.action === 'toggle_unilateral' && ch.target_exercise_id) {
      const ex = day.exercises.find((e) => e.id === ch.target_exercise_id);
      if (ex) ex.laterality = ex.laterality === 'unilateral' ? 'bilateral' : 'unilateral';
    } else if (ch.action === 'cap_duration' && ch.max_minutes) {
      const maxMin = Math.max(15, Math.min(90, Number(ch.max_minutes)));
      day.plannedMinutes = maxMin;
      const maxEx = maxMin <= 25 ? 3 : maxMin <= 35 ? 4 : maxMin <= 45 ? 5 : 6;
      if (day.exercises.length > maxEx) day.exercises = day.exercises.slice(0, maxEx);
      if (proposal.scope === 'weekly_template') {
        state.profile.schedule[dayIdx].minutes = maxMin;
        state.routine = generateRoutine(state.profile, state.routine.seedOffset || 0);
      }
    }
  }
  if (state.routine) state.routine.updatedAt = new Date().toISOString();
  return { applied: true, prevRoutine, date: todayISO() };
}
