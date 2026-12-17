export function formatRupiah(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  const abs = Math.abs(safe);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return safe < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatDateId(dateInput: string): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    // Try YYYY-MM-DD directly
    const parts = dateInput.slice(0, 10).split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dateInput;
  }
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function formatDateTimeId(dateInput: string): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return formatDateId(dateInput);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function generateDocNumber(prefix: string, sequence: number): string {
  const padded = String(sequence).padStart(4, '0');
  return `${prefix}-2026-${padded}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvLines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  // UTF-8 BOM so Microsoft Excel opens Indonesian characters cleanly
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedStudentImportRow {
  nis: string;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  unitCode: string;
  className: string;
  parentName: string;
  parentPhone: string;
}

export function parseStudentsCsv(csvText: string): { rows: ParsedStudentImportRow[]; errors: string[] } {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { rows: [], errors: ['File CSV kosong atau tidak memiliki baris data.'] };
  }
  const rows: ParsedStudentImportRow[] = [];
  const errors: string[] = [];
  const seenNis = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(/[,;]/).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 6) {
      errors.push(`Baris ${i + 1}: kolom kurang dari 6 (format: NIS,NISN,Nama,L/P,KodeUnit,Kelas,NamaOrtu,TelpOrtu).`);
      continue;
    }
    const [nis, nisn, fullName, genderRaw, unitCode, className, parentName = '', parentPhone = ''] = cols;
    if (!nis || !fullName || !unitCode) {
      errors.push(`Baris ${i + 1}: NIS, Nama Lengkap, dan Kode Unit wajib diisi.`);
      continue;
    }
    if (seenNis.has(nis)) {
      errors.push(`Baris ${i + 1}: NIS duplikat dalam file (${nis}).`);
      continue;
    }
    seenNis.add(nis);
    const gender: 'L' | 'P' = genderRaw?.toUpperCase() === 'P' ? 'P' : 'L';
    rows.push({
      nis,
      nisn: nisn || undefined,
      fullName,
      gender,
      unitCode: unitCode.toUpperCase(),
      className: className || '',
      parentName,
      parentPhone,
    });
  }
  return { rows, errors };
}
