"""ScriptOCR backend servisleri ve FastAPI endpoint'leri için otomatik testler."""

from __future__ import annotations

import io
import os
import sys
import unittest
from pathlib import Path

from docx import Document
from PIL import Image, ImageDraw, ImageFont

# backend dizinini Python arama yoluna ekle
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.document_service import (
    DocumentGenerationError,
    create_pdf_document,
    create_word_document,
    sanitize_filename,
)
from services.image_service import ImageValidationError, split_lines, validate_and_load_image


def _load_test_font(size: int = 36) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    windir = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts" / "arial.ttf"
    if windir.is_file():
        return ImageFont.truetype(str(windir), size=size)
    return ImageFont.load_default()


def _create_text_image(lines: list[str], width: int = 900, line_height: int = 90) -> bytes:
    """Sentetik tek veya çok satırlı test görseli üretir (PNG baytları)."""
    height = max(120, 60 + len(lines) * line_height)
    img = Image.new("RGB", (width, height), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    font = _load_test_font(34)

    y = 40
    for line in lines:
        draw.text((50, y), line, fill=(20, 20, 20), font=font)
        y += line_height

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class TestImageAndDocumentServices(unittest.TestCase):
    """Görüntü işleme, satır ayırma ve doküman oluşturma birim testleri."""

    def test_reject_empty_and_corrupted_images(self) -> None:
        with self.assertRaises(ImageValidationError):
            validate_and_load_image(b"", filename="empty.png", content_type="image/png")

        with self.assertRaises(ImageValidationError):
            validate_and_load_image(b"not-a-real-image", filename="broken.png", content_type="image/png")

        with self.assertRaises(ImageValidationError):
            validate_and_load_image(b"hello", filename="notes.txt", content_type="text/plain")

    def test_split_lines_single_and_multi_line(self) -> None:
        single_bytes = _create_text_image(["Merhaba dünya"])
        single_img = validate_and_load_image(single_bytes, "single.png", "image/png")
        single_crops = split_lines(single_img)
        self.assertEqual(len(single_crops), 1)

        multi_bytes = _create_text_image([
            "Birinci satır Türkçe karakter: çğıİöşü",
            "İkinci satır örnek el yazısı metni",
            "Üçüncü satır test doğrulaması",
        ])
        multi_img = validate_and_load_image(multi_bytes, "multi.png", "image/png")
        multi_crops = split_lines(multi_img)
        self.assertEqual(len(multi_crops), 3)

    def test_blank_white_image_returns_zero_lines(self) -> None:
        blank = Image.new("RGB", (600, 400), color=(255, 255, 255))
        self.assertEqual(split_lines(blank), [])

    def test_sanitize_filename(self) -> None:
        self.assertEqual(sanitize_filename("../../gizli/rapor?.docx"), "rapor")
        self.assertEqual(sanitize_filename("  Ders Notları 2026.pdf "), "Ders Notları 2026")
        self.assertEqual(sanitize_filename("   "), "el-yazisi-dokuman")

    def test_word_document_preserves_turkish_and_lines(self) -> None:
        sample = "Başlık: çğıİöşü ÇĞÖŞÜ\nİkinci satır & özel <karakterler>\n\nÜçüncü paragraf"
        buf, safe_name = create_word_document(sample, "Türkçe Notlar")
        self.assertEqual(safe_name, "Türkçe Notlar")

        doc = Document(buf)
        extracted = "\n".join(p.text for p in doc.paragraphs)
        self.assertEqual(extracted, sample)

        with self.assertRaises(DocumentGenerationError):
            create_word_document("   ", "bos")

    def test_pdf_document_turkish_and_multipage(self) -> None:
        long_text = "\n".join(
            f"Satır {i}: Türkçe karakter testi çğıİöşü ÇĞÖŞÜ & <test> > örnek metin."
            for i in range(1, 90)
        )
        buf, safe_name = create_pdf_document(long_text, "Uzun Rapor")
        self.assertEqual(safe_name, "Uzun Rapor")
        pdf_bytes = buf.getvalue()
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertGreater(len(pdf_bytes), 5_000)

        with self.assertRaises(DocumentGenerationError):
            create_pdf_document("", "bos")

    def test_multipage_word_page_breaks_and_no_trailing_blank(self) -> None:
        pages = [
            "Sayfa 1: çğıİöşü ÇĞÖŞÜ",
            "Sayfa 2: İkinci el yazısı sayfası",
            "Sayfa 3: Son sayfa metni",
        ]
        buf, safe_name = create_word_document(pages, "Çok Sayfalı Notlar")
        self.assertEqual(safe_name, "Çok Sayfalı Notlar")

        doc = Document(buf)
        xml = doc.element.body.xml
        # 3 sayfa arasında tam 2 page break olmalı (sonda boş sayfa yok)
        self.assertEqual(xml.count('w:type="page"'), 2)
        non_empty = [p.text for p in doc.paragraphs if p.text]
        self.assertEqual(non_empty, pages)

    def test_multipage_pdf_page_count_and_no_trailing_blank(self) -> None:
        pages = [
            "Sayfa 1 içeriği: Türkçe çğıİöşü ÇĞÖŞÜ",
            "Sayfa 2 içeriği: İkinci el yazısı sayfası",
            "Sayfa 3 içeriği: Üçüncü ve son sayfa",
        ]
        buf, _ = create_pdf_document(pages, "CokSayfaliPDF")
        pdf_bytes = buf.getvalue()
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        # ReportLab PDF sayfa nesnesi sayısı (/Type /Page, /Pages hariç) tam 3 olmalı
        import re
        page_objects = re.findall(rb"/Type\s*/Page\b", pdf_bytes)
        self.assertEqual(len(page_objects), 3)


class TestFastAPIEndpoints(unittest.TestCase):
    """FastAPI endpoint entegrasyon testleri (gerçek yerel TrOCR modeli ile)."""

    @classmethod
    def setUpClass(cls) -> None:
        from fastapi.testclient import TestClient
        from main import app

        cls._client_cm = TestClient(app)
        cls.client = cls._client_cm.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls._client_cm.__exit__(None, None, None)

    def test_health_endpoint(self) -> None:
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertTrue(data["model_loaded"])
        self.assertIn(data["device"], ("cpu", "cuda"))

    def test_ocr_rejects_invalid_file(self) -> None:
        resp = self.client.post(
            "/api/ocr",
            files={"file": ("bad.txt", b"hello world", "text/plain")},
        )
        self.assertEqual(resp.status_code, 400)

        resp_corrupt = self.client.post(
            "/api/ocr",
            files={"file": ("corrupt.png", b"\x89PNG\r\n\x1a\nbroken", "image/png")},
        )
        self.assertEqual(resp_corrupt.status_code, 400)

    def test_ocr_blank_image(self) -> None:
        buf = io.BytesIO()
        Image.new("RGB", (500, 300), (255, 255, 255)).save(buf, format="PNG")
        resp = self.client.post(
            "/api/ocr",
            files={"file": ("blank.png", buf.getvalue(), "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["line_count"], 0)
        self.assertEqual(data["status"], "no_text_detected")

    def test_ocr_single_and_multi_line(self) -> None:
        single_bytes = _create_text_image(["Merhaba dünya"])
        resp = self.client.post(
            "/api/ocr",
            files={"file": ("single.png", single_bytes, "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "success")
        self.assertEqual(data["line_count"], 1)
        self.assertTrue(len(data["text"]) > 0)

        multi_bytes = _create_text_image(["Birinci satır", "İkinci satır"])
        resp2 = self.client.post(
            "/api/ocr",
            files={"file": ("multi.png", multi_bytes, "image/png")},
        )
        self.assertEqual(resp2.status_code, 200)
        data2 = resp2.json()
        self.assertEqual(data2["status"], "success")
        self.assertEqual(data2["line_count"], 2)

    def test_document_download_endpoints(self) -> None:
        payload = {
            "text": "Türkçe karakterler: çğıİöşü ÇĞÖŞÜ\nİkinci satır.",
            "filename": "Ders Notu",
        }

        word_resp = self.client.post("/api/documents/word", json=payload)
        self.assertEqual(word_resp.status_code, 200)
        self.assertIn("wordprocessingml", word_resp.headers["content-type"])
        self.assertIn("attachment;", word_resp.headers["content-disposition"])
        self.assertGreater(len(word_resp.content), 1000)

        pdf_resp = self.client.post("/api/documents/pdf", json=payload)
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertEqual(pdf_resp.headers["content-type"], "application/pdf")
        self.assertTrue(pdf_resp.content.startswith(b"%PDF-"))

        empty_resp = self.client.post("/api/documents/pdf", json={"text": "   ", "filename": "bos"})
        self.assertEqual(empty_resp.status_code, 422)

    def test_multipage_document_endpoints_and_validation(self) -> None:
        # Sırasız gelen pageNumber'ların doğru sıralandığını doğrula
        multipage_payload = {
            "filename": "ders-notlarim",
            "pages": [
                {"pageNumber": 2, "text": "İkinci sayfa düzenlenmiş metin: ğüşıöç"},
                {"pageNumber": 1, "text": "Birinci sayfa düzenlenmiş metin: ÇĞİÖŞÜ"},
                {"pageNumber": 3, "text": "Üçüncü sayfa son metin."},
            ],
        }

        word_resp = self.client.post("/api/documents/word", json=multipage_payload)
        self.assertEqual(word_resp.status_code, 200)
        doc = Document(io.BytesIO(word_resp.content))
        texts = [p.text for p in doc.paragraphs if p.text]
        self.assertEqual(
            texts,
            [
                "Birinci sayfa düzenlenmiş metin: ÇĞİÖŞÜ",
                "İkinci sayfa düzenlenmiş metin: ğüşıöç",
                "Üçüncü sayfa son metin.",
            ],
        )
        self.assertEqual(doc.element.body.xml.count('w:type="page"'), 2)

        pdf_resp = self.client.post("/api/documents/pdf", json=multipage_payload)
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertTrue(pdf_resp.content.startswith(b"%PDF-"))
        import re
        self.assertEqual(len(re.findall(rb"/Type\s*/Page\b", pdf_resp.content)), 3)

        # Geçersiz çok sayfalı istekler reddedilmeli
        self.assertEqual(
            self.client.post("/api/documents/word", json={"filename": "bos", "pages": []}).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                "/api/documents/pdf",
                json={"filename": "bos", "pages": [{"pageNumber": 1, "text": "   "}]},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                "/api/documents/word",
                json={"filename": "hatali", "pages": [{"pageNumber": 0, "text": "abc"}]},
            ).status_code,
            422,
        )


if __name__ == "__main__":
    unittest.main()
