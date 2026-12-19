"""Görüntü işleme ve TrOCR model çıkarımını koordine eden OCR servisi."""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass

from ocr_model import ocr_model_manager
from services.image_service import split_lines, validate_and_load_image

logger = logging.getLogger(__name__)

# Eşzamanlı OCR isteklerini sıraya alarak kaynak tüketimini kontrol altında tutar
_ocr_semaphore = asyncio.Semaphore(1)


@dataclass
class OCRResult:
    """OCR işleminin yapılandırılmış sonucu."""

    text: str
    line_count: int
    processing_time: float
    status: str


def _run_ocr_pipeline(
    file_bytes: bytes,
    filename: str | None,
    content_type: str | None,
) -> OCRResult:
    """Senkron görüntü işleme ve model çıkarım hattını çalıştırır."""
    started_at = time.perf_counter()

    pil_image = validate_and_load_image(
        file_bytes=file_bytes,
        filename=filename,
        content_type=content_type,
    )
    line_crops = split_lines(pil_image)

    if not line_crops:
        elapsed = round(time.perf_counter() - started_at, 2)
        return OCRResult(
            text="",
            line_count=0,
            processing_time=elapsed,
            status="no_text_detected",
        )

    raw_lines = ocr_model_manager.predict_lines(line_crops)
    # Boş olmayan satırları orijinal sırayla koru; model çıktısını değiştirme
    recognized_lines = [line for line in raw_lines if line]
    combined_text = "\n".join(recognized_lines)
    elapsed = round(time.perf_counter() - started_at, 2)

    logger.info(
        "OCR tamamlandı: %d satır algılandı, %d satır tanındı, süre: %.2fs",
        len(line_crops),
        len(recognized_lines),
        elapsed,
    )

    return OCRResult(
        text=combined_text,
        line_count=len(recognized_lines),
        processing_time=elapsed,
        status="success" if recognized_lines else "no_text_detected",
    )


async def process_handwriting_image(
    file_bytes: bytes,
    filename: str | None = None,
    content_type: str | None = None,
) -> OCRResult:
    """Event loop'u bloke etmeden iş parçacığı havuzunda OCR işlemini yürütür."""
    async with _ocr_semaphore:
        return await asyncio.to_thread(
            _run_ocr_pipeline,
            file_bytes,
            filename,
            content_type,
        )
