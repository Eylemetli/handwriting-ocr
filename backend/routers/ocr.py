"""El yazısı görseli yükleme ve OCR endpoint'i."""

from __future__ import annotations

import logging

from fastapi import APIRouter, File, HTTPException, UploadFile, status

from ocr_model import ocr_model_manager
from schemas.document_schema import OCRResponse
from services.image_service import ImageValidationError, MAX_FILE_SIZE_BYTES
from services.ocr_service import process_handwriting_image

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["OCR"])


@router.post(
    "/ocr",
    response_model=OCRResponse,
    summary="El yazısı görselini dijital metne dönüştür",
    description="Yüklenen JPG, JPEG veya PNG el yazısı görselini satırlara ayırarak TrOCR modeliyle metne dönüştürür.",
)
async def run_ocr(file: UploadFile = File(...)) -> OCRResponse:
    """Multipart form-data üzerinden görsel alır ve OCR sonucunu döndürür."""
    if not ocr_model_manager.is_loaded:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="OCR modeli henüz hazır değil. Lütfen backend başlatma kayıtlarını kontrol edin.",
        )

    try:
        # Bellek koruması için 10 MB + 1 byte okuyarak boyut aşımını erken tespit et
        file_bytes = await file.read(MAX_FILE_SIZE_BYTES + 1)
        if len(file_bytes) > MAX_FILE_SIZE_BYTES:
            raise ImageValidationError("Dosya boyutu en fazla 10 MB olabilir.")

        result = await process_handwriting_image(
            file_bytes=file_bytes,
            filename=file.filename,
            content_type=file.content_type,
        )
        return OCRResponse(
            text=result.text,
            line_count=result.line_count,
            processing_time=result.processing_time,
            status=result.status,
        )
    except ImageValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("OCR işlemi sırasında beklenmeyen hata oluştu.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Görsel işlenirken beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.",
        ) from exc
    finally:
        await file.close()
