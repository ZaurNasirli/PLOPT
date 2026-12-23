/** Shipping dates as they come from Excel, brought to one form (dd.mm.yyyy). */

// Robust date string normalizer to DD.MM.YYYY
export const normalizeDateStr = (val: any): string => {
  if (val === null || val === undefined) return '';
  // If Date object
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    return `${String(val.getDate()).padStart(2, '0')}.${String(val.getMonth() + 1).padStart(2, '0')}.${val.getFullYear()}`;
  }
  // If Excel serial number
  if (typeof val === 'number' && val > 20000 && val < 60000) {
    try {
      const date = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(date.getTime())) {
        return `${String(date.getUTCDate()).padStart(2, '0')}.${String(date.getUTCMonth() + 1).padStart(2, '0')}.${date.getUTCFullYear()}`;
      }
    } catch (e) {}
  }
  const str = String(val).trim();
  if (!str || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') return '';

  // Numeric string Excel serial (e.g., "45480")
  if (/^\d{5}$/.test(str)) {
    const num = Number(str);
    if (num > 20000 && num < 60000) {
      try {
        const date = new Date(Math.round((num - 25569) * 86400 * 1000));
        if (!isNaN(date.getTime())) {
          return `${String(date.getUTCDate()).padStart(2, '0')}.${String(date.getUTCMonth() + 1).padStart(2, '0')}.${date.getUTCFullYear()}`;
        }
      } catch (e) {}
    }
  }

  // DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY (with optional time)
  const dmy = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (dmy) {
    const day = String(parseInt(dmy[1], 10)).padStart(2, '0');
    const month = String(parseInt(dmy[2], 10)).padStart(2, '0');
    const year = dmy[3];
    return `${day}.${month}.${year}`;
  }

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (with optional time)
  const ymd = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymd) {
    const year = ymd[1];
    const month = String(parseInt(ymd[2], 10)).padStart(2, '0');
    const day = String(parseInt(ymd[3], 10)).padStart(2, '0');
    return `${day}.${month}.${year}`;
  }

  // Fallback native Date parse
  try {
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      return `${String(parsed.getDate()).padStart(2, '0')}.${String(parsed.getMonth() + 1).padStart(2, '0')}.${parsed.getFullYear()}`;
    }
  } catch (e) {}

  return str;
};

// Robust date parser returning start-of-day Date object
export const parseOrderDate = (dateStr: string | undefined | null): Date | null => {
  if (!dateStr) return null;
  const norm = normalizeDateStr(dateStr);
  if (!norm) return null;
  const dmy = norm.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10) - 1;
    const year = parseInt(dmy[3], 10);
    const d = new Date(year, month, day);
    return isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};
