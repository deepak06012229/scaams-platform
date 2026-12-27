/**
 * Prevents spreadsheet CSV formula injection (CWE-1236) when exporting
 * academic or attendance data to CSV/XLSX.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
