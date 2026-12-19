"""Görsel doğrulama, EXIF düzeltme ve OpenCV tabanlı satır ayırma servisi."""

from __future__ import annotations

import io
from pathlib import Path
from typing import List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

# Güvenlik ve boyut sınırları
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_IMAGE_DIMENSION = 10_000  # Tek kenar için maksimum piksel
MAX_IMAGE_PIXELS = 40_000_000  # Toplam piksel sınırı (decompression bomb koruması)

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG"}


class ImageValidationError(ValueError):
    """Geçersiz, bozuk veya desteklenmeyen görsel yüklendiğinde fırlatılır."""


def validate_and_load_image(
    file_bytes: bytes,
    filename: str | None = None,
    content_type: str | None = None,
) -> Image.Image:
    """Yüklenen dosyanın geçerli bir görsel olduğunu doğrular ve EXIF yönünü düzeltir.

    Args:
        file_bytes: Yüklenen dosyanın ham baytları.
        filename: Dosya adı (uzantı doğrulaması için).
        content_type: HTTP MIME tipi.

    Returns:
        EXIF yönü düzeltilmiş RGB Pillow görseli.
    """
    if not file_bytes:
        raise ImageValidationError("Yüklenen dosya boş. Lütfen geçerli bir görsel seçin.")

    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise ImageValidationError("Dosya boyutu en fazla 10 MB olabilir.")

    if filename:
        ext = Path(filename).suffix.lower()
        if ext and ext not in ALLOWED_EXTENSIONS:
            raise ImageValidationError(
                "Desteklenmeyen dosya formatı. Yalnızca JPG, JPEG ve PNG dosyaları kabul edilir."
            )

    if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES:
        # Bazı istemciler application/octet-stream gönderebilir; gerçek format aşağıda doğrulanır
        if content_type.lower() != "application/octet-stream":
            raise ImageValidationError(
                "Desteklenmeyen dosya türü. Lütfen JPG, JPEG veya PNG formatında görsel yükleyin."
            )

    # Pillow decompression bomb koruması
    Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

    try:
        with Image.open(io.BytesIO(file_bytes)) as probe:
            img_format = (probe.format or "").upper()
            if img_format not in ALLOWED_PIL_FORMATS:
                raise ImageValidationError(
                    "Dosya içeriği geçerli bir JPG veya PNG görseli değil."
                )
            width, height = probe.size
            if width <= 0 or height <= 0:
                raise ImageValidationError("Görsel boyutları geçersiz.")
            if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
                raise ImageValidationError(
                    f"Görsel boyutları çok büyük ({width}x{height}). "
                    f"Kenar uzunluğu en fazla {MAX_IMAGE_DIMENSION} piksel olabilir."
                )
            if width * height > MAX_IMAGE_PIXELS:
                raise ImageValidationError("Görsel toplam piksel sayısı izin verilen sınırı aşıyor.")
            probe.verify()

        with Image.open(io.BytesIO(file_bytes)) as img:
            img.load()
            corrected = ImageOps.exif_transpose(img).convert("RGB")
            return corrected
    except ImageValidationError:
        raise
    except Image.DecompressionBombError as exc:
        raise ImageValidationError("Görsel çözünürlüğü güvenlik sınırını aşıyor.") from exc
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ImageValidationError(
            "Görsel dosyası bozuk veya okunamıyor. Lütfen başka bir görsel deneyin."
        ) from exc


def _gaussian_smooth_1d(signal: np.ndarray, sigma: float = 3.0) -> np.ndarray:
    """OpenCV kullanarak 1B projeksiyon profiline Gauss yumuşatma uygular."""
    if signal.size == 0:
        return signal
    col = signal.astype(np.float32).reshape(-1, 1)
    smoothed = cv2.GaussianBlur(col, (1, 0), sigmaX=0, sigmaY=sigma)
    return smoothed.ravel().astype(np.float64)


def mask_and_crop_paper(img_rgb: np.ndarray) -> np.ndarray:
    """Masa/arka plan içeren kâğıt fotoğraflarında kâğıt alanını ayırır.

    Colab notebook'taki LAB renk uzayı tabanlı kâğıt algılama yöntemini temel alır.
    Tam sayfa taramalar veya tek satırlık kırpılmış görselleri bozmamak için
    yalnızca kâğıt alanı görselin %15-%88'i arasındaysa kırpma uygular.
    """
    h, w = img_rgb.shape[:2]
    # Tek satır şerit görsellerinde kâğıt kırpması uygulanmaz
    if h < 250 or (w / max(h, 1)) >= 3.2:
        return img_rgb

    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB)
    # Kâğıt: parlak (L > 140) ve sarı/kahverengi değil (b <= 133)
    mask = ((lab[:, :, 0] > 140) & (lab[:, :, 2] <= 133)).astype(np.uint8) * 255
    k = max(15, int(min(h, w) * 0.03)) | 1
    kernel = np.ones((k, k), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)

    cnts, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return img_rgb

    largest = max(cnts, key=cv2.contourArea)
    ratio = cv2.contourArea(largest) / float(h * w)
    if ratio < 0.15 or ratio > 0.88:
        return img_rgb

    paper_mask = np.zeros((h, w), np.uint8)
    cv2.drawContours(paper_mask, [largest], -1, 255, -1)
    ek = max(11, int(min(h, w) * 0.02)) | 1
    paper_mask = cv2.erode(paper_mask, np.ones((ek, ek), np.uint8))

    x, y, bw, bh = cv2.boundingRect(paper_mask)
    if bw < 80 or bh < 40:
        return img_rgb

    clean = img_rgb.copy()
    clean[paper_mask == 0] = 255
    return clean[y : y + bh, x : x + bw]


def _extract_runs(mask_1d: np.ndarray, min_height: int = 12) -> List[Tuple[int, int]]:
    """Boolean 1B satır maskesinden (y1, y2) aralıklarını çıkarır."""
    runs: List[Tuple[int, int]] = []
    start: int | None = None
    for idx, active in enumerate(mask_1d):
        if active and start is None:
            start = idx
        elif not active and start is not None:
            if idx - start > min_height:
                runs.append((start, idx))
            start = None
    if start is not None and len(mask_1d) - start > min_height:
        runs.append((start, len(mask_1d)))
    return runs


def split_lines(pil_img: Image.Image, work_w: int = 1600) -> List[Image.Image]:
    """El yazısı görselini yukarıdan aşağıya sıralı satır görsellerine ayırır.

    Colab notebook'taki başarılı adaptif eşikleme + yatay projeksiyon yöntemini korur.
    Hem tek satırlı hem çok satırlı tam sayfa görselleri destekler.
    """
    img = np.array(ImageOps.exif_transpose(pil_img).convert("RGB"))
    img = mask_and_crop_paper(img)
    orig_h, orig_w = img.shape[:2]

    if orig_h < 8 or orig_w < 8:
        return []

    # Görselin tamamen boş (tek renk) olup olmadığını kontrol et
    gray_orig = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    if float(np.std(gray_orig)) < 3.0:
        return []

    # Dar ve yatay görsellerde üst/alt kenar maskelemesini gevşet (tek satır kesitlerini koru)
    is_tight_horizontal = (orig_w / float(orig_h)) >= 3.5 and orig_h <= 320

    scale = work_w / float(orig_w)
    work_h = max(1, int(orig_h * scale))
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    small = cv2.resize(img, (work_w, work_h), interpolation=interp)
    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)

    # Adaptif eşikleme ve küçük gürültü temizliği (notebook parametreleri)
    bw = cv2.adaptiveThreshold(
        gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        41,
        18,
    )
    bw = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))

    h, w = bw.shape
    if not is_tight_horizontal:
        # Tam sayfa çekimlerde sayfa kenarı gölgelerini temizle
        bw[:, : int(0.03 * w)] = 0
        bw[:, int(0.95 * w) :] = 0
        bw[: int(0.03 * h), :] = 0
        bw[int(0.97 * h) :, :] = 0

    ink_pixels = int(np.count_nonzero(bw))
    if ink_pixels < 20:
        if is_tight_horizontal:
            return [Image.fromarray(img)]
        return []

    # Yatay projeksiyon profili ve Gauss yumuşatma (tek veya çok satırlı tüm görsellerde çalışır)
    proj = _gaussian_smooth_1d(bw.sum(axis=1).astype(np.float64) / 255.0, sigma=3.0)
    max_proj = float(proj.max())
    if max_proj <= 0:
        return []

    on = proj > (0.12 * max_proj)
    runs = _extract_runs(on, min_height=12)

    crops: List[Image.Image] = []
    min_line_width = max(20, int(0.05 * w))

    for y1, y2 in runs:
        pad = int((y2 - y1) * 0.25)
        py1 = max(0, y1 - pad)
        py2 = min(h, y2 + pad)

        xs = np.where(bw[py1:py2].sum(axis=0) > 0)[0]
        if len(xs) == 0 or (xs.max() - xs.min()) < min_line_width:
            continue

        px1 = max(0, int(xs.min()) - 15)
        px2 = min(w, int(xs.max()) + 15)

        oy1 = max(0, int(py1 / scale))
        oy2 = min(orig_h, int(py2 / scale))
        ox1 = max(0, int(px1 / scale))
        ox2 = min(orig_w, int(px2 / scale))

        if oy2 - oy1 < 4 or ox2 - ox1 < 8:
            continue

        crops.append(Image.fromarray(img[oy1:oy2, ox1:ox2]))

    # Mürekkep bulunduğu halde satır bölünemediyse görseli tek satır olarak geri döndür
    if not crops:
        crops.append(Image.fromarray(img))

    return crops
