import { describe, expect, it } from 'vitest';
import { fold, indexText, score, search, sound, swapLayout } from './match';

const item = (title: string, extra = '', weight = 0) => ({ name: title, title: indexText(title), extra: indexText(extra), weight });
const names = (q: string, list: ReturnType<typeof item>[]) => search(q, list, 10).map(x => x.name);

describe('fold and sound', () => {
  it('drops the marks of Azerbaijani, Turkish and Russian letters', () => {
    expect(fold('Gənclik')).toBe('genclik');
    expect(fold('İçərişəhər')).toBe('icerişeher'.replace('ş', 's'));
    expect(fold('Ёлка Йол')).toBe('елка йол');
  });
  it('Latin and Cyrillic spellings of Baku places sound the same', () => {
    const pairs: [string, string][] = [
      ['Bakıxanov', 'Бакиханов'], ['Gənclik', 'Гянджлик'], ['Sumqayıt', 'Сумгаит'], ['Xırdalan', 'Хырдалан'], ['Əhmədli', 'Ахмедли'],
      ['Binəqədi', 'Бинагади'], ['Hövsan', 'Говсан'], ['Suraxanı', 'Сураханы'], ['Yasamal', 'Ясамал'], ['Qarayev', 'Караев'], ['Günəşli', 'Гюнешли'], ['Zığ', 'Зых'],
    ];
    for (const [a, b] of pairs) expect(sound(fold(a)), `${a} / ${b}`).toBe(sound(fold(b)));
  });
  it('swaps the keyboard layout both ways', () => {
    expect(swapLayout('кшеь')).toBe('ritm');
    expect(swapLayout('hbnv')).toBe('ритм');
  });
});

describe('search', () => {
  const list = [item('Bakıxanov 13', 'AF51 ZK-2644'), item('Bakıxanov 8', 'AB87 ZK-2645'), item('Əhmədli 2', 'AA45'), item('Ritm'), item('Маршрут 7', 'Rəşad'), item('Маршрут 17', 'Elvin'), item('Построить маршруты')];
  it('finds by Russian spelling, code, order number and driver', () => {
    expect(names('бакиханов', list)).toEqual(['Bakıxanov 8', 'Bakıxanov 13']);
    expect(names('af51', list)).toEqual(['Bakıxanov 13']);
    expect(names('2645', list)).toEqual(['Bakıxanov 8']);
    expect(names('resad', list)).toEqual(['Маршрут 7']);
    expect(names('рашад', list)).toEqual(['Маршрут 7']);
  });
  it('every word must match; the exact number goes first', () => {
    expect(names('маршрут 7', list)[0]).toBe('Маршрут 7');
    expect(names('bakixanov 13', list)).toEqual(['Bakıxanov 13']);
    expect(names('bakixanov 99', list)).toEqual([]);
  });
  it('understands the wrong keyboard layout', () => {
    expect(names('кшеь', list)).toContain('Ritm');
    expect(names('vfhihen 7', list)[0]).toBe('Маршрут 7');
  });
  it('forgives the ending of a long word, but only when nothing else fits', () => {
    const more = [...list, item('Добавить перевозку между магазинами'), item('Параметры маршрутизации', 'настройки')];
    expect(names('перевозка', more)).toEqual(['Добавить перевозку между магазинами']);
    expect(names('настройка', more)).toEqual(['Параметры маршрутизации']);
    expect(names('qwertyuiop', more)).toEqual([]);
  });
  it('nothing for an empty query', () => {
    expect(names('', list)).toEqual([]);
    expect(score('  ', list[0])).toBe(0);
  });
  it('is fast on thousands of items', () => {
    const many = Array.from({ length: 8000 }, (_, i) => item(`Store ${i}`, `AB${i} ZK-${i}`));
    const t0 = performance.now();
    search('store 777', many, 12);
    expect(performance.now() - t0).toBeLessThan(400);
  });
});
