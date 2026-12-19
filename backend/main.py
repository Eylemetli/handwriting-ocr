"""ScriptOCR FastAPI ana uygulama giriş noktası."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ocr_model import ocr_model_manager
from routers import documents, ocr
from schemas.document_schema import HealthResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Uygulama başlangıcında TrOCR modelini yalnızca bir kez belleğe yükler."""
    try:
        ocr_model_manager.load()
    except Exception:
        # Uygulama yine de ayağa kalksın ki /api/health üzerinden hata durumu raporlanabilsin
        logger.exception("Başlangıçta TrOCR modeli yüklenemedi.")
    yield


app = FastAPI(
    title="ScriptOCR API",
    description="Yerel olarak eğitilmiş TrOCR modeli ile el yazısı görsellerini dijital dokümana dönüştüren API.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Local React geliştirme ve önizleme ortamları için CORS yapılandırması
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(ocr.router)
app.include_router(documents.router)


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["Health"],
    summary="Backend ve model sağlık durumunu kontrol et",
)
async def health_check() -> HealthResponse:
    """Backend servisinin ve TrOCR modelinin hazır olup olmadığını döndürür."""
    return HealthResponse(
        status="ok" if ocr_model_manager.is_loaded else "degraded",
        model_loaded=ocr_model_manager.is_loaded,
        device=ocr_model_manager.device,
        model_path=str(ocr_model_manager.model_dir),
        error=ocr_model_manager.load_error,
    )
