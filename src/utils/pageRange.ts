export type ExportPageMode = 'all' | 'current' | 'custom';

export interface ParsedPageRange {
  indices: number[];
  label: string;
  isAll: boolean;
  error?: string;
}

/**
 * Formats sorted 0-based page indices into a compact human label like "1", "2-5", or "1, 3, 5-7".
 */
export function formatPageIndicesLabel(indices: number[]): string {
  if (indices.length === 0) return '';
  const nums = Array.from(new Set(indices))
    .sort((a, b) => a - b)
    .map((i) => i + 1);

  const ranges: string[] = [];
  let start = nums[0];
  let end = nums[0];

  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === end + 1) {
      end = nums[i];
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`);
      start = nums[i];
      end = nums[i];
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`);
  return ranges.join(', ');
}

/**
 * Parses flexible page selection syntax such as "1", "2-5", "1, 3, 5-7", or "all".
 */
export function parsePageRange(raw: string, totalPages: number): ParsedPageRange {
  const safeTotal = Math.max(1, totalPages);
  const allIndices = Array.from({ length: safeTotal }, (_, i) => i);
  const trimmed = (raw || '').trim().toLowerCase();

  if (!trimmed || trimmed === 'all' || trimmed === 'semua' || trimmed === '*') {
    return {
      indices: allIndices,
      label: safeTotal === 1 ? '1' : `1-${safeTotal}`,
      isAll: true,
    };
  }

  // Normalize en-dash / em-dash / semicolons
  const normalized = trimmed.replace(/[–—]/g, '-').replace(/;/g, ',');
  const tokens = normalized
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return {
      indices: [],
      label: '',
      isAll: false,
      error: 'Masukkan nomor halaman. Contoh: 1, 2-5, atau 1, 3-4.',
    };
  }

  const picked = new Set<number>();

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const pageNum = parseInt(token, 10);
      if (pageNum < 1 || pageNum > safeTotal) {
        return {
          indices: [],
          label: '',
          isAll: false,
          error: `Halaman ${pageNum} tidak tersedia (total ${safeTotal} halaman).`,
        };
      }
      picked.add(pageNum - 1);
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (start < 1 || end < 1 || start > safeTotal || end > safeTotal) {
        return {
          indices: [],
          label: '',
          isAll: false,
          error: `Rentang ${start}-${end} di luar jumlah halaman (total ${safeTotal} halaman).`,
        };
      }
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p++) {
        picked.add(p - 1);
      }
    } else {
      return {
        indices: [],
        label: '',
        isAll: false,
        error: `Format "${token}" tidak valid. Contoh: 1, 2-5, atau 1, 3-4.`,
      };
    }
  }

  const indices = Array.from(picked).sort((a, b) => a - b);
  const isAll = indices.length === safeTotal;
  return {
    indices,
    label: formatPageIndicesLabel(indices),
    isAll,
  };
}

export function resolveExportPageRange(
  mode: ExportPageMode,
  customInput: string,
  currentPageIndex: number,
  totalPages: number
): ParsedPageRange {
  const safeTotal = Math.max(1, totalPages);
  if (mode === 'all') {
    return {
      indices: Array.from({ length: safeTotal }, (_, i) => i),
      label: safeTotal === 1 ? '1' : `1-${safeTotal}`,
      isAll: true,
    };
  }
  if (mode === 'current') {
    const clampedIdx = Math.min(safeTotal - 1, Math.max(0, currentPageIndex));
    return {
      indices: [clampedIdx],
      label: `${clampedIdx + 1}`,
      isAll: safeTotal === 1,
    };
  }
  return parsePageRange(customInput, safeTotal);
}

/**
 * Generates filename suffix for partial-page exports, leaving "all" untouched.
 */
export function buildExportFileNameWithRange(
  baseFileName: string,
  range: ParsedPageRange,
  ext: string
): string {
  const suffix = range.isAll || !range.label ? '' : ` (Hal ${range.label.replace(/,\s*/g, ',')})`;
  return `${baseFileName}${suffix}.${ext}`;
}
