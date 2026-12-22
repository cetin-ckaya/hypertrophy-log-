import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { CARB_SOURCE_ID, DEFAULT_FOODS, DEFAULT_PLAN } from '../data/foods';
import {
  DEFAULT_PROGRAM_ID,
  dayForDate,
  extraSetKey,
  deadHang,
  getProgram,
  isBuiltIn,
  plannedSetCount,
  syncCustomContent,
  syncExtraSets,
} from '../data/program';
import { SEED_ARM, SEED_MEASUREMENTS, SEED_SESSIONS, SEED_WEIGHTS } from '../data/seed';
import {
  SWEATSHIRT,
  WeightBackup,
  WeightCorrection,
  applySweatshirtCorrection,
} from '../logic/weightCorrection';
import { addDays, daysBetween, lastSunday, todayKey } from '../logic/date';
import {
  buildDayMeals,
  diffPlans,
  distributeCarbs,
  kcalToCarbGrams,
  planMacros,
} from '../logic/nutrition';
import { buildSuggestion, isLogged, lastPerformance } from '../logic/progression';
import { decideAdjustment, weeklyTrend } from '../logic/weight';
import {
  Adjustment,
  BodyMeasurement,
  DayLog,
  EnergyTargets,
  Exercise,
  Food,
  Meal,
  Profile,
  Program,
  Settings,
  SetLog,
  WorkoutSession,
} from '../types';

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const DEFAULT_SETTINGS: Settings = {
  restSeconds: 120,
  compoundIncrement: 2.5,
  isolationIncrement: 1.25,
  autoAdjustEnabled: true,
  reminders: {
    weigh: { enabled: true, time: '09:00' },
    workout: { enabled: true, time: '15:00' },
    checkin: { enabled: true, time: '20:00' },
    gainer: { enabled: true, time: '12:00' },
  },
};

const DEFAULT_PROFILE: Profile = {
  sex: 'erkek',
  age: 22,
  heightCm: 188,
  startWeightKg: 78,
  activity: 'orta',
  goal: 'hacim',
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Eski sürümlerdeki ayrı kol kaydı (v11'de measurements'a taşındı). */
type LegacyState = { armMeasurements?: Record<string, number> };

const measurementsFromArm = (arm: Record<string, number>): Record<string, BodyMeasurement> =>
  Object.fromEntries(Object.entries(arm).map(([d, cm]) => [d, { arm: cm }]));

/** Başlangıç ölçümleri: eski kol kaydı + yeni düzenin ilk ölçümü (28 Kas). */
const seedMeasurements = (): Record<string, BodyMeasurement> => {
  const out = measurementsFromArm(SEED_ARM);
  for (const [d, m] of Object.entries(SEED_MEASUREMENTS)) out[d] = { ...m, ...(out[d] ?? {}) };
  return out;
};

export type ExportPayload = {
  version: number;
  exportedAt: string;
  data: Record<string, unknown>;
};

type State = {
  hydrated: boolean;
  profile: Profile;
  settings: Settings;

  programId: string;
  /** Kullanıcının kendi yazdığı programlar ve hareketler. */
  customPrograms: Record<string, Program>;
  customExercises: Record<string, Exercise>;
  cycleIndex: number;
  sessions: WorkoutSession[];
  activeSession: WorkoutSession | null;
  /** Dinlenme sayacının bitiş anı (ms). Sekme değişse de, uygulama yeniden açılsa da korunur. */
  restEndsAt: number | null;

  foods: Record<string, Food>;
  plan: Meal[];
  calorieTarget: number;
  macroTargets: { protein: number; carbs: number; fat: number };
  targetHistory: { date: string; kcal: number }[];
  dayLogs: Record<string, DayLog>;

  weights: Record<string, number>;
  pendingAdjustment: Adjustment | null;
  adjustments: Adjustment[];

  /** Haftalık vücut ölçümleri (cm): tarih → kol / bel / göğüs. */
  measurements: Record<string, BodyMeasurement>;
  /** Plana kalıcı eklenen setler: `${dayId}:${exerciseId}` → ek set sayısı. */
  extraSets: Record<string, number>;
  /** Uygulama içi hatırlatıcı kartlarının kapatıldığı gün: anahtar → tarih. */
  dismissedReminders: Record<string, string>;
  /** Bildirim kodu üretilirken kullanılan hatırlatıcı ayarları (değişti mi diye). */
  pushSnapshot: string | null;
  /** Toplu kilo düzeltmelerinden önce alınan yedekler. */
  weightBackups: WeightBackup[];
  /** Toplu düzeltmeyle değişen kilo kayıtları: tarih → düzeltme notu. */
  correctedWeights: Record<string, WeightCorrection>;
};

type Actions = {
  setHydrated: (v: boolean) => void;

  // Antrenman
  setProgram: (id: string) => void;
  saveCustomProgram: (program: Program) => void;
  deleteCustomProgram: (id: string) => void;
  addCustomExercise: (exercise: Exercise) => void;
  setCycleIndex: (i: number) => void;
  advanceCycle: () => void;
  startWorkout: (dayId?: string) => void;
  updateSet: (exIndex: number, setIndex: number, patch: Partial<SetLog>) => void;
  toggleSetDone: (exIndex: number, setIndex: number) => void;
  addSet: (exIndex: number) => void;
  removeSet: (exIndex: number) => void;
  completeWorkout: () => void;
  discardWorkout: () => void;
  startRest: () => void;
  extendRest: (seconds: number) => void;
  stopRest: () => void;
  deleteSession: (id: string) => void;
  /** Silinen seansı geri koyar (tarih sırasına göre). */
  restoreSession: (session: WorkoutSession) => void;

  // Beslenme
  ensureDay: (date: string) => void;
  setDayTraining: (date: string, isTraining: boolean) => void;
  toggleMealEaten: (date: string, mealId: string) => void;
  setDayItemAmount: (date: string, mealId: string, foodId: string, amount: number) => void;
  addDayItem: (date: string, mealId: string, foodId: string, amount: number) => void;
  removeDayItem: (date: string, mealId: string, foodId: string) => void;
  resetDayFromPlan: (date: string) => void;
  setPlanItemAmount: (mealId: string, foodId: string, amount: number) => void;
  addPlanItem: (mealId: string, foodId: string, amount: number) => void;
  removePlanItem: (mealId: string, foodId: string) => void;
  addFood: (food: Omit<Food, 'custom'>) => void;
  removeFood: (foodId: string) => void;
  setCalorieTarget: (kcal: number) => void;
  matchPlanToTarget: () => void;
  /** Profil ve güncel kilodan hesaplanan hedefleri uygular. */
  applyEnergyTargets: (targets: EnergyTargets) => void;

  // Kilo & otomatik ayar
  logWeight: (date: string, kg: number) => void;
  /** Bir günün ölçümlerini günceller; undefined verilen alan silinir. */
  setMeasurement: (date: string, patch: BodyMeasurement) => void;
  removeMeasurement: (date: string) => void;
  addExtraSet: (dayId: string, exerciseId: string) => void;
  dismissReminder: (key: string, date: string) => void;
  setPushSnapshot: (snapshot: string | null) => void;
  removeWeight: (date: string) => void;
  /** Yedekteki tarihlerin değerlerini geri koyar (sonradan girilen kayıtlar korunur). */
  restoreWeightBackup: (id: string) => void;
  checkAdjustment: () => void;
  applyAdjustment: () => void;
  rejectAdjustment: () => void;

  // Genel
  updateSettings: (patch: Partial<Settings>) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  exportPayload: () => ExportPayload;
  importPayload: (raw: string) => { ok: boolean; error?: string };
  resetAll: () => void;
};

export type Store = State & Actions;

const initialState = (): State => ({
  hydrated: false,
  profile: DEFAULT_PROFILE,
  settings: DEFAULT_SETTINGS,
  programId: DEFAULT_PROGRAM_ID,
  customPrograms: {},
  customExercises: {},
  cycleIndex: 0,
  sessions: [],
  activeSession: null,
  restEndsAt: null,
  foods: clone(DEFAULT_FOODS),
  plan: clone(DEFAULT_PLAN),
  calorieTarget: 3470,
  macroTargets: { protein: 160, carbs: 524, fat: 74 },
  targetHistory: [{ date: todayKey(), kcal: 3450 }],
  dayLogs: {},
  weights: {},
  pendingAdjustment: null,
  adjustments: [],
  measurements: seedMeasurements(),
  extraSets: {},
  dismissedReminders: {},
  pushSnapshot: null,
  weightBackups: [],
  correctedWeights: {},
});

/**
 * Plan değişince bugünün günlüğü de takip etsin: henüz yenmemiş öğünler yeni
 * plandan tazelenir, yenmiş öğünler kayıt olduğu için olduğu gibi kalır.
 * Geçmiş günlere dokunulmaz.
 */
/**
 * v9 düzeltmesi: eski sürümde "çiğ" diye kayıtlı tavuk/hindi göğsü aslında
 * pişmiş değerleri taşıyordu. Değer düzeltilirken gramaj protein oranıyla
 * ölçeklenir; böylece plan ve geçmiş günlerin toplamları değişmez.
 */
const LEGACY_RAW_FIXES: { id: string; legacy: Pick<Food, 'kcal' | 'protein'> }[] = [
  { id: 'chicken', legacy: { kcal: 165, protein: 31 } },
  { id: 'turkey', legacy: { kcal: 135, protein: 29 } },
];

const scaleItems = <T extends Meal>(meals: T[], ratios: Record<string, number>, step: number): T[] =>
  meals.map((m) => ({
    ...m,
    items: m.items.map((i) =>
      ratios[i.foodId]
        ? { ...i, amount: Math.max(step, Math.round((i.amount * ratios[i.foodId]) / step) * step) }
        : i
    ),
  }));

const syncTodayWithPlan = (
  dayLogs: Record<string, DayLog>,
  plan: Meal[]
): Record<string, DayLog> => {
  const date = todayKey();
  const log = dayLogs[date];
  if (!log) return dayLogs;

  const fresh = buildDayMeals(plan);
  const merged = fresh.map((m) => {
    const old = log.meals.find((x) => x.id === m.id);
    return old && old.eaten ? old : m;
  });
  // Plandan çıkarılmış ama o gün yenmiş öğünler kayıtta kalsın.
  const dropped = log.meals.filter((m) => m.eaten && !fresh.some((f) => f.id === m.id));

  return { ...dayLogs, [date]: { ...log, meals: [...merged, ...dropped] } };
};

/** Var olan günlüğü döndürür; yoksa plandan türetilmiş (henüz kaydedilmemiş) bir taslak üretir. */
export const dayLogFor = (state: State, date: string): DayLog => {
  const existing = state.dayLogs[date];
  if (existing) return existing;
  const isTraining =
    date === todayKey() ? dayForDate(state.programId, state.cycleIndex, date).kind === 'workout' : true;
  return {
    date,
    isTraining,
    meals: buildDayMeals(state.plan),
  };
};

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initialState(),

      setHydrated: (v) => set({ hydrated: v }),

      // ---------- Antrenman ----------
      setProgram: (id) => set({ programId: getProgram(id).id, cycleIndex: 0, activeSession: null }),

      saveCustomProgram: (program) =>
        set((s) => {
          const customPrograms = { ...s.customPrograms, [program.id]: program };
          syncCustomContent(customPrograms, s.customExercises);
          // Düzenlenen program aktifse döngü indeksi taşabilir; başa sar.
          const cycleIndex =
            s.programId === program.id && s.cycleIndex >= program.cycle.length ? 0 : s.cycleIndex;
          return { customPrograms, cycleIndex };
        }),

      deleteCustomProgram: (id) =>
        set((s) => {
          const customPrograms = { ...s.customPrograms };
          delete customPrograms[id];
          syncCustomContent(customPrograms, s.customExercises);
          // Hazır programın düzenlenmiş sürümü silinince orijinali geri gelir; program değişmez.
          if (isBuiltIn(id)) return { customPrograms };
          const active = s.programId === id;
          return {
            customPrograms,
            programId: active ? DEFAULT_PROGRAM_ID : s.programId,
            cycleIndex: active ? 0 : s.cycleIndex,
            activeSession: active ? null : s.activeSession,
          };
        }),

      addCustomExercise: (exercise) =>
        set((s) => {
          const customExercises = { ...s.customExercises, [exercise.id]: exercise };
          syncCustomContent(s.customPrograms, customExercises);
          return { customExercises };
        }),

      setCycleIndex: (i) =>
        set((s) => {
          const len = getProgram(s.programId).cycle.length;
          return { cycleIndex: ((i % len) + len) % len };
        }),

      advanceCycle: () =>
        set((s) => ({ cycleIndex: (s.cycleIndex + 1) % getProgram(s.programId).cycle.length })),

      startWorkout: (dayId) => {
        const s = get();
        const program = getProgram(s.programId);
        const day = dayId ? program.days[dayId] : dayForDate(s.programId, s.cycleIndex, todayKey());
        if (!day || day.kind !== 'workout') return;
        const session: WorkoutSession = {
          id: uid(),
          dayId: day.id,
          date: todayKey(),
          startedAt: Date.now(),
          exercises: day.exercises.map((p) => {
            const sug = buildSuggestion(s.sessions, p.exerciseId, day.id, p.repMax, s.settings);
            const weight = sug.targetWeight ?? 0;
            // Ağır set + hafif set düzeninde her set geçen seferki kendi ağırlığıyla başlar.
            const prev = lastPerformance(s.sessions, p.exerciseId, day.id);
            const prevSets = prev?.exercise.sets ?? [];
            return {
              exerciseId: p.exerciseId,
              repMin: p.repMin,
              repMax: p.repMax,
              ...(p.ranges ? { ranges: p.ranges } : {}),
              sets: Array.from({ length: plannedSetCount(day.id, p) }, (_, i) => ({
                weight: prevSets[i] && isLogged(prevSets[i]) ? prevSets[i].weight : weight,
                reps: 0,
                done: false,
              })),
            };
          }),
        };
        set({ activeSession: session });
      },

      updateSet: (exIndex, setIndex, patch) =>
        set((s) => {
          if (!s.activeSession) return s;
          const active = clone(s.activeSession);
          const target = active.exercises[exIndex]?.sets[setIndex];
          if (!target) return s;
          active.exercises[exIndex].sets[setIndex] = { ...target, ...patch };
          return { activeSession: active };
        }),

      toggleSetDone: (exIndex, setIndex) =>
        set((s) => {
          if (!s.activeSession) return s;
          const active = clone(s.activeSession);
          const target = active.exercises[exIndex]?.sets[setIndex];
          if (!target) return s;
          target.done = !target.done;
          return { activeSession: active };
        }),

      addSet: (exIndex) =>
        set((s) => {
          if (!s.activeSession) return s;
          const active = clone(s.activeSession);
          const ex = active.exercises[exIndex];
          if (!ex) return s;
          const last = ex.sets[ex.sets.length - 1];
          ex.sets.push({ weight: last ? last.weight : 0, reps: 0, done: false });
          return { activeSession: active };
        }),

      removeSet: (exIndex) =>
        set((s) => {
          if (!s.activeSession) return s;
          const active = clone(s.activeSession);
          const ex = active.exercises[exIndex];
          if (!ex || ex.sets.length <= 1) return s;
          ex.sets.pop();
          return { activeSession: active };
        }),

      completeWorkout: () =>
        set((s) => {
          if (!s.activeSession) return s;
          const finished: WorkoutSession = { ...clone(s.activeSession), completedAt: Date.now() };
          const date = finished.date;
          const dayLogs = { ...s.dayLogs };
          const log = dayLogFor(s, date);
          if (!log.isTraining) {
            dayLogs[date] = {
              ...log,
              isTraining: true,
              meals: log.meals.map((m, i) => {
                if (m.eaten) return m;
                const planned = s.plan[i];
                return planned
                  ? { ...m, items: planned.items.map((it) => ({ ...it })) }
                  : m;
              }),
            };
          } else {
            dayLogs[date] = log;
          }
          const cycle = getProgram(s.programId).cycle;
          const at = cycle.indexOf(finished.dayId);
          return {
            sessions: [...s.sessions, finished],
            activeSession: null,
            restEndsAt: null,
            cycleIndex: at >= 0 ? (at + 1) % cycle.length : s.cycleIndex,
            dayLogs,
          };
        }),

      discardWorkout: () => set({ activeSession: null, restEndsAt: null }),

      startRest: () => set((s) => ({ restEndsAt: Date.now() + s.settings.restSeconds * 1000 })),
      extendRest: (seconds) =>
        set((s) => (s.restEndsAt === null ? s : { restEndsAt: s.restEndsAt + seconds * 1000 })),
      stopRest: () => set({ restEndsAt: null }),

      deleteSession: (id) => set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) })),

      restoreSession: (session) =>
        set((s) => {
          if (s.sessions.some((x) => x.id === session.id)) return s;
          const key = (x: WorkoutSession) => x.completedAt ?? x.startedAt;
          const sessions = [...s.sessions, session].sort((a, b) => key(a) - key(b));
          return { sessions };
        }),

      // ---------- Beslenme ----------
      ensureDay: (date) =>
        set((s) => (s.dayLogs[date] ? s : { dayLogs: { ...s.dayLogs, [date]: dayLogFor(s, date) } })),

      setDayTraining: (date, isTraining) =>
        set((s) => {
          const log = dayLogFor(s, date);
          const rebuilt = buildDayMeals(s.plan);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                isTraining,
                meals: log.meals.map((m, i) =>
                  m.eaten ? m : { ...m, items: rebuilt[i] ? rebuilt[i].items : m.items }
                ),
              },
            },
          };
        }),

      toggleMealEaten: (date, mealId) =>
        set((s) => {
          const log = dayLogFor(s, date);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                meals: log.meals.map((m) => (m.id === mealId ? { ...m, eaten: !m.eaten } : m)),
              },
            },
          };
        }),

      setDayItemAmount: (date, mealId, foodId, amount) =>
        set((s) => {
          const log = dayLogFor(s, date);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                meals: log.meals.map((m) =>
                  m.id === mealId
                    ? {
                        ...m,
                        items: m.items.map((i) =>
                          i.foodId === foodId ? { ...i, amount: Math.max(0, amount) } : i
                        ),
                      }
                    : m
                ),
              },
            },
          };
        }),

      addDayItem: (date, mealId, foodId, amount) =>
        set((s) => {
          const log = dayLogFor(s, date);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                meals: log.meals.map((m) =>
                  m.id === mealId && !m.items.some((i) => i.foodId === foodId)
                    ? { ...m, items: [...m.items, { foodId, amount: Math.max(0, amount) }] }
                    : m
                ),
              },
            },
          };
        }),

      removeDayItem: (date, mealId, foodId) =>
        set((s) => {
          const log = dayLogFor(s, date);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                meals: log.meals.map((m) =>
                  m.id === mealId ? { ...m, items: m.items.filter((i) => i.foodId !== foodId) } : m
                ),
              },
            },
          };
        }),

      resetDayFromPlan: (date) =>
        set((s) => {
          const log = dayLogFor(s, date);
          return {
            dayLogs: {
              ...s.dayLogs,
              [date]: {
                ...log,
                meals: buildDayMeals(s.plan),
              },
            },
          };
        }),

      setPlanItemAmount: (mealId, foodId, amount) =>
        set((s) => {
          const plan = s.plan.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  items: m.items.map((i) =>
                    i.foodId === foodId ? { ...i, amount: Math.max(0, amount) } : i
                  ),
                }
              : m
          );
          return { plan, dayLogs: syncTodayWithPlan(s.dayLogs, plan) };
        }),

      addPlanItem: (mealId, foodId, amount) =>
        set((s) => {
          const plan = s.plan.map((m) =>
            m.id === mealId && !m.items.some((i) => i.foodId === foodId)
              ? { ...m, items: [...m.items, { foodId, amount: Math.max(0, amount) }] }
              : m
          );
          return { plan, dayLogs: syncTodayWithPlan(s.dayLogs, plan) };
        }),

      removePlanItem: (mealId, foodId) =>
        set((s) => {
          const plan = s.plan.map((m) =>
            m.id === mealId ? { ...m, items: m.items.filter((i) => i.foodId !== foodId) } : m
          );
          return { plan, dayLogs: syncTodayWithPlan(s.dayLogs, plan) };
        }),

      addFood: (food) =>
        set((s) => ({ foods: { ...s.foods, [food.id]: { ...food, custom: true } } })),

      removeFood: (foodId) =>
        set((s) => {
          const foods = { ...s.foods };
          if (foods[foodId]?.custom) delete foods[foodId];
          return { foods };
        }),

      setCalorieTarget: (kcal) =>
        set((s) => ({
          calorieTarget: Math.max(0, Math.round(kcal)),
          targetHistory: [...s.targetHistory, { date: todayKey(), kcal: Math.round(kcal) }],
        })),

      matchPlanToTarget: () =>
        set((s) => {
          const current = planMacros(s.plan, s.foods).kcal;
          const delta = s.calorieTarget - current;
          if (Math.abs(delta) < 40) return s;
          const grams = kcalToCarbGrams(delta, s.foods);
          const next = distributeCarbs(s.plan, grams);
          return { plan: next, dayLogs: syncTodayWithPlan(s.dayLogs, next) };
        }),

      applyEnergyTargets: (targets) =>
        set((s) => ({
          calorieTarget: targets.kcal,
          macroTargets: { protein: targets.protein, carbs: targets.carbs, fat: targets.fat },
          targetHistory: [...s.targetHistory, { date: todayKey(), kcal: targets.kcal }],
        })),

      // ---------- Kilo ----------
      setMeasurement: (date, patch) =>
        set((s) => {
          const next: BodyMeasurement = { ...(s.measurements[date] ?? {}) };
          (Object.keys(patch) as (keyof BodyMeasurement)[]).forEach((k) => {
            const v = patch[k];
            if (v === undefined || Number.isNaN(v)) delete next[k];
            else next[k] = Math.round(v * 10) / 10;
          });
          const measurements = { ...s.measurements };
          if (Object.keys(next).length === 0) delete measurements[date];
          else measurements[date] = next;
          return { measurements };
        }),

      removeMeasurement: (date) =>
        set((s) => {
          const measurements = { ...s.measurements };
          delete measurements[date];
          return { measurements };
        }),

      addExtraSet: (dayId, exerciseId) =>
        set((s) => {
          const key = extraSetKey(dayId, exerciseId);
          const extraSets = { ...s.extraSets, [key]: (s.extraSets[key] ?? 0) + 1 };
          syncExtraSets(extraSets);
          return { extraSets };
        }),

      setPushSnapshot: (snapshot) => set({ pushSnapshot: snapshot }),

      dismissReminder: (key, date) =>
        set((s) => ({ dismissedReminders: { ...s.dismissedReminders, [key]: date } })),

      // Elle girilen/düzeltilen değer artık toplu düzeltmenin sonucu değildir: notu kaldır.
      logWeight: (date, kg) =>
        set((s) => {
          const correctedWeights = { ...(s.correctedWeights ?? {}) };
          delete correctedWeights[date];
          return { weights: { ...s.weights, [date]: Math.round(kg * 100) / 100 }, correctedWeights };
        }),

      removeWeight: (date) =>
        set((s) => {
          const weights = { ...s.weights };
          delete weights[date];
          const correctedWeights = { ...(s.correctedWeights ?? {}) };
          delete correctedWeights[date];
          return { weights, correctedWeights };
        }),

      restoreWeightBackup: (id) =>
        set((s) => {
          const backup = (s.weightBackups ?? []).find((b) => b.id === id);
          if (!backup) return s;
          const correctedWeights = { ...(s.correctedWeights ?? {}) };
          Object.keys(backup.weights).forEach((d) => delete correctedWeights[d]);
          return {
            weights: { ...s.weights, ...backup.weights },
            correctedWeights,
            weightBackups: s.weightBackups.map((b) =>
              b.id === id ? { ...b, restoredAt: new Date().toISOString() } : b
            ),
          };
        }),

      /**
       * Haftalık değerlendirme pazar günü açılır ve cevaplanana kadar durur:
       * o haftaya ait bir öneri daha önce cevaplanmadıysa yenisi üretilir.
       */
      checkAdjustment: () => {
        const s = get();
        if (!s.settings.autoAdjustEnabled || s.pendingAdjustment) return;
        const trend = weeklyTrend(s.weights);
        if (!trend.ready || trend.changeKg === null || !trend.endDate) return;

        const sunday = lastSunday();
        const last = s.adjustments[s.adjustments.length - 1];
        // Bu pazarın değerlendirmesi zaten cevaplandıysa tekrar sorma.
        if (last && daysBetween(last.date, sunday) <= 0) return;

        const decision = decideAdjustment(trend.changeKg);
        const grams = decision.kcalDelta === 0 ? 0 : kcalToCarbGrams(decision.kcalDelta, s.foods);
        const nextPlan =
          grams === 0
            ? s.plan
            : distributeCarbs(s.plan, grams);
        const diffs = diffPlans(s.plan, nextPlan);
        const toKcal = s.calorieTarget + decision.kcalDelta;

        const changeText = `${trend.changeKg >= 0 ? '' : '−'}${Math.abs(trend.changeKg).toFixed(2).replace('.', ',')} kg`;
        const head = `Pazar değerlendirmesi: bu hafta ortalama ${changeText} değiştin. ${decision.reason}`;
        const body =
          decision.kcalDelta === 0
            ? 'Kalori hedefinde değişiklik yapmıyorum.'
            : `Günlük kalorini ${s.calorieTarget} → ${toKcal} kcal'a ${decision.kcalDelta > 0 ? 'çıkarıyorum' : 'düşürüyorum'}.`;

        const adjustment: Adjustment = {
          id: uid(),
          date: sunday,
          weeklyChangeKg: trend.changeKg,
          avgNow: trend.avgNow as number,
          avgPrev: trend.avgPrev as number,
          kcalDelta: decision.kcalDelta,
          fromKcal: s.calorieTarget,
          toKcal,
          reason: decision.headline,
          message: `${head} ${body}`,
          changes: diffs.map((d) => ({
            mealId: d.mealId,
            mealName: d.mealName,
            foodId: d.foodId,
            foodName: s.foods[d.foodId]?.name ?? d.foodId,
            from: d.from,
            to: d.to,
          })),
          plan: nextPlan,
          status: 'pending',
        };
        set({ pendingAdjustment: adjustment });
      },

      applyAdjustment: () =>
        set((s) => {
          const adj = s.pendingAdjustment;
          if (!adj) return s;
          const applied: Adjustment = { ...adj, status: 'applied', plan: undefined };
          const carbFood = s.foods[CARB_SOURCE_ID];
          const carbPer = carbFood ? carbFood.carbs / 100 : 0.79;
          const gramDelta = adj.changes
            .filter((c) => c.foodId === CARB_SOURCE_ID)
            .reduce((sum, c) => sum + (c.to - c.from), 0);
          const nextPlan = adj.plan ? adj.plan : s.plan;
          return {
            plan: nextPlan,
            dayLogs: syncTodayWithPlan(s.dayLogs, nextPlan),
            calorieTarget: adj.toKcal,
            macroTargets: {
              ...s.macroTargets,
              carbs: Math.round(s.macroTargets.carbs + gramDelta * carbPer),
            },
            targetHistory: [...s.targetHistory, { date: adj.date, kcal: adj.toKcal }],
            adjustments: [...s.adjustments, applied],
            pendingAdjustment: null,
          };
        }),

      rejectAdjustment: () =>
        set((s) => {
          const adj = s.pendingAdjustment;
          if (!adj) return s;
          return {
            adjustments: [...s.adjustments, { ...adj, status: 'rejected', plan: undefined }],
            pendingAdjustment: null,
          };
        }),

      // ---------- Genel ----------
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      updateProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      exportPayload: () => {
        const s = get();
        return {
          version: 1,
          exportedAt: new Date().toISOString(),
          data: {
            profile: s.profile,
            settings: s.settings,
            programId: s.programId,
            customPrograms: s.customPrograms,
            customExercises: s.customExercises,
            cycleIndex: s.cycleIndex,
            sessions: s.sessions,
            foods: s.foods,
            plan: s.plan,
            calorieTarget: s.calorieTarget,
            macroTargets: s.macroTargets,
            targetHistory: s.targetHistory,
            dayLogs: s.dayLogs,
            weights: s.weights,
            adjustments: s.adjustments,
            measurements: s.measurements,
            weightBackups: s.weightBackups,
            correctedWeights: s.correctedWeights,
            extraSets: s.extraSets,
          },
        };
      },

      importPayload: (raw) => {
        try {
          const parsed = JSON.parse(raw);
          const data = parsed?.data ?? parsed;
          if (!data || typeof data !== 'object') return { ok: false, error: 'Geçersiz JSON yapısı.' };
          const base = initialState();
          set({
            profile: { ...base.profile, ...(data.profile ?? {}) },
            settings: {
              ...base.settings,
              ...(data.settings ?? {}),
              reminders: { ...base.settings.reminders, ...(data.settings?.reminders ?? {}) },
            },
            customPrograms: data.customPrograms ?? {},
            customExercises: data.customExercises ?? {},
            programId: data.programId ?? DEFAULT_PROGRAM_ID,
            cycleIndex: typeof data.cycleIndex === 'number' ? data.cycleIndex : 0,
            sessions: Array.isArray(data.sessions) ? data.sessions : [],
            foods: { ...base.foods, ...(data.foods ?? {}) },
            plan: Array.isArray(data.plan) ? data.plan : base.plan,
            calorieTarget: data.calorieTarget ?? base.calorieTarget,
            macroTargets: data.macroTargets ?? base.macroTargets,
            targetHistory: Array.isArray(data.targetHistory) ? data.targetHistory : base.targetHistory,
            dayLogs: data.dayLogs ?? {},
            weights: data.weights ?? {},
            adjustments: Array.isArray(data.adjustments) ? data.adjustments : [],
            pendingAdjustment: null,
            activeSession: null,
            measurements: data.measurements ?? measurementsFromArm(data.armMeasurements ?? {}),
            weightBackups: Array.isArray(data.weightBackups) ? data.weightBackups : [],
            correctedWeights: data.correctedWeights ?? {},
            extraSets: data.extraSets ?? {},
          });
          syncCustomContent(data.customPrograms ?? {}, data.customExercises ?? {});
          syncExtraSets(data.extraSets ?? {});
          return { ok: true };
        } catch (e) {
          return { ok: false, error: 'JSON okunamadı. Dosyanın tamamını yapıştırdığından emin ol.' };
        }
      },

      resetAll: () => {
        syncCustomContent({}, {});
        syncExtraSets({});
        set({ ...initialState(), hydrated: true });
      },
    }),
    {
      name: 'hipertrofi-store-v1',
      version: 13,
      storage: createJSONStorage(() => AsyncStorage),
      /**
       * v3: öğün planı protein 165 g / yağ 72 g hedefine göre yeniden kuruldu,
       * kalan kalori pirinçten tamamlandı. Kullanıcı beslenme tarafına hiç dokunmadıysa
       * (günlük kaydı ve kalori ayarı yoksa) yeni varsayılanlar uygulanır;
       * dokunduysa mevcut planı bozmamak için olduğu gibi bırakılır.
       * v4: profile cinsiyet/aktivite/hedef alanları ve program seçimi eklendi.
       * v5: dinlenme günü kalori indirimi kaldırıldı (kalori her gün sabit) ve
       *     kullanıcının kendi programları / hareketleri için alanlar eklendi.
       * v6: öğün planı yeniden kuruldu — yurt kahvaltısı (içeriksiz), gainer'lı
       *     ara öğün ve 3.450 kcal hedefi. Kullanıcı bu planı açıkça istedi, bu
       *     yüzden koşulsuz uygulanır; geçmiş günlerin kayıtlarına dokunulmaz.
       * v7: yurt kahvaltısı 250 kcal tahminiyle sayılıyor, gainer servisi 200 g
       *     (etiketteki 744 kcal) olarak düzeltildi, hedef 3.470 kcal.
       * v8: protein 160 g'a indirildi (tavuk göğsü azaltıldı, fark pirinçten),
       *     protein tabanı da 160 g.
       * v9: tavuk/hindi göğsünün "çiğ" değerleri gerçek çiğ değerlerle
       *     düzeltildi (önceden pişmiş değerlerdi). Kullanıcı bu besinleri
       *     elle değiştirmediyse gramajlar protein oranıyla ölçeklenir.
       *     Pişmiş tavuk göğsü ve pişmiş pirinç veritabanına eklendi.
       */
      migrate: (persisted, version) => {
        let state = persisted as Partial<State> | undefined;
        if (!state) return persisted as Store;
        if (version < 8) {
          const base = initialState();
          state = {
            ...state,
            plan: base.plan,
            settings: { ...base.settings, ...(state.settings ?? {}) },
            calorieTarget: base.calorieTarget,
            macroTargets: base.macroTargets,
            // Kullanıcının düzenlediği/eklediği besinler korunur; gainer ve
            // yurt kahvaltısı plan gramajlarıyla tutarlı olmak zorunda olduğu
            // için varsayılan değerlerine döndürülür.
            foods: {
              ...base.foods,
              ...(state.foods ?? {}),
              gainer: base.foods.gainer,
              dorm_breakfast: base.foods.dorm_breakfast,
            },
            dayLogs: syncTodayWithPlan(state.dayLogs ?? {}, base.plan),
            targetHistory: [
              ...(state.targetHistory ?? []),
              { date: todayKey(), kcal: base.calorieTarget },
            ],
          };
        }
        if (version < 9) {
          const base = initialState();
          const foods: Record<string, Food> = { ...base.foods, ...(state.foods ?? {}) };
          const ratios: Record<string, number> = {};
          for (const { id, legacy } of LEGACY_RAW_FIXES) {
            const cur = foods[id];
            // Kullanıcı değeri elle değiştirdiyse dokunma.
            if (cur && cur.kcal === legacy.kcal && cur.protein === legacy.protein) {
              ratios[id] = legacy.protein / base.foods[id].protein;
              foods[id] = base.foods[id];
            }
          }
          if (Object.keys(ratios).length > 0) {
            // Plan v8'e bu sürümde (aynı geçişte) geldiyse zaten yeni gramajlarda.
            // v8 varsayılan planına hiç dokunulmadıysa doğrudan yeni varsayılana geç
            // (ölçekleme yuvarlaması 225/220 yerine 225/225 versin diye).
            const v8Default = base.plan.map((m, i) => ({
              ...m,
              items: m.items.map((it) =>
                it.foodId === 'chicken' ? { ...it, amount: i === 2 ? 165 : 160 } : it
              ),
            }));
            const current = state.plan ?? base.plan;
            const plan =
              version < 8 ||
              (ratios.chicken !== undefined && JSON.stringify(current) === JSON.stringify(v8Default))
                ? base.plan
                : scaleItems(current, ratios, 5);
            const dayLogs = Object.fromEntries(
              Object.entries(state.dayLogs ?? {}).map(([d, log]) => [
                d,
                { ...log, meals: scaleItems(log.meals, ratios, 1) },
              ])
            );
            state = { ...state, foods, plan, dayLogs: syncTodayWithPlan(dayLogs, plan) };
          } else {
            state = { ...state, foods };
          }
        }
        if (version < 10) {
          const base = initialState();
          // Yalnızca ekleme yapılır: var olan antrenman, kilo ve beslenme kayıtlarına dokunulmaz.
          const sessions = [...(state.sessions ?? [])];
          for (const seed of SEED_SESSIONS) {
            if (!sessions.some((x) => x.id === seed.id)) sessions.push(seed);
          }
          sessions.sort((a, b) => (a.completedAt ?? a.startedAt) - (b.completedAt ?? b.startedAt));
          const weights = { ...(state.weights ?? {}) };
          for (const [d, kg] of Object.entries(SEED_WEIGHTS)) if (weights[d] === undefined) weights[d] = kg;
          const armMeasurements = { ...SEED_ARM, ...((state as LegacyState).armMeasurements ?? {}) };
          state = {
            ...state,
            sessions,
            weights,
            armMeasurements,
          } as Partial<State> & LegacyState;
          state = {
            ...state,
            extraSets: state.extraSets ?? {},
            dismissedReminders: state.dismissedReminders ?? {},
            settings: {
              ...base.settings,
              ...(state.settings ?? {}),
              reminders: { ...base.settings.reminders, ...(state.settings?.reminders ?? {}) },
            },
            // Yeni program aktif olur; eski programlar listede kalır.
            programId: 'torso_limbs',
            cycleIndex: 0,
            // Eski programdan yarım kalmış bir oturum varsa korunur.
            activeSession: state.activeSession ?? null,
          };
        }
        if (version < 11) {
          const base = initialState();
          // Ayrı kol kaydı → ölçüm kaydı (kol / bel / göğüs). Hiçbir değer silinmez.
          const { armMeasurements: legacyArm, ...rest } = state as Partial<State> & LegacyState;
          const measurements: Record<string, BodyMeasurement> = {
            ...measurementsFromArm(legacyArm ?? {}),
            ...(rest.measurements ?? {}),
          };
          for (const [d, m] of Object.entries(SEED_MEASUREMENTS))
            measurements[d] = { ...m, ...(measurements[d] ?? {}) };
          // Aylık kol ölçümü hatırlatıcısı kaldırıldı (kol artık her Cuma ölçülüyor).
          const reminders = { ...base.settings.reminders, ...(rest.settings?.reminders ?? {}) } as Record<string, unknown>;
          delete reminders.measure;
          // Torso / Limbs düzenlendiyse aynı program değişiklikleri kullanıcı sürümüne de uygulanır.
          const customPrograms = { ...(rest.customPrograms ?? {}) };
          const own = customPrograms.torso_limbs;
          if (own) {
            const days = { ...own.days };
            const withHang = (id: string) => {
              const d = days[id];
              if (!d || d.kind !== 'workout' || d.exercises.some((e) => e.exerciseId === 'dead_hang')) return;
              days[id] = { ...d, exercises: [...d.exercises, deadHang()] };
            };
            const lb = days.limbs_b;
            if (lb)
              days.limbs_b = {
                ...lb,
                exercises: lb.exercises.map((e) =>
                  e.exerciseId === 'cable_oh_triceps_ext' && e.sets === 3 ? { ...e, sets: 2 } : e
                ),
              };
            withHang('limbs_a');
            withHang('limbs_b');
            customPrograms.torso_limbs = { ...own, days };
          }
          state = {
            ...rest,
            measurements,
            customPrograms,
            settings: {
              ...base.settings,
              ...(rest.settings ?? {}),
              reminders: reminders as unknown as State['settings']['reminders'],
            },
          };
        }
        if (version < 5) {
          const base = initialState();
          state = {
            ...state,
            profile: { ...base.profile, ...(state.profile ?? {}) },
            programId: state.programId ?? DEFAULT_PROGRAM_ID,
            customPrograms: state.customPrograms ?? {},
            customExercises: state.customExercises ?? {},
          };
        }
        if (version < 3) {
          const untouched =
            Object.keys(state.dayLogs ?? {}).length === 0 &&
            (state.adjustments ?? []).length === 0;
          if (untouched) {
            const base = initialState();
            state = {
              ...state,
              plan: base.plan,
              macroTargets: base.macroTargets,
              calorieTarget: base.calorieTarget,
              targetHistory: base.targetHistory,
              settings: {
                ...base.settings,
                ...(state.settings ?? {}),
              },
            };
          }
        }
        if (version < 12) {
          // Sweatshirt düzeltmesi: o ana kadar kayıtlı tüm tartılardan 0,70 kg düş.
          // Önce yedek alınır; bir kez uygulanır (aynı kimlikli yedek varsa atlanır).
          const backups = state.weightBackups ?? [];
          if (!backups.some((b) => b.id === SWEATSHIRT.id) && Object.keys(state.weights ?? {}).length > 0) {
            const r = applySweatshirtCorrection(state.weights ?? {});
            state = {
              ...state,
              weights: r.weights,
              correctedWeights: { ...(state.correctedWeights ?? {}), ...r.corrected },
              weightBackups: [...backups, r.backup],
            };
          } else {
            state = { ...state, weightBackups: backups, correctedWeights: state.correctedWeights ?? {} };
          }
        }
        if (version < 13) {
          // Yeni varsayılan besinler (ör. tuzsuz yer fıstığı) mevcut kuruluma eklenir;
          // kullanıcının eklediği ya da düzenlediği besinler korunur.
          const base = initialState();
          state = { ...state, foods: { ...base.foods, ...(state.foods ?? {}) } };
        }
        return state as Store;
      },
      partialize: (s) => {
        const { hydrated, ...rest } = s;
        return rest as Store;
      },
      onRehydrateStorage: () => (state) => {
        // Kayıt defterini store'daki özel içerikle eşitle, sonra ekranları aç.
        syncCustomContent(state?.customPrograms ?? {}, state?.customExercises ?? {});
        syncExtraSets(state?.extraSets ?? {});
        state?.setHydrated(true);
      },
    }
  )
);

export const yesterday = () => addDays(todayKey(), -1);
