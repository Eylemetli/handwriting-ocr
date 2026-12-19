"""Word (.docx) ve PDF (.pdf) doküman oluşturma servisi."""

from __future__ import annotations

import io
import logging
import os
import re
import unicodedata
from pathlib import Path
from typing import List, Sequence, Tuple, Union
from urllib.parse import quote
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Mm, Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer

logger = logging.getLogger(__name__)

# PDF için Türkçe Unicode karakterleri destekleyen font kayıt durumu
_REGISTERED_PDF_FONT: str | None = None
_REGISTERED_PDF_BOLD_FONT: str | None = None

_TURKISH_TO_ASCII = str.maketrans({
    "ç": "c", "Ç": "C",
    "ğ": "g", "Ğ": "G",
    "ı": "i", "İ": "I",
    "ö": "o", "Ö": "O",
    "ş": "s", "Ş": "S",
    "ü": "u", "Ü": "U",
})


class DocumentGenerationError(ValueError):
    """Doküman oluşturma sırasında geçersiz girdi veya font hatasında fırlatılır."""


def sanitize_filename(raw_name: str | None, default: str = "el-yazisi-dokuman") -> str:
    """Kullanıcıdan gelen dosya adını güvenli ve platform uyumlu hale getirir."""
    if not raw_name:
        return default

    cleaned = unicodedata.normalize("NFC", raw_name).strip()
    # Dizin geçişi ve uzantı tekrarlarını temizle
    cleaned = cleaned.replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"\.(docx|pdf)$", "", cleaned, flags=re.IGNORECASE)
    # Windows ve POSIX dosya sistemlerinde yasaklı karakterleri kaldır
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")

    if not cleaned:
        return default

    return cleaned[:80]


def build_content_disposition(filename: str, extension: str) -> str:
    """Türkçe dosya adlarını tüm tarayıcılarda destekleyen Content-Disposition başlığı üretir."""
    safe_utf8 = f"{filename}.{extension}"
    ascii_fallback = re.sub(r"[^A-Za-z0-9._ -]", "_", filename.translate(_TURKISH_TO_ASCII)).strip()
    if not ascii_fallback:
        ascii_fallback = "dokuman"
    ascii_name = f"{ascii_fallback}.{extension}"
    encoded_utf8 = quote(safe_utf8)
    return f'attachment; filename="{ascii_name}"; filename*=UTF-8\'\'{encoded_utf8}'


def _ensure_pdf_unicode_font() -> Tuple[str, str]:
    """Türkçe karakterleri destekleyen TrueType fontu tespit edip ReportLab'e kaydeder."""
    global _REGISTERED_PDF_FONT, _REGISTERED_PDF_BOLD_FONT

    if _REGISTERED_PDF_FONT:
        return _REGISTERED_PDF_FONT, _REGISTERED_PDF_BOLD_FONT or _REGISTERED_PDF_FONT

    windir = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
    candidates = [
        ("ScriptOCR-Arial", windir / "arial.ttf", windir / "arialbd.ttf"),
        ("ScriptOCR-Calibri", windir / "calibri.ttf", windir / "calibrib.ttf"),
        ("ScriptOCR-SegoeUI", windir / "segoeui.ttf", windir / "segoeuib.ttf"),
        ("ScriptOCR-Tahoma", windir / "tahoma.ttf", windir / "tahomabd.ttf"),
        (
            "ScriptOCR-DejaVu",
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ),
        (
            "ScriptOCR-Liberation",
            Path("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"),
            Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
        ),
    ]

    for font_name, regular_path, bold_path in candidates:
        if regular_path.is_file():
            pdfmetrics.registerFont(TTFont(font_name, str(regular_path)))
            _REGISTERED_PDF_FONT = font_name
            if bold_path.is_file():
                bold_name = f"{font_name}-Bold"
                pdfmetrics.registerFont(TTFont(bold_name, str(bold_path)))
                _REGISTERED_PDF_BOLD_FONT = bold_name
            else:
                _REGISTERED_PDF_BOLD_FONT = font_name
            logger.info("PDF Unicode fontu kaydedildi: %s (%s)", font_name, regular_path)
            return _REGISTERED_PDF_FONT, _REGISTERED_PDF_BOLD_FONT

    raise DocumentGenerationError(
        "PDF oluşturmak için Türkçe karakter destekli TrueType yazı tipi bulunamadı."
    )


def _normalize_pages(content: Union[str, Sequence[str]], doc_label: str) -> List[str]:
    """Tek metin veya çoklu sayfa listesini doğrulanmış sayfa metinleri listesine çevirir."""
    if isinstance(content, str):
        pages = [content]
    else:
        pages = list(content)

    if not pages:
        raise DocumentGenerationError(f"{doc_label} oluşturmak için en az bir sayfa gereklidir.")

    cleaned_pages: List[str] = []
    for idx, page_text in enumerate(pages, start=1):
        if not isinstance(page_text, str) or not page_text.strip():
            raise DocumentGenerationError(
                f"{doc_label} oluşturmak için {idx}. sayfa metni boş olamaz."
            )
        cleaned_pages.append(page_text.replace("\r\n", "\n").replace("\r", "\n"))

    return cleaned_pages


def create_word_document(
    content: Union[str, Sequence[str]],
    filename: str | None = None,
) -> Tuple[io.BytesIO, str]:
    """Tek veya çok sayfalı metinden bellekte A4 boyutunda Word (.docx) dosyası oluşturur.

    Her el yazısı sayfası dokümanda yeni bir sayfadan başlar; son sayfanın ardından
    gereksiz boş sayfa eklenmez.
    """
    page_texts = _normalize_pages(content, "Word dosyası")

    safe_name = sanitize_filename(filename)
    doc = Document()

    # A4 sayfa boyutu ve düzenli kenar boşlukları
    for section in doc.sections:
        section.page_width = Mm(210)
        section.page_height = Mm(297)
        section.top_margin = Mm(25)
        section.bottom_margin = Mm(25)
        section.left_margin = Mm(25)
        section.right_margin = Mm(25)

    # Temel paragraf stili
    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(11.5)
    normal_style.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    for page_index, page_text in enumerate(page_texts):
        if page_index > 0:
            doc.add_page_break()

        for line in page_text.split("\n"):
            paragraph = doc.add_paragraph()
            paragraph.paragraph_format.space_before = Pt(0)
            paragraph.paragraph_format.space_after = Pt(6)
            paragraph.paragraph_format.line_spacing = 1.35
            run = paragraph.add_run(line)
            run.font.name = "Calibri"
            run.font.size = Pt(11.5)

    buffer = io.BytesIO()
    doc.save(buffer)
    buffer.seek(0)
    return buffer, safe_name


def create_pdf_document(
    content: Union[str, Sequence[str]],
    filename: str | None = None,
) -> Tuple[io.BytesIO, str]:
    """Tek veya çok sayfalı metinden bellekte Türkçe karakter destekli A4 PDF dosyası oluşturur.

    Her el yazısı sayfası PDF içerisinde PageBreak ile yeni bir sayfadan başlar;
    son sayfanın ardından gereksiz boş sayfa eklenmez.
    """
    page_texts = _normalize_pages(content, "PDF dosyası")

    safe_name = sanitize_filename(filename)
    regular_font, _ = _ensure_pdf_unicode_font()

    buffer = io.BytesIO()
    pdf = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=24 * mm,
        rightMargin=24 * mm,
        topMargin=24 * mm,
        bottomMargin=24 * mm,
        title=safe_name,
        author="ScriptOCR",
    )

    body_style = ParagraphStyle(
        name="ScriptOCRBody",
        fontName=regular_font,
        fontSize=11,
        leading=17,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=5,
    )

    story = []
    for page_index, page_text in enumerate(page_texts):
        if page_index > 0:
            story.append(PageBreak())

        for line in page_text.split("\n"):
            if not line.strip():
                story.append(Spacer(1, 8))
                continue
            # XML özel karakterlerini (<, >, &) güvenle kaçır ve baştaki boşlukları koru
            safe_line = escape(line).replace("  ", "&nbsp;&nbsp;")
            story.append(Paragraph(safe_line, body_style))

    pdf.build(story)
    buffer.seek(0)
    return buffer, safe_name
