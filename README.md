# ScriptOCR — El Yazısını Dijital Dokümana Dönüştüren Web Uygulaması

**ScriptOCR**, kullanıcıların bilgisayarlarından yükledikleri el yazısı görsellerini önceden eğitilmiş yerel **TrOCR** modeli ile dijital metne dönüştüren, metni tarayıcı üzerinden düzenlemeye imkân tanıyan ve **Word (`.docx`)** veya **PDF (`.pdf`)** formatında dışa aktaran tam yığın (Full Stack) yerel bir web uygulamasıdır.

---

## 1. Projenin Amacı

Kağıt üzerindeki Türkçe ve İngilizce el yazısı notlarını harici yapay zekâ API'lerine veya bulut servislerine ihtiyaç duymadan, tamamen yerel bilgisayar ortamında:

- Görsel olarak yükleyip önizlemek,
- Satır bazlı görüntü işleme ile parçalayıp TrOCR modeliyle dijital metne dönüştürmek,
- Hatalı tanınan harf, kelime veya cümleleri manuel olarak düzeltmek,
- Düzenlenen son metni Word veya PDF dokümanı olarak indirmek.

---

## 2. Uygulama Özellikleri

- **Çok Sayfalı Doküman Yönetimi:** İstediğiniz kadar el yazısı sayfasını sırayla ekleyip her sayfayı ayrı ayrı metne dönüştürebilir, sayfalar arasında geçiş yapabilir, küçük önizlemelerle takip edebilir, sıralamayı değiştirebilir, onaylı sayfa silme ve yeniden OCR işlemleri yapabilirsiniz.
- **Görsel Yükleme & Önizleme:** Sürükle-bırak ve dosya seçme desteği (`JPG`, `JPEG`, `PNG`, maks. `10 MB`), tam ekran görsel inceleme modalı, dosya adı/boyutu gösterimi, değiştirme ve kaldırma.
- **Satır Bazlı OCR Motoru:** EXIF yön düzeltme, masa/arka plan kırpma (LAB kâğıt algılama), OpenCV adaptif eşikleme ve yatay projeksiyon tabanlı satır ayırma, tekil yüklenen TrOCR modeli (`local_files_only=True`, `torch.inference_mode()`). Her seferinde tek görsel işlenir; bir sayfada hata oluşursa diğer sayfalar etkilenmez.
- **Türkçe Karakter Desteği:** `ç, ğ, ı, İ, ö, ş, ü, Ç, Ğ, Ö, Ş, Ü` karakterleri hem OCR tokenizer'ında hem de Word/PDF üretiminde eksiksiz korunur.
- **Bağımsız Sayfa Metin Düzenleyici:** Her sayfa için bağımsız geri al (`Ctrl+Z`), yinele (`Ctrl+Y`), orijinal OCR çıktısına geri dönme, tek tıkla kopyalama ve temizleme; ayrıca tüm doküman için toplam sayfa, tamamlanan sayfa, kelime ve karakter sayacı ile **Tüm Metni Kopyala** desteği.
- **Çok Sayfalı Word & PDF Dışa Aktarma:** Kullanıcının son düzenlediği metinler belirlenen sayfa sırasıyla bellekte (`BytesIO`) tek bir A4 `.docx` veya `.pdf` dosyasına aktarılır. Her el yazısı sayfası dokümanda yeni bir sayfadan (`page break` / `PageBreak`) başlar ve sonda gereksiz boş sayfa üretilmez.
- **Veri Kaybı Koruması:** Sayfa silme, mevcut metni değiştirecek yeniden OCR, tamamlanmamış sayfalarla indirme ve yeni doküman başlatma işlemlerinde onay penceresi; kaydedilmemiş doküman varken tarayıcı kapatma/yenileme uyarısı.
- **Modern Arayüz:** Açık/koyu tema geçişi, canlı backend ve model bağlantı durumu göstergesi, masaüstünde yan yana karşılaştırmalı düzen, mobil ve tabletlerde uyumlu yerleşim.

---

## 3. Kullanılan Teknolojiler

### Backend
- **Python 3.13**
- **FastAPI** & **Uvicorn** (Swagger/OpenAPI dokümantasyonu dahil)
- **PyTorch**, **Hugging Face Transformers**, **Safetensors**
- **OpenCV**, **Pillow**, **NumPy**
- **python-docx** (Word `.docx` üretimi)
- **ReportLab** (Unicode Türkçe destekli PDF `.pdf` üretimi)

### Frontend
- **React 19**, **Vite 6**, **TypeScript 5**
- **Tailwind CSS v4**
- **Lucide React**
- **Axios**

---

## 4. Sistem Mimarisi

```text
[React + TypeScript Frontend (localhost:5173)]
        │
        │  HTTP / JSON & Multipart Form-Data (Axios)
        ▼
[FastAPI Backend (localhost:8000)]
   ├── GET  /api/health          ──► TrOCRModelManager durumu
   ├── POST /api/ocr             ──► image_service (EXIF + OpenCV satır ayırma)
   │                                    └──► TrOCRModelManager (CPU / CUDA)
   ├── POST /api/documents/word  ──► document_service (python-docx / BytesIO)
   └── POST /api/documents/pdf   ──► document_service (ReportLab + TrueType Font / BytesIO)
```

- Model uygulama açılışında FastAPI `lifespan` ile yalnızca **bir kez** belleğe yüklenir.
- OCR çıkarımı `asyncio.to_thread` ve `asyncio.Semaphore(1)` ile yürütülür; bu sayede `/api/health` ve doküman indirme endpoint'leri bloke edilmez ve eşzamanlı isteklerde bellek taşması engellenir.

---

## 5. Proje Dizin Yapısı

```text
handwriting-ocr/
├── backend/
│   ├── models/
│   │   └── HTR_v2/
│   │       └── trocr_final/         # Eğitilmiş yerel TrOCR model dosyaları (Git dışı)
│   ├── routers/
│   │   ├── __init__.py
│   │   ├── ocr.py                   # POST /api/ocr
│   │   └── documents.py             # POST /api/documents/word, /api/documents/pdf
│   ├── schemas/
│   │   ├── __init__.py
│   │   └── document_schema.py       # Pydantic istek/yanıt şemaları
│   ├── services/
│   │   ├── __init__.py
│   │   ├── image_service.py         # Görsel doğrulama, EXIF ve OpenCV satır ayırma
│   │   ├── ocr_service.py           # OCR iş akışı koordinasyonu
│   │   └── document_service.py      # Bellek içi Word (.docx) ve PDF (.pdf) üretimi
│   ├── tests/
│   │   └── test_api.py              # Birim ve endpoint testleri
│   ├── main.py                      # FastAPI uygulama giriş noktası
│   ├── ocr_model.py                 # Tekil TrOCR model yöneticisi
│   ├── requirements.txt
│   └── venv/                        # Python sanal ortamı (Git dışı)
├── frontend/
│   ├── src/
│   │   ├── components/              # Navbar, ImageUploadPanel, TextEditorPanel, ToastContainer
│   │   ├── hooks/                   # useTextHistory (undo/redo/orijinale dön)
│   │   ├── services/                # Axios API istemcisi
│   │   ├── types/                   # TypeScript arayüzleri
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

---

## 6. Yapay Zekâ Modeli ve Veri Setleri

### 6.1. Kullanılan Yapay Zekâ Modeli

Projede Microsoft tarafından geliştirilen, Transformer tabanlı
[microsoft/trocr-base-handwritten](https://huggingface.co/microsoft/trocr-base-handwritten)
modeli kullanılmıştır.

Önceden eğitilmiş model, Türkçe ve İngilizce el yazısı tanıma
performansını geliştirmek amacıyla Google Colab ortamında PyTorch
ve Hugging Face Transformers kullanılarak ince ayar (fine-tuning)
yöntemiyle yeniden eğitilmiştir.

### 6.2. Kullanılan Veri Setleri

Modelin eğitiminde Hugging Face platformundan elde edilen gerçek
ve sentetik el yazısı veri setleri kullanılmıştır.

| Veri Seti | Dil | Veri Türü | Örnek Sayısı |
| --- | --- | --- | ---: |
| [IAM-line](https://huggingface.co/datasets/Teklia/IAM-line) | İngilizce | Gerçek el yazısı | 10.373 |
| [Turkic OCR Generated Data](https://huggingface.co/datasets/treoa/turkic-ocr-generated-data) | Türkçe | Sentetik el yazısı | 13.617 |
| **Toplam** | | | **23.990** |

İlk eğitimde kullanılan veri setinin dağılımı:

- Eğitim (Training): 18.099 örnek
- Doğrulama (Validation): 1.976 örnek
- Test: 3.915 örnek

Ayrıca modelin gerçek el yazılarına uyumunu geliştirmek amacıyla
6 el yazısı sayfasından elde edilen 111 etiketli satır görüntüsü
ek ince ayar çalışmalarında kullanılmıştır.

Modelin eğitim kodları proje deposunda bulunan
[Handwritten_Text_Recognition_TrOCR.ipynb](./Handwritten_Text_Recognition_TrOCR.ipynb)
dosyasında yer almaktadır.

### 6.3. Model Dosyalarının Yerleştirilmesi

Eğitilmiş TrOCR model ağırlıkları boyut nedeniyle Git deposuna dahil edilmemiştir. Model dosyalarının aşağıdaki dizinde bulunması gerekir:

```text
backend/models/HTR_v2/trocr_final/
├── config.json
├── generation_config.json
├── model.safetensors
├── processor_config.json
├── tokenizer_config.json
└── tokenizer.json
```

Uygulama modeli yalnızca bu yerel dizinden (`local_files_only=True`) yükler; internetten yeni model indirmez ve ağırlıkları değiştirmez.

---

## 7. Kurulum ve Çalıştırma Komutları (Windows PowerShell)

### Backend Kurulum ve Çalıştırma

Sanal ortam hazır değilse oluşturup bağımlılıkları kurun:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Backend sunucusunu başlatın (`http://localhost:8000`):

```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Swagger API dokümantasyonu: `http://localhost:8000/docs`

### Frontend Kurulum ve Çalıştırma

Yeni bir PowerShell penceresinde:

```powershell
cd frontend
npm install
npm run dev
```

Uygulama varsayılan olarak `http://localhost:5173` adresinde açılır.

Üretim derlemesi almak için:

```powershell
cd frontend
npm run build
```

---

## 8. API Endpoint'leri

| Yöntem | Yol | Açıklama |
| --- | --- | --- |
| `GET` | `/api/health` | Backend ve TrOCR modelinin yüklenme durumunu ve aktif cihazı (`cpu`/`cuda`) döndürür. |
| `POST` | `/api/ocr` | `multipart/form-data` (`file`) ile görsel alır; tanınan metni, satır sayısını, işlem süresini ve durumu JSON olarak döndürür. |
| `POST` | `/api/documents/word` | Sıralı sayfa listesi (`filename`, `pages: [{ pageNumber, text }]`) veya geriye dönük uyumlu tek metin (`text`, `filename`) alarak her sayfa arasına sayfa sonu eklenmiş A4 `.docx` dosyası döndürür. |
| `POST` | `/api/documents/pdf` | Sıralı sayfa listesi (`filename`, `pages: [{ pageNumber, text }]`) veya tek metin (`text`, `filename`) alarak Türkçe karakter destekli, `PageBreak` ile ayrılmış A4 `.pdf` dosyası döndürür. |

---

## 9. Uygulamanın Kullanım Adımları

1. Backend ve frontend sunucularını başlatın; üst menüde **Model Hazır** bilgisini doğrulayın.
2. **Sayfa 1** için el yazısı görselini sürükleyip bırakın veya **Dosya Seç** butonuyla yükleyin ve **Metne Dönüştür** butonuna tıklayın.
3. Sağ panelde oluşan dijital metni görselle karşılaştırarak düzenleyin.
4. Birden fazla sayfa eklemek için **Doküman Sayfaları** alanındaki **Yeni Sayfa Ekle** butonuna tıklayın; önceki sayfanın görseli ve düzenlenmiş metni korunarak yeni boş sayfa açılır.
5. Yeni sayfanın görselini yükleyip dönüştürün; dilediğiniz zaman sayfa kartlarından veya **Önceki / Sonraki** butonlarından eski sayfalara dönüp düzenleme yapın, ok butonlarıyla sayfa sırasını değiştirin.
6. Alt bölümdeki **Doküman Oluşturma ve Dışa Aktarma** panelinden **Doküman Adı** belirleyin ve tüm sayfaları tek bir dosya olarak **Word Olarak İndir** veya **PDF Olarak İndir** butonlarıyla indirin.
7. Tüm sayfaları temizleyip yeni bir dokümana başlamak için **Yeni Doküman Oluştur** butonunu kullanın.

---

## 10. Test Komutları

Backend birim ve entegrasyon testlerini çalıştırmak için (proje kök dizininde):

```powershell
.\backend\venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

Frontend tip denetimi ve üretim derlemesi için:

```powershell
cd frontend
npm run build
```

---

## 11. Bilinen Sınırlamalar

- **CPU Performansı:** CUDA destekli GPU bulunmayan sistemlerde TrOCR çıkarımı CPU üzerinde çalışır; çok satırlı tam sayfa görsellerde işlem süresi satır sayısına bağlı olarak birkaç saniye ile onlarca saniye arasında değişebilir.
- **Satır Ayrımı:** Çok eğik çekilmiş, yoğun gölgeli veya satırları birbirine temas eden el yazılarında OpenCV yatay projeksiyon tabanlı satır ayırma doğruluğu düşebilir.
- **Gerçek El Yazısı Doğruluk Testi:** Otomatik test paketi görüntü işleme, satır ayırma, API uçları ve Word/PDF çıktısını sentetik görsellerle doğrular; gerçek el yazısı tanıma doğruluğu kullanıcının kendi el yazısı örnekleriyle değerlendirilmelidir.
- **Çoklu İstek Sıralaması:** CPU/RAM koruması için eşzamanlı OCR istekleri sırayla işlenir.