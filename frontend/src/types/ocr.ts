export interface HealthStatus {
  status: "ok" | "degraded";
  model_loaded: boolean;
  device: string;
  model_path: string;
  error?: string | null;
}

export interface OCRResponse {
  text: string;
  line_count: number;
  processing_time: number;
  status: "success" | "no_text_detected";
}

export type DocumentFormat = "word" | "pdf";

export type PageStatus = "empty" | "ready" | "processing" | "completed" | "error";

export interface DocumentPage {
  id: string;
  file: File | null;
  previewUrl: string | null;
  fileName: string;
  originalText: string;
  editedText: string;
  pastTexts: string[];
  futureTexts: string[];
  status: PageStatus;
  lineCount: number;
  processingTime: number;
  error: string | null;
}

export interface DocumentPagePayload {
  pageNumber: number;
  text: string;
}

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}
