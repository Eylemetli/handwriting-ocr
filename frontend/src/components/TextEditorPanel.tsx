import { useState } from "react";
import { Check, Copy, Eraser, FileText, Redo2, RotateCcw, Undo2 } from "lucide-react";

interface TextEditorPanelProps {
  pageNumber: number;
  text: string;
  originalText: string;
  canUndo: boolean;
  canRedo: boolean;
  isModified: boolean;
  isProcessing: boolean;
  lineCountMeta: number;
  processingTimeMeta: number;
  onChangeText: (value: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRestoreOriginal: () => void;
  onClearText: () => void;
  onCopyPageText: () => Promise<void>;
}

export function TextEditorPanel({
  pageNumber,
  text,
  originalText,
  canUndo,
  canRedo,
  isModified,
  isProcessing,
  lineCountMeta,
  processingTimeMeta,
  onChangeText,
  onUndo,
  onRedo,
  onRestoreOriginal,
  onClearText,
  onCopyPageText,
}: TextEditorPanelProps) {
  const [copied, setCopied] = useState(false);

  const hasText = text.trim().length > 0;
  const charCount = text.length;
  const wordCount = hasText ? text.trim().split(/\s+/).length : 0;
  const lineCount = text.length > 0 ? text.split("\n").length : 0;

  const handleCopy = async () => {
    if (!hasText) return;
    await onCopyPageText();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (!isMod) return;
    if (e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      onUndo();
    } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
      e.preventDefault();
      onRedo();
    }
  };

  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      {/* Üst Başlık ve Düzenleme Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Sayfa {pageNumber} — Dijital Metin
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {processingTimeMeta > 0
                ? `${lineCountMeta} satır tanındı • ${processingTimeMeta.toFixed(2)} sn`
                : "Tanınan metni bu sayfada bağımsız olarak düzenleyebilirsiniz"}
            </p>
          </div>
        </div>

        {/* Araç Butonları */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo || isProcessing}
            title="Geri al (Ctrl+Z)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo || isProcessing}
            title="Yinele (Ctrl+Y)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          {originalText.length > 0 && (
            <button
              type="button"
              onClick={onRestoreOriginal}
              disabled={!isModified || isProcessing}
              title="Bu sayfanın ilk OCR çıktısına geri dön"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Orijinale Dön</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            disabled={!hasText || isProcessing}
            title="Bu sayfanın metnini kopyala"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-400"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kopyala</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClearText}
            disabled={!text.length || isProcessing}
            title="Bu sayfanın metnini temizle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Temizle</span>
          </button>
        </div>
      </div>

      {/* Metin Düzenleme Alanı */}
      <div className="flex flex-1 flex-col p-5">
        <textarea
          value={text}
          onChange={(e) => onChangeText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isProcessing}
          spellCheck={false}
          placeholder={`Sayfa ${pageNumber} için soldan el yazısı görseli yükleyip 'Metne Dönüştür' butonuna tıklayın. Oluşturulan metni burada doğrudan düzenleyebilirsiniz...`}
          className="min-h-[340px] flex-1 resize-y rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm leading-7 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-wait disabled:opacity-60 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
        />

        {/* Aktif Sayfa İstatistikleri */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {wordCount}
              </strong>{" "}
              kelime
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {charCount}
              </strong>{" "}
              karakter
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {lineCount}
              </strong>{" "}
              satır
            </span>
          </div>
          {isModified && originalText.length > 0 && (
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
              Sayfa {pageNumber} düzenlendi
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
