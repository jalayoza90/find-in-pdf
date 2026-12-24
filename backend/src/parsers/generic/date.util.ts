const MONTHS: Record<string, number> = {
  JAN: 0, JANUARY: 0, FEB: 1, FEBRUARY: 1, MAR: 2, MARCH: 2, APR: 3, APRIL: 3,
  MAY: 4, JUN: 5, JUNE: 5, JUL: 6, JULY: 6, AUG: 7, AUGUST: 7,
  SEP: 8, SEPT: 8, SEPTEMBER: 8, OCT: 9, OCTOBER: 9, NOV: 10, NOVEMBER: 10, DEC: 11, DECEMBER: 11
};

export function parseStatementDate(raw: string): string | null {
  const value = raw.trim().replace(/[,]/g, '');
  let day: number;
  let month: number;
  let year: number;

  let match = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    year = Number(match[1]); month = Number(match[2]) - 1; day = Number(match[3]);
  } else {
    match = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (match) {
      day = Number(match[1]); month = Number(match[2]) - 1; year = Number(match[3]);
    } else {
      match = value.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{2,4})$/);
      if (!match) return null;
      day = Number(match[1]);
      const monthNumber = MONTHS[match[2].toUpperCase()];
      if (monthNumber === undefined) return null;
      month = monthNumber;
      year = Number(match[3]);
    }
  }

  if (year < 100) year += year >= 70 ? 1900 : 2000;
  const date = new Date(Date.UTC(year, month, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

export function extractDatesAtStart(line: string): { dates: string[]; remainder: string } {
  const datePattern = '(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\s+\\d{2,4})';
  const expression = new RegExp(`^\\s*(${datePattern})(?:\\s+(${datePattern}))?\\s*(.*)$`, 'i');
  const match = line.match(expression);
  if (!match) return { dates: [], remainder: line.trim() };
  return { dates: [match[1], match[2]].filter((value): value is string => Boolean(value)), remainder: match[3].trim() };
}
