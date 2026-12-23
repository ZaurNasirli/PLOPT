import { describe, expect, it } from 'vitest';
import { phoneDigits } from './drivers';

describe('phone numbers for WhatsApp', () => {
  it('brings the usual ways of writing to one form', () => {
    expect(phoneDigits('050 123 45 67')).toBe('994501234567');
    expect(phoneDigits('+994 (50) 123-45-67')).toBe('994501234567');
    expect(phoneDigits('00994501234567')).toBe('994501234567');
    expect(phoneDigits('50 123 45 67')).toBe('994501234567');
    expect(phoneDigits('+90 532 000 11 22')).toBe('905320001122');
    expect(phoneDigits('12')).toBe('');
    expect(phoneDigits('')).toBe('');
  });
});
