import { PREACHER_THRESHOLD, dayById, exerciseById, getProgram, isTimed } from '../data/program';
import { BodyMeasurement, DayLog, Food, Settings, WorkoutSession } from '../types';
import { eatenMacros } from './nutrition';
import { MEASURE_LABEL, MeasureKey, fourWeekAverage, latestIn } from './measurements';
import { addDays, fromKey } from './date';
import {
  buildSuggestion,
  exerciseHistory,
  formatSetsShort,
  isLogged,
  preacherThresholdHit,
  setE1RM,
  skippedCount,
  weekStart,
} from './progression';

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const dm = (key: string) => {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

const num = (n: number, digits = 2) => n.toFixed(digits).replace('.', ',');

/** İşaretli fark: +0,3 / -0,5; yuvarlanınca sıfırsa işaretsiz "0,0". */
const signedNum = (d: number, digits: number) => {
  const text = num(Math.abs(d), digits);
  return Number(text.replace(',', '.')) === 0 ? text : `${d > 0 ? '+' : '-'}${text}`;
};

const inRange = (key: string, from: string, to: string) => key >= from && key <= to;

/** Haftanın Pazartesi–Cuma aralığı (hafta sonu da o haftaya sayılır). */
export const checkinWeek = (today: string) => {
  const mon = weekStart(today);
  return { mon, fri: addDays(mon, 4), sun: addDays(mon, 6) };
};

export const rangeLabel = (mon: string, fri: string) => {
  const a = fromKey(mon);
  const b = fromKey(fri);
  if (a.getFullYear() !== b.getFullYear())
    // Yıl sınırını geçen hafta: "28 Ara 2026 – 1 Oca 2027"
    return `${dm(mon)} ${a.getFullYear()} – ${dm(fri)} ${b.getFullYear()}`;
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]} ${b.getFullYear()}`
    : `${dm(mon)} – ${dm(fri)} ${b.getFullYear()}`;
};

const avg = (values: number[]) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);

/** 1. setin Epley 1RM'ine göre %1 eşikli ok. */
export const progressArrow = (now: number, prev: number): '↑' | '=' | '↓' => {
  if (prev <= 0) return '=';
  const change = (now - prev) / prev;
  return change > 0.01 ? '↑' : change < -0.01 ? '↓' : '=';
};

type Input = {
  sessions: WorkoutSession[];
  weights: Record<string, number>;
  measurements: Record<string, BodyMeasurement>;
  programId: string;
  settings: Settings;
  extraSets: Record<string, number>;
  /** Beslenme özeti için (isteğe bağlı). */
  dayLogs?: Record<string, DayLog>;
  foods?: Record<string, Food>;
  calorieTarget?: number;
  proteinTarget?: number;
};

export const buildCheckin = (input: Input, today: string): string => {
  const { mon, fri, sun } = checkinWeek(today);
  const prevMon = addDays(mon, -7);
  const prevFri = addDays(fri, -7);
  const lines: string[] = [];

  lines.push(`HAFTALIK CHECK-IN – ${rangeLabel(mon, fri)}`, '');

  // ---------- Kilo ----------
  const weekWeights = Object.entries(input.weights)
    .filter(([d]) => inRange(d, mon, fri))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const prevWeights = Object.entries(input.weights)
    .filter(([d]) => inRange(d, prevMon, prevFri))
    .map(([, w]) => w);
  const nowAvg = avg(weekWeights.map(([, w]) => w));
  const prevAvg = avg(prevWeights);
  lines.push('KİLO');
  lines.push(
    `Girilen günler: ${weekWeights.length ? weekWeights.map(([d, w]) => `${dm(d)}: ${num(w)}`).join(', ') : 'yok'}`
  );
  const diff =
    nowAvg !== null && prevAvg !== null ? `${signedNum(nowAvg - prevAvg, 2)} kg` : '—';
  lines.push(
    `Haftalık ortalama: ${nowAvg === null ? '—' : `${num(nowAvg)} kg`} (geçen hafta: ${
      prevAvg === null ? '—' : `${num(prevAvg)} kg`
    }, fark: ${diff})`,
    ''
  );

  // ---------- Ölçümler ----------
  // Bu haftanın (Pzt–Paz) son ölçümü; geçen hafta = önceki haftanın son ölçümü.
  lines.push('ÖLÇÜMLER');
  const prevSun = addDays(sun, -7);
  const measureLine = (k: MeasureKey) => {
    const now = latestIn(input.measurements, k, mon, sun);
    if (!now) return null;
    const prev = latestIn(input.measurements, k, prevMon, prevSun);
    const avg4 = fourWeekAverage(input.measurements, k, now.date);
    const d = prev ? now.value - prev.value : null;
    return `- ${MEASURE_LABEL[k]}: ${num(now.value, 1)} cm (geçen hafta: ${
      prev ? `${num(prev.value, 1)} cm` : '—'
    }, fark: ${d === null ? '—' : signedNum(d, 1)}) | 4 haftalık ortalama: ${
      avg4 === null ? '—' : `${num(avg4, 1)} cm`
    }`;
  };
  const arm = measureLine('arm');
  const waist = measureLine('waist');
  const chest = latestIn(input.measurements, 'chest', mon, sun);
  if (!arm && !waist && !chest) lines.push('Bu hafta ölçüm yok');
  else {
    lines.push(arm ?? '- Kol: bu hafta ölçüm yok');
    lines.push(waist ?? '- Bel: bu hafta ölçüm yok');
    if (chest) lines.push(`- Göğüs: ${num(chest.value, 1)} cm`);
  }
  lines.push('');

  // ---------- Beslenme ----------
  // "Yedim" işaretlenen öğünlerden; yalnızca en az bir öğünü işaretlenmiş günler sayılır.
  if (input.dayLogs && input.foods) {
    const foods = input.foods;
    const logged = Object.values(input.dayLogs)
      .filter((l) => inRange(l.date, mon, fri) && l.meals.some((m) => m.eaten))
      .map((l) => ({ m: eatenMacros(l.meals, foods), full: l.meals.length > 0 && l.meals.every((x) => x.eaten) }));
    lines.push('BESLENME');
    if (logged.length === 0) lines.push('Bu hafta öğün kaydı yok');
    else {
      const kcal = logged.reduce((s, x) => s + x.m.kcal, 0) / logged.length;
      const protein = logged.reduce((s, x) => s + x.m.protein, 0) / logged.length;
      const target = input.calorieTarget;
      const gap = target ? kcal - target : null;
      lines.push(
        `- Ortalama: ${Math.round(kcal).toLocaleString('tr-TR')} kcal${
          target ? ` (hedef ${target.toLocaleString('tr-TR')}, fark: ${gap! >= 0 ? '+' : '-'}${Math.abs(Math.round(gap!)).toLocaleString('tr-TR')})` : ''
        } · protein ${Math.round(protein)} g${input.proteinTarget ? ` (hedef ${input.proteinTarget} g)` : ''}`
      );
      lines.push(
        `- Kayıt: ${logged.length}/5 gün · tüm öğünler tamam: ${logged.filter((x) => x.full).length} gün`
      );
    }
    lines.push('');
  }

  // ---------- Antrenman ----------
  lines.push('ANTRENMAN');
  const week = input.sessions
    .filter((s) => s.completedAt && inRange(s.date, mon, fri))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.completedAt ?? 0) - (b.completedAt ?? 0)));
  // Haftalık programda plana uyum: Pzt–Cum planlanan antrenman günleri, tamamlananlar ve kaçırılanlar.
  const program = getProgram(input.programId);
  if (program.schedule) {
    const planned: { dayId: string; date: string; weekday: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const date = addDays(mon, i);
      const weekday = fromKey(date).getDay();
      const day = program.days[program.schedule[weekday]];
      if (day && day.kind === 'workout') planned.push({ dayId: day.id, date, weekday });
    }
    if (planned.length > 0) {
      const doneIds = new Set(week.map((s) => s.dayId));
      const done = planned.filter((p) => doneIds.has(p.dayId)).length;
      // Henüz gelmemiş günler kaçırılmış sayılmaz.
      const missed = planned.filter((p) => !doneIds.has(p.dayId) && p.date < today);
      const short = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
      lines.push(
        `Tamamlanan: ${done}/${planned.length}${
          missed.length
            ? ` · Kaçırılan: ${missed
                .map((p) => `${program.days[p.dayId].name} (${short[p.weekday]})`)
                .join(', ')}`
            : ''
        }`
      );
    }
  }
  if (week.length === 0) lines.push('Bu hafta tamamlanan antrenman yok.');
  week.forEach((session) => {
    lines.push(`${dayById(session.dayId)?.name ?? session.dayId} – ${dm(session.date)}`);
    session.exercises.forEach((ex) => {
      const name = exerciseById(ex.exerciseId)?.name ?? ex.exerciseId;
      // Seansta olup hiç set girilmemiş hareket: "yapılmadı" (uyarılarda da listelenir).
      const current = formatSetsShort(ex.sets, ex.exerciseId) || 'yapılmadı';
      // Geçen hafta: önce aynı gün (Torso A ↔ Torso A), yoksa geçen haftanın herhangi bir seansı.
      const history = exerciseHistory(input.sessions, ex.exerciseId).filter(
        (h) => h.session.date < session.date && inRange(h.session.date, prevMon, addDays(prevMon, 6))
      );
      const prev = history.find((h) => h.session.dayId === session.dayId) ?? history[0];
      const prevText = prev ? formatSetsShort(prev.exercise.sets, ex.exerciseId) : 'kayıt yok';
      const first = ex.sets.find(isLogged);
      const prevFirst = prev?.exercise.sets.find(isLogged);
      // Dead Hang gibi süreli harekette ok 1. setin süresine göre (saniye artışı), diğerlerinde Epley 1RM %1.
      const arrow =
        first && prevFirst
          ? ` ${
              isTimed(ex.exerciseId)
                ? first.reps > prevFirst.reps
                  ? '↑'
                  : first.reps < prevFirst.reps
                    ? '↓'
                    : '='
                : progressArrow(setE1RM(first), setE1RM(prevFirst))
            }`
          : '';
      lines.push(`- ${name}: ${current} (geçen hafta: ${prevText})${arrow}`);
    });
  });
  lines.push('');

  // ---------- Uyarılar ----------
  lines.push('UYARILAR');
  const warnings: string[] = [];
  // program yukarıda tanımlı (plan uyumu).
  const seen = new Set<string>();
  Object.values(program.days).forEach((day) => {
    if (day.kind !== 'workout') return;
    day.exercises.forEach((pe) => {
      const key = `${day.id}:${pe.exerciseId}`;
      if (seen.has(key)) return;
      seen.add(key);
      const sug = buildSuggestion(input.sessions, pe.exerciseId, day.id, pe.repMax, input.settings);
      if (sug.kind === 'stall')
        warnings.push(`${exerciseById(pe.exerciseId)?.name ?? pe.exerciseId} (${day.name}): 3 seanstır ilerleme yok`);
    });
  });
  week.forEach((session) =>
    session.exercises.forEach((ex) => {
      const n = skippedCount(ex);
      const where = `${dayById(session.dayId)?.name ?? session.dayId} ${dm(session.date)} · ${
        exerciseById(ex.exerciseId)?.name ?? ex.exerciseId
      }`;
      if (n > 0) warnings.push(`${where}: ${n} set atlandı`);
      else if (!ex.sets.some(isLogged)) warnings.push(`${where}: yapılmadı (set girilmedi)`);
    })
  );
  const preacherKey = `${PREACHER_THRESHOLD.dayId}:${PREACHER_THRESHOLD.exerciseId}`;
  const hit = preacherThresholdHit(input.sessions, PREACHER_THRESHOLD);
  if (hit && !(input.extraSets[preacherKey] > 0))
    warnings.push(
      `Preacher Curl (Limbs B): ${dm(hit.date)} 1. sette ${num(hit.weight, hit.weight % 1 ? 1 : 0)}×${
        hit.reps
      } — 12,5 kg × 9 eşiği geçildi, 3. set eklenecek`
    );
  if (warnings.length === 0) lines.push('- Yok');
  warnings.forEach((w) => lines.push(`- ${w}`));
  lines.push('');

  while (lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
};
