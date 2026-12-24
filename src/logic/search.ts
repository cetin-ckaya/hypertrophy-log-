/**
 * Arama için metni sadeleştirir: küçük harf, Türkçe karakterler ASCII karşılığına
 * (ı→i, ğ→g, ü→u, ş→s, ö→o, ç→c), diğer aksanlar atılır. Böylece "fistik"
 * "Yer fıstığı"yı, "tavuk gogsu" "Tavuk göğsü"nü bulur.
 */
export const fold = (text: string): string =>
  text
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * Eşleştirme için ünsüz yumuşamasını da yok sayar (fıstık → fıstığı, kitap → kitabı):
 * k/g, p/b, t/d, ç/c eşdeğer kabul edilir.
 */
const loose = (text: string): string =>
  fold(text).replace(/k/g, 'g').replace(/p/g, 'b').replace(/t/g, 'd');

/** Sorgudaki her kelime metinde geçiyorsa eşleşir ("tavuk pis" → "Tavuk göğsü (pişmiş)"). */
export const matches = (text: string, query: string): boolean => {
  const words = loose(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = loose(text);
  return words.every((w) => hay.includes(w));
};
