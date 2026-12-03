import { exerciseById, isTimed, setRange } from '../data/program';
import { SessionExercise, SetLog, Settings, WorkoutSession } from '../types';
import { fromKey, toKey } from './date';

export const isLogged = (s: SetLog) => s.reps > 0;
/** 0 kg / 0 tekrar girilen set "atlandı" sayılır; ilerleme hesaplarına girmez. */
export const isSkipped = (s: SetLog) => s.weight === 0 && s.reps === 0;
export const skippedCount = (e: SessionExercise) => e.sets.filter(isSkipped).length;
export const loggedSets = (e: SessionExercise) => e.sets.filter(isLogged);

/** Epley: 1RM = ağırlık × (1 + tekrar / 30) */
export const epley = (weight: number, reps: number) => weight * (1 + reps / 30);

export const setE1RM = (s: SetLog) => epley(s.weight, s.reps);

export const bestSet = (sets: SetLog[]): SetLog | null => {
  const logged = sets.filter(isLogged);
  if (logged.length === 0) return null;
  return logged.reduce((best, s) => (setE1RM(s) > setE1RM(best) ? s : best));
};

export const topWeight = (sets: SetLog[]): number =>
  sets.filter(isLogged).reduce((max, s) => Math.max(max, s.weight), 0);

export const totalReps = (sets: SetLog[]): number =>
  sets.filter(isLogged).reduce((sum, s) => sum + s.reps, 0);

export const setVolume = (sets: SetLog[]): number =>
  sets.filter(isLogged).reduce((sum, s) => sum + s.weight * s.reps, 0);

/** Set başına ortalama tekrar — set sayısı değişse de karşılaştırılabilir kalsın diye. */
export const avgReps = (sets: SetLog[]): number => {
  const logged = sets.filter(isLogged);
  return logged.length === 0 ? 0 : totalReps(sets) / logged.length;
};

export const formatSets = (sets: SetLog[]): string =>
  sets
    .filter(isLogged)
    .map((s) => `${trimNum(s.weight)} kg × ${s.reps}`)
    .join(', ');

/** Kısa biçim: "12,5×9 · 7,5×12" (atlanan setler "atlandı"). */
export const formatSetsShort = (sets: SetLog[], exerciseId?: string): string => {
  const timed = exerciseId ? isTimed(exerciseId) : false;
  return sets
    .filter((s) => isLogged(s) || isSkipped(s))
    .map((s) => (isSkipped(s) ? 'atlandı' : timed ? `${s.reps} sn` : `${trimNum(s.weight)}×${s.reps}`))
    .join(' · ');
};

export const trimNum = (n: number): string =>
  (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)))).replace('.', ',');

export type PastPerformance = {
  session: WorkoutSession;
  exercise: SessionExercise;
  sameDay: boolean;
};

const completed = (sessions: WorkoutSession[]) =>
  sessions
    .filter((s) => s.completedAt)
    .slice()
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

/** Aynı antrenman gününde bu hareketin geçmişi (en yeni önce). */
export const exerciseHistory = (
  sessions: WorkoutSession[],
  exerciseId: string,
  dayId?: string
): PastPerformance[] =>
  completed(sessions)
    .filter((s) => (dayId ? s.dayId === dayId : true))
    .map((s) => {
      const exercise = s.exercises.find((e) => e.exerciseId === exerciseId);
      return exercise && loggedSets(exercise).length > 0
        ? { session: s, exercise, sameDay: !dayId || s.dayId === dayId }
        : null;
    })
    .filter((x): x is PastPerformance => x !== null);

export const lastPerformance = (
  sessions: WorkoutSession[],
  exerciseId: string,
  dayId: string
): PastPerformance | null => {
  const sameDay = exerciseHistory(sessions, exerciseId, dayId);
  if (sameDay.length > 0) return sameDay[0];
  const any = exerciseHistory(sessions, exerciseId);
  return any.length > 0 ? { ...any[0], sameDay: false } : null;
};

export type SuggestionKind = 'first' | 'increase' | 'rep_progress' | 'hold' | 'stall';

export type Suggestion = {
  kind: SuggestionKind;
  text: string;
  targetWeight?: number;
  /** Bu hareket son antrenmanda ilerleme kaydetti mi (ağırlık veya tekrar). */
  progressed?: boolean;
};

/**
 * İki antrenman arasında overload olup olmadığı.
 * Ağırlık arttıysa VEYA aynı ağırlıkta set başına tekrar arttıysa overload sayılır.
 */
export const didOverload = (
  current: SessionExercise,
  previous: SessionExercise
): 'weight' | 'reps' | null => {
  const wNow = topWeight(current.sets);
  const wPrev = topWeight(previous.sets);
  if (wNow > wPrev) return 'weight';
  if (wNow === wPrev && avgReps(current.sets) > avgReps(previous.sets)) return 'reps';
  return null;
};

export const increment = (exerciseId: string, settings: Settings): number => {
  const meta = exerciseById(exerciseId);
  return meta && meta.type === 'compound'
    ? settings.compoundIncrement
    : settings.isolationIncrement;
};

/**
 * Progressive overload önerisi:
 * - Hedef aralığın üst sınırına TÜM work-set'lerde ulaşıldıysa → ağırlığı artır
 * - Ağırlık aynı kalıp set başına tekrar arttıysa → bu da overload; ağırlıkta kal
 * - Hiçbiri olmadıysa → aynı ağırlıkta kal
 * - Aynı ağırlıkta 3 antrenman üst üste ne ağırlık ne tekrar arttıysa → deload / form uyarısı
 */
export const buildSuggestion = (
  sessions: WorkoutSession[],
  exerciseId: string,
  dayId: string,
  repMax: number,
  settings: Settings
): Suggestion => {
  const history = exerciseHistory(sessions, exerciseId, dayId);
  if (history.length === 0)
    return { kind: 'first', text: 'İlk kayıt — teknikte kalabileceğin bir ağırlıkla başla.' };

  const last = history[0];
  const sets = loggedSets(last.exercise);
  const weight = topWeight(last.exercise.sets);

  // Süreli hareket (Dead Hang): süre SetLog.reps'te saniye olarak tutulur.
  if (isTimed(exerciseId)) {
    const prevSets = history[1] ? loggedSets(history[1].exercise) : [];
    const firstNow = sets[0]?.reps ?? 0;
    const firstPrev = prevSets[0]?.reps ?? 0;
    if (sets.length > 0 && sets.every((s) => s.reps >= repMax))
      return {
        kind: 'increase',
        targetWeight: 0,
        progressed: firstPrev > 0 && firstNow > firstPrev,
        text: `Tüm setlerde ${repMax} sn'ye ulaştın → hedefe ulaştın, süreyi koru.`,
      };
    if (firstPrev > 0 && firstNow > firstPrev)
      return {
        kind: 'rep_progress',
        targetWeight: 0,
        progressed: true,
        text: `Süre ✓ — 1. sette +${firstNow - firstPrev} sn. Hedef ${repMax} sn.`,
      };
    return {
      kind: 'hold',
      targetWeight: 0,
      progressed: false,
      text: `Hedef ${repMax} sn.`,
    };
  }

  const previous = history[1] ?? null;
  const overload = previous ? didOverload(last.exercise, previous.exercise) : null;

  // Son 3 antrenmanın hiçbirinde ne ağırlık ne de tekrar arttıysa takılma vardır.
  const stalled =
    history.length >= 3 &&
    history.slice(0, 3).every((h) => topWeight(h.exercise.sets) === weight) &&
    didOverload(history[0].exercise, history[1].exercise) === null &&
    didOverload(history[1].exercise, history[2].exercise) === null;

  // Set bazlı aralık varsa (ör. 5-9 / 8-12) her set kendi üst sınırına göre değerlendirilir.
  const ranged = Boolean(last.exercise.ranges && last.exercise.ranges.length > 1);
  const hitTop =
    sets.length > 0 &&
    last.exercise.sets.every(
      (s, i) => !isLogged(s) || s.reps >= setRange({ ...last.exercise, repMax }, i)[1]
    );
  const topText = ranged
    ? `Tüm setlerde aralığın üst sınırına ulaştın (${last.exercise
        .ranges!.map((x) => x[1])
        .join(' / ')}) → ağırlığı artır.`
    : `Tüm setlerde ${repMax} tekrara ulaştın → ağırlığı artır.`;

  if (hitTop) {
    // Ne kadar artıracağına kullanıcı karar verir; uyarı miktar söylemez.
    return {
      kind: 'increase',
      targetWeight: weight,
      progressed: overload !== null,
      text: topText,
    };
  }

  if (overload === 'reps') {
    const gain = avgReps(last.exercise.sets) - avgReps((previous as PastPerformance).exercise.sets);
    return {
      kind: 'rep_progress',
      targetWeight: weight,
      progressed: true,
      text: `Overload ✓ — aynı ağırlıkta set başına +${trimNum(
        Math.round(gain * 10) / 10
      )} tekrar yaptın. Aynı ağırlıkta kal, tüm setlerde ${repMax} tekrara ulaşınca artır.`,
    };
  }

  if (overload === 'weight') {
    return {
      kind: 'rep_progress',
      targetWeight: weight,
      progressed: true,
      text: `Overload ✓ — ağırlığı artırdın. Burada tekrarları ${repMax}'e taşımaya çalış.`,
    };
  }

  if (stalled)
    return {
      kind: 'stall',
      targetWeight: weight,
      progressed: false,
      text: `3 antrenmandır ne ağırlık ne tekrar arttı. Deload veya form / dinlenme kontrolü yap.`,
    };

  return {
    kind: 'hold',
    targetWeight: weight,
    progressed: false,
    text: `Aynı ağırlıkta kal — ağırlık artırmadan tekrar eklemek de overload sayılır. Hedef üst sınır ${repMax} tekrar.`,
  };
};

export type PersonalRecord = {
  exerciseId: string;
  name: string;
  group: string;
  maxWeight: number;
  maxWeightReps: number;
  maxWeightDate: string;
  bestE1RM: number;
  bestE1RMDate: string;
  /** Süreli harekette (Dead Hang) en uzun süre (sn); diğerlerinde undefined. */
  bestSeconds?: number;
};

export const personalRecords = (sessions: WorkoutSession[]): PersonalRecord[] => {
  const map = new Map<string, PersonalRecord>();
  completed(sessions).forEach((session) => {
    session.exercises.forEach((ex) => {
      loggedSets(ex).forEach((set) => {
        const meta = exerciseById(ex.exerciseId);
        if (!meta) return;
        const current =
          map.get(ex.exerciseId) ||
          {
            exerciseId: ex.exerciseId,
            name: meta.name,
            group: meta.group,
            maxWeight: 0,
            maxWeightReps: 0,
            maxWeightDate: session.date,
            bestE1RM: 0,
            bestE1RMDate: session.date,
          };
        if (isTimed(ex.exerciseId)) {
          if (set.reps > (current.bestSeconds ?? 0)) {
            current.bestSeconds = set.reps;
            current.bestE1RMDate = session.date;
          }
          map.set(ex.exerciseId, current);
          return;
        }
        if (set.weight > current.maxWeight) {
          current.maxWeight = set.weight;
          current.maxWeightReps = set.reps;
          current.maxWeightDate = session.date;
        }
        const e1 = setE1RM(set);
        if (e1 > current.bestE1RM) {
          current.bestE1RM = e1;
          current.bestE1RMDate = session.date;
        }
        map.set(ex.exerciseId, current);
      });
    });
  });
  return Array.from(map.values()).sort((a, b) => b.bestE1RM - a.bestE1RM);
};

export type ExercisePoint = { date: string; weight: number; e1rm: number; volume: number };

export const exerciseProgress = (
  sessions: WorkoutSession[],
  exerciseId: string
): ExercisePoint[] =>
  completed(sessions)
    .slice()
    .reverse()
    .map((session) => {
      const ex = session.exercises.find((e) => e.exerciseId === exerciseId);
      if (!ex || loggedSets(ex).length === 0) return null;
      const best = bestSet(ex.sets);
      return {
        date: session.date,
        weight: topWeight(ex.sets),
        e1rm: best ? setE1RM(best) : 0,
        volume: setVolume(ex.sets),
      };
    })
    .filter((x): x is ExercisePoint => x !== null);

export const weekStart = (dateKey: string): string => {
  const d = fromKey(dateKey);
  const day = (d.getDay() + 6) % 7; // Pazartesi = 0
  d.setDate(d.getDate() - day);
  return toKey(d);
};

export type WeeklyVolume = { week: string; total: number; byGroup: Record<string, number> };

export const weeklyVolume = (sessions: WorkoutSession[]): WeeklyVolume[] => {
  const map = new Map<string, WeeklyVolume>();
  completed(sessions).forEach((session) => {
    const week = weekStart(session.date);
    const entry = map.get(week) || { week, total: 0, byGroup: {} };
    session.exercises.forEach((ex) => {
      const meta = exerciseById(ex.exerciseId);
      if (!meta) return;
      const vol = setVolume(ex.sets);
      entry.total += vol;
      entry.byGroup[meta.group] = (entry.byGroup[meta.group] || 0) + vol;
    });
    map.set(week, entry);
  });
  return Array.from(map.values()).sort((a, b) => (a.week < b.week ? -1 : 1));
};

export const sessionVolume = (session: WorkoutSession): number =>
  session.exercises.reduce((sum, ex) => sum + setVolume(ex.sets), 0);

export const sessionSetCount = (session: WorkoutSession): number =>
  session.exercises.reduce((sum, ex) => sum + loggedSets(ex).length, 0);

/**
 * Limbs B Preacher Curl: en son Limbs B seansında 1. set eşiği
 * (12,5 kg × 9) yakalandıysa o seansın bilgisini döndürür.
 */
export const preacherThresholdHit = (
  sessions: WorkoutSession[],
  threshold: { dayId: string; exerciseId: string; weight: number; reps: number }
): { date: string; weight: number; reps: number } | null => {
  const history = exerciseHistory(sessions, threshold.exerciseId, threshold.dayId).filter(
    (h) => h.session.dayId === threshold.dayId
  );
  const last = history[0];
  if (!last) return null;
  const first = last.exercise.sets[0];
  if (!first || !isLogged(first)) return null;
  return first.weight >= threshold.weight && first.reps >= threshold.reps
    ? { date: last.session.date, weight: first.weight, reps: first.reps }
    : null;
};
