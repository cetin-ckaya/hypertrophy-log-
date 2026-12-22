/**
 * Kilo kayıtlarına toplu düzeltme (ör. tartılırken üstte kalan kıyafet).
 *
 * Düzeltme bir kez, persist geçişinde uygulanır; öncesinde kayıtların bir
 * yedeği alınır ve uygulama içinden geri yüklenebilir.
 */

export type WeightBackup = {
  id: string;
  /** Yedeğin alındığı an (ISO). */
  createdAt: string;
  label: string;
  /** Düzeltmeden önceki kayıtlar: tarih → kg. */
  weights: Record<string, number>;
  /** Geri yüklendiyse zamanı (ISO). */
  restoredAt?: string;
};

export type WeightCorrection = { delta: number; note: string };

/** 21 Aralık 2026 dahil ve öncesi: 700 g'lık sweatshirt ile tartıldı. */
export const SWEATSHIRT = {
  id: 'sweatshirt-2026-12-21',
  until: '2026-12-21',
  delta: -0.7,
  note: 'Sweatshirt düzeltmesi (−0,70 kg) uygulandı.',
  label: 'Sweatshirt düzeltmesi öncesi',
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Saf: düzeltilmiş kayıtları, düzeltilen tarihleri ve yedeği üretir. */
export const applySweatshirtCorrection = (
  weights: Record<string, number>,
  now: Date = new Date()
): {
  weights: Record<string, number>;
  corrected: Record<string, WeightCorrection>;
  backup: WeightBackup;
} => {
  const next: Record<string, number> = { ...weights };
  const corrected: Record<string, WeightCorrection> = {};
  for (const [date, kg] of Object.entries(weights)) {
    if (date <= SWEATSHIRT.until && typeof kg === 'number') {
      next[date] = round2(kg + SWEATSHIRT.delta);
      corrected[date] = { delta: SWEATSHIRT.delta, note: SWEATSHIRT.note };
    }
  }
  return {
    weights: next,
    corrected,
    backup: { id: SWEATSHIRT.id, createdAt: now.toISOString(), label: SWEATSHIRT.label, weights: { ...weights } },
  };
};
