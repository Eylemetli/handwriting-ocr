import { Moon, RefreshCw, Sparkles, Sun, Wifi, WifiOff } from "lucide-react";
import type { HealthStatus } from "../types/ocr";

interface NavbarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  health: HealthStatus | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
}

export function Navbar({
  isDark,
  onToggleTheme,
  health,
  healthLoading,
  onRefreshHealth,
}: NavbarProps) {
  const isReady = Boolean(health?.model_loaded && health?.status === "ok");

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Marka ve Logo */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              ScriptOCR
            </h1>
            <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
              El Yazısından Dijital Dokümana
            </p>
          </div>
        </div>

        {/* Sağ Kontroller: Bağlantı Durumu ve Tema */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onRefreshHealth}
            title="Bağlantı ve model durumunu yenile"
            className={`group flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
              healthLoading
                ? "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                : isReady
                ? "border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100/80 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            }`}
          >
            {healthLoading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : isReady ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {healthLoading
                ? "Kontrol ediliyor..."
                : isReady
                ? `Model Hazır (${health?.device?.toUpperCase()})`
                : health
                ? "Model Yüklenemedi"
                : "Sunucu Bağlantısı Yok"}
            </span>
            <span className="sm:hidden">
              {healthLoading ? "..." : isReady ? "Hazır" : "Bağlı Değil"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Açık temaya geç" : "Koyu temaya geç"}
            title={isDark ? "Açık tema" : "Koyu tema"}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition-all hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:text-indigo-400"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
