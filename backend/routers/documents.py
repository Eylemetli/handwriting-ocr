"""Word (.docx) ve PDF (.pdf) doküman indirme endpoint'leri."""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from schemas.document_schema import DocumentRequest
from services.document_service import (
    DocumentGenerationError,
    build_content_disposition,
    create_pdf_document,
    create_word_document,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["Documents"])

DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
PDF_MEDIA_TYPE = "application/pdf"


@router.post(
    "/word",
    summary="Düzenlenen metni veya sayfaları Word (.docx) olarak indir",
    description="Kullanıcının son düzenlediği tek veya çok sayfalı metinden A4 formatında Word belgesi oluşturur.",
)
async def download_word(payload: DocumentRequest) -> StreamingResponse:
    """Bellekte .docx belgesi üretip indirme yanıtı döndürür."""
    try:
        buffer, safe_name = create_word_document(payload.get_ordered_page_texts(), payload.filename)
        headers = {
            "Content-Disposition": build_content_disposition(safe_name, "docx"),
            "X-Content-Type-Options": "nosniff",
        }
        return StreamingResponse(buffer, media_type=DOCX_MEDIA_TYPE, headers=headers)
    except DocumentGenerationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Word belgesi oluşturulurken hata oluştu.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Word belgesi oluşturulurken bir hata oluştu.",
        ) from exc


@router.post(
    "/pdf",
    summary="Düzenlenen metni veya sayfaları PDF (.pdf) olarak indir",
    description="Kullanıcının son düzenlediği tek veya çok sayfalı metinden Türkçe karakter destekli A4 PDF belgesi oluşturur.",
)
async def download_pdf(payload: DocumentRequest) -> StreamingResponse:
    """Bellekte .pdf belgesi üretip indirme yanıtı döndürür."""
    try:
        buffer, safe_name = create_pdf_document(payload.get_ordered_page_texts(), payload.filename)
        headers = {
            "Content-Disposition": build_content_disposition(safe_name, "pdf"),
            "X-Content-Type-Options": "nosniff",
        }
        return StreamingResponse(buffer, media_type=PDF_MEDIA_TYPE, headers=headers)
    except DocumentGenerationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("PDF belgesi oluşturulurken hata oluştu.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="PDF belgesi oluşturulurken bir hata oluştu.",
        ) from exc
