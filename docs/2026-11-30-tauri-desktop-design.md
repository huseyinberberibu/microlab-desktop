# MicroLab 3D — Tauri v2 Masaüstü Uygulaması Tasarımı

## Amaç ve Neden
MicroLab 3D web uygulamasını tarayıcıdan bağımsız, çift tıklanarak açılan kendi penceresine sahip bir Windows masaüstü uygulamasına (`.exe`) dönüştürmek. Mevcut web sürümü (`C:\Users\husey\Desktop\microlab`) yakın zamanda kullanılacağı için hiç değiştirilmeyecek; yeni masaüstü projesi `C:\Users\husey\Desktop\microlab-desktop` klasöründe tamamen bağımsız olarak yaşayacak ve sonraki geliştirmeler buradan devam edebilecek.

## Hedefler / Kapsam Dışı / Kaçınılacaklar
- **Hedefler:**
  - Mevcut MicroLab 3D arayüzünün (3D breadboard, Three.js WebGL sahnesi, simülasyon, demo devreler, fotoğraf yükleme, Vision API ayarları ve `localStorage` kalıcılığı) Tauri v2 masaüstü penceresinde eksiksiz çalışması.
  - Hem geliştirme modunda (`tauri dev`) hızlıca açılabilmesi hem de tek başına çalışabilen Windows `.exe` / kurulum dosyası (`tauri build`) üretebilmesi.
  - `C:\Users\husey\Desktop\microlab` klasörüne **sıfır** değişiklik yapılması.
- **Kapsam Dışı (Şimdilik):**
  - Özel Rust backend komutları (dosya sistemi kaydetme/açma, USB/PICkit 3 haberleşmesi, yerel derleyici).
  - Mevcut Vanilla JS kodunun Vite/ES modüllerine veya bir framework'e taşınması.
  - Otomatik güncelleme (auto-updater) veya kod imzalama (code signing).
- **Kaçınılacaklar:**
  - Web klasörüne bağımlı (senkronize/symlink) yapı kurmak.
  - Gereksiz bundler/npm karmaşası ekleyerek mevcut çalışan `window.MicroLab` yapısını bozmak.

## Değerlendirilen Yaklaşımlar
1. **Saf Tauri v2 Kabuğu + Bağımsız Kopya *(Seçilen)*:** `microlab-desktop` içinde Tauri v2 (Rust) projesi açılır; `index.html`, `css/`, `js/`, `data/` dosyaları `src/` klasörüne bağımsız kopyalanır, bundler eklenmez. En sade, güvenli ve bağımsız yol.
2. **Tauri v2 + Web Klasörüne Bağlı Kurulum:** Tauri doğrudan `../microlab` klasörünü okur. Çift kopya olmaz ama iki proje birbirine bağlanır ve web sürümü risk altına girer — elendi.
3. **Tauri v2 + Vite Dönüşümü:** Mevcut saf JS yapısı Vite'a taşınır. Gereksiz refactor maliyeti — elendi.

## Teknik Kararlar ve Klasör Yapısı
- **Çatı:** Tauri v2 (Rust backend + Windows WebView2) + `@tauri-apps/cli` (Node.js/npm ile çalıştırılır; PowerShell execution policy engeline karşı `npm.cmd` kullanılır).
- **Ön Koşul Kurulumu:** MSVC Build Tools ve WebView2 sistemde zaten kurulu. Sadece **Rust (`rustup`)** kurulacak.
- **Klasör Düzeni (`C:\Users\husey\Desktop\microlab-desktop`):**
  - `src/` → Kopyalanan arayüz dosyaları (`index.html`, `css/`, `js/`, `data/`) — doğrudan `frontendDist: "../src"` olarak Tauri'ye bağlanır.
  - `src-tauri/` → Minimal Rust + Tauri v2 yapılandırması (`Cargo.toml`, `tauri.conf.json`, `src/main.rs`, `src/lib.rs`, `icons/`).
  - `package.json` → Yalnızca `@tauri-apps/cli` ve `dev` / `build` scriptleri.
- **Pencere ve Güvenlik Ayarları (Benim Önerim):**
  - Başlık: `MicroLab 3D`
  - Başlangıç boyutu: `1280x800` (minimum `960x640`, yeniden boyutlandırılabilir, ortalanmış).
  - `security.csp: null` — OpenRouter, Ollama (`localhost`), OpenCode Zen, özel Vision API uç noktaları ve `data:`/`blob:` görsel yüklemelerinin WebView2 içinde sorunsuz çalışması için.
  - Uygulama ikonu: Mevcut `index.html` içindeki MicroLab SVG logosundan üretilecek (veya ilk aşamada Tauri varsayılan ikonu ile başlayıp hemen ardından MicroLab ikonuna geçirilecek).

## Uygulamacıya Kalanlar
- Rust (`rustup`) kurulumunu doğrulamak (`rustc --version`, `cargo --version`).
- Tauri v2 iskeletini oluşturmak, `src/` kopyasını almak ve `tauri.conf.json` ayarlarını yapmak.
- `tauri dev` ile 3D WebGL sahnesi, demo devre yükleme, simülasyon, ayarlar modalı ve dosya seçicinin çalıştığını doğrulamak.
- `tauri build` ile Windows `.exe` / kurulum çıktısını üretip çalıştırmak.
