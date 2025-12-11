export interface TicketRow {
  [key: string]: string | number | boolean | null | undefined;
}

export interface ProcessingStats {
  total: number;
  processed: number;
  successful: number;
  failed: number;
}

export enum FileType {
  CSV = 'csv',
  XLSX = 'xlsx',
  UNKNOWN = 'unknown'
}

export interface UploadedFile {
  name: string;
  type: FileType;
  data: ArrayBuffer;
}

export interface ProcessedTicketData {
  translation: string;
  category: string;
}