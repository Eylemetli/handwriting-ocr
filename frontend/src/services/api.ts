import axios, { AxiosError } from "axios";
import type {
  DocumentFormat,
  DocumentPagePayload,
  HealthStatus,
  OCRResponse,
} from "../types/ocr";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:8000";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180_000, // CPU üzerinde çok satırlı tam sayfa OCR işlemleri için geniş zaman aşımı
});

/**
 * Axios hata nesnesinden kullanıcı dostu Türkçe hata mesajı çıkarır.
 */
export function extractApiError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ detail?: string | Array<{ msg?: string }> }>;
    if (!axiosErr.response) {
      return "Backend sunucusuna ulaşılamıyor. Lütfen sunucunun localhost:8000 üzerinde çalıştığından emin olun.";
    }

    const detail = axiosErr.response.data?.detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0 && detail[0]?.msg) {
      return detail[0].msg;
    }
    if (axiosErr.response.status === 413) {
      return "Dosya boyutu çok büyük. En fazla 10 MB görsel yükleyebilirsiniz.";
    }
    if (axiosErr.response.status === 503) {
      return "OCR modeli şu anda hazır değil. Lütfen birkaç saniye sonra tekrar deneyin.";
    }
  }
  return fallback;
}

/**
 * Backend ve TrOCR modelinin sağlık durumunu sorgular.
 */
export async function checkHealth(): Promise<HealthStatus> {
  const { data } = await apiClient.get<HealthStatus>("/api/health", {
    timeout: 8_000,
  });
  return data;
}

/**
 * Tek bir el yazısı görselini backend'e gönderip dijital metne dönüştürür.
 */
export async function convertImageToText(file: File): Promise<OCRResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const { data } = await apiClient.post<OCRResponse>("/api/ocr", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return data;
}

/**
 * Sıralı doküman sayfalarını tek bir Word (.docx) veya PDF (.pdf) dosyası olarak indirir.
 */
export async function downloadDocument(
  format: DocumentFormat,
  pages: DocumentPagePayload[],
  filename: string
): Promise<void> {
  const endpoint = format === "word" ? "/api/documents/word" : "/api/documents/pdf";
  const extension = format === "word" ? "docx" : "pdf";

  const response = await apiClient.post<Blob>(
    endpoint,
    {
      filename: filename.trim() || "el-yazisi-dokuman",
      pages,
    },
    { responseType: "blob" }
  );

  // Sunucunun Content-Disposition başlığından güvenli dosya adını çıkar
  let downloadName = `${filename.trim() || "el-yazisi-dokuman"}.${extension}`;
  const disposition = response.headers["content-disposition"] as string | undefined;
  if (disposition) {
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const asciiMatch = disposition.match(/filename="([^"]+)"/i);
    if (utf8Match?.[1]) {
      try {
        downloadName = decodeURIComponent(utf8Match[1]);
      } catch {
        // Geçersiz URI kodlaması durumunda varsayılan adı koru
      }
    } else if (asciiMatch?.[1]) {
      downloadName = asciiMatch[1];
    }
  }

  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
