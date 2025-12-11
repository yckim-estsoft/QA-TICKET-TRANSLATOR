import * as XLSX from 'xlsx';
import { TicketRow, FileType } from '../types';

export const parseFile = async (data: ArrayBuffer, type: FileType): Promise<TicketRow[]> => {
  return new Promise((resolve, reject) => {
    try {
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // Parse to JSON. 
      // raw: false ensures we capture the formatted string value (w) instead of the raw value (v).
      // This prevents dates from being parsed as serial numbers (e.g., 45981.56) and preserves 
      // the visual representation (e.g., "2025-11-21 02:56").
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        defval: "",
        raw: false 
      }) as TicketRow[];
      
      resolve(jsonData);
    } catch (error) {
      reject(error);
    }
  });
};

export const exportFile = (data: TicketRow[], filename: string, targetType: FileType) => {
  const worksheet = XLSX.utils.json_to_sheet(data);

  // Define column widths for better layout
  const headers = data.length > 0 ? Object.keys(data[0]) : [];
  const wscols = headers.map(h => {
    const lower = h.toLowerCase();
    // Give description and translated columns plenty of width
    if (lower.includes('description') || lower.includes('translated')) return { wch: 60 };
    // Moderate width for dates, names, ids
    if (lower.includes('date') || lower.includes('name') || lower.includes('id')) return { wch: 20 };
    // Default width
    return { wch: 15 };
  });
  worksheet['!cols'] = wscols;

  // Iterate over cells to apply specific fixes
  const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1");
  
  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = worksheet[cellRef];
      if (!cell) continue;

      // Skip header row styling for values, but can apply alignment
      if (R === 0) {
        cell.s = { font: { bold: true }, alignment: { horizontal: "center", vertical: "center" } };
        continue;
      }

      const key = headers[C];

      // FIX 1: Preserve 'Create date' exact string format
      // We force the cell type to 's' (string) so Excel doesn't try to reformat it as a date (e.g., 11/25/25).
      if (key && key.toLowerCase() === 'create date') {
          cell.t = 's';
          // Explicitly set the value to the string from our data source
          if (data[R-1]) {
             cell.v = String(data[R-1][key] || '');
          }
          // Remove potential auto-detected number formats
          delete cell.w;
          delete cell.z;
      }

      // FIX 2: Vertical Center Alignment & Text Wrapping
      // We set alignment to center vertically.
      // We set wrapText to true so that row height can auto-expand to fit content.
      if (!cell.s) cell.s = {};
      cell.s.alignment = {
        vertical: "center",
        wrapText: true
      };
    }
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Translated Tickets");

  const ext = targetType === FileType.CSV ? 'csv' : 'xlsx';
  const baseName = filename.replace(/\.[^/.]+$/, "");
  const newFilename = `${baseName}_translated.${ext}`;

  XLSX.writeFile(workbook, newFilename, { bookType: ext as any });
};

export const getFileType = (filename: string): FileType => {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'csv') return FileType.CSV;
  if (ext === 'xlsx') return FileType.XLSX;
  return FileType.UNKNOWN;
};