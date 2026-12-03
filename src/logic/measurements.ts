import { isLegacyArm } from '../data/seed';
import { BodyMeasurement } from '../types';
import { addDays } from './date';

export type MeasureKey = 'arm' | 'waist' | 'chest';

export const MEASURE_LABEL: Record<MeasureKey, string> = { arm: 'Kol', waist: 'Bel', chest: 'Göğüs' };

/** Karşılaştırmaya ve ortalamaya katılır mı? (eski koşullardaki kol ölçümleri katılmaz) */
export const isComparable = (key: MeasureKey, date: string) => !(key === 'arm' && isLegacyArm(date));

/** Bir ölçünün tarih sıralı kayıtları. */
export const series = (all: Record<string, BodyMeasurement>, key: MeasureKey) =>
  Object.entries(all)
    .filter(([, m]) => typeof m?.[key] === 'number')
    .map(([date, m]) => ({ date, value: m[key] as number, legacy: !isComparable(key, date) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

/** [date-27, date] aralığındaki karşılaştırılabilir ölçümlerin ortalaması (4 haftalık). */
export const fourWeekAverage = (
  all: Record<string, BodyMeasurement>,
  key: MeasureKey,
  date: string
): number | null => {
  const from = addDays(date, -27);
  const values = series(all, key)
    .filter((e) => !e.legacy && e.date >= from && e.date <= date)
    .map((e) => e.value);
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
};

/** Aralıktaki en son karşılaştırılabilir ölçüm. */
export const latestIn = (
  all: Record<string, BodyMeasurement>,
  key: MeasureKey,
  from: string,
  to: string
): { date: string; value: number } | null => {
  const list = series(all, key).filter((e) => !e.legacy && e.date >= from && e.date <= to);
  return list.length ? list[list.length - 1] : null;
};

export const cm = (v: number) => `${v.toFixed(1).replace('.', ',')} cm`;
