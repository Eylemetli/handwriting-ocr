import { useRef, useState } from "react";
import {
  AlertCircle,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  ScanText,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { PageStatus } from "../types/ocr";

interface ImageUploadPanelProps {
  pageNumber: number;
  file: File | null;
  previewUrl: string | null;
  status: PageStatus;
  error: string | null;
  isProcessingThisPage: boolean;
  isAnyPageProcessing: boolean;
  canConvert: boolean;
  onFileSelect: (file: File) => void;
  onRemoveFile: () => void;
  onConvert: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImageUploadPanel({
  pageNumber,
  file,
  previewUrl,
  status,
  error,
  isProcessingThisPage,
  isAnyPageProcessing,
  canConvert,
  onFileSelect,
  onRemoveFile,
  onConvert,
}: ImageUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      onFileSelect(selected);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessingThisPage) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      onFileSelect(dropped);
    }
  };

  const buttonLabel = isProcessingThisPage
    ? "Dönüştürülüyor..."
    : isAnyPageProcessing
    ? "Başka Bir Sayfa İşleniyor..."
    : status === "error"
    ? "Tekrar Dene"
    : status === "completed"
    ? "Yeniden Metne Dönüştür"
    : "Metne Dönüştür";

  return (
    <>
      <section className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        {/* Kart Başlığı */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
              <ImagePlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sayfa {pageNumber} — El Yazısı Görseli
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                JPG, JPEG veya PNG (en fazla 10 MB)
              </p>
            </div>
          </div>

          {file && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isProcessingThisPage}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Değiştir
              </button>
              <button
                type="button"
                disabled={isProcessingThisPage}
                onClick={onRemoveFile}
                title="Görseli kaldır"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          className="hidden"
          onChange={handleInputChange}
          disabled={isProcessingThisPage}
        />

        {/* Yükleme veya Önizleme Alanı */}
        <div className="flex flex-1 flex-col p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {!file || !previewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isProcessingThisPage) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isProcessingThisPage && inputRef.current?.click()}
              className={`group flex min-h-[340px] flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-all ${
                isDragging
                  ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30"
                  : "border-slate-300/90 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-indigo-500/70 dark:hover:bg-indigo-950/20"
              }`}
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 text-indigo-600 transition-transform duration-200 group-hover:scale-105 dark:from-indigo-500/20 dark:to-violet-500/20 dark:text-indigo-400">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Sayfa {pageNumber} için görseli sürükleyip bırakın
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                veya bilgisayarınızdan bir el yazısı görseli seçin
              </p>
              <span className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition group-hover:bg-indigo-600 dark:bg-indigo-600 dark:group-hover:bg-indigo-500">
                Dosya Seç
              </span>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4">
              {/* Görsel Önizleme Çerçevesi */}
              <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950">
                <img
                  src={previewUrl}
                  alt={`Sayfa ${pageNumber} el yazısı önizlemesi`}
                  className="max-h-[440px] w-full object-contain p-2"
                />

                {!isProcessingThisPage && (
                  <button
                    type="button"
                    onClick={() => setIsLightboxOpen(true)}
                    title="Tam ekran incele"
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/70 text-white backdrop-blur-xs transition hover:bg-slate-900"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                )}

                {/* İşlem Sırasında Belirsiz Süreli Animasyon */}
                {isProcessingThisPage && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-[2px]">
                    <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-slate-900/90 px-6 py-5 text-center text-white shadow-xl">
                      <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
                      <p className="mt-3 text-sm font-semibold">
                        Sayfa {pageNumber} çözümleniyor...
                      </p>
                      <p className="mt-1 text-xs text-slate-300">
                        Satırlar ayrılıyor ve TrOCR modeli çalıştırılıyor
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Dosya Bilgisi */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <span
                  className="truncate font-medium text-slate-700 dark:text-slate-200"
                  title={file.name}
                >
                  {file.name}
                </span>
                <span className="ml-3 shrink-0 rounded-md bg-slate-200/80 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {formatFileSize(file.size)}
                </span>
              </div>
            </div>
          )}

          {/* Metne Dönüştür Ana Aksiyonu */}
          <button
            type="button"
            onClick={onConvert}
            disabled={!canConvert || isAnyPageProcessing}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition-all hover:from-indigo-500 hover:to-violet-500 hover:shadow-lg hover:shadow-indigo-500/25 active:scale-[0.99] disabled:cursor-not-allowed disabled:from-slate-400 disabled:to-slate-400 disabled:shadow-none dark:disabled:from-slate-700 dark:disabled:to-slate-700"
          >
            {isProcessingThisPage ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanText className="h-4 w-4" />
            )}
            {buttonLabel}
          </button>
        </div>
      </section>

      {/* Tam Ekran Görsel İnceleme Modalı */}
      {isLightboxOpen && previewUrl && (
        <div
          onClick={() => setIsLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            aria-label="Önizlemeyi kapat"
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={previewUrl}
            alt={`Sayfa ${pageNumber} büyütülmüş görsel`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
