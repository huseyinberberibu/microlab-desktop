# MicroLab 3D Tauri v2 Desktop App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Package the existing zero-build MicroLab 3D Vanilla JS web app into an independent Windows desktop application (`.exe` + installer) using Tauri v2 inside `C:\Users\husey\Desktop\microlab-desktop`.

**Architecture:** A minimal Tauri v2 (Rust + Windows WebView2) wrapper serving an independent copy of `index.html`, `css/`, `js/`, and `data/` directly from `src/` (`frontendDist: "../src"`) with zero bundler overhead and `security.csp: null` so Gemini API / OpenRouter / Ollama / custom Vision API endpoints continue working out of the box.

**Tech Stack:** Tauri v2 (`@tauri-apps/cli`, `tauri` crate v2), Rust (`rustup`, `cargo`), Node.js v26 (`npm.cmd`), Windows WebView2 + MSVC Build Tools (already installed).

**Spec:** `C:\Users\husey\Desktop\microlab-desktop\docs\2026-11-30-tauri-desktop-design.md`

## Global Constraints
- **Zero edits to web project:** `C:\Users\husey\Desktop\microlab` must remain 100% untouched (read-only source for copying).
- **Zero-build Vanilla JS preserved:** No Vite/Webpack/ES module rewrite; `src/` keeps the exact classic `<script>` order and `window.MicroLab` global.
- **Windows PowerShell safe commands:** Always invoke `npm.cmd` / `npx.cmd` instead of `npm` / `npx` because PowerShell script execution policy blocks `npm.ps1`.
- **Window spec:** Title `MicroLab 3D`, initial size `1280x800`, min size `960x640`, centered, resizable.
- **API compatibility:** `app.security.csp` set to `null` so external HTTPS APIs (Gemini API, OpenRouter, custom endpoints), `localhost` (Ollama), and `data:`/`blob:` image uploads work without CSP blocks.

## Review Focus
- **Gemini / Vision API `fetch()` calls:** Must not be blocked by Tauri CSP or WebView2 origin rules; verified by keeping `security.csp: null` and testing API settings persistence.
- **WebGL / Three.js r128 rendering in WebView2:** `js/lib/three.min.js` and `OrbitControls.js` must load cleanly from `src/js/lib/` under Tauri's `tauri://localhost` (or `http://tauri.localhost`) origin.
- **`localStorage` persistence for API keys:** Settings saved in `apiSettings.js` must persist across app restarts (WebView2 preserves `localStorage` per app data directory).
- **Missing asset paths on copy:** Every relative path in `index.html` (`css/style.css`, `css/settings.css`, `js/lib/*`, `data/demo-circuits.js`, `js/*.js`) must exist in `src/` after copy.
- **Icon generation validity:** `src-tauri/icons/icon.ico` and PNG sizes must be valid RGBA images so `tauri build` does not fail during Windows resource compilation.

---

### Task 1: Rust Toolchain Kurulumu (`rustup`, `rustc`, `cargo`)

**Files:**
- Modify: Sistem kullanıcı ortamı (`%USERPROFILE%\.cargo\bin`)

**Interfaces:**
- Produces: Çalışır durumda `rustc` ve `cargo` CLI araçları (stable MSVC toolchain).

- [ ] **Step 1: Rustup kurulumunu başlat**

Run: `winget install -e --id Rustlang.Rustup --accept-package-agreements --accept-source-agreements`
Expected: Rustup başarıyla kurulur ve `%USERPROFILE%\.cargo\bin` dizini oluşur.

- [ ] **Step 2: Varsayılan stable MSVC toolchain'i doğrula**

Run: `$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"; rustc --version; cargo --version`
Expected: `rustc 1.xx.x ...` ve `cargo 1.xx.x ...` çıktısı (exit code 0). Eğer default toolchain seçili değilse `rustup default stable-x86_64-pc-windows-msvc` çalıştırıp tekrar doğrula.

---

### Task 2: Bağımsız Arayüz Kopyası (`src/`) ve `package.json` Kurulumu

**Files:**
- Create: `C:\Users\husey\Desktop\microlab-desktop\src\index.html`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src\css\*`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src\js\*`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src\data\*`
- Create: `C:\Users\husey\Desktop\microlab-desktop\package.json`

**Interfaces:**
- Consumes: `C:\Users\husey\Desktop\microlab` (yalnızca okuma amaçlı kopyalama)
- Produces: Bağımsız `src/` frontend klasörü ve `@tauri-apps/cli` yüklü `package.json`

- [ ] **Step 1: Web dosyalarını `src/` altına kopyala**

`C:\Users\husey\Desktop\microlab` içinden yalnızca `index.html`, `css/`, `js/` ve `data/` klasörlerini `C:\Users\husey\Desktop\microlab-desktop\src\` içine kopyala.

- [ ] **Step 2: Eksik dosya olmadığını doğrula**

Run: `Test-Path "C:\Users\husey\Desktop\microlab-desktop\src\index.html","C:\Users\husey\Desktop\microlab-desktop\src\css\style.css","C:\Users\husey\Desktop\microlab-desktop\src\css\settings.css","C:\Users\husey\Desktop\microlab-desktop\src\js\lib\three.min.js","C:\Users\husey\Desktop\microlab-desktop\src\js\app.js","C:\Users\husey\Desktop\microlab-desktop\src\data\demo-circuits.js"`
Expected: Tümü `True` döner.

- [ ] **Step 3: `package.json` oluştur ve `@tauri-apps/cli` v2 kur**

`C:\Users\husey\Desktop\microlab-desktop\package.json` dosyasına `name: "microlab-desktop"`, `version: "1.0.0"`, `private: true`, `scripts: { "tauri": "tauri", "dev": "tauri dev", "build": "tauri build" }` ve `devDependencies: { "@tauri-apps/cli": "^2" }` yaz.
Run: `Set-Location "C:\Users\husey\Desktop\microlab-desktop"; npm.cmd install`
Expected: `node_modules` oluşur, exit code 0.

- [ ] **Step 4: Tauri CLI sürümünü doğrula**

Run: `Set-Location "C:\Users\husey\Desktop\microlab-desktop"; npx.cmd tauri --version`
Expected: `tauri-cli 2.x.x` çıktısı.

---

### Task 3: Tauri v2 Rust Kabuğu (`src-tauri/`) ve İkon Yapılandırması

**Files:**
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\Cargo.toml`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\build.rs`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\src\main.rs`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\src\lib.rs`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\capabilities\default.json`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\tauri.conf.json`
- Create: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\icons\*`

**Interfaces:**
- Consumes: Task 1 (`cargo`/`rustc`), Task 2 (`src/` ve `@tauri-apps/cli`)
- Produces: Derlenebilir Tauri v2 Rust projesi ve `tauri.conf.json`

- [ ] **Step 1: `src-tauri/` temel Rust dosyalarını oluştur**

- `Cargo.toml`: `name = "microlab-desktop"`, `version = "1.0.0"`, `edition = "2021"`, `tauri = { version = "2", features = [] }`, `[build-dependencies] tauri-build = { version = "2", features = [] }`.
- `build.rs`: `fn main() { tauri_build::build() }`
- `src/lib.rs`: `pub fn run()` içinde `tauri::Builder::default().run(tauri::generate_context!()).expect("error while running tauri application");`
- `src/main.rs`: `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]` + `fn main() { microlab_desktop_lib::run() }`
- `capabilities/default.json`: `"identifier": "default"`, `"windows": ["main"]`, `"permissions": ["core:default"]`.

- [ ] **Step 2: `tauri.conf.json` yapılandırmasını yaz**

- `productName`: `"MicroLab 3D"`
- `version`: `"1.0.0"`
- `identifier`: `"com.microlab.desktop"`
- `build.frontendDist`: `"../src"`
- `app.windows`: tek pencere `label: "main"`, `title: "MicroLab 3D"`, `width: 1280`, `height: 800`, `minWidth: 960`, `minHeight: 640`, `center: true`, `resizable: true`
- `app.security.csp`: `null`
- `bundle.active`: `true`, `bundle.targets`: `"all"`, `bundle.icon`: `["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"]`

- [ ] **Step 3: MicroLab logosundan uygulama ikonlarını üret**

`index.html` içindeki MicroLab SVG logosunu koyu arka planlı 1024×1024 PNG'ye dönüştür (Node/SVG veya geçici araçla) ve `npx.cmd tauri icon <png-yolu>` komutuyla `src-tauri/icons/` dosyalarını üret.
Run: `Test-Path "C:\Users\husey\Desktop\microlab-desktop\src-tauri\icons\icon.ico","C:\Users\husey\Desktop\microlab-desktop\src-tauri\icons\128x128.png"`
Expected: İkisi de `True` döner.

- [ ] **Step 4: Rust derleme kontrolü (`cargo check`) çalıştır**

Run: `$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"; Set-Location "C:\Users\husey\Desktop\microlab-desktop\src-tauri"; cargo check`
Expected: `Finished dev profile` (exit code 0, hata yok).

---

### Task 4: Windows `.exe` / Kurulum Derlemesi (`tauri build`) ve Doğrulama

**Files:**
- Output: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\target\release\microlab-desktop.exe`
- Output: `C:\Users\husey\Desktop\microlab-desktop\src-tauri\target\release\bundle\nsis\*.exe` ve/veya `bundle\msi\*.msi`

**Interfaces:**
- Consumes: Task 3 (`src-tauri/` derlenebilir proje)
- Produces: Çift tıklanarak çalışan bağımsız Windows uygulaması ve kurulum paketi

- [ ] **Step 1: Release build al**

Run: `$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"; Set-Location "C:\Users\husey\Desktop\microlab-desktop"; npm.cmd run build`
Expected: Release `.exe` ve kurulum paketi hatasız üretilir (`Finished ... bundle`).

- [ ] **Step 2: Çıktı dosyalarını ve web klasörünün dokunulmadığını doğrula**

Run: `Get-ChildItem "C:\Users\husey\Desktop\microlab-desktop\src-tauri\target\release\microlab-desktop.exe","C:\Users\husey\Desktop\microlab-desktop\src-tauri\target\release\bundle\*\*" | Select-Object FullName, Length`
Expected: `.exe` ve kurulum dosyası (~5–15 MB) listelenir.

- [ ] **Step 3: Uygulamayı başlatıp canlı doğrulama yap**

Üretilen `microlab-desktop.exe` dosyasını başlat; 3D breadboard sahnesinin açıldığını, demo devrelerin yüklendiğini ve API Ayarları penceresinin (Gemini API) sorunsuz erişilebilir olduğunu kullanıcıyla birlikte doğrula.
