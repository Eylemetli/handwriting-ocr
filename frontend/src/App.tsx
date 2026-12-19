import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmModal } from "./components/ConfirmModal";
import { DocumentExportPanel } from "./components/DocumentExportPanel";
import { ImageUploadPanel } from "./components/ImageUploadPanel";
import { Navbar } from "./components/Navbar";
import { PageManagerBar } from "./components/PageManagerBar";
import { TextEditorPanel } from "./components/TextEditorPanel";
import { ToastContainer } from "./components/ToastContainer";
import {
  checkHealth,
  convertImageToText,
  downloadDocument,
  extractApiError,
} from "./services/api";
import type {
  DocumentFormat,
  DocumentPage,
  DocumentPagePayload,
  HealthStatus,
  ToastItem,
} from "./types/ocr";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png"]);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i;
const MAX_HISTORY_LENGTH = 100;

type PendingConfirm =
  | { kind: "delete-page"; pageId: string; pageNumber: number }
  | { kind: "re-ocr"; pageId: string; pageNumber: number }
  | { kind: "new-document" }
  | {
      kind: "export-incomplete";
      format: DocumentFormat;
      incompletePageNumbers: number[];
    };

function createEmptyPage(): DocumentPage {
  const uniqueId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `page-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  return {
    id: uniqueId,
    file: null,
    previewUrl: null,
    fileName: "",
    originalText: "",
    editedText: "",
    pastTexts: [],
    futureTexts: [],
    status: "empty",
    lineCount: 0,
    processingTime: 0,
    error: null,
  };
}

export function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = window.localStorage.getItem("scriptocr-theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);

  const [pages, setPages] = useState<DocumentPage[]>(() => [createEmptyPage()]);
  const [activePageId, setActivePageId] = useState<string>(() => "");
  const [documentName, setDocumentName] = useState<string>("el-yazisi-dokuman");
  const [hasCustomDocName, setHasCustomDocName] = useState<boolean>(false);
  const [downloadingFormat, setDownloadingFormat] = useState<DocumentFormat | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Object URL sızıntılarını önlemek için canlı URL kümesini takip et
  const activeObjectUrlsRef = useRef<Set<string>>(new Set());

  const revokeUrlSafely = useCallback((url: string | null) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    activeObjectUrlsRef.current.delete(url);
  }, []);

  useEffect(() => {
    const urlsRef = activeObjectUrlsRef;
    return () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    };
  }, []);

  // Aktif sayfa kimliğini her zaman geçerli bir sayfaya hizala
  const resolvedActivePage = useMemo(() => {
    return pages.find((p) => p.id === activePageId) ?? pages[0];
  }, [pages, activePageId]);

  const activePageIndex = useMemo(() => {
    return pages.findIndex((p) => p.id === resolvedActivePage.id);
  }, [pages, resolvedActivePage.id]);

  const processingPage = useMemo(
    () => pages.find((p) => p.status === "processing") ?? null,
    [pages]
  );
  const isAnyPageProcessing = processingPage !== null;

  const hasUnsavedWork = useMemo(
    () =>
      pages.length > 1 ||
      pages.some((p) => p.file !== null || p.editedText.trim().length > 0),
    [pages]
  );

  // Kaydedilmemiş doküman varsa sayfa yenileme/kapatma uyarısı
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedWork]);

  const pushToast = useCallback((type: ToastItem["type"], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Tema sınıfını HTML kök elementine uygula
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      window.localStorage.setItem("scriptocr-theme", "dark");
    } else {
      root.classList.remove("dark");
      window.localStorage.setItem("scriptocr-theme", "light");
    }
  }, [isDark]);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await checkHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  // --- Sayfa Yönetimi ---

  const handleAddPage = useCallback(() => {
    const newPage = createEmptyPage();
    setPages((prev) => [...prev, newPage]);
    setActivePageId(newPage.id);
  }, []);

  const handleMovePage = useCallback((pageId: string, direction: "left" | "right") => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === pageId);
      if (idx < 0) return prev;
      const targetIdx = direction === "left" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }, []);

  const handleRequestDeletePage = useCallback(
    (pageId: string) => {
      const idx = pages.findIndex((p) => p.id === pageId);
      if (idx < 0) return;
      if (pages[idx].status === "processing") return;
      setPendingConfirm({
        kind: "delete-page",
        pageId,
        pageNumber: idx + 1,
      });
    },
    [pages]
  );

  const executeDeletePage = useCallback(
    (pageId: string) => {
      setPages((prev) => {
        const idx = prev.findIndex((p) => p.id === pageId);
        if (idx < 0) return prev;
        revokeUrlSafely(prev[idx].previewUrl);

        if (prev.length === 1) {
          const fresh = createEmptyPage();
          setActivePageId(fresh.id);
          return [fresh];
        }

        const next = prev.filter((p) => p.id !== pageId);
        if (resolvedActivePage.id === pageId) {
          const fallbackIdx = Math.min(idx, next.length - 1);
          setActivePageId(next[fallbackIdx].id);
        }
        return next;
      });
      pushToast("info", "Sayfa dokümandan kaldırıldı.");
    },
    [pushToast, resolvedActivePage.id, revokeUrlSafely]
  );

  // --- Görsel Yükleme & OCR ---

  const handleFileSelect = useCallback(
    (selectedFile: File) => {
      const validType =
        ALLOWED_MIME_TYPES.has(selectedFile.type.toLowerCase()) ||
        ALLOWED_EXTENSIONS.test(selectedFile.name);

      if (!validType) {
        pushToast(
          "error",
          "Desteklenmeyen dosya formatı. Lütfen JPG, JPEG veya PNG dosyası seçin."
        );
        return;
      }

      if (selectedFile.size === 0) {
        pushToast("error", "Seçilen dosya boş. Lütfen geçerli bir görsel yükleyin.");
        return;
      }

      if (selectedFile.size > MAX_FILE_SIZE) {
        pushToast("error", "Dosya boyutu en fazla 10 MB olabilir.");
        return;
      }

      const targetId = resolvedActivePage.id;
      const nextUrl = URL.createObjectURL(selectedFile);
      activeObjectUrlsRef.current.add(nextUrl);

      setPages((prev) =>
        prev.map((page) => {
          if (page.id !== targetId) return page;
          revokeUrlSafely(page.previewUrl);
          return {
            ...page,
            file: selectedFile,
            previewUrl: nextUrl,
            fileName: selectedFile.name,
            status: "ready",
            error: null,
          };
        })
      );

      if (!hasCustomDocName && pages.length === 1) {
        const baseName = selectedFile.name.replace(/\.[^.]+$/, "").trim();
        if (baseName) {
          setDocumentName(baseName.slice(0, 80));
        }
      }
    },
    [hasCustomDocName, pages.length, pushToast, resolvedActivePage.id, revokeUrlSafely]
  );

  const handleRemoveFile = useCallback(() => {
    const targetId = resolvedActivePage.id;
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== targetId) return page;
        revokeUrlSafely(page.previewUrl);
        return {
          ...page,
          file: null,
          previewUrl: null,
          fileName: "",
          status: page.editedText.trim().length > 0 ? "completed" : "empty",
          error: null,
        };
      })
    );
  }, [resolvedActivePage.id, revokeUrlSafely]);

  const executeOcrForPage = useCallback(
    async (targetPageId: string) => {
      const targetIndex = pages.findIndex((p) => p.id === targetPageId);
      if (targetIndex < 0) return;
      const targetPage = pages[targetIndex];
      if (!targetPage.file || isAnyPageProcessing) return;

      const fileToProcess = targetPage.file;
      const pageLabel = `Sayfa ${targetIndex + 1}`;

      // Yalnızca hedeflenen sayfayı "processing" durumuna al
      setPages((prev) =>
        prev.map((page) =>
          page.id === targetPageId
            ? { ...page, status: "processing", error: null }
            : page
        )
      );

      try {
        const result = await convertImageToText(fileToProcess);
        const recognized = result.status === "no_text_detected" ? "" : result.text;

        // Kullanıcı başka sayfaya geçmiş olsa bile sonuç kesinlikle targetPageId'ye yazılır
        setPages((prev) =>
          prev.map((page) => {
            if (page.id !== targetPageId) return page;
            return {
              ...page,
              originalText: recognized,
              editedText: recognized,
              pastTexts: [],
              futureTexts: [],
              lineCount: result.line_count,
              processingTime: result.processing_time,
              status: recognized.trim() ? "completed" : "ready",
              error: null,
            };
          })
        );

        if (!recognized.trim()) {
          pushToast(
            "info",
            `${pageLabel} görselinde okunabilir bir el yazısı satırı tespit edilemedi.`
          );
        } else {
          pushToast(
            "success",
            `${pageLabel}: ${result.line_count} satır dönüştürüldü (${result.processing_time.toFixed(2)} sn).`
          );
        }
      } catch (err) {
        const errMsg = extractApiError(
          err,
          "Görsel metne dönüştürülürken bir hata oluştu."
        );
        setPages((prev) =>
          prev.map((page) =>
            page.id === targetPageId
              ? { ...page, status: "error", error: errMsg }
              : page
          )
        );
        pushToast("error", `${pageLabel}: ${errMsg}`);
      }
    },
    [isAnyPageProcessing, pages, pushToast]
  );

  const handleRequestConvert = useCallback(() => {
    const page = resolvedActivePage;
    if (!page.file || isAnyPageProcessing) return;

    // Sayfada zaten düzenlenmiş veya mevcut metin varsa yeniden OCR öncesi onay al
    if (page.editedText.trim().length > 0) {
      setPendingConfirm({
        kind: "re-ocr",
        pageId: page.id,
        pageNumber: activePageIndex + 1,
      });
      return;
    }

    void executeOcrForPage(page.id);
  }, [activePageIndex, executeOcrForPage, isAnyPageProcessing, resolvedActivePage]);

  // --- Aktif Sayfa Metin Düzenleme (Bağımsız Undo / Redo) ---

  const handleChangeText = useCallback(
    (nextText: string) => {
      const targetId = resolvedActivePage.id;
      setPages((prev) =>
        prev.map((page) => {
          if (page.id !== targetId || page.editedText === nextText) return page;
          const nextPast = [...page.pastTexts, page.editedText];
          if (nextPast.length > MAX_HISTORY_LENGTH) nextPast.shift();
          return {
            ...page,
            pastTexts: nextPast,
            editedText: nextText,
            futureTexts: [],
            status:
              page.status === "processing"
                ? "processing"
                : nextText.trim().length > 0
                ? "completed"
                : page.file
                ? "ready"
                : "empty",
          };
        })
      );
    },
    [resolvedActivePage.id]
  );

  const handleUndo = useCallback(() => {
    const targetId = resolvedActivePage.id;
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== targetId || page.pastTexts.length === 0) return page;
        const previous = page.pastTexts[page.pastTexts.length - 1];
        return {
          ...page,
          pastTexts: page.pastTexts.slice(0, -1),
          editedText: previous,
          futureTexts: [page.editedText, ...page.futureTexts],
        };
      })
    );
  }, [resolvedActivePage.id]);

  const handleRedo = useCallback(() => {
    const targetId = resolvedActivePage.id;
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== targetId || page.futureTexts.length === 0) return page;
        const next = page.futureTexts[0];
        return {
          ...page,
          pastTexts: [...page.pastTexts, page.editedText],
          editedText: next,
          futureTexts: page.futureTexts.slice(1),
        };
      })
    );
  }, [resolvedActivePage.id]);

  const handleRestoreOriginal = useCallback(() => {
    const targetId = resolvedActivePage.id;
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== targetId || page.editedText === page.originalText) return page;
        return {
          ...page,
          pastTexts: [...page.pastTexts, page.editedText],
          editedText: page.originalText,
          futureTexts: [],
        };
      })
    );
  }, [resolvedActivePage.id]);

  const handleClearPageText = useCallback(() => {
    const targetId = resolvedActivePage.id;
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== targetId || page.editedText === "") return page;
        return {
          ...page,
          pastTexts: [...page.pastTexts, page.editedText],
          editedText: "",
          futureTexts: [],
          status: page.file ? "ready" : "empty",
        };
      })
    );
  }, [resolvedActivePage.id]);

  const handleCopyActivePageText = useCallback(async () => {
    if (!resolvedActivePage.editedText.trim()) return;
    try {
      await navigator.clipboard.writeText(resolvedActivePage.editedText);
      pushToast("success", `Sayfa ${activePageIndex + 1} metni panoya kopyalandı.`);
    } catch {
      pushToast("error", "Metin kopyalanamadı. Tarayıcı izinlerini kontrol edin.");
    }
  }, [activePageIndex, pushToast, resolvedActivePage.editedText]);

  const handleCopyAllText = useCallback(async () => {
    const nonEmpty = pages
      .map((p) => p.editedText.trim())
      .filter((t) => t.length > 0);
    if (nonEmpty.length === 0) return;

    try {
      await navigator.clipboard.writeText(nonEmpty.join("\n\n"));
      pushToast(
        "success",
        `${nonEmpty.length} sayfanın tüm metni panoya kopyalandı.`
      );
    } catch {
      pushToast("error", "Metin kopyalanamadı. Tarayıcı izinlerini kontrol edin.");
    }
  }, [pages, pushToast]);

  // --- Çok Sayfalı Doküman İndirme & Sıfırlama ---

  const executeDownload = useCallback(
    async (format: DocumentFormat) => {
      if (downloadingFormat !== null || isAnyPageProcessing) return;

      const exportPages: DocumentPagePayload[] = pages
        .filter((p) => p.editedText.trim().length > 0)
        .map((p, idx) => ({
          pageNumber: idx + 1,
          text: p.editedText,
        }));

      if (exportPages.length === 0) {
        pushToast("error", "Doküman oluşturmak için en az bir sayfada metin bulunmalıdır.");
        return;
      }

      setDownloadingFormat(format);
      try {
        await downloadDocument(format, exportPages, documentName);
        pushToast(
          "success",
          format === "word"
            ? `${exportPages.length} sayfalık Word (.docx) belgesi indirildi.`
            : `${exportPages.length} sayfalık PDF (.pdf) belgesi indirildi.`
        );
      } catch (err) {
        pushToast(
          "error",
          extractApiError(err, "Doküman oluşturulurken bir hata oluştu.")
        );
      } finally {
        setDownloadingFormat(null);
      }
    },
    [documentName, downloadingFormat, isAnyPageProcessing, pages, pushToast]
  );

  const handleRequestDownload = useCallback(
    (format: DocumentFormat) => {
      const filledCount = pages.filter((p) => p.editedText.trim().length > 0).length;
      if (filledCount === 0) {
        pushToast("error", "Doküman indirmek için en az bir sayfayı metne dönüştürün.");
        return;
      }

      const incompletePageNumbers = pages
        .map((p, idx) => (p.editedText.trim().length === 0 ? idx + 1 : null))
        .filter((n): n is number => n !== null);

      if (incompletePageNumbers.length > 0) {
        setPendingConfirm({
          kind: "export-incomplete",
          format,
          incompletePageNumbers,
        });
        return;
      }

      void executeDownload(format);
    },
    [executeDownload, pages, pushToast]
  );

  const executeNewDocument = useCallback(() => {
    pages.forEach((p) => revokeUrlSafely(p.previewUrl));
    const fresh = createEmptyPage();
    setPages([fresh]);
    setActivePageId(fresh.id);
    setDocumentName("el-yazisi-dokuman");
    setHasCustomDocName(false);
    pushToast("info", "Yeni çok sayfalı doküman başlatıldı.");
  }, [pages, pushToast, revokeUrlSafely]);

  const handleRequestNewDocument = useCallback(() => {
    if (!hasUnsavedWork) {
      executeNewDocument();
      return;
    }
    setPendingConfirm({ kind: "new-document" });
  }, [executeNewDocument, hasUnsavedWork]);

  // Onay modalı içerik ve eylemi
  const confirmModalProps = useMemo(() => {
    if (!pendingConfirm) return null;

    switch (pendingConfirm.kind) {
      case "delete-page":
        return {
          title: `Sayfa ${pendingConfirm.pageNumber} Silinsin mi?`,
          description:
            pages.length === 1
              ? "Bu sayfanın görseli ve metni temizlenecek, yerine boş bir sayfa açılacaktır."
              : `Sayfa ${pendingConfirm.pageNumber} kalıcı olarak silinecek ve kalan sayfaların numaraları otomatik güncellenecektir.`,
          confirmLabel: "Sayfayı Sil",
          variant: "danger" as const,
          onConfirm: () => {
            const targetId = pendingConfirm.pageId;
            setPendingConfirm(null);
            executeDeletePage(targetId);
          },
        };
      case "re-ocr":
        return {
          title: `Sayfa ${pendingConfirm.pageNumber} Yeniden Dönüştürülsün mü?`,
          description:
            "Bu sayfada mevcut bir metin bulunuyor. OCR işlemini yeniden çalıştırmak mevcut düzenlemelerinizi yeni model çıktısıyla değiştirecektir.",
          confirmLabel: "Yeniden Dönüştür",
          variant: "warning" as const,
          onConfirm: () => {
            const targetId = pendingConfirm.pageId;
            setPendingConfirm(null);
            void executeOcrForPage(targetId);
          },
        };
      case "export-incomplete": {
        const listStr = pendingConfirm.incompletePageNumbers
          .map((n) => `Sayfa ${n}`)
          .join(", ");
        const formatLabel = pendingConfirm.format === "word" ? "Word (.docx)" : "PDF (.pdf)";
        return {
          title: "Tamamlanmamış Sayfalar Var",
          description: `${listStr} henüz dönüştürülmemiş veya metni boş. Devam ederseniz yalnızca metin içeren sayfalar sırayla ${formatLabel} dosyasına aktarılacaktır.`,
          confirmLabel: `Dolu Sayfalarla İndir`,
          variant: "primary" as const,
          onConfirm: () => {
            const fmt = pendingConfirm.format;
            setPendingConfirm(null);
            void executeDownload(fmt);
          },
        };
      }
      case "new-document":
        return {
          title: "Yeni Doküman Oluşturulsun mu?",
          description:
            "Mevcut dokümandaki tüm sayfalar, yüklenen görseller ve düzenlenmiş metinler temizlenecektir. Bu işlem geri alınamaz.",
          confirmLabel: "Tümünü Temizle",
          variant: "danger" as const,
          onConfirm: () => {
            setPendingConfirm(null);
            executeNewDocument();
          },
        };
    }
  }, [
    executeDeletePage,
    executeDownload,
    executeNewDocument,
    executeOcrForPage,
    pages.length,
    pendingConfirm,
  ]);

  const isBackendReady = Boolean(health?.model_loaded && health?.status === "ok");

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Navbar
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        health={health}
        healthLoading={healthLoading}
        onRefreshHealth={fetchHealth}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
        {/* Bağlantı uyarısı */}
        {!healthLoading && !isBackendReady && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <span>
              {health?.error
                ? `Model yükleme hatası: ${health.error}`
                : "Backend sunucusuna bağlanılamadı. OCR ve doküman indirme için FastAPI sunucusunun localhost:8000 adresinde çalışması gerekir."}
            </span>
            <button
              type="button"
              onClick={fetchHealth}
              className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white transition hover:bg-amber-500"
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {/* Çok Sayfalı Doküman Sayfa Yönetimi */}
        <PageManagerBar
          pages={pages}
          activePageId={resolvedActivePage.id}
          isAnyProcessing={isAnyPageProcessing}
          onSelectPage={setActivePageId}
          onAddPage={handleAddPage}
          onRequestDeletePage={handleRequestDeletePage}
          onMovePage={handleMovePage}
        />

        {/* Aktif Sayfa Çalışma Alanı: Masaüstünde yan yana, mobilde alt alta */}
        <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-2">
          <ImageUploadPanel
            pageNumber={activePageIndex + 1}
            file={resolvedActivePage.file}
            previewUrl={resolvedActivePage.previewUrl}
            status={resolvedActivePage.status}
            error={resolvedActivePage.error}
            isProcessingThisPage={resolvedActivePage.status === "processing"}
            isAnyPageProcessing={isAnyPageProcessing}
            canConvert={Boolean(resolvedActivePage.file && isBackendReady)}
            onFileSelect={handleFileSelect}
            onRemoveFile={handleRemoveFile}
            onConvert={handleRequestConvert}
          />

          <TextEditorPanel
            pageNumber={activePageIndex + 1}
            text={resolvedActivePage.editedText}
            originalText={resolvedActivePage.originalText}
            canUndo={resolvedActivePage.pastTexts.length > 0}
            canRedo={resolvedActivePage.futureTexts.length > 0}
            isModified={resolvedActivePage.editedText !== resolvedActivePage.originalText}
            isProcessing={resolvedActivePage.status === "processing"}
            lineCountMeta={resolvedActivePage.lineCount}
            processingTimeMeta={resolvedActivePage.processingTime}
            onChangeText={handleChangeText}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onRestoreOriginal={handleRestoreOriginal}
            onClearText={handleClearPageText}
            onCopyPageText={handleCopyActivePageText}
          />
        </div>

        {/* Çok Sayfalı Doküman Oluşturma ve Dışa Aktarma Paneli */}
        <DocumentExportPanel
          pages={pages}
          documentName={documentName}
          isAnyProcessing={isAnyPageProcessing}
          downloadingFormat={downloadingFormat}
          onChangeDocumentName={(val) => {
            setDocumentName(val);
            setHasCustomDocName(true);
          }}
          onCopyAllText={handleCopyAllText}
          onRequestDownload={handleRequestDownload}
          onRequestNewDocument={handleRequestNewDocument}
        />
      </main>

      <footer className="border-t border-slate-200/70 py-4 text-center text-xs text-slate-400 dark:border-slate-800/70 dark:text-slate-500">
        ScriptOCR • Çok Sayfalı Yerel TrOCR El Yazısı Dijitalleştirme Uygulaması
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <ConfirmModal
        isOpen={confirmModalProps !== null}
        title={confirmModalProps?.title ?? ""}
        description={confirmModalProps?.description ?? ""}
        confirmLabel={confirmModalProps?.confirmLabel ?? "Onayla"}
        variant={confirmModalProps?.variant ?? "warning"}
        onConfirm={() => confirmModalProps?.onConfirm()}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}

export default App;
