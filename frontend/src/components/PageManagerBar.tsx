import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileImage,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import type { DocumentPage } from "../types/ocr";

interface PageManagerBarProps {
  pages: DocumentPage[];
  activePageId: string;
  isAnyProcessing: boolean;
  onSelectPage: (pageId: string) => void;
  onAddPage: () => void;
  onRequestDeletePage: (pageId: string) => void;
  onMovePage: (pageId: string, direction: "left" | "right") => void;
}

export function PageManagerBar({
  pages,
  activePageId,
  isAnyProcessing,
  onSelectPage,
  onAddPage,
  onRequestDeletePage,
  onMovePage,
}: PageManagerBarProps) {
  const activeIndex = pages.findIndex((p) => p.id === activePageId);
  const completedCount = pages.filter(
    (p) => p.status === "completed" || p.editedText.trim().length > 0
  ).length;

  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex >= 0 && activeIndex < pages.length - 1;

  return (
    <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      {/* Üst Başlık ve Hızlı Navigasyon */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Doküman Sayfaları
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {pages.length} Sayfa
              </span>
              <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 sm:inline-block">
                {completedCount}/{pages.length} Hazır
              </span>
            </div>
          </div>
        </div>

        {/* Önceki / Sonraki ve Yeni Sayfa Ekle */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-0.5 dark:border-slate-700 dark:bg-slate-950/50">
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={() => canGoPrev && onSelectPage(pages[activeIndex - 1].id)}
              title="Önceki sayfa"
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Önceki</span>
            </button>
            <span className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {activeIndex + 1} / {pages.length}
            </span>
            <button
              type="button"
              disabled={!canGoNext}
              onClick={() => canGoNext && onSelectPage(pages[activeIndex + 1].id)}
              title="Sonraki sayfa"
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
            >
              <span className="hidden sm:inline">Sonraki</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onAddPage}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs shadow-indigo-500/20 transition hover:from-indigo-500 hover:to-violet-500 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Sayfa Ekle
          </button>
        </div>
      </div>

      {/* Yatay Kaydırılabilir Sayfa Kartları */}
      <div className="flex gap-3 overflow-x-auto px-5 py-3.5">
        {pages.map((page, index) => {
          const isActive = page.id === activePageId;
          const isProcessingThis = page.status === "processing";
          const hasText = page.editedText.trim().length > 0;
          const isDone = page.status === "completed" || hasText;

          return (
            <div
              key={page.id}
              onClick={() => onSelectPage(page.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPage(page.id);
                }
              }}
              className={`group relative flex w-44 shrink-0 cursor-pointer flex-col rounded-xl border p-2.5 transition-all ${
                isActive
                  ? "border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-950/35 dark:ring-indigo-400/20"
                  : "border-slate-200/90 bg-slate-50/50 hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              }`}
            >
              {/* Üst Satır: Sayfa Numarası + Durum İkonu */}
              <div className="mb-2 flex items-center justify-between gap-1">
                <span
                  className={`text-xs font-semibold ${
                    isActive
                      ? "text-indigo-700 dark:text-indigo-300"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  Sayfa {index + 1}
                </span>

                {isProcessingThis ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    İşleniyor
                  </span>
                ) : page.status === "error" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                    <AlertCircle className="h-2.5 w-2.5" />
                    Hata
                  </span>
                ) : isDone ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    Hazır
                  </span>
                ) : page.status === "ready" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                    <Clock className="h-2.5 w-2.5" />
                    Bekliyor
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    <Clock className="h-2.5 w-2.5" />
                    Boş
                  </span>
                )}
              </div>

              {/* Küçük Görsel Önizleme */}
              <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                {page.previewUrl ? (
                  <img
                    src={page.previewUrl}
                    alt={`Sayfa ${index + 1} önizleme`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileImage className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                )}
              </div>

              {/* Alt Bilgi & Sıralama / Silme Kontrolleri */}
              <div className="mt-2 flex items-center justify-between gap-1">
                <span
                  className="truncate text-[10px] text-slate-500 dark:text-slate-400"
                  title={page.fileName || "Görsel yüklenmedi"}
                >
                  {page.fileName || "Görsel yok"}
                </span>

                <div
                  className="flex shrink-0 items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={index === 0 || isAnyProcessing}
                    onClick={() => onMovePage(page.id, "left")}
                    title="Sayfayı sola taşı"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 transition hover:bg-slate-200/80 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === pages.length - 1 || isAnyProcessing}
                    onClick={() => onMovePage(page.id, "right")}
                    title="Sayfayı sağa taşı"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 transition hover:bg-slate-200/80 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={isProcessingThis}
                    onClick={() => onRequestDeletePage(page.id)}
                    title="Sayfayı sil"
                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 transition hover:bg-rose-100 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
