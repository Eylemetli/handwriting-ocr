"""Yerel olarak eğitilmiş TrOCR modelini yükleyen ve inference yöneten modül."""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import List, Optional

import torch
from PIL import Image
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

logger = logging.getLogger(__name__)

# Varsayılan eğitilmiş model dizini (mevcut model ağırlıkları değiştirilmez)
DEFAULT_MODEL_DIR = Path(__file__).resolve().parent / "models" / "HTR_v2" / "trocr_final"


class TrOCRModelManager:
    """TrOCR modelini uygulama ömrü boyunca yalnızca bir kez yükleyen yönetici sınıf."""

    def __init__(self, model_dir: Optional[Path] = None) -> None:
        self.model_dir: Path = Path(model_dir) if model_dir else DEFAULT_MODEL_DIR
        self.device: str = "cuda" if torch.cuda.is_available() else "cpu"
        self.processor: Optional[TrOCRProcessor] = None
        self.model: Optional[VisionEncoderDecoderModel] = None
        self.load_error: Optional[str] = None
        self._load_lock = threading.Lock()
        self._inference_lock = threading.Lock()

    @property
    def is_loaded(self) -> bool:
        """Model ve processor'ın belleğe başarıyla yüklenip yüklenmediğini döndürür."""
        return self.model is not None and self.processor is not None

    def load(self) -> None:
        """Eğitilmiş TrOCR modelini yalnızca yerel dosyalardan bir kez yükler."""
        if self.is_loaded:
            return

        with self._load_lock:
            if self.is_loaded:
                return

            if not self.model_dir.is_dir():
                self.load_error = f"Model klasörü bulunamadı: {self.model_dir}"
                logger.error(self.load_error)
                raise FileNotFoundError(self.load_error)

            try:
                logger.info("TrOCR modeli yükleniyor: %s (cihaz: %s)", self.model_dir, self.device)
                processor = TrOCRProcessor.from_pretrained(
                    str(self.model_dir),
                    local_files_only=True,
                )
                model = VisionEncoderDecoderModel.from_pretrained(
                    str(self.model_dir),
                    local_files_only=True,
                )
                model.to(self.device)
                model.eval()

                self.processor = processor
                self.model = model
                self.load_error = None
                logger.info("TrOCR modeli başarıyla yüklendi (cihaz: %s).", self.device)
            except Exception as exc:
                self.load_error = f"Model yüklenirken hata oluştu: {exc}"
                logger.exception("TrOCR modeli yüklenemedi.")
                raise RuntimeError(self.load_error) from exc

    def predict_lines(self, line_images: List[Image.Image], batch_size: Optional[int] = None) -> List[str]:
        """Satır görsellerini mevcut generation_config ayarlarıyla metne dönüştürür.

        Args:
            line_images: Yukarıdan aşağıya sıralanmış RGB satır görselleri.
            batch_size: Tek seferde işlenecek satır sayısı (CPU için 4, GPU için 8).

        Returns:
            Her satır için modelin ürettiği ham metinlerin listesi.
        """
        if not line_images:
            return []

        if not self.is_loaded:
            self.load()

        assert self.processor is not None and self.model is not None

        effective_batch = batch_size or (8 if self.device == "cuda" else 4)
        predictions: List[str] = []

        # Eşzamanlı OCR isteklerinde CPU/GPU bellek taşmasını önlemek için kilitleme
        with self._inference_lock:
            with torch.inference_mode():
                for start in range(0, len(line_images), effective_batch):
                    batch = [img.convert("RGB") for img in line_images[start : start + effective_batch]]
                    pixel_values = self.processor(
                        images=batch,
                        return_tensors="pt",
                    ).pixel_values.to(self.device)

                    # Mevcut generation_config.json ayarları korunarak tahmin üretilir
                    generated_ids = self.model.generate(pixel_values)
                    decoded = self.processor.batch_decode(
                        generated_ids,
                        skip_special_tokens=True,
                    )
                    predictions.extend(text.strip() for text in decoded)

        return predictions


# Uygulama genelinde paylaşılan tekil model yöneticisi
ocr_model_manager = TrOCRModelManager()
