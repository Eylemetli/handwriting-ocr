import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileDown,
  FilePlus2,
  Files,
  Loader2,
} from "lucide-react";
import type { DocumentFormat, DocumentPage } from "../types/ocr";

interface DocumentExportPanelProps {
  pages: DocumentPage[];
  documentName: string;
  isAnyProcessing: boolean;
  downloadingFormat: DocumentFormat | null;
  onChangeDocumentName: (value: string) => void;
  onCopyAllText: () => Promise<void>;
  onRequestDownload: (format: DocumentFormat) => void;
  onRequestNewDocument: () => void;
}

export function DocumentExportPanel({
  pages,
  documentName,
  isAnyProcessing,
  downloadingFormat,
  onChangeDocumentName,
  onCopyAllText,
  onRequestDownload,
  onRequestNewDocument,
}: DocumentExportPanelProps) {
  const [copiedAll, setCopiedAll] = useState(false);

  const totalPages = pages.length;
  const nonEmptyPages = pages.filter((p) => p.editedText.trim().length > 0);
  const completedPagesCount = nonEmptyPages.length;
  const incompletePagesCount = totalPages - completedPagesCount;

  const totalChars = pages.reduce((acc, p) => acc + p.editedText.length, 0);
  const totalWords = pages.reduce((acc, p) => {
    const trimmed = p.editedText.trim();
    return acc + (trimmed ? trimmed.split(/\s+/).length : 0);
  }, 0);

  const canExport = completedPagesCount > 0 && !isAnyProcessing && downloadingFormat === null;

  const handleCopyAll = async () => {
    if (completedPagesCount === 0) return;
    await onCopyAllText();
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1800);
  };

  return (
    <section className="mt-6 rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Files className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Doküman Oluşturma ve Dışa Aktarma
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tüm sayfalar seçtiğiniz sırayla tek bir Word veya PDF dosyasında birleştirilir
            </p>
          </div>
        </div>

        {/* Toplam Doküman İstatistikleri */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            Toplam:{" "}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {totalPages}
            </strong>{" "}
            sayfa
          </span>
          <span className="rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-2.5 py-1 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            Tamamlanan: <strong className="font-semibold">{completedPagesCount}</strong>
          </span>
          <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            <strong className="font-semibold text-slate-900 dark:text-white">
              {totalWords}
            </strong>{" "}
            kelime
          </span>
          <span className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            <strong className="font-semibold text-slate-900 dark:text-white">
              {totalChars}
            </strong>{" "}
            karakter
          </span>
        </div>
      </div>

      <div className="p-5">
        {/* Tamamlanmamış / Boş Sayfa Uyarısı */}
        {completedPagesCount > 0 && incompletePagesCount > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Henüz OCR işlemi tamamlanmamış veya metni boş olan{" "}
              <strong>{incompletePagesCount} sayfa</strong> bulunuyor. İndirme sırasında onay
              verirseniz yalnızca dolu sayfalar sırayla dokümana aktarılır.
            </span>
          </div>
        )}

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          {/* Doküman Adı */}
          <div className="w-full lg:max-w-xs">
            <label
              htmlFor="document-name"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Doküman Adı
            </label>
            <input
              id="document-name"
              type="text"
              value={documentName}
              onChange={(e) => onChangeDocumentName(e.target.value)}
              placeholder="el-yazisi-dokuman"
              maxLength={80}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:focus:border-indigo-400"
            />
          </div>

          {/* Aksiyon Butonları */}
          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              disabled={completedPagesCount === 0 || isAnyProcessing}
              onClick={handleCopyAll}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
            >
              {copiedAll ? (
                <>
                  <Check className="h-4 w-4 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Tümü Kopyalandı
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Tüm Metni Kopyala
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!canExport}
              onClick={() => onRequestDownload("word")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300 dark:bg-indigo-600 dark:hover:bg-indigo-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {downloadingFormat === "word" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Word Olarak İndir
            </button>

            <button
              type="button"
              disabled={!canExport}
              onClick={() => onRequestDownload("pdf")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {downloadingFormat === "pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              PDF Olarak İndir
            </button>

            <button
              type="button"
              disabled={isAnyProcessing || downloadingFormat !== null}
              onClick={onRequestNewDocument}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
            >
              <FilePlus2 className="h-4 w-4" />
              Yeni Doküman Oluştur
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
