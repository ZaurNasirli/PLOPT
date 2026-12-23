/**
 * Search that forgives the letters: «бакиханов» finds Bakıxanov, «genclik» finds Gənclik, and a word typed in
 * the wrong keyboard layout («кшеь») still finds Ritm.
 */

const FOLD: Record<string, string> = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ş: 's', ç: 'c', ё: 'е' };

/** lower case without accents; Cyrillic stays Cyrillic */
export function fold(text: string): string {
  return text
    .replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
    .replace(/[əıöüğşçё]/g, c => FOLD[c])
    // й must not lose its mark
    .replace(/й/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'й');
}

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'k', д: 'd', е: 'a', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'k', ц: 's', ч: 'c', ш: 's', щ: 's', ъ: '', ы: 'i', ь: '', э: 'a', ю: 'u', я: 'a', ә: 'a', ө: 'o', ү: 'u', ғ: 'k', ҝ: 'k', һ: 'k', ҹ: 'c',
};

/** how a word sounds, the same for Latin and Cyrillic spelling */
export function sound(folded: string): string {
  return folded
    .replace(/дж/g, 'c').replace(/[а-яәөүғҝһҹ]/g, c => CYR[c] ?? c)
    .replace(/sh/g, 's').replace(/ch/g, 'c').replace(/zh/g, 'j').replace(/kh|gh/g, 'k')
    .replace(/y([aeou])/g, '$1').replace(/y/g, 'i').replace(/[hxqg]/g, 'k').replace(/w/g, 'v').replace(/e/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
}

const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU = 'йцукенгшщзхъфывапролджэячсмитьбюё';
/** the same keys in the other layout */
export function swapLayout(text: string): string {
  const cyrillic = /[а-яё]/i.test(text);
  const from = cyrillic ? RU : EN, to = cyrillic ? EN : RU;
  return [...text.toLowerCase()].map(c => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
}

export interface Indexed { words: string[]; text: string; sounds: string[]; soundText: string }

export function indexText(text: string): Indexed {
  const f = fold(text);
  const words = f.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const sounds = words.map(sound);
  return { words, text: words.join(' '), sounds, soundText: sounds.join(' ') };
}

/** 0 = no match; whole word > start of a word > inside; the same letters > the same sound */
function tokenScore(token: string, x: Indexed): number {
  if (x.words.includes(token)) return 100;
  if (x.words.some(w => w.startsWith(token))) return 80;
  if (token.length >= 2 && x.text.includes(token)) return 50;
  if (/^\d+$/.test(token)) return 0;
  const s = sound(token);
  if (s.length < 2) return 0;
  if (x.sounds.includes(s)) return 46;
  if (x.sounds.some(w => w.startsWith(s))) return 40;
  if (s.length >= 4 && x.soundText.includes(s)) return 24;
  return 0;
}

export interface Searchable { title: Indexed; /** codes, order numbers, driver, other names */ extra: Indexed; weight?: number }

/** every word of the query must be found; 0 = no */
export function score(query: string, item: Searchable): number {
  const tokens = fold(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (tokens.length === 0) return 0;
  let sum = 0;
  for (const token of tokens) {
    const best = Math.max(tokenScore(token, item.title), tokenScore(token, item.extra) * 0.7);
    if (best === 0) return 0;
    sum += best;
  }
  // a short title that is almost the query itself goes first
  const near = Math.min(1, fold(query).length / Math.max(1, item.title.text.length));
  return sum / tokens.length + near * 12 + (item.weight ?? 0);
}

/** Best items first; the other keyboard layout is tried when the query as typed finds little */
export function search<T extends Searchable>(query: string, items: readonly T[], limit: number): T[] {
  const run = (q: string, minus: number) => items.map(item => ({ item, s: score(q, item) - minus })).filter(r => r.s > 0);
  let found = run(query, 0);
  if (found.length < 3 && query.trim().length >= 2) {
    const known = new Set(found.map(f => f.item));
    found = [...found, ...run(swapLayout(query), 15).filter(r => !known.has(r.item))];
  }
  // «перевозка» for «перевозку», «настройка» for «настройки»: long words may differ in the ending
  for (let cut = 1; cut <= 2 && found.length === 0; cut++) {
    const shorter = query.trim().split(/\s+/).map(w => /^\p{L}{5,}$/u.test(w) ? w.slice(0, -cut) : w).join(' ');
    if (shorter !== query.trim()) found = run(shorter, 25 * cut);
  }
  return found.sort((a, b) => b.s - a.s).slice(0, limit).map(r => r.item);
}
