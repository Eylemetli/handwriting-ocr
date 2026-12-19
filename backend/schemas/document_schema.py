"""OCR, sağlık kontrolü ve doküman oluşturma şemaları."""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class HealthResponse(BaseModel):
    """Backend ve TrOCR modelinin çalışma durumu."""

    status: str = Field(..., description="Servis durumu (ok / degraded)")
    model_loaded: bool = Field(..., description="TrOCR modelinin belleğe yüklenip yüklenmediği")
    device: str = Field(..., description="Modelin çalıştığı cihaz (cpu / cuda)")
    model_path: str = Field(..., description="Yüklenen yerel model dizini")
    error: Optional[str] = Field(None, description="Varsa model yükleme hatası")


class OCRResponse(BaseModel):
    """OCR işlemi sonucunda döndürülen yanıt şeması."""

    text: str = Field(..., description="Model tarafından tanınan dijital metin")
    line_count: int = Field(..., ge=0, description="Tanınan satır sayısı")
    processing_time: float = Field(..., ge=0, description="İşlem süresi (saniye)")
    status: str = Field(..., description="İşlem durumu (success / no_text_detected)")


class DocumentPageInput(BaseModel):
    """Çok sayfalı doküman üretiminde tek bir sayfanın verisi."""

    model_config = ConfigDict(populate_by_name=True)

    pageNumber: int = Field(..., ge=1, le=500, description="Sayfa sırası (1'den başlar)")
    text: str = Field(..., max_length=500_000, description="Sayfanın düzenlenmiş metni")

    @field_validator("text")
    @classmethod
    def validate_page_text(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Sayfa metni boş bırakılamaz.")
        return value


class DocumentRequest(BaseModel):
    """Tek veya çok sayfalı Word/PDF dokümanı oluşturma isteği.

    Çok sayfalı yeni API (`pages`) ile geriye dönük uyumlu tek metinli API (`text`) desteklenir.
    """

    filename: Optional[str] = Field(
        default="el-yazisi-dokuman",
        max_length=120,
        description="İndirilecek dosya adı (uzantısız)",
    )
    pages: Optional[List[DocumentPageInput]] = Field(
        default=None,
        max_length=200,
        description="Sıralı doküman sayfaları listesi",
    )
    text: Optional[str] = Field(
        default=None,
        max_length=500_000,
        description="Geriye dönük uyumluluk için tek sayfalık metin alanı",
    )

    @model_validator(mode="after")
    def validate_content_presence(self) -> "DocumentRequest":
        if self.pages is not None:
            if len(self.pages) == 0:
                raise ValueError("Doküman oluşturmak için en az bir dolu sayfa gereklidir.")
            total_chars = sum(len(page.text) for page in self.pages)
            if total_chars > 2_000_000:
                raise ValueError("Toplam doküman metni izin verilen karakter sınırını aşıyor.")
            return self

        if self.text is None or not self.text.strip():
            raise ValueError("Doküman oluşturmak için metin veya sayfa listesi boş bırakılamaz.")
        return self

    def get_ordered_page_texts(self) -> List[str]:
        """Sayfaları kullanıcı sırasına göre metin listesi olarak döndürür."""
        if self.pages is not None:
            ordered = sorted(self.pages, key=lambda item: item.pageNumber)
            return [page.text for page in ordered]
        assert self.text is not None
        return [self.text]
