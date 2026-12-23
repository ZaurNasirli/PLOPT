/**
 * Word forms after a number. The forms of a word are kept in one string of the dictionary, split by «|»:
 * Russian «машина|машины|машин», English «truck|trucks»; Azerbaijani and Turkish need one form.
 */
const rules = new Map<string, Intl.PluralRules>();

export function pluralForm(language: string, n: number, forms: string): string {
  const list = forms.split('|');
  if (list.length === 1) return list[0];
  let r = rules.get(language);
  if (!r) { r = new Intl.PluralRules(language); rules.set(language, r); }
  const c = r.select(n);
  if (list.length === 2) return c === 'one' ? list[0] : list[1];
  return c === 'one' ? list[0] : c === 'many' ? list[2] : list[1];
}
