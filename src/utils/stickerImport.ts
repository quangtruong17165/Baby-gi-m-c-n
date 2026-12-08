import * as XLSX from 'xlsx';
import { getTodayISO } from '../data/sampleData';

export interface ParsedStickerRow {
  rowNumber: number;
  rawDate: string;
  rawStickers: string;
  date: string | null; // normalized YYYY-MM-DD
  count: number | null; // positive integer >= 1
  valid: boolean;
  error?: string;
}

export interface StickerImportResult {
  fileName: string;
  rows: ParsedStickerRow[];
  validRows: Array<{ date: string; count: number }>;
  invalidCount: number;
  totalStickersInFile: number;
}

const DATE_HEADER_ALIASES = new Set([
  'date',
  'day',
  'ngay',
  'ngày',
  'ngay thang',
  'ngày tháng',
  'ngay thang nam',
  'ngày tháng năm',
]);

const STICKER_HEADER_ALIASES = new Set([
  'stickers',
  'sticker',
  'so sticker',
  'số sticker',
  'sticker count',
  'stickers count',
  'count',
]);

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(year, month - 1, day);
  return (
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
  );
}

function toISODate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  // Handle Excel numeric serial date
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Reject absurd numbers that aren't Excel serial dates (e.g. < 1 or > 2958465)
    if (raw < 1 || raw > 2958465) return null;
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && isValidCalendarDate(parsed.y, parsed.m, parsed.d)) {
      return toISODate(parsed.y, parsed.m, parsed.d);
    }
    return null;
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    const d = raw.getDate();
    return isValidCalendarDate(y, m, d) ? toISODate(y, m, d) : null;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // Numeric string representing Excel serial (e.g. "46364")
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const serial = Number(str);
    const parsed = XLSX.SSF.parse_date_code(serial);
    if (parsed && isValidCalendarDate(parsed.y, parsed.m, parsed.d)) {
      return toISODate(parsed.y, parsed.m, parsed.d);
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    return isValidCalendarDate(y, m, d) ? toISODate(y, m, d) : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    return isValidCalendarDate(y, m, d) ? toISODate(y, m, d) : null;
  }

  return null;
}

function parsePositiveInteger(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1) {
    return null;
  }
  return num;
}

export async function parseStickerSpreadsheet(file: File): Promise<StickerImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file does not contain any readable sheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  // Trim completely empty rows
  const nonEmptyRows = matrix.filter((row) =>
    Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmptyRows.length < 2) {
    throw new Error(
      'File must include a header row (Date, Stickers) and at least one data row.'
    );
  }

  const headerRow = nonEmptyRows[0].map(normalizeHeader);
  const dateColIdx = headerRow.findIndex((h) => DATE_HEADER_ALIASES.has(h));
  const stickersColIdx = headerRow.findIndex((h) => STICKER_HEADER_ALIASES.has(h));

  if (dateColIdx === -1 || stickersColIdx === -1) {
    throw new Error(
      'Could not find required columns. Use headers "Date" (or "Ngày") and "Stickers" (or "Số sticker").'
    );
  }

  const parsedRows: ParsedStickerRow[] = [];
  const validRows: Array<{ date: string; count: number }> = [];
  let invalidCount = 0;
  let totalStickersInFile = 0;

  for (let i = 1; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i];
    const rawDateVal = row[dateColIdx];
    const rawStickersVal = row[stickersColIdx];

    const normalizedDate = parseFlexibleDate(rawDateVal);
    const parsedCount = parsePositiveInteger(rawStickersVal);

    const errors: string[] = [];
    if (!normalizedDate) {
      errors.push('Invalid date (use YYYY-MM-DD or DD/MM/YYYY)');
    }
    if (parsedCount === null) {
      errors.push('Stickers must be a whole number >= 1');
    }

    const valid = errors.length === 0 && normalizedDate !== null && parsedCount !== null;
    if (valid) {
      validRows.push({ date: normalizedDate, count: parsedCount });
      totalStickersInFile += parsedCount;
    } else {
      invalidCount += 1;
    }

    parsedRows.push({
      rowNumber: i + 1,
      rawDate: String(rawDateVal ?? '').trim() || '—',
      rawStickers: String(rawStickersVal ?? '').trim() || '—',
      date: normalizedDate,
      count: parsedCount,
      valid,
      error: errors.length > 0 ? errors.join('; ') : undefined,
    });
  }

  return {
    fileName: file.name,
    rows: parsedRows,
    validRows,
    invalidCount,
    totalStickersInFile,
  };
}

export function downloadStickerExcelTemplate(): void {
  const today = new Date();
  const formatOffset = (offsetDays: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - offsetDays);
    return toISODate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };

  const rows = [
    ['Date', 'Stickers'],
    [formatOffset(2), 2],
    [formatOffset(1), 3],
    [getTodayISO(), 1],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 16 }, { wch: 12 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Stickers');
  XLSX.writeFile(workbook, 'fitspin-stickers-template.xlsx');
}
