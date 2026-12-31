/**
 * Prevents spreadsheet CSV formula injection (CWE-1236) when exporting
 * academic or attendance data to CSV/XLSX.
 */
export function sanitizeCsvCell(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export interface ParsedCsvRow {
  rowNumber: number;
  values: Record<string, string>;
}

export interface ParsedCsvResult {
  headers: string[];
  rows: ParsedCsvRow[];
}

function splitCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    records.push(row);
  }
  return records;
}

export function normalizeCsvHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Deterministic RFC-4180 CSV parser supporting quoted commas, escaped quotes,
 * UTF-8 BOM, CRLF/LF newlines, and normalized snake_case column keys.
 */
export function parseCsvBuffer(buffer: Buffer): ParsedCsvResult {
  const text = buffer.toString('utf8');
  const records = splitCsvLines(text);
  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = records[0];
  const headers = rawHeaders.map(normalizeCsvHeader);
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < records.length; i++) {
    const line = records[i];
    const values: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      values[key] = (line[c] ?? '').trim();
    }
    rows.push({ rowNumber: i + 1, values });
  }

  return { headers, rows };
}

function escapeCsvCell(raw: string): string {
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildCsvBuffer(
  headers: string[],
  rows: Array<Record<string, string | number | null | undefined>>,
): Buffer {
  const headerLine = headers.map((h) => escapeCsvCell(sanitizeCsvCell(h))).join(',');
  const bodyLines = rows.map((row) =>
    headers
      .map((h) => escapeCsvCell(sanitizeCsvCell(row[h])))
      .join(','),
  );
  return Buffer.from([headerLine, ...bodyLines].join('\r\n'), 'utf8');
}
