
(function (window, document) {
  'use strict';

  var MicroLab = window.MicroLab = window.MicroLab || {};

  var MAX_FILE_BYTES = 15 * 1024 * 1024;
  var TOAST_LIMIT = 4;
  var TOAST_DEFAULT_MS = 3800;
  var TOAST_ERROR_MS = 6800;
  var HISTORY_KEY = 'microlab.history.v1';
  var MAX_HISTORY = 20;

  var reducedMotion = false;
  try {
    reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { reducedMotion = false; }



  var TYPE_META = {
    pic16f887: { label: 'PIC16F887', color: '#a78bfa', icon: 'chip' },
    lcd16x2: { label: 'LCD 16×2', color: '#4ade80', icon: 'lcd' },
    resistor: { label: 'Direnç', color: '#fbbf24', icon: 'resistor' },
    led: { label: 'LED', color: '#f87171', icon: 'led' },
    button: { label: 'Buton', color: '#fb7185', icon: 'button' },
    potentiometer: { label: 'Potansiyometre', color: '#38bdf8', icon: 'potentiometer' },
    capacitor: { label: 'Kondansatör', color: '#22d3ee', icon: 'capacitor' },
    crystal: { label: 'Kristal', color: '#cbd5e1', icon: 'crystal' },
    buzzer: { label: 'Buzzer', color: '#94a3b8', icon: 'buzzer' },
    sevenseg: { label: '7 Segment', color: '#fb923c', icon: 'sevenseg' },
    l293d: { label: 'L293D Sürücü', color: '#c084fc', icon: 'chip' },
    dcmotor: { label: 'DC Motor', color: '#34d399', icon: 'chip' },
    stepmotor: { label: 'Step Motor', color: '#f59e0b', icon: 'chip' },
    pickit3: { label: 'PICkit 3', color: '#60a5fa', icon: 'pickit' },
    generic: { label: 'Bileşen', color: '#5eead4', icon: 'chip' }
  };

  var ICONS = {
    chip: '<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    lcd: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6 10h5M6 14h8M15 10h3M17 14h1"/>',
    resistor: '<path d="M2 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4"/>',
    led: '<circle cx="12" cy="12" r="5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    button: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    potentiometer: '<circle cx="12" cy="12" r="7"/><path d="M12 9v4l3 2"/>',
    capacitor: '<path d="M4 5v14M20 5v14M8 12h8"/>',
    crystal: '<rect x="7" y="5" width="10" height="14" rx="3"/><path d="M4 9h3M17 9h3M4 15h3M17 15h3"/>',
    buzzer: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M9 4a10 10 0 0 0 0 16M15 4a10 10 0 0 1 0 16"/>',
    sevenseg: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h6"/>',
    pickit: '<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M8 7V4h8v3M8 17v3M12 10v4"/>',
    wire: '<path d="M3 17c4 0 4-10 8-10s4 10 8 10"/>',
    power: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    success: '<path d="m5 13 4 4L19 7"/>',
    error: '<path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v5M12 17.2v.01"/>',
    warning: '<path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v5M12 17.2v.01"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    rotate: '<path d="M20 11a8 8 0 1 0-2.6 6.9"/><path d="M20 5v6h-6"/>'
  };

  function iconMarkup(name, size) {
    var paths = ICONS[name] || ICONS.info;
    var px = size || 18;
    return '<svg viewBox="0 0 24 24" width="' + px + '" height="' + px + '" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' + paths + '</svg>';
  }

  /* =========================================================
   * 2) DURUM + DOM
   * =========================================================*/

  var state = {
    scene: null,
    settingsApi: null,
    circuit: null,
    layout: null,
    demo: null,
    photoDataUrl: null,
    photoItems: [],
    lightboxIndex: 0,
    mode: 'empty',
    analyzing: false,
    controller: null,
    cancelRequested: false,
    lastFile: null,
    lastFiles: [],
    queuedFiles: [],
    progress: 0,
    progressTimer: 0,
    demoTimer: 0,
    demoProgressTimer: 0,
    demoResolve: null,
    selectedPartId: null,
    activeHistoryId: null,
    activeStageIndex: 0,
    autoRotate: !reducedMotion,
    lastError: null,
    fatal: false,
    previousFocus: null,
    simSession: null,
    simRunning: false,
    originalStageCode: '',
    codeSyncTimer: 0,
    simPotId: null,
    currentCircuit: null,
    originalLayout: null,
    editedLayout: null,
    layoutUndoStack: [],
    selectedCable: null,
    activeCableColor: '#38bdf8',
    tinkerHint: ''
  };

  var els = {};

  function cacheElements() {
    els.workspace = document.querySelector('.workspace');
    els.panelToggleBtn = document.getElementById('panelToggleBtn');
    els.sceneHost = document.getElementById('sceneHost');
    els.stage = document.getElementById('stage');
    els.dropzone = document.getElementById('dropzone');
    els.fileInput = document.getElementById('fileInput');
    els.chooseFileBtn = document.getElementById('chooseFileBtn');
    els.uploadQueue = document.getElementById('uploadQueue');
    els.uploadQueueList = document.getElementById('uploadQueueList');
    els.queueAddBtn = document.getElementById('queueAddBtn');
    els.queueClearBtn = document.getElementById('queueClearBtn');
    els.queueAnalyzeBtn = document.getElementById('queueAnalyzeBtn');
    els.demoList = document.getElementById('demoList');

    els.statusBadge = document.getElementById('statusBadge');
    els.statusText = document.getElementById('statusText');

    els.codeSection = document.getElementById('codeSection');
    els.simStatusPill = document.getElementById('simStatusPill');
    els.simToggleBtn = document.getElementById('simToggleBtn');
    els.hudSimBtn = document.getElementById('hudSimBtn');
    els.copyCodeBtn = document.getElementById('copyCodeBtn');
    els.resetCodeBtn = document.getElementById('resetCodeBtn');
    els.codeEditor = document.getElementById('codeEditor');
    els.simErrorBox = document.getElementById('simErrorBox');
    els.simPotRow = document.getElementById('simPotRow');
    els.simPotSlider = document.getElementById('simPotSlider');
    els.simPotValue = document.getElementById('simPotValue');

    els.newSheetBtn = document.getElementById('newSheetBtn');
    els.autoRotateBtn = document.getElementById('autoRotateBtn');
    els.resetCameraBtn = document.getElementById('resetCameraBtn');
    els.screenshotBtn = document.getElementById('screenshotBtn');
    els.closeAppBtn = document.getElementById('closeAppBtn');

    els.historySection = document.getElementById('historySection');
    els.historyCount = document.getElementById('historyCount');
    els.historyList = document.getElementById('historyList');
    els.historyClearBtn = document.getElementById('historyClearBtn');

    els.panelEmpty = document.getElementById('panelEmpty');
    els.panelContent = document.getElementById('panelContent');
    els.panelScroll = document.getElementById('panelScroll');
    els.errorCard = document.getElementById('errorCard');
    els.errorTitle = document.getElementById('errorTitle');
    els.errorText = document.getElementById('errorText');
    els.errorRetryBtn = document.getElementById('errorRetryBtn');
    els.errorChooseBtn = document.getElementById('errorChooseBtn');
    els.errorSettingsBtn = document.getElementById('errorSettingsBtn');

    els.panelPhotoWrap = document.getElementById('panelPhotoWrap');
    els.panelPhoto = document.getElementById('panelPhoto');
    els.photoBadge = document.getElementById('photoBadge');
    els.panelKicker = document.getElementById('panelKicker');
    els.circuitTitle = document.getElementById('circuitTitle');
    els.circuitSummary = document.getElementById('circuitSummary');
    els.confidenceTrack = document.getElementById('confidenceTrack');
    els.confidenceBar = document.getElementById('confidenceBar');
    els.confidenceValue = document.getElementById('confidenceValue');
    els.confidenceRow = els.confidenceBar ? els.confidenceBar.closest('.confidence-row') : null;

    els.componentList = document.getElementById('componentList');
    els.componentCount = document.getElementById('componentCount');
    els.stepList = document.getElementById('stepList');
    els.stepCount = document.getElementById('stepCount');
    els.warningsSection = document.getElementById('warningsSection');
    els.warningList = document.getElementById('warningList');
    els.warningCount = document.getElementById('warningCount');
    els.statComponents = document.getElementById('statComponents');
    els.statWires = document.getElementById('statWires');
    els.statHoles = document.getElementById('statHoles');
    els.statNets = document.getElementById('statNets');
    els.conflictPill = document.getElementById('conflictPill');
    els.panelMode = document.getElementById('panelMode');
    els.panelVersion = document.getElementById('panelVersion');

    els.loadingOverlay = document.getElementById('loadingOverlay');
    els.loadingPreview = document.getElementById('loadingPreview');
    els.loadingPhoto = document.getElementById('loadingPhoto');
    els.loadingEyebrow = document.getElementById('loadingEyebrow');
    els.loadingTitle = document.getElementById('loadingTitle');
    els.loadingText = document.getElementById('loadingText');
    els.progressTrack = document.getElementById('progressTrack');
    els.progressBar = document.getElementById('progressBar');
    els.progressPercent = document.getElementById('progressPercent');
    els.progressHint = document.getElementById('progressHint');
    els.previewTag = document.getElementById('previewTag');
    els.cancelAnalysisBtn = document.getElementById('cancelAnalysisBtn');
    els.loadingStageChips = els.loadingOverlay
      ? Array.prototype.slice.call(els.loadingOverlay.querySelectorAll('.loading-stage-list span'))
      : [];

    els.sheetLightbox = document.getElementById('sheetLightbox');
    els.sheetLightboxName = document.getElementById('sheetLightboxName');
    els.sheetLightboxCount = document.getElementById('sheetLightboxCount');
    els.sheetLightboxClose = document.getElementById('sheetLightboxClose');
    els.sheetLightboxPrev = document.getElementById('sheetLightboxPrev');
    els.sheetLightboxNext = document.getElementById('sheetLightboxNext');
    els.sheetLightboxImg = document.getElementById('sheetLightboxImg');
    els.sheetLightboxPdf = document.getElementById('sheetLightboxPdf');
    els.sheetLightboxPdfName = document.getElementById('sheetLightboxPdfName');
    els.sheetLightboxThumbs = document.getElementById('sheetLightboxThumbs');

    els.toastHost = document.getElementById('toastHost');

    els.tinkerTools = document.getElementById('tinkerTools');
    els.addCableBtn = document.getElementById('addCableBtn');
    els.tinkerUndoBtn = document.getElementById('tinkerUndoBtn');
    els.tinkerResetBtn = document.getElementById('tinkerResetBtn');
    els.tinkerBar = document.getElementById('tinkerBar');
    els.tinkerBarLabel = document.getElementById('tinkerBarLabel');
    els.tinkerBarActions = document.getElementById('tinkerBarActions');
    els.tinkerHint = document.getElementById('tinkerHint');
    els.unpluggedTray = document.getElementById('unpluggedTray');
    els.unpluggedList = document.getElementById('unpluggedList');
    els.colorSwatches = els.tinkerTools
      ? Array.prototype.slice.call(els.tinkerTools.querySelectorAll('.color-swatch'))
      : [];
  }

  /* =========================================================
   * 3) BAŞLATMA
   * =========================================================*/

  function init() {
    cacheElements();
    if (!els.sceneHost || !els.dropzone) {
      return;
    }

    bindSettings();
    applyStatus();
    renderDemos();
    setEmptyState();
    bindEvents();

    var libsOk = checkLibraries();
    if (libsOk) {
      initScene();
    } else {
      disableSceneControls();
      showDropzone(false);
    }

    updateAutoRotateButton(state.autoRotate);
    if (state.scene) state.scene.setAutoRotate(state.autoRotate);
    if (!state.fatal) showDropzone(true);
  }

  function checkLibraries() {
    var missing = [];
    if (!window.THREE) missing.push('Three.js (js/lib/three.min.js)');
    if (!MicroLab.scene3d) missing.push('3D sahne (js/scene3d.js)');
    if (!MicroLab.vision) missing.push('Vision servisi (js/visionService.js)');
    if (!MicroLab.autoPlacer) missing.push('Yerleşim motoru (js/autoPlacer.js)');

    if (missing.length) {
      var message = 'Gerekli modüller yüklenemedi: ' + missing.join(', ') + '. Dosyaların proje kökünde olduğundan emin olun.';
      fatalError(message);
      return false;
    }
    return true;
  }

  function initScene() {
    try {
      state.scene = MicroLab.scene3d.create(els.sceneHost, {
        onPartSelect: function (detail) {
          state.selectedCable = null;
          selectComponent(detail && detail.partId ? detail.partId : null, false);
          if (detail && detail.partId && (detail.resistorLeg === 0 || detail.resistorLeg === 1) &&
            state.scene && typeof state.scene.startStretchResistorLeg === 'function') {
            state.scene.startStretchResistorLeg(detail.partId, detail.resistorLeg);
            setTinkerHint('Bacak ' + (detail.resistorLeg + 1) + ' için hedef deliğe tıklayın · ESC iptal');
            return;
          }
          renderTinkerBar();
        },
        onCableSelect: function (detail) {
          state.selectedPartId = null;
          applySelectionDom();
          state.selectedCable = detail && detail.cableId
            ? { cableId: detail.cableId, cableEnd: detail.cableEnd || null, cable: detail.cable || null }
            : null;
          if (detail && detail.cableId && (detail.cableEnd === 'from' || detail.cableEnd === 'to') &&
            state.scene && typeof state.scene.startMoveCableEnd === 'function') {
            state.scene.startMoveCableEnd(detail.cableId, detail.cableEnd);
            setTinkerHint((detail.cableEnd === 'from' ? 'Uç A' : 'Uç B') + ' için hedef deliğe tıklayın · ESC iptal');
            return;
          }
          renderTinkerBar();
        },
        onLayoutEdit: handleSceneLayoutEdit
      });
    } catch (error) {
      state.scene = null;
      fatalError('3D sahne başlatılamadı: ' + (error && error.message ? error.message : 'bilinmeyen hata'));
    }
  }

  function fatalError(message) {
    state.fatal = true;
    state.lastError = { title: 'Uygulama başlatılamadı', message: message };
    disableSceneControls();
    showDropzone(false);
    showError('Uygulama başlatılamadı', message, { retry: false, settings: false, choose: false });
    toast(message, 'error', 9000);
    if (window.console && window.console.error) window.console.error('[MicroLab] ' + message);
  }

  function disableSceneControls() {
    [els.autoRotateBtn, els.resetCameraBtn, els.screenshotBtn].forEach(function (button) {
      if (button) button.disabled = true;
    });
  }

  /* =========================================================
   * 4) API AYARLARI / DURUM ROZETİ
   * =========================================================*/

  function bindSettings() {
    if (MicroLab.settings && typeof MicroLab.settings.mount === 'function') {
      try {
        state.settingsApi = MicroLab.settings.mount({
          slot: '#api-settings-slot',
          onSave: function (saved) {
            applyStatus(saved);
            toast('API ayarları kaydedildi.', 'success');
          }
        });
      } catch (error) {
        if (window.console && window.console.warn) window.console.warn('[MicroLab] Ayarlar yüklenemedi', error);
      }
    }

    if (MicroLab.settings && MicroLab.settings.EVENT_NAME) {
      window.addEventListener(MicroLab.settings.EVENT_NAME, function () { applyStatus(); });
    }
  }

  function getSettings() {
    if (MicroLab.settings && typeof MicroLab.settings.get === 'function') {
      try { return MicroLab.settings.get() || {}; } catch (e) { return {}; }
    }
    return {};
  }

  function isLocalEndpoint(endpoint) {
    return /localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i.test(String(endpoint || ''));
  }

  function applyStatus(settings) {
    var current = settings || getSettings();
    var hasKey = !!(current.apiKey && String(current.apiKey).trim());
    var local = isLocalEndpoint(current.endpoint);

    if (!els.statusBadge) return;

    if (hasKey) {
      els.statusBadge.setAttribute('data-state', 'ready');
      if (els.statusText) els.statusText.textContent = 'API hazır';
      els.statusBadge.title = 'Vision API anahtarı tanımlı. Fotoğraf analizi kullanılabilir.';
    } else if (local) {
      els.statusBadge.setAttribute('data-state', 'local');
      if (els.statusText) els.statusText.textContent = 'Yerel model';
      els.statusBadge.title = 'Yerel endpoint kullanılıyor; API anahtarı gerekmeyebilir.';
    } else {
      els.statusBadge.setAttribute('data-state', 'demo');
      if (els.statusText) els.statusText.textContent = 'Demo modu';
      els.statusBadge.title = 'Vision API anahtarı tanımlı değil; demo devreler çalışır.';
    }
  }

  function isMissingApiKey() {
    var current = getSettings();
    return !(current.apiKey && String(current.apiKey).trim()) && !isLocalEndpoint(current.endpoint);
  }

  function openSettings() {
    if (state.settingsApi && typeof state.settingsApi.open === 'function') {
      state.settingsApi.open();
      return;
    }
    var button = document.getElementById('apiSettingsBtn');
    if (button) button.click();
    else toast('API ayarları yüklenemedi.', 'error');
  }

  /* =========================================================
   * 5) DEMO KARTLARI
   * =========================================================*/

  function getDemos() {
    return Array.isArray(MicroLab.demoCircuits) ? MicroLab.demoCircuits : [];
  }

  function renderDemos() {
    if (!els.demoList) return;
    while (els.demoList.firstChild) els.demoList.removeChild(els.demoList.firstChild);

    var demos = getDemos();
    if (!demos.length) {
      var empty = document.createElement('p');
      empty.className = 'demo-note';
      empty.textContent = 'Demo devreleri yüklenemedi (data/demo-circuits.js).';
      els.demoList.appendChild(empty);
      return;
    }

    demos.forEach(function (demo, index) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'demo-card';
      card.setAttribute('data-demo-id', demo.id);
      card.setAttribute('aria-label', (demo.name || 'Demo') + ' devresini 3D sahnede yükle');

      var thumb = document.createElement('span');
      thumb.className = 'demo-thumb';
      if (demo.image) {
        var image = document.createElement('img');
        image.src = demo.image;
        image.alt = '';
        image.loading = index === 0 ? 'eager' : 'lazy';
        image.decoding = 'async';
        thumb.appendChild(image);
      }

      var badge = document.createElement('span');
      badge.className = 'demo-badge';
      badge.textContent = demo.badge || 'Demo';
      thumb.appendChild(badge);

      var body = document.createElement('span');
      body.className = 'demo-body';

      var name = document.createElement('span');
      name.className = 'demo-name';
      name.textContent = demo.name || 'Demo';

      var circuit = demo.circuit || {};
      var components = Array.isArray(circuit.components) ? circuit.components.length : 0;
      var connections = Array.isArray(circuit.connections) ? circuit.connections.length : 0;
      var meta = document.createElement('span');
      meta.className = 'demo-meta';
      meta.textContent = components + ' bileşen · ' + connections + ' bağlantı';

      var cta = document.createElement('span');
      cta.className = 'demo-cta';
      cta.innerHTML = 'Yükle ' + iconMarkup('rotate', 12);

      body.appendChild(name);
      body.appendChild(meta);
      body.appendChild(cta);

      card.appendChild(thumb);
      card.appendChild(body);

      card.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        loadDemo(demo.id);
      });

      els.demoList.appendChild(card);
    });
  }

  /* =========================================================
   * 6) OLAY BAĞLAMA
   * =========================================================*/

  function setSimStatus(text) {
    if (els.simStatusPill) els.simStatusPill.textContent = text;
    var label = state.simRunning ? '■ Durdur' : '▶ Simüle Et';
    var running = state.simRunning ? 'true' : 'false';
    if (els.simToggleBtn) {
      els.simToggleBtn.textContent = label;
      els.simToggleBtn.setAttribute('data-running', running);
    }
    if (els.hudSimBtn) {
      els.hudSimBtn.textContent = label;
      els.hudSimBtn.setAttribute('data-running', running);
      els.hudSimBtn.hidden = !state.simSession;
    }
  }

  function syncLaptopCode(status) {
    if (!state.scene || typeof state.scene.setLaptopCode !== 'function' || !els.codeEditor) return;
    var opts = { title: state.circuit && state.circuit.title };
    if (status) opts.status = status;
    state.scene.setLaptopCode(els.codeEditor.value, opts);
  }

  function updateResetVisibility() {
    if (els.resetCodeBtn && els.codeEditor) {
      els.resetCodeBtn.hidden = els.codeEditor.value === state.originalStageCode;
    }
  }

  function stopSimulation() {
    if (state.simSession) {
      try { state.simSession.stop(); } catch (e) { /* yoksay */ }
    }
    state.simRunning = false;
    setSimStatus('Hazır');
    if (state.scene) {
      if (typeof state.scene.applySimState === 'function') state.scene.applySimState(null);
    }
    syncLaptopCode('Hazır');
  }

  function initSimulationForCircuit(circuit) {
    if (state.simSession) {
      try { state.simSession.dispose(); } catch (e) { /* yoksay */ }
      state.simSession = null;
    }
    state.simRunning = false;
    circuit = circuit || {};
    var code = circuit.code || '';
    if (els.codeEditor) {
      els.codeEditor.value = code;
      els.codeEditor.placeholder = '// mikroC PRO for PIC kodunu buraya yazın veya düzenleyin...';
    }
    state.originalStageCode = code;
    if (els.simErrorBox) {
      els.simErrorBox.hidden = true;
      els.simErrorBox.textContent = '';
      els.simErrorBox.classList.remove('is-warn');
    }
    if (els.codeSection) els.codeSection.hidden = false;
    setSimStatus('Hazır');
    updateResetVisibility();

    var pot = (circuit.components || []).filter(function (c) { return c && c.type === 'potentiometer'; })[0];
    state.simPotId = pot ? pot.id : null;
    if (els.simPotRow) els.simPotRow.hidden = !pot;
    if (pot && els.simPotSlider) {
      els.simPotSlider.value = '512';
      if (els.simPotValue) els.simPotValue.textContent = '512';
    }

    if (state.scene) {
      if (typeof state.scene.setButtonHandler === 'function') {
        state.scene.setButtonHandler(function (id, pressed) {
          if (state.simSession) state.simSession.setButton(id, pressed);
        });
      }
      if (typeof state.scene.setLaptopCode === 'function') {
        state.scene.setLaptopCode(code, { title: circuit.title, status: 'Hazır' });
      }
    }

    if (MicroLab.sim && typeof MicroLab.sim.createSession === 'function') {
      try {
        state.simSession = MicroLab.sim.createSession(circuit, {
          onState: function (s) {
            if (state.scene && typeof state.scene.applySimState === 'function') state.scene.applySimState(s);
          },
          onStatus: function (status) {
            var codeStr = String(status || '').toLowerCase();
            if (codeStr === 'running') {
              state.simRunning = true;
              setSimStatus('Çalışıyor');
              syncLaptopCode('Simülasyon Çalışıyor');
            } else if (codeStr === 'error') {
              state.simRunning = false;
              setSimStatus('Hata');
              syncLaptopCode('Hata');
            } else if (codeStr === 'stopped' || codeStr === 'idle') {
              state.simRunning = false;
              setSimStatus('Hazır');
              syncLaptopCode('Hazır');
            } else {
              setSimStatus(String(status || (state.simRunning ? 'Çalışıyor' : 'Hazır')));
              syncLaptopCode(String(status || ''));
            }
          },
          onError: function (err) {
            state.simRunning = false;
            setSimStatus('Hata');
            syncLaptopCode('Hata');
            if (els.simErrorBox) {
              els.simErrorBox.classList.remove('is-warn');
              els.simErrorBox.textContent = errorMessage(err, 'Simülasyon hatası');
              els.simErrorBox.hidden = false;
            }
          }
        });
        if (state.simSession && typeof state.simSession.getMetadata === 'function') {
          var meta = state.simSession.getMetadata() || {};
          var pinItems = [];
          var ledPins = [];
          (meta.leds || []).forEach(function (l) {
            if (l && l.picPin) {
              pinItems.push(l.id + '→' + l.picPin);
              if (ledPins.indexOf(l.picPin) === -1) ledPins.push(l.picPin);
            }
          });
          (meta.buttons || []).forEach(function (b) {
            if (b && b.pins && b.pins.length) {
              pinItems.push(b.id + '→' + b.pins.join('/') + (b.polarity ? ' (' + b.polarity + ')' : ''));
            }
          });
          if (els.codeEditor) {
            els.codeEditor.title = pinItems.length ? ('Donanım Pinleri: ' + pinItems.join(', ')) : '';
          }
          if (ledPins.length && code.trim()) {
            var hasMatchingPort = ledPins.some(function (pin) {
              var m = /^R([A-E])(\d)$/i.exec(pin);
              if (!m) return new RegExp('\\b' + pin + '\\b', 'i').test(code);
              return new RegExp('\\b(PORT' + m[1] + '|' + pin + '(?:_bit)?)\\b', 'i').test(code);
            });
            if (!hasMatchingPort && els.simErrorBox) {
              els.simErrorBox.classList.add('is-warn');
              els.simErrorBox.textContent = 'Uyarı: Kod içindeki portlar breadboard\'daki LED pinleriyle (' + ledPins.join(', ') + ') uyuşmuyor olabilir.';
              els.simErrorBox.hidden = false;
            }
          }
        }
        setSimStatus('Hazır');
      } catch (e) {
        state.simSession = null;
        toast('Simülasyon başlatılamadı: ' + errorMessage(e), 'error');
      }
    }
  }

  function copyCodeToClipboard(text) {
    function done() {
      if (els.copyCodeBtn) {
        var old = els.copyCodeBtn.textContent;
        els.copyCodeBtn.textContent = 'Kopyalandı ✓';
        setTimeout(function () { els.copyCodeBtn.textContent = old === 'Kopyalandı ✓' ? 'Kopyala' : old; }, 2000);
      }
      toast('Kod panoya kopyalandı.', 'success');
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) done(); else toast('Kopyalama başarısız.', 'error');
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  function bindEvents() {
    /* Simülasyon / kod editörü */
    if (els.simToggleBtn) {
      els.simToggleBtn.addEventListener('click', function () {
        if (state.simRunning) { stopSimulation(); return; }
        if (!state.simSession) return;
        if (els.simErrorBox) {
          els.simErrorBox.hidden = true;
          els.simErrorBox.textContent = '';
          els.simErrorBox.classList.remove('is-warn');
        }
        state.simRunning = true;
        setSimStatus('Çalışıyor');
        state.simSession.start(els.codeEditor.value);
      });
    }
    if (els.hudSimBtn && els.simToggleBtn) {
      els.hudSimBtn.addEventListener('click', function () { els.simToggleBtn.click(); });
    }
    if (els.copyCodeBtn) {
      els.copyCodeBtn.addEventListener('click', function () { copyCodeToClipboard(els.codeEditor.value); });
    }
    if (els.resetCodeBtn) {
      els.resetCodeBtn.addEventListener('click', function () {
        els.codeEditor.value = state.originalStageCode;
        syncLaptopCode();
        updateResetVisibility();
      });
    }
    if (els.codeEditor) {
      els.codeEditor.addEventListener('input', function () {
        clearTimeout(state.codeSyncTimer);
        state.codeSyncTimer = setTimeout(function () {
          syncLaptopCode();
          updateResetVisibility();
        }, 300);
      });
      els.codeEditor.addEventListener('keydown', function (event) {
        if (event.key !== 'Tab') return;
        event.preventDefault();
        var ta = els.codeEditor;
        var s = ta.selectionStart;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd);
        ta.selectionStart = ta.selectionEnd = s + 2;
        ta.dispatchEvent(new Event('input'));
      });
    }
    if (els.simPotSlider) {
      els.simPotSlider.addEventListener('input', function () {
        var val = Number(els.simPotSlider.value) || 0;
        if (els.simPotValue) els.simPotValue.textContent = String(val);
        if (state.simSession && state.simPotId) state.simSession.setPotentiometer(state.simPotId, val / 1023);
      });
    }

    /* Dosya seçimi */
    if (els.chooseFileBtn) {
      els.chooseFileBtn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        openFilePicker();
      });
    }

    if (els.dropzone) {
      els.dropzone.addEventListener('click', function (event) {
        if (event.target.closest('button, a, input, label, #uploadQueue')) return;
        openFilePicker();
      });

      els.dropzone.addEventListener('keydown', function (event) {
        if (event.target !== els.dropzone) return;
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
          event.preventDefault();
          openFilePicker();
        }
      });
    }

    if (els.fileInput) {
      els.fileInput.addEventListener('change', function () {
        var files = els.fileInput.files ? Array.prototype.slice.call(els.fileInput.files) : [];
        els.fileInput.value = '';
        if (files.length) addFilesToQueue(files);
      });
    }

    if (els.queueAddBtn) {
      els.queueAddBtn.addEventListener('click', function () { openFilePicker(); });
    }
    if (els.queueClearBtn) {
      els.queueClearBtn.addEventListener('click', function () { clearQueue(); });
    }
    if (els.queueAnalyzeBtn) {
      els.queueAnalyzeBtn.addEventListener('click', function () {
        if (!state.queuedFiles.length) return;
        analyzeFiles(state.queuedFiles.map(function (item) { return item.file; }));
      });
    }

    /* Üst bar */
    if (els.newSheetBtn) els.newSheetBtn.addEventListener('click', newSheet);
    if (els.autoRotateBtn) {
      els.autoRotateBtn.addEventListener('click', function () { toggleAutoRotate(); });
    }
    if (els.resetCameraBtn) els.resetCameraBtn.addEventListener('click', resetCamera);
    if (els.screenshotBtn) els.screenshotBtn.addEventListener('click', takeScreenshot);
    if (els.closeAppBtn) {
      els.closeAppBtn.addEventListener('click', function () {
        if (window.__TAURI__ && window.__TAURI__.window && window.__TAURI__.window.getCurrentWindow) {
          window.__TAURI__.window.getCurrentWindow().close();
        } else {
          window.close();
        }
      });
    }

    if (els.panelToggleBtn && els.workspace) {
      els.panelToggleBtn.addEventListener('click', function () {
        var collapsed = els.workspace.classList.toggle('is-panel-collapsed');
        els.panelToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      });
    }

    /* Yükleme overlay */
    if (els.cancelAnalysisBtn) {
      els.cancelAnalysisBtn.addEventListener('click', function () { cancelCurrent(true); });
    }

    /* Hata kartı */
    if (els.errorRetryBtn) {
      els.errorRetryBtn.addEventListener('click', function () {
        if (state.lastFiles && state.lastFiles.length) analyzeFiles(state.lastFiles);
        else if (state.lastFile) analyzeFile(state.lastFile);
        else toast('Tekrar denemek için bir fotoğraf seçin.', 'info');
      });
    }
    if (els.errorChooseBtn) {
      els.errorChooseBtn.addEventListener('click', function () { openFilePicker(); });
    }
    if (els.errorSettingsBtn) {
      els.errorSettingsBtn.addEventListener('click', openSettings);
    }

    if (els.historyClearBtn) {
      els.historyClearBtn.addEventListener('click', function (event) {
        event.preventDefault();
        clearHistory();
      });
    }

    /* Föy önizleme lightbox */
    if (els.panelPhotoWrap) {
      els.panelPhotoWrap.addEventListener('click', function () {
        if (state.photoItems.length) openSheetLightbox(0);
      });
      els.panelPhotoWrap.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
        if (!state.photoItems.length) return;
        event.preventDefault();
        openSheetLightbox(0);
      });
    }
    if (els.sheetLightboxClose) {
      els.sheetLightboxClose.addEventListener('click', closeSheetLightbox);
    }
    if (els.sheetLightboxPrev) {
      els.sheetLightboxPrev.addEventListener('click', function () {
        openSheetLightbox(state.lightboxIndex - 1);
      });
    }
    if (els.sheetLightboxNext) {
      els.sheetLightboxNext.addEventListener('click', function () {
        openSheetLightbox(state.lightboxIndex + 1);
      });
    }
    if (els.sheetLightbox) {
      els.sheetLightbox.addEventListener('click', function (event) {
        if (event.target === els.sheetLightbox) closeSheetLightbox();
      });
    }

    /* Bileşen listesi seçimi */
    if (els.componentList) {
      els.componentList.addEventListener('click', function (event) {
        var item = event.target.closest('.component-item');
        if (!item) return;
        selectComponent(item.getAttribute('data-part-id'), true);
      });
      els.componentList.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
        var item = event.target.closest('.component-item');
        if (!item) return;
        event.preventDefault();
        selectComponent(item.getAttribute('data-part-id'), true);
      });
    }

    /* Sürükle-bırak — tüm pencere */
    window.addEventListener('dragenter', onWindowDragEnter, false);
    window.addEventListener('dragover', onWindowDragOver, false);
    window.addEventListener('dragleave', onWindowDragLeave, false);
    window.addEventListener('drop', onWindowDrop, false);

    if (els.dropzone) {
      els.dropzone.addEventListener('drop', function (event) {
        event.preventDefault();
        event.stopPropagation();
        clearDragHighlight();
        var files = filesFromEvent(event);
        if (files.length) addFilesToQueue(files);
      });
    }

    /* Pano yapıştırma (Ctrl+V) */
    window.addEventListener('paste', onWindowPaste, false);

    /* Kurcalama (Tinker) araçları */
    bindTinkerEvents();

    /* Klavye kısayolları */
    document.addEventListener('keydown', onDocumentKeydown, false);
  }

  function openFilePicker() {
    if (state.analyzing) {
      toast('Analiz sürüyor. Yeni dosya için önce İptal butonunu kullanın.', 'info');
      return;
    }
    if (!els.fileInput) return;
    els.fileInput.value = '';
    els.fileInput.click();
  }

  function filesFromEvent(event) {
    var transfer = event && event.dataTransfer;
    if (!transfer || !transfer.files || !transfer.files.length) return [];
    return Array.prototype.slice.call(transfer.files);
  }

  function firstFileFromEvent(event) {
    var files = filesFromEvent(event);
    return files.length ? files[0] : null;
  }

  function hasFilePayload(event) {
    var transfer = event && event.dataTransfer;
    if (!transfer) return false;
    if (transfer.files && transfer.files.length) return true;
    var types = transfer.types;
    if (!types) return false;
    for (var i = 0; i < types.length; i++) {
      if (String(types[i]).toLowerCase() === 'files') return true;
    }
    return false;
  }

  function clearDragHighlight() {
    if (els.dropzone) els.dropzone.classList.remove('is-dragover');
  }

  function onWindowDragEnter(event) {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    if (els.dropzone && !els.dropzone.hidden) els.dropzone.classList.add('is-dragover');
  }

  function onWindowDragOver(event) {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    try { event.dataTransfer.dropEffect = 'copy'; } catch (e) { /* yoksay */ }
    if (els.dropzone && !els.dropzone.hidden) els.dropzone.classList.add('is-dragover');
  }

  function onWindowDragLeave(event) {
    if (!event.relatedTarget) clearDragHighlight();
  }

  function onWindowDrop(event) {
    event.preventDefault();
    clearDragHighlight();
    var files = filesFromEvent(event);
    if (files.length) addFilesToQueue(files);
  }

  function onWindowPaste(event) {
    if (state.analyzing || state.fatal) return;
    var active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
      return;
    }
    var clipboard = event && event.clipboardData;
    var items = clipboard && clipboard.items;
    if (!items || !items.length) return;

    var pasted = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item && item.type && item.type.indexOf('image/') === 0 && typeof item.getAsFile === 'function') {
        var file = item.getAsFile();
        if (file) pasted.push(file);
      }
    }
    if (!pasted.length) return;

    event.preventDefault();
    var dropzoneHidden = els.dropzone && els.dropzone.hidden;
    if (dropzoneHidden) showDropzone(true);
    var added = addFilesToQueue(pasted);
    if (added > 0 && dropzoneHidden) {
      toast('Panodan ' + added + ' görsel sepete eklendi.', 'info');
    }
  }

  var MAX_QUEUE_FILES = 5;

  function addFilesToQueue(files) {
    if (!files || !files.length) return 0;
    if (state.analyzing) {
      toast('Analiz sürüyor. Yeni dosya için önce İptal butonunu kullanın.', 'info');
      return 0;
    }

    var added = 0;
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (!file) continue;

      if (state.queuedFiles.length >= MAX_QUEUE_FILES) {
        toast('En fazla ' + MAX_QUEUE_FILES + ' görsel ekleyebilirsiniz.', 'info');
        break;
      }

      if (!isImageFile(file)) {
        toast('"' + (file.name || 'Dosya') + '" desteklenen biçimde değil (JPG, PNG, WEBP, PDF).', 'error');
        continue;
      }

      if (file.size > MAX_FILE_BYTES) {
        toast('"' + (file.name || 'Dosya') + '" 15 MB sınırını aşıyor.', 'error');
        continue;
      }

      var isPdf = /\.pdf$/i.test(file.name || '') || file.type === 'application/pdf';
      var previewUrl = (!isPdf && window.URL && typeof window.URL.createObjectURL === 'function')
        ? window.URL.createObjectURL(file)
        : null;

      state.queuedFiles.push({
        file: file,
        previewUrl: previewUrl,
        isPdf: isPdf
      });
      added++;
    }

    if (added > 0) {
      if (els.dropzone && els.dropzone.hidden) showDropzone(true);
      renderQueue();
    }
    return added;
  }

  function removeQueuedFile(index) {
    if (index < 0 || index >= state.queuedFiles.length) return;
    var removed = state.queuedFiles.splice(index, 1)[0];
    if (removed && removed.previewUrl && window.URL && typeof window.URL.revokeObjectURL === 'function') {
      window.URL.revokeObjectURL(removed.previewUrl);
    }
    renderQueue();
  }

  function clearQueue() {
    for (var i = 0; i < state.queuedFiles.length; i++) {
      var item = state.queuedFiles[i];
      if (item && item.previewUrl && window.URL && typeof window.URL.revokeObjectURL === 'function') {
        window.URL.revokeObjectURL(item.previewUrl);
      }
    }
    state.queuedFiles = [];
    renderQueue();
  }

  function renderQueue() {
    if (!els.uploadQueue || !els.uploadQueueList) return;
    var total = state.queuedFiles.length;
    els.uploadQueue.hidden = total === 0;
    els.uploadQueueList.innerHTML = '';

    for (var i = 0; i < total; i++) {
      (function (idx, item) {
        var thumb = document.createElement('div');
        thumb.className = 'queue-thumb';

        if (item.isPdf || !item.previewUrl) {
          var pdfBox = document.createElement('div');
          pdfBox.className = 'queue-thumb-pdf';
          pdfBox.textContent = item.isPdf ? 'PDF' : 'IMG';
          thumb.appendChild(pdfBox);
        } else {
          var img = document.createElement('img');
          img.src = item.previewUrl;
          img.alt = (item.file && item.file.name) || ('Görsel ' + (idx + 1));
          thumb.appendChild(img);
        }

        var badge = document.createElement('span');
        badge.className = 'queue-thumb-badge';
        badge.textContent = (idx + 1) + '/' + total;
        thumb.appendChild(badge);

        var removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'queue-thumb-remove';
        removeBtn.setAttribute('aria-label', 'Görseli kaldır');
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          removeQueuedFile(idx);
        });
        thumb.appendChild(removeBtn);

        els.uploadQueueList.appendChild(thumb);
      })(i, state.queuedFiles[i]);
    }

    if (els.queueAnalyzeBtn) {
      els.queueAnalyzeBtn.textContent = 'Analiz Et (' + total + ' görsel)';
    }
    if (els.queueAddBtn) {
      els.queueAddBtn.disabled = total >= MAX_QUEUE_FILES;
    }
  }

  function undoTinkerLayout() {
    if (state.layoutUndoStack.length === 0) return false;
    if (state.scene && typeof state.scene.cancelEdit === 'function') state.scene.cancelEdit();
    var prev = state.layoutUndoStack.pop();
    applyEditedLayout(prev, false);
    return true;
  }

  function onDocumentKeydown(event) {
    var target = event.target;
    var typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' || target.isContentEditable);
    if (typing) return;

    var modal = document.getElementById('apiSettingsModal');
    if (modal && !modal.hidden) return;

    if (els.sheetLightbox && !els.sheetLightbox.hidden) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeSheetLightbox();
      } else if (event.key === 'ArrowLeft' && state.photoItems.length > 1) {
        event.preventDefault();
        openSheetLightbox(state.lightboxIndex - 1);
      } else if (event.key === 'ArrowRight' && state.photoItems.length > 1) {
        event.preventDefault();
        openSheetLightbox(state.lightboxIndex + 1);
      }
      return;
    }

    var loadingOpen = !!(els.loadingOverlay && !els.loadingOverlay.hidden);
    if (!loadingOpen && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        event.key && event.key.toLowerCase() === 'z') {
      if (state.layoutUndoStack.length > 0) {
        event.preventDefault();
        undoTinkerLayout();
      }
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape' || event.key === 'Esc') {
      if (state.tinkerHint || state.selectedCable) {
        event.preventDefault();
        cancelTinkerMode();
        return;
      }
      if (els.loadingOverlay && !els.loadingOverlay.hidden) {
        if (state.analyzing) {
          toast('Analiz sürüyor; iptal etmek için İptal butonunu kullanın.', 'info');
          return;
        }
        event.preventDefault();
        cancelCurrent(true);
      } else if (els.errorCard && !els.errorCard.hidden) {
        hideError();
        setEmptyState();
      }
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      resetCamera();
    } else if (event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      toggleAutoRotate();
    }
  }

  /* =========================================================
   * 7) DEMO + FOTOĞRAF AKIŞI
   * =========================================================*/

  state.runSeq = state.runSeq || 0;

  function loadDemo(id) {
    if (state.fatal) {
      toast('3D sahne kullanılamıyor; demo yüklenemedi.', 'error');
      return Promise.resolve(false);
    }

    var wanted = String(id || '').toLowerCase();
    var demo = null;
    var demos = getDemos();
    for (var i = 0; i < demos.length; i++) {
      if (String(demos[i].id || '').toLowerCase() === wanted) {
        demo = demos[i];
        break;
      }
    }

    if (!demo) {
      toast('Demo devresi bulunamadı: ' + (id || '?'), 'error');
      return Promise.resolve(false);
    }

    if (state.analyzing) cancelCurrent(false);

    state.runSeq++;
    var token = state.runSeq;
    state.analyzing = true;
    state.cancelRequested = false;
    state.lastFile = null;

    hideError();
    showDropzone(false);
    showLoading({
      image: demo.image || null,
      eyebrow: 'DEMO DEVRE',
      title: (demo.name || 'Demo') + ' hazırlanıyor…',
      text: 'Bileşenler breadboard üzerine yerleştiriliyor…',
      tag: 'DEMO',
      hint: 'Demo devreler çevrimdışı çalışır'
    });
    setStage('place');
    setProgress(28, 'Bileşenler yerleştiriliyor…');

    try {
      var circuit = MicroLab.vision.normalize(demo.circuit);
      var layout = MicroLab.autoPlacer.plan(circuit);

      if (!layout || !Array.isArray(layout.parts) || !layout.parts.length) {
        throw new Error('Yerleşim motoru boş bir sonuç döndürdü.');
      }

      setStage('scene');
      setProgress(84, '3D sahne kuruluyor…');
      state.activeHistoryId = null;
      renderCircuit(layout, circuit, { mode: 'demo', demo: demo, photo: demo.image || null });
      renderHistoryList();

      state.analyzing = false;
      setProgress(100, 'Hazır');
      window.setTimeout(function () {
        if (token === state.runSeq) hideLoading();
      }, reducedMotion ? 0 : 420);

      toast((demo.name || 'Demo') + ' yüklendi.', 'success');
      return Promise.resolve(true);
    } catch (error) {
      state.analyzing = false;
      stopCreep();
      hideLoading();

      var message = errorMessage(error, 'Demo devresi hazırlanamadı.');
      showError('Demo yüklenemedi', message, { retry: false, choose: true, settings: false });
      showDropzone(true);
      toast(message, 'error');
      return Promise.resolve(false);
    }
  }

  function analyzeFile(file) {
    return analyzeFiles(file ? [file] : []);
  }

  function analyzeFiles(files) {
    var list = Array.isArray(files) ? files.filter(Boolean) : [];

    if (state.fatal) {
      toast('3D sahne kullanılamıyor; fotoğraf analiz edilemedi.', 'error');
      return Promise.resolve(false);
    }

    if (!list.length) {
      toast('Analiz için bir fotoğraf seçin.', 'info');
      return Promise.resolve(false);
    }

    if (state.analyzing) {
      toast('Analiz sürüyor. Yeni dosya için önce İptal butonunu kullanın.', 'info');
      return Promise.resolve(false);
    }

    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!isImageFile(f)) {
        state.lastFile = null;
        state.lastFiles = [];
        showError(
          'Desteklenmeyen dosya',
          '"' + (f.name || 'Dosya') + '" desteklenen bir biçimde değil. JPG, PNG, WEBP veya PDF biçiminde bir deney föyü seçin.',
          { retry: false, choose: true, settings: false }
        );
        showDropzone(true);
        toast('Lütfen bir görsel (JPG, PNG, WEBP) veya PDF dosyası seçin.', 'error');
        return Promise.resolve(false);
      }

      if (f.size > MAX_FILE_BYTES) {
        state.lastFile = null;
        state.lastFiles = [];
        showError(
          'Dosya çok büyük',
          'Seçilen fotoğraf ' + formatBytes(f.size) + '. En fazla ' + formatBytes(MAX_FILE_BYTES) + ' yükleyebilirsiniz.',
          { retry: false, choose: true, settings: false }
        );
        showDropzone(true);
        toast('Fotoğraf 15 MB sınırını aşıyor.', 'error');
        return Promise.resolve(false);
      }
    }

    state.lastFiles = list.slice();
    state.lastFile = list[0];

    if (isMissingApiKey()) {
      showError(
        'API anahtarı gerekli',
        'Vision API anahtarı tanımlı değil. Sağ üstteki API Ayarları bölümünden anahtarınızı ekleyin. Anahtar olmadan üç demo devre çalışır.',
        { retry: true, choose: true, settings: true }
      );
      showDropzone(true);
      toast('Vision API anahtarı tanımlı değil. Ayarlardan ekleyin veya demo seçin.', 'error');
      return Promise.resolve(false);
    }

    clearQueue();

    state.runSeq++;
    var token = state.runSeq;
    var controller = null;
    var primaryPhoto = null;
    var photoItems = [];

    state.analyzing = true;
    state.cancelRequested = false;
    hideError();
    showDropzone(false);
    showLoading({
      image: null,
      eyebrow: 'VISION ANALİZİ',
      title: 'Föy taranıyor…',
      text: list.length > 1 ? (list.length + ' görsel hazırlanıyor…') : 'Görsel hazırlanıyor…',
      tag: 'FÖY',
      hint: 'Bu işlem 10–30 saniye sürebilir'
    });
    setStage('read');
    setProgress(5, list.length > 1 ? (list.length + ' fotoğraf okunuyor…') : 'Fotoğraf okunuyor…');

    return Promise.all(list.map(function (fileItem) {
      return readFileAsDataUrl(fileItem).then(function (result) {
        var url = String(result || '');
        if (!url || url.indexOf('data:') !== 0) {
          throw new Error('Fotoğraf okunamadı. Dosya bozuk olabilir.');
        }
        if ((/\.pdf$/i.test(fileItem.name || '') || fileItem.type === 'application/pdf') &&
          /^data:(application\/octet-stream)?;base64,/i.test(url)) {
          url = 'data:application/pdf;base64,' + url.slice(url.indexOf(',') + 1);
        }
        return url;
      });
    })).then(function (dataUrls) {
      if (token !== state.runSeq) return null;

      photoItems = dataUrls.map(function (url, idx) {
        var fileObj = list[idx] || {};
        return {
          name: fileObj.name || ('Föy ' + (idx + 1)),
          dataUrl: url,
          isPdf: url.indexOf('data:application/pdf') === 0
        };
      });

      var firstImageUrl = null;
      for (var j = 0; j < dataUrls.length; j++) {
        if (dataUrls[j].indexOf('data:application/pdf') !== 0) {
          firstImageUrl = dataUrls[j];
          break;
        }
      }
      primaryPhoto = firstImageUrl || dataUrls[0];

      if (els.loadingPhoto && firstImageUrl) els.loadingPhoto.src = firstImageUrl;
      if (els.loadingPreview) els.loadingPreview.hidden = !firstImageUrl;
      setStage('vision');
      setProgress(14, 'Görsel sunucuya gönderiliyor…');
      startCreep(92);

      if (typeof window.AbortController === 'function') {
        controller = new window.AbortController();
        state.controller = controller;
      }

      return MicroLab.vision.analyzeImage({
        dataUrls: dataUrls,
        settings: getSettings(),
        signal: controller ? controller.signal : undefined,
        onProgress: function (percent, message) {
          if (token !== state.runSeq) return;
          var value = Number(percent);
          if (!isFinite(value)) return;
          if (value >= 12) setStage('vision');
          setProgress(Math.max(state.progress, Math.min(92, value)), message);
        }
      });
    }).then(function (circuit) {
      if (token !== state.runSeq) return false;
      if (!circuit) throw new Error('Analiz sonucu boş döndü.');

      stopCreep();
      setStage('place');
      setProgress(90, 'Bileşenler deliklere yerleştiriliyor…');

      var fullCircuit = circuit;
      if (hasStages(circuit)) circuit = stageDisplayCircuit(circuit, 0);
      var layout = MicroLab.autoPlacer.plan(circuit);
      if (!layout || !Array.isArray(layout.parts) || !layout.parts.length) {
        throw new Error('Yerleşim motoru boş bir sonuç döndürdü.');
      }

      setStage('scene');
      setProgress(96, '3D sahne kuruluyor…');
      var entryName = list.length > 1
        ? ((list[0].name || 'Föy') + ' (+' + (list.length - 1) + ')')
        : (list[0] && list[0].name);
      return Promise.all((photoItems || []).map(function (it) {
        return compressPhotoForHistory(it);
      })).then(function (historyPhotos) {
        if (token !== state.runSeq) return false;
        var entry = addHistoryEntry(fullCircuit, { fileName: entryName, photos: historyPhotos });
        state.activeHistoryId = entry ? entry.id : null;
        state.activeStageIndex = 0;
        renderCircuit(layout, circuit, { mode: 'vision', photo: primaryPhoto, photos: photoItems, demo: null });
        renderHistoryList();

        state.analyzing = false;
        state.controller = null;
        setProgress(100, 'Hazır');

        window.setTimeout(function () {
          if (token === state.runSeq) hideLoading();
        }, reducedMotion ? 0 : 260);

        toast('Föy analiz edildi: ' + (circuit.title || 'Devre'), 'success');
        return true;
      });
    }).catch(function (error) {
      if (token !== state.runSeq) return false;

      state.analyzing = false;
      state.controller = null;
      stopCreep();
      hideLoading();
      handleAnalysisFailure(error);
      return false;
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!window.FileReader) {
        reject(new Error('Tarayıcı dosya okumayı desteklemiyor. Güncel bir tarayıcı deneyin.'));
        return;
      }

      var reader = new window.FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Fotoğraf okunamadı. Dosya bozuk veya erişilemiyor olabilir.')); };
      reader.onabort = function () { reject(new Error('Dosya okuma iptal edildi.')); };

      try {
        reader.readAsDataURL(file);
      } catch (error) {
        reject(new Error('Fotoğraf okunamadı: ' + errorMessage(error, 'bilinmeyen hata')));
      }
    });
  }

  function isImageFile(file) {
    var type = String(file && file.type ? file.type : '').toLowerCase();
    var fileName = String(file && file.name ? file.name : '');
    if (type.indexOf('image/') === 0 || type === 'application/pdf') return true;
    if (/\.pdf$/i.test(fileName)) return true;
    if (type) return false;
    return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg)$/i.test(fileName);
  }

  function handleAnalysisFailure(error) {
    var message = errorMessage(error, 'Analiz tamamlanamadı.');
    var title = 'Analiz tamamlanamadı';

    if (/iptal/i.test(message) && !state.cancelRequested) {
      title = 'İstek iptal edildi';
    }

    showError(title, message, {
      retry: !!state.lastFile,
      choose: true,
      settings: true
    });
    showDropzone(true);
    toast(message, 'error', TOAST_ERROR_MS);
  }

  function cancelCurrent(fromUser) {
    var overlayOpen = els.loadingOverlay && !els.loadingOverlay.hidden;
    if (!state.analyzing && !overlayOpen) return;

    state.runSeq++;
    state.analyzing = false;
    state.cancelRequested = true;

    if (state.controller) {
      try { state.controller.abort(); } catch (error) { /* yoksay */ }
      state.controller = null;
    }

    clearDemoTimers();
    stopCreep();
    hideLoading();

    var resolver = state.demoResolve;
    state.demoResolve = null;
    if (typeof resolver === 'function') {
      try { resolver(false); } catch (error) { /* yoksay */ }
    }

    if (state.circuit) {
      renderPanel(state.layout, state.circuit, {
        mode: state.mode,
        photo: state.photoDataUrl,
        photos: state.photoItems,
        demo: state.demo
      });
      showDropzone(false);
    } else {
      setEmptyState();
      showDropzone(true);
    }

    if (fromUser) toast('İşlem iptal edildi.', 'info');
  }

  function clearDemoTimers() {
    if (state.demoTimer) {
      window.clearTimeout(state.demoTimer);
      state.demoTimer = 0;
    }
    if (state.demoProgressTimer) {
      window.clearInterval(state.demoProgressTimer);
      state.demoProgressTimer = 0;
    }
  }

  function newSheet() {
    if (state.fatal) return;

    if (state.analyzing || (els.loadingOverlay && !els.loadingOverlay.hidden)) {
      cancelCurrent(false);
    }

    if (state.controller) {
      try { state.controller.abort(); } catch (error) { /* yoksay */ }
      state.controller = null;
    }

    state.runSeq++;
    state.analyzing = false;
    state.cancelRequested = false;
    clearDemoTimers();
    stopCreep();
    hideLoading();
    hideError();

    state.circuit = null;
    state.layout = null;
    state.photoDataUrl = null;
    state.demo = null;
    state.mode = 'empty';
    state.selectedPartId = null;
    state.activeHistoryId = null;
    state.lastFile = null;
    state.lastError = null;
    state.progress = 0;

    stopSimulation();
    if (state.simSession) {
      try { state.simSession.dispose(); } catch (e) { /* yoksay */ }
      state.simSession = null;
    }

    if (state.scene) {
      try {
        state.scene.clear();
        state.scene.setAutoRotate(state.autoRotate);
      } catch (error) {
        if (window.console && window.console.warn) window.console.warn('[MicroLab] Sahne temizlenemedi', error);
      }
    }

    setEmptyState();
    renderHistoryList();
    showDropzone(true);
  }

  /* =========================================================
   * 7.5) DENEY GEÇMİŞİ (LOCALSTORAGE)
   * =========================================================*/

  function loadHistory() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function compressPhotoForHistory(item, maxDim, quality) {
    maxDim = maxDim || 900;
    quality = typeof quality === 'number' ? quality : 0.72;
    if (!item || typeof item !== 'object') return Promise.resolve(item);
    if (item.isPdf) {
      return Promise.resolve({ name: item.name, dataUrl: '', isPdf: true });
    }
    if (!item.dataUrl || typeof item.dataUrl !== 'string') {
      return Promise.resolve(item);
    }
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width || 0;
          var h = img.naturalHeight || img.height || 0;
          if (!w || !h) {
            resolve(item);
            return;
          }
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var tw = Math.max(1, Math.round(w * scale));
          var th = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          var ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(item);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, tw, th);
          ctx.drawImage(img, 0, 0, tw, th);
          var compressed = canvas.toDataURL('image/jpeg', quality);
          resolve({
            name: item.name,
            dataUrl: compressed || item.dataUrl,
            isPdf: false
          });
        } catch (e) {
          resolve(item);
        }
      };
      img.onerror = function () {
        resolve(item);
      };
      img.src = item.dataUrl;
    });
  }

  function saveHistory(list) {
    var safeList = Array.isArray(list) ? list : [];
    if (!window.localStorage) return;
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(safeList));
    } catch (e) {
      var trimmed = safeList.map(function (it) {
        var copy = {};
        for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) copy[k] = it[k];
        return copy;
      });
      for (var i = trimmed.length - 1; i >= 0; i--) {
        if (!trimmed[i] || !trimmed[i].photos) continue;
        delete trimmed[i].photos;
        try {
          window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
          return;
        } catch (eStrip) { /* daha eski kayıtlardan devam et */ }
      }
      try {
        var slim = safeList.map(function (it) {
          var copy = {};
          for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k) && k !== 'photos') copy[k] = it[k];
          return copy;
        });
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(slim));
      } catch (e2) { /* quota veya gizli mod yoksay */ }
    }
  }

  function addHistoryEntry(circuit, meta) {
    if (!circuit || typeof circuit !== 'object') return null;
    meta = meta || {};
    var title = String(circuit.title || meta.fileName || 'Deney Devresi').trim();
    var summary = String(circuit.summary || '').trim();
    var fileName = meta.fileName ? String(meta.fileName).trim() : '';
    var list = loadHistory();
    var sig = title.toLowerCase() + '::' + (Array.isArray(circuit.components) ? circuit.components.length : 0) +
      '::' + (Array.isArray(circuit.connections) ? circuit.connections.length : 0);

    var filtered = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || !it.circuit) continue;
      var itSig = String(it.title || '').toLowerCase() + '::' +
        (Array.isArray(it.circuit.components) ? it.circuit.components.length : 0) + '::' +
        (Array.isArray(it.circuit.connections) ? it.circuit.connections.length : 0);
      if (itSig !== sig) filtered.push(it);
    }

    var entry = {
      id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      title: title,
      summary: summary,
      savedAt: Date.now(),
      fileName: fileName,
      photos: Array.isArray(meta.photos) ? meta.photos : [],
      circuit: circuit
    };

    filtered.unshift(entry);
    if (filtered.length > MAX_HISTORY) filtered = filtered.slice(0, MAX_HISTORY);
    saveHistory(filtered);
    return entry;
  }

  function deleteHistoryEntry(id) {
    var list = loadHistory().filter(function (item) { return item && item.id !== id; });
    saveHistory(list);
    if (state.activeHistoryId === id) state.activeHistoryId = null;
    renderHistoryList();
  }

  function clearHistory() {
    saveHistory([]);
    state.activeHistoryId = null;
    renderHistoryList();
    toast('Deney geçmişi temizlendi.', 'info');
  }

  function formatShortDate(ts) {
    var d = new Date(Number(ts) || Date.now());
    return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function hasStages(c) {
    return !!(c && Array.isArray(c.stages) && c.stages.length > 1);
  }

  function stageDisplayCircuit(c, idx) {
    var st = c.stages[idx] || c.stages[0];
    var sc = st.circuit || {};
    var out = {};
    for (var k in sc) if (Object.prototype.hasOwnProperty.call(sc, k)) out[k] = sc[k];
    out.title = st.title || sc.title || c.title;
    out.summary = st.description || sc.summary || c.summary;
    out.code = st.code || sc.code || c.code || '';
    out.stages = [];
    function hasNonCorePart(list) {
      return Array.isArray(list) && list.some(function (comp) {
        var t = comp && comp.type;
        return t && t !== 'pic16f887' && t !== 'pickit3';
      });
    }
    if (!hasNonCorePart(out.components) && hasNonCorePart(c.components)) {
      out.components = c.components;
      out.connections = c.connections;
    }
    var missingConfWarn = Array.isArray(out.warnings) && out.warnings.some(function (w) {
      return String(w).indexOf('Model güven skoru (confidence) vermedi') >= 0;
    });
    if (isFinite(c.confidence)) {
      if (!isFinite(sc.confidence) || missingConfWarn) {
        out.confidence = c.confidence;
      } else if (sc.confidence < c.confidence) {
        out.confidence = sc.confidence;
      }
      if (Array.isArray(out.warnings)) {
        out.warnings = out.warnings.filter(function (w) {
          return String(w).indexOf('Model güven skoru (confidence) vermedi') < 0;
        });
      }
    }
    return out;
  }

  function loadFromHistory(item, stageIndex) {
    if (!item || !item.circuit || state.fatal) return false;
    try {
      var circuit = MicroLab.vision && typeof MicroLab.vision.normalize === 'function'
        ? MicroLab.vision.normalize(item.circuit)
        : item.circuit;
      var idx = 0;
      if (hasStages(circuit)) {
        idx = Math.max(0, Math.min(circuit.stages.length - 1, parseInt(stageIndex, 10) || 0));
        circuit = stageDisplayCircuit(circuit, idx);
      }
      state.activeStageIndex = idx;
      var layout = MicroLab.autoPlacer.plan(circuit);
      if (!layout || !Array.isArray(layout.parts) || !layout.parts.length) {
        throw new Error('Yerleşim verisi oluşturulamadı.');
      }
      state.activeHistoryId = item.id;
      if (state.scene) {
        state.scene.showCircuit(layout, circuit);
        state.scene.setAutoRotate(state.autoRotate);
      }
      var histPhotos = normalizePhotoItems(item.photos, item.photo, item.fileName || item.title);
      var histPrimary = firstImagePhoto(histPhotos) || (histPhotos[0] ? histPhotos[0].dataUrl : null);
      state.layout = layout;
      state.circuit = circuit;
      state.photoDataUrl = histPrimary;
      state.photoItems = histPhotos;
      state.demo = null;
      state.mode = 'history';
      state.selectedPartId = null;
      state.lastError = null;
      hideError();
      renderPanel(layout, circuit, { mode: 'history', photo: histPrimary, photos: histPhotos });
      initSimulationForCircuit(circuit);
      initTinkerState(layout, circuit);
      showDropzone(false);
      renderHistoryList();
      return true;
    } catch (error) {
      toast('Geçmiş deney yüklenemedi: ' + errorMessage(error), 'error');
      return false;
    }
  }

  function renderHistoryList() {
    if (!els.historySection || !els.historyList) return;
    var list = loadHistory();
    while (els.historyList.firstChild) els.historyList.removeChild(els.historyList.firstChild);

    if (!list.length) {
      els.historySection.hidden = true;
      if (els.historyCount) els.historyCount.textContent = '0';
      return;
    }

    els.historySection.hidden = false;
    if (els.historyCount) els.historyCount.textContent = String(list.length);

    list.forEach(function (item) {
      if (!item || !item.id) return;
      var li = document.createElement('li');
      var multi = !!(item.circuit && Array.isArray(item.circuit.stages) && item.circuit.stages.length > 1);
      li.className = 'history-item' + (multi ? ' has-stages' : '') +
        (item.id === state.activeHistoryId ? ' is-active' : '');
      li.setAttribute('tabindex', '0');
      li.setAttribute('role', 'button');

      var main = document.createElement('span');
      main.className = 'history-item-main';

      var titleEl = document.createElement('span');
      titleEl.className = 'history-item-title';
      titleEl.textContent = item.title || 'Deney Devresi';

      var compCount = item.circuit && Array.isArray(item.circuit.components) ? item.circuit.components.length : 0;
      var metaEl = document.createElement('span');
      metaEl.className = 'history-item-meta';
      metaEl.textContent = formatShortDate(item.savedAt) + (compCount ? ' · ' + compCount + ' bileşen' : '') +
        (multi ? ' · ' + item.circuit.stages.length + ' aşama' : '');

      main.appendChild(titleEl);
      main.appendChild(metaEl);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'history-delete-btn';
      delBtn.title = 'Geçmişten sil';
      delBtn.setAttribute('aria-label', (item.title || 'Deney') + ' kaydını sil');
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        deleteHistoryEntry(item.id);
      });

      li.addEventListener('click', function () {
        loadFromHistory(item);
      });
      li.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          loadFromHistory(item);
        }
      });

      if (multi) {
        var head = document.createElement('div');
        head.className = 'history-item-head';
        head.appendChild(main);
        head.appendChild(delBtn);
        li.appendChild(head);

        var ul = document.createElement('ul');
        ul.className = 'history-stages';
        item.circuit.stages.forEach(function (st, stageIdx) {
          var sli = document.createElement('li');
          var active = item.id === state.activeHistoryId && stageIdx === state.activeStageIndex;
          sli.className = 'history-stage-item' + (active ? ' is-active' : '');
          sli.setAttribute('role', 'button');
          sli.setAttribute('tabindex', '0');
          var badge = document.createElement('span');
          badge.className = 'history-stage-badge';
          badge.textContent = (stageIdx + 1) + '. Aşama';
          var label = document.createElement('span');
          label.className = 'history-stage-label';
          var full = String((st && (st.title || st.description)) || '');
          label.textContent = full.replace(/^\s*\d+\s*\.\s*Aşama\s*[—–:\-]*\s*/i, '');
          sli.title = full;
          sli.appendChild(badge);
          sli.appendChild(label);
          sli.addEventListener('click', function (e) {
            e.stopPropagation();
            loadFromHistory(item, stageIdx);
          });
          sli.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              loadFromHistory(item, stageIdx);
            }
          });
          ul.appendChild(sli);
        });
        li.appendChild(ul);
      } else {
        li.appendChild(main);
        li.appendChild(delBtn);
      }
      els.historyList.appendChild(li);
    });
  }

  function renderCircuit(layout, circuit, options) {
    options = options || {};

    if (!layout || !Array.isArray(layout.parts) || !layout.parts.length) {
      throw new Error('Yerleşim verisi boş; 3D sahne kurulamadı.');
    }

    var sceneError = null;
    if (state.scene) {
      try {
        state.scene.showCircuit(layout, circuit);
        state.scene.setAutoRotate(state.autoRotate);
      } catch (error) {
        sceneError = error;
        if (window.console && window.console.error) window.console.error('[MicroLab] Sahne kurulamadı', error);
      }
    }

    var resolvedPhotos = normalizePhotoItems(options.photos, options.photo, circuit && circuit.title);
    state.layout = layout;
    state.circuit = circuit || {};
    state.photoItems = resolvedPhotos;
    state.photoDataUrl = options.photo || firstImagePhoto(resolvedPhotos) || (resolvedPhotos[0] ? resolvedPhotos[0].dataUrl : null);
    state.demo = options.demo || null;
    state.mode = options.mode || (options.demo ? 'demo' : 'vision');
    state.selectedPartId = null;
    state.lastError = null;

    hideError();
    renderPanel(layout, state.circuit, options);
    initSimulationForCircuit(state.circuit);
    initTinkerState(layout, state.circuit);
    showDropzone(false);

    if (sceneError) {
      toast('3D sahne kurulurken bir sorun oluştu: ' + errorMessage(sceneError, 'bilinmeyen hata'), 'error');
    }

    return true;
  }

  /* =========================================================
   * 8) SOL PANEL
   * =========================================================*/

  function errorMessage(error, fallback) {
    if (error) {
      var message = error.message != null ? String(error.message).trim() : String(error).trim();
      if (message) return message;
    }
    return fallback || 'Bilinmeyen bir hata oluştu.';
  }

  function formatBytes(bytes) {
    var value = Number(bytes);
    if (!isFinite(value) || value <= 0) return '0 KB';
    if (value >= 1024 * 1024) {
      return (value / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
    }
    if (value >= 1024) return Math.round(value / 1024) + ' KB';
    return value + ' B';
  }

  function normalizePhotoItems(photos, fallbackPhoto, fallbackName) {
    var out = [];
    if (Array.isArray(photos) && photos.length) {
      for (var i = 0; i < photos.length; i++) {
        var it = photos[i];
        if (!it || typeof it.dataUrl !== 'string' || !it.dataUrl) continue;
        out.push({
          name: it.name ? String(it.name) : ('Föy ' + (out.length + 1)),
          dataUrl: it.dataUrl,
          isPdf: it.isPdf !== undefined ? !!it.isPdf : it.dataUrl.indexOf('data:application/pdf') === 0
        });
      }
      if (out.length) return out;
    }
    if (typeof fallbackPhoto === 'string' && fallbackPhoto) {
      out.push({
        name: fallbackName ? String(fallbackName) : 'Deney Föyü',
        dataUrl: fallbackPhoto,
        isPdf: fallbackPhoto.indexOf('data:application/pdf') === 0
      });
    }
    return out;
  }

  function firstImagePhoto(items) {
    if (!Array.isArray(items)) return null;
    for (var i = 0; i < items.length; i++) {
      if (items[i] && !items[i].isPdf && items[i].dataUrl) return items[i].dataUrl;
    }
    return null;
  }

  function openSheetLightbox(index) {
    if (!els.sheetLightbox || !state.photoItems || !state.photoItems.length) return;
    var len = state.photoItems.length;
    var idx = ((parseInt(index, 10) || 0) % len + len) % len;
    var item = state.photoItems[idx];
    state.lightboxIndex = idx;

    if (els.sheetLightboxName) els.sheetLightboxName.textContent = item.name || ('Föy ' + (idx + 1));
    if (els.sheetLightboxCount) els.sheetLightboxCount.textContent = (idx + 1) + ' / ' + len;

    if (item.isPdf) {
      if (els.sheetLightboxImg) {
        els.sheetLightboxImg.hidden = true;
        els.sheetLightboxImg.removeAttribute('src');
      }
      if (els.sheetLightboxPdf) els.sheetLightboxPdf.hidden = false;
      if (els.sheetLightboxPdfName) els.sheetLightboxPdfName.textContent = item.name || 'PDF Dosyası';
    } else {
      if (els.sheetLightboxPdf) els.sheetLightboxPdf.hidden = true;
      if (els.sheetLightboxImg) {
        els.sheetLightboxImg.hidden = false;
        els.sheetLightboxImg.src = item.dataUrl;
        els.sheetLightboxImg.alt = item.name || 'Deney föyü büyük görünüm';
      }
    }

    if (els.sheetLightboxPrev) els.sheetLightboxPrev.hidden = len <= 1;
    if (els.sheetLightboxNext) els.sheetLightboxNext.hidden = len <= 1;

    if (els.sheetLightboxThumbs) {
      while (els.sheetLightboxThumbs.firstChild) {
        els.sheetLightboxThumbs.removeChild(els.sheetLightboxThumbs.firstChild);
      }
      els.sheetLightboxThumbs.hidden = len <= 1;
      if (len > 1) {
        for (var i = 0; i < len; i++) {
          (function (thumbIdx, thumbItem) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sheet-lightbox-thumb' + (thumbIdx === idx ? ' is-active' : '');
            btn.title = thumbItem.name || ('Föy ' + (thumbIdx + 1));
            btn.setAttribute('aria-label', (thumbItem.name || ('Föy ' + (thumbIdx + 1))) + ' dosyasını göster');
            if (thumbItem.isPdf) {
              btn.textContent = 'PDF';
            } else {
              var img = document.createElement('img');
              img.src = thumbItem.dataUrl;
              img.alt = thumbItem.name || ('Föy ' + (thumbIdx + 1));
              btn.appendChild(img);
            }
            btn.addEventListener('click', function () {
              openSheetLightbox(thumbIdx);
            });
            els.sheetLightboxThumbs.appendChild(btn);
          })(i, state.photoItems[i]);
        }
      }
    }

    if (els.sheetLightbox.hidden) {
      state.previousFocus = document.activeElement;
      els.sheetLightbox.hidden = false;
      if (els.sheetLightboxClose) els.sheetLightboxClose.focus();
    }
  }

  function closeSheetLightbox() {
    if (!els.sheetLightbox || els.sheetLightbox.hidden) return;
    els.sheetLightbox.hidden = true;
    var prev = state.previousFocus;
    state.previousFocus = null;
    if (prev && typeof prev.focus === 'function') {
      try { prev.focus(); } catch (e) { /* yoksay */ }
    }
  }

  function renderPanel(layout, circuit, options) {
    if (!els.panelContent) return;

    options = options || {};
    circuit = circuit || {};

    var parts = Array.isArray(layout && layout.parts) ? layout.parts : [];
    var title = circuit.title || (layout && layout.circuitTitle) || 'Otomatik devre';
    var summary = circuit.summary || 'Bileşenler bağlantı şemasına göre breadboard üzerine yerleştirildi.';
    var photoItems = normalizePhotoItems(options.photos, options.photo, title);
    state.photoItems = photoItems;
    var firstImg = firstImagePhoto(photoItems);
    var photo = firstImg || options.photo || (photoItems[0] ? photoItems[0].dataUrl : null);
    var isPdf = !firstImg && photoItems.length > 0 && photoItems[0].isPdf;
    var isDemo = options.mode === 'demo';

    if (els.panelPhotoWrap) {
      els.panelPhotoWrap.hidden = photoItems.length === 0;
      els.panelPhotoWrap.classList.toggle('is-pdf-only', isPdf);
      if (firstImg && els.panelPhoto) {
        els.panelPhoto.hidden = false;
        els.panelPhoto.src = firstImg;
        els.panelPhoto.alt = isDemo ? 'Demo deney föyü görseli' : 'Analiz edilen deney föyü fotoğrafı';
      } else if (els.panelPhoto) {
        els.panelPhoto.hidden = true;
        els.panelPhoto.removeAttribute('src');
      }
    }
    if (els.photoBadge) {
      els.photoBadge.textContent = photoItems.length > 1
        ? ('FÖY · ' + photoItems.length + ' dosya')
        : (isDemo ? 'DEMO' : (isPdf ? 'PDF' : 'FÖY'));
    }
    if (els.panelKicker) els.panelKicker.textContent = isDemo ? 'DEMO DEVRE' : (isPdf ? 'PDF DENEY FÖYÜ YÜKLENDİ' : 'OTOMATİK YERLEŞİM');
    if (els.circuitTitle) els.circuitTitle.textContent = title;
    if (els.circuitSummary) els.circuitSummary.textContent = summary;

    var hasConfidence = circuit.confidence !== null && circuit.confidence !== undefined &&
      isFinite(Number(circuit.confidence));
    if (els.confidenceRow) els.confidenceRow.hidden = !hasConfidence;
    if (hasConfidence) {
      var confidence = Math.max(0, Math.min(1, Number(circuit.confidence)));
      var confidencePercent = Math.round(confidence * 100);
      if (els.confidenceBar) els.confidenceBar.style.width = confidencePercent + '%';
      if (els.confidenceValue) els.confidenceValue.textContent = confidencePercent + '%';
      if (els.confidenceTrack) els.confidenceTrack.setAttribute('aria-valuenow', String(confidencePercent));
      if (els.confidenceRow) {
        els.confidenceRow.classList.toggle('is-low', confidencePercent < 45);
        els.confidenceRow.classList.toggle('is-mid', confidencePercent >= 45 && confidencePercent < 72);
      }
    }

    /* ---- Bileşenler ---- */
    if (els.componentList) {
      while (els.componentList.firstChild) els.componentList.removeChild(els.componentList.firstChild);

      for (var i = 0; i < parts.length; i++) {
        var part = parts[i] || {};
        var meta = TYPE_META[part.type] || TYPE_META.generic;
        var ref = part.ref || part.id || ('P' + (i + 1));
        var valueText = partValueText(part);
        var normLbl = function (s) { return String(s || '').toLowerCase().replace(/[×x\s-]+/g, ''); };
        var typeText = part.label && part.label !== ref && normLbl(part.label) !== normLbl(meta.label)
          ? String(part.label) + ' · ' + meta.label
          : meta.label;
        var pinCount = part.pins && part.pins.length
          ? part.pins.length
          : (part.terminals && part.terminals.length ? part.terminals.length : 0);
        var pinText = pinCount ? pinCount + (part.pins && part.pins.length ? ' pin' : ' uç') : '';
        if (valueText && pinText && normLbl(valueText) === normLbl(pinText)) valueText = '';

        var item = document.createElement('li');
        item.className = 'component-item';
        item.setAttribute('data-part-id', part.id || ref);
        item.setAttribute('tabindex', '0');
        item.setAttribute('role', 'button');
        item.setAttribute('aria-pressed', 'false');
        item.setAttribute('aria-label', ref + ', ' + meta.label + ', 3D sahnede göster');
        item.style.setProperty('--type-color', meta.color);

        var icon = document.createElement('span');
        icon.className = 'component-icon';
        icon.innerHTML = iconMarkup(meta.icon, 19);

        var main = document.createElement('span');
        main.className = 'component-main';

        var line = document.createElement('span');
        line.className = 'component-line';

        var refEl = document.createElement('b');
        refEl.textContent = ref;
        line.appendChild(refEl);

        if (valueText) {
          var valueEl = document.createElement('span');
          valueEl.className = 'component-value';
          valueEl.textContent = valueText;
          line.appendChild(valueEl);
        }

        var typeEl = document.createElement('span');
        typeEl.className = 'component-type';
        typeEl.textContent = typeText;

        var metaEl = document.createElement('span');
        metaEl.className = 'component-meta';
        metaEl.textContent = gridText(part, layout);

        main.appendChild(line);
        main.appendChild(typeEl);
        main.appendChild(metaEl);

        item.appendChild(icon);
        item.appendChild(main);

        if (pinText) {
          var pins = document.createElement('span');
          pins.className = 'component-pins';
          pins.textContent = pinText;
          item.appendChild(pins);
        }

        els.componentList.appendChild(item);
      }
    }
    if (els.componentCount) els.componentCount.textContent = String(parts.length);

    /* ---- Adımlar ---- */
    var steps = Array.isArray(layout && layout.steps) ? layout.steps : [];
    if (els.stepList) {
      while (els.stepList.firstChild) els.stepList.removeChild(els.stepList.firstChild);

      for (var s = 0; s < steps.length; s++) {
        var step = steps[s] || {};
        var stepItem = document.createElement('li');

        var num = document.createElement('span');
        num.className = 'step-num';
        num.textContent = (s < 9 ? '0' : '') + (s + 1);

        var stepIcon = document.createElement('span');
        stepIcon.className = 'step-icon';
        stepIcon.innerHTML = iconMarkup(step.icon || 'info', 18);

        var body = document.createElement('span');
        body.className = 'step-body';

        var stepTitle = document.createElement('strong');
        stepTitle.textContent = step.title || ('Adım ' + (s + 1));
        body.appendChild(stepTitle);

        if (step.detail) {
          var detail = document.createElement('span');
          detail.textContent = step.detail;
          body.appendChild(detail);
        }

        stepItem.appendChild(num);
        stepItem.appendChild(stepIcon);
        stepItem.appendChild(body);
        els.stepList.appendChild(stepItem);
      }
    }
    if (els.stepCount) els.stepCount.textContent = String(steps.length);

    /* ---- İstatistik ---- */
    var stats = (layout && layout.stats) || {};
    var statComponents = stats.components !== undefined ? stats.components : parts.length;
    var statWires = stats.wires !== undefined ? stats.wires : ((layout && layout.cables) || []).length;
    var statHoles = stats.usedHoles !== undefined ? stats.usedHoles : 0;
    var statNets = stats.nets !== undefined ? stats.nets : 0;

    if (els.statComponents) els.statComponents.textContent = String(statComponents);
    if (els.statWires) els.statWires.textContent = String(statWires);
    if (els.statHoles) els.statHoles.textContent = String(statHoles);
    if (els.statNets) els.statNets.textContent = String(statNets);

    if (els.conflictPill) {
      var conflicts = stats.conflicts !== undefined ? Number(stats.conflicts) : 0;
      els.conflictPill.classList.remove('ok', 'warn', 'bad');
      if (conflicts > 0) {
        els.conflictPill.classList.add('bad');
        els.conflictPill.textContent = conflicts + ' çakışma';
      } else {
        els.conflictPill.classList.add('ok');
        els.conflictPill.textContent = '0 çakışma';
      }
    }

    /* ---- Uyarılar ---- */
    var warningTexts = [];
    var seenWarnings = {};
    function addWarning(value) {
      var text = value == null ? '' : String(value).trim();
      if (!text) return;
      var key = text.toLowerCase();
      if (seenWarnings[key]) return;
      seenWarnings[key] = true;
      warningTexts.push(text);
    }
    var layoutWarnings = layout && Array.isArray(layout.warnings) ? layout.warnings : [];
    var circuitWarnings = Array.isArray(circuit.warnings) ? circuit.warnings : [];
    for (var lw = 0; lw < layoutWarnings.length; lw++) addWarning(layoutWarnings[lw]);
    for (var cw = 0; cw < circuitWarnings.length; cw++) addWarning(circuitWarnings[cw]);

    if (els.warningList) {
      while (els.warningList.firstChild) els.warningList.removeChild(els.warningList.firstChild);
      for (var wi = 0; wi < warningTexts.length; wi++) {
        var warning = document.createElement('li');
        warning.textContent = warningTexts[wi];
        els.warningList.appendChild(warning);
      }
    }
    if (els.warningsSection) els.warningsSection.hidden = warningTexts.length === 0;
    if (els.warningCount) els.warningCount.textContent = String(warningTexts.length);

    /* ---- Alt bilgi ---- */
    if (els.panelMode) els.panelMode.textContent = isDemo ? 'demo' : 'vision';
    if (els.panelVersion) {
      var version = MicroLab.autoPlacer && MicroLab.autoPlacer.version ? String(MicroLab.autoPlacer.version) : '1.0.0';
      els.panelVersion.textContent = version.charAt(0) === 'v' ? version : 'v' + version;
    }

    if (els.panelEmpty) els.panelEmpty.hidden = true;
    if (els.errorCard) els.errorCard.hidden = true;
    els.panelContent.hidden = false;
    state.lastError = null;

    if (els.panelScroll) els.panelScroll.scrollTop = 0;
    applySelectionDom();
  }

  function partValueText(part) {
    if (!part) return '';
    var value = part.value !== null && part.value !== undefined ? String(part.value).trim() : '';
    if (value) {
      var unit = normalizeUnit(part.unit);
      return value + (unit ? ' ' + unit : '');
    }
    if (part.type === 'lcd16x2') return '16×2';
    if (part.type === 'pic16f887') return '40 pin';
    if (part.type === 'led') return colorLabel(part.color || (part.props && part.props.hex));
    if (part.type === 'crystal' && part.props && part.props.frequency) return String(part.props.frequency);
    if (part.type === 'capacitor' && part.props && part.props.capacitance) return String(part.props.capacitance);
    return '';
  }

  function normalizeUnit(unit) {
    if (!unit) return '';
    var map = {
      ohm: 'Ω', ohms: 'Ω', 'Ω': 'Ω', kohm: 'kΩ', kohms: 'kΩ',
      uf: 'µF', 'µf': 'µF', nf: 'nF', pf: 'pF',
      mhz: 'MHz', khz: 'kHz', hz: 'Hz',
      v: 'V', mv: 'mV', ma: 'mA', ua: 'µA'
    };
    var key = String(unit).toLowerCase();
    return map[key] || String(unit);
  }

  function colorLabel(value) {
    if (!value) return '';
    var text = String(value).trim();
    var names = {
      red: 'Kırmızı', green: 'Yeşil', blue: 'Mavi', yellow: 'Sarı',
      white: 'Beyaz', orange: 'Turuncu', amber: 'Amber', purple: 'Mor'
    };
    var key = text.toLowerCase();
    if (names[key]) return names[key];
    return text.charAt(0) === '#' ? '' : text;
  }

  function gridText(part, layout) {
    var grid = part && part.grid;
    if (!grid) return '';

    var rows = layout && layout.board && Array.isArray(layout.board.rows)
      ? layout.board.rows
      : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    var width = Number(grid.width) || 1;
    var height = Number(grid.height) || 1;
    var rowIndex = rows.indexOf(grid.row);
    var endRow = rowIndex >= 0 ? rows[Math.min(rows.length - 1, rowIndex + height - 1)] : grid.row;
    var start = String(grid.row) + grid.col;
    var end = String(endRow) + (Number(grid.col) + width - 1);

    return start + (start === end ? '' : '–' + end) + ' · ' + (width * height) + ' delik';
  }

  /* =========================================================
   * 9) SEÇİM
   * =========================================================*/

  function selectComponent(partId, focusScene) {
    var id = partId ? String(partId) : null;

    if (id && state.layout && Array.isArray(state.layout.parts)) {
      var exists = false;
      for (var i = 0; i < state.layout.parts.length; i++) {
        if (String(state.layout.parts[i].id) === id) {
          exists = true;
          break;
        }
      }
      if (!exists) id = null;
    }

    state.selectedPartId = id;
    if (id) state.selectedCable = null;
    applySelectionDom();
    renderTinkerBar();

    if (!id) return;

    if (focusScene && state.scene && typeof state.scene.focusPart === 'function') {
      try { state.scene.focusPart(id); } catch (error) { /* yoksay */ }
    }

    if (els.componentList) {
      var active = els.componentList.querySelector('.component-item.is-active');
      if (active && active.scrollIntoView) {
        try { active.scrollIntoView({ block: 'nearest' }); } catch (error) { /* yoksay */ }
      }
    }
  }

  function applySelectionDom() {
    if (!els.componentList) return;
    var items = els.componentList.querySelectorAll('.component-item');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var isActive = !!state.selectedPartId && item.getAttribute('data-part-id') === state.selectedPartId;
      item.classList.toggle('is-active', isActive);
      item.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  /* =========================================================
   * 10) ARAYÜZ DURUMLARI
   * =========================================================*/

  function updateAutoRotateButton(enabled) {
    if (!els.autoRotateBtn) return;
    els.autoRotateBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    els.autoRotateBtn.classList.toggle('is-active', !!enabled);
    els.autoRotateBtn.title = enabled ? 'Otomatik döndürmeyi kapat (A)' : 'Otomatik döndürmeyi aç (A)';
  }

  function setEmptyState() {
    if (els.panelEmpty) els.panelEmpty.hidden = false;
    if (els.panelContent) els.panelContent.hidden = true;
    if (els.errorCard) els.errorCard.hidden = true;

    if (els.componentList) {
      while (els.componentList.firstChild) els.componentList.removeChild(els.componentList.firstChild);
    }
    if (els.stepList) {
      while (els.stepList.firstChild) els.stepList.removeChild(els.stepList.firstChild);
    }
    if (els.warningList) {
      while (els.warningList.firstChild) els.warningList.removeChild(els.warningList.firstChild);
    }
    if (els.warningsSection) els.warningsSection.hidden = true;
    if (els.componentCount) els.componentCount.textContent = '0';
    if (els.stepCount) els.stepCount.textContent = '0';
    if (els.warningCount) els.warningCount.textContent = '0';

    state.selectedPartId = null;
    state.selectedCable = null;
    state.currentCircuit = null;
    state.originalLayout = null;
    state.editedLayout = null;
    state.layoutUndoStack = [];
    state.tinkerHint = '';
    if (els.tinkerTools) els.tinkerTools.hidden = true;
    if (els.tinkerBar) els.tinkerBar.hidden = true;
    if (els.unpluggedTray) els.unpluggedTray.hidden = true;
  }

  /* =========================================================
   * 10b) BREADBOARD KURCALAMA (TINKER) AKIŞI
   * =========================================================*/

  var MAX_TINKER_UNDO = 30;

  function getSolver() {
    return MicroLab.breadboardSolver || null;
  }

  function findPartInLayout(layout, partId) {
    if (!layout || !Array.isArray(layout.parts) || !partId) return null;
    for (var i = 0; i < layout.parts.length; i++) {
      if (layout.parts[i] && String(layout.parts[i].id) === String(partId)) return layout.parts[i];
    }
    return null;
  }

  function findCableInLayout(layout, cableId) {
    if (!layout || !Array.isArray(layout.cables) || !cableId) return null;
    for (var i = 0; i < layout.cables.length; i++) {
      if (layout.cables[i] && String(layout.cables[i].id) === String(cableId)) return layout.cables[i];
    }
    return null;
  }

  function initTinkerState(layout, circuit) {
    var solver = getSolver();
    state.currentCircuit = circuit || {};
    state.originalLayout = solver && solver.cloneLayout ? solver.cloneLayout(layout) : layout;
    state.editedLayout = solver && solver.cloneLayout ? solver.cloneLayout(layout) : layout;
    state.layoutUndoStack = [];
    state.selectedCable = null;
    state.tinkerHint = '';
    if (els.tinkerTools) els.tinkerTools.hidden = !layout;
    updateTinkerUi();
  }

  function setTinkerHint(text) {
    state.tinkerHint = text || '';
    if (els.addCableBtn) {
      els.addCableBtn.classList.toggle(
        'is-active',
        state.tinkerHint.indexOf('Başlangıç deliğine') === 0 || state.tinkerHint.indexOf('Bitiş deliğine') === 0
      );
    }
    renderTinkerBar();
  }

  function cancelTinkerMode() {
    if (state.scene && typeof state.scene.cancelEdit === 'function') {
      state.scene.cancelEdit();
    }
    state.tinkerHint = '';
    state.selectedCable = null;
    if (els.addCableBtn) els.addCableBtn.classList.remove('is-active');
    renderTinkerBar();
  }

  function isLayoutModified() {
    if (!state.originalLayout || !state.editedLayout) return false;
    if (state.layoutUndoStack.length > 0) return true;
    try {
      return JSON.stringify(state.originalLayout) !== JSON.stringify(state.editedLayout);
    } catch (e) {
      return false;
    }
  }

  function updateTinkerStats(layout, liveCircuit) {
    var parts = (layout && Array.isArray(layout.parts)) ? layout.parts : [];
    var cables = (layout && Array.isArray(layout.cables)) ? layout.cables : [];
    var activeParts = 0;
    var activeWires = 0;
    var holeSet = {};
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p.unplugged) continue;
      activeParts++;
      var items = (Array.isArray(p.pins) && p.pins.length) ? p.pins : (Array.isArray(p.terminals) ? p.terminals : []);
      for (var k = 0; k < items.length; k++) {
        if (items[k] && items[k].hole) holeSet[items[k].hole] = true;
      }
    }
    for (var c = 0; c < cables.length; c++) {
      var cb = cables[c];
      if (!cb || cb.unplugged) continue;
      activeWires++;
      if (cb.from && cb.from.hole) holeSet[cb.from.hole] = true;
      if (cb.to && cb.to.hole) holeSet[cb.to.hole] = true;
    }
    if (els.statComponents) els.statComponents.textContent = String(activeParts);
    if (els.statWires) els.statWires.textContent = String(activeWires);
    if (els.statHoles) els.statHoles.textContent = String(Object.keys(holeSet).length);
    if (els.statNets && liveCircuit && liveCircuit.netCount != null) {
      els.statNets.textContent = String(liveCircuit.netCount);
    }
  }

  function applyEditedLayout(nextLayout, pushUndo) {
    if (!nextLayout) return;
    var solver = getSolver();
    if (pushUndo && state.editedLayout) {
      var prevCopy = solver && solver.cloneLayout ? solver.cloneLayout(state.editedLayout) : state.editedLayout;
      state.layoutUndoStack.push(prevCopy);
      if (state.layoutUndoStack.length > MAX_TINKER_UNDO) {
        state.layoutUndoStack.shift();
      }
    }

    state.editedLayout = nextLayout;
    state.layout = nextLayout;
    state.tinkerHint = '';
    if (els.addCableBtn) els.addCableBtn.classList.remove('is-active');

    if (state.scene && typeof state.scene.updateLayoutInPlace === 'function') {
      state.scene.updateLayoutInPlace(state.editedLayout);
    }

    var liveCircuit = (solver && typeof solver.extractCircuit === 'function')
      ? solver.extractCircuit(state.currentCircuit, state.editedLayout)
      : state.currentCircuit;

    if (state.simSession && typeof state.simSession.updateCircuit === 'function') {
      state.simSession.updateCircuit(liveCircuit);
    }

    if (state.selectedPartId) {
      var sp = findPartInLayout(state.editedLayout, state.selectedPartId);
      if (!sp || sp.unplugged) {
        state.selectedPartId = null;
        applySelectionDom();
      }
    }
    if (state.selectedCable) {
      var sc = findCableInLayout(state.editedLayout, state.selectedCable.cableId);
      if (!sc || sc.unplugged) state.selectedCable = null;
      else state.selectedCable.cable = sc;
    }

    updateTinkerStats(state.editedLayout, liveCircuit);
    updateTinkerUi();
  }

  function handleSceneLayoutEdit(payload) {
    var solver = getSolver();
    if (!payload || !solver || !state.editedLayout) return;

    if (payload.type === 'add-cable-start-picked' && payload.fromHole) {
      setTinkerHint('Bitiş deliğine tıklayın (' + payload.fromHole + ' → ...) · ESC iptal');
      return;
    }

    var base = state.editedLayout;
    var next = null;

    if (payload.type === 'move-part' && payload.partId && payload.targetHole) {
      next = solver.movePart(base, payload.partId, payload.targetHole);
    } else if (payload.type === 'move-cable-end' && payload.cableId && payload.endKey && payload.targetHole) {
      next = solver.moveCableEnd(base, payload.cableId, payload.endKey, payload.targetHole);
    } else if (payload.type === 'move-cable-whole' && payload.cableId) {
      next = solver.moveWholeCable(base, payload.cableId, payload.deltaCol, payload.deltaRow);
    } else if (payload.type === 'stretch-resistor-leg' && payload.partId && payload.targetHole) {
      next = solver.moveResistorLeg(base, payload.partId, payload.legIndex, payload.targetHole);
    } else if (payload.type === 'add-cable' && payload.fromHole && payload.toHole) {
      var res = solver.addCable(base, payload.fromHole, payload.toHole, {
        color: payload.color || state.activeCableColor
      });
      if (res && res.ok && res.layout) next = res.layout;
    }

    setTinkerHint('');
    if (next) applyEditedLayout(next, true);
    else toast('Bu deliğe yerleştirilemedi (çakışma veya geçersiz konum).', 'error');
  }

  function restorePartToOriginal(partId) {
    var solver = getSolver();
    if (!solver || !state.originalLayout || !state.editedLayout) return;
    var orig = findPartInLayout(state.originalLayout, partId);
    if (!orig) return;
    var next = solver.cloneLayout(state.editedLayout);
    for (var i = 0; i < next.parts.length; i++) {
      if (next.parts[i] && String(next.parts[i].id) === String(partId)) {
        next.parts[i] = solver.cloneLayout(orig);
        break;
      }
    }
    applyEditedLayout(next, true);
  }

  function replugCable(cableId) {
    var solver = getSolver();
    if (!solver || !state.editedLayout) return;
    var next = solver.cloneLayout(state.editedLayout);
    var cable = findCableInLayout(next, cableId);
    if (!cable) return;
    cable.unplugged = false;
    applyEditedLayout(next, true);
  }

  function makeTinkerButton(label, cls, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tinker-btn' + (cls ? ' ' + cls : '');
    btn.textContent = label;
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      onClick();
    });
    return btn;
  }

  function renderTinkerBar() {
    if (!els.tinkerBar || !els.tinkerBarLabel || !els.tinkerBarActions || !els.tinkerHint) return;
    while (els.tinkerBarActions.firstChild) els.tinkerBarActions.removeChild(els.tinkerBarActions.firstChild);

    var solver = getSolver();
    var part = state.selectedPartId ? findPartInLayout(state.editedLayout, state.selectedPartId) : null;
    if (part && (part.unplugged || String(part.type || '').toLowerCase() === 'pickit3')) part = null;
    var cable = (!part && state.selectedCable)
      ? findCableInLayout(state.editedLayout, state.selectedCable.cableId)
      : null;
    if (cable && cable.unplugged) cable = null;

    var hasHint = !!state.tinkerHint;
    if (!part && !cable && !hasHint) {
      els.tinkerBar.hidden = true;
      return;
    }

    els.tinkerBar.hidden = false;
    els.tinkerHint.textContent = state.tinkerHint;
    els.tinkerHint.hidden = !hasHint;

    if (part) {
      var meta = TYPE_META[part.type] || TYPE_META.generic;
      els.tinkerBarLabel.textContent = (part.ref || part.id) + ' · ' + meta.label;
      els.tinkerBarActions.appendChild(makeTinkerButton('Sök', 'tinker-btn--danger', function () {
        if (solver && state.editedLayout) applyEditedLayout(solver.unplugPart(state.editedLayout, part.id), true);
      }));
      els.tinkerBarActions.appendChild(makeTinkerButton('Taşı (1-pin)', 'tinker-btn--accent', function () {
        if (state.scene && state.scene.startMovePart) {
          state.scene.startMovePart(part.id);
          setTinkerHint('Hedef deliğe tıklayın · ESC iptal');
        }
      }));
      if (String(part.type || '').toLowerCase() === 'resistor') {
        els.tinkerBarActions.appendChild(makeTinkerButton('Bacak 1 Uzat', '', function () {
          if (state.scene && state.scene.startStretchResistorLeg) {
            state.scene.startStretchResistorLeg(part.id, 0);
            setTinkerHint('Bacak 1 için hedef deliğe tıklayın · ESC iptal');
          }
        }));
        els.tinkerBarActions.appendChild(makeTinkerButton('Bacak 2 Uzat', '', function () {
          if (state.scene && state.scene.startStretchResistorLeg) {
            state.scene.startStretchResistorLeg(part.id, 1);
            setTinkerHint('Bacak 2 için hedef deliğe tıklayın · ESC iptal');
          }
        }));
      }
      els.tinkerBarActions.appendChild(makeTinkerButton('Orijinal Yere Al', '', function () {
        restorePartToOriginal(part.id);
      }));
    } else if (cable) {
      var fromH = cable.from && cable.from.hole ? cable.from.hole : '?';
      var toH = cable.to && cable.to.hole ? cable.to.hole : '?';
      els.tinkerBarLabel.textContent = 'Kablo ' + fromH + ' → ' + toH;
      els.tinkerBarActions.appendChild(makeTinkerButton('Uç A Uzat', 'tinker-btn--accent', function () {
        if (state.scene && state.scene.startMoveCableEnd) {
          state.scene.startMoveCableEnd(cable.id, 'from');
          setTinkerHint('Uç A için hedef deliğe tıklayın · ESC iptal');
        }
      }));
      els.tinkerBarActions.appendChild(makeTinkerButton('Uç B Uzat', 'tinker-btn--accent', function () {
        if (state.scene && state.scene.startMoveCableEnd) {
          state.scene.startMoveCableEnd(cable.id, 'to');
          setTinkerHint('Uç B için hedef deliğe tıklayın · ESC iptal');
        }
      }));
      els.tinkerBarActions.appendChild(makeTinkerButton('Kabloyu Taşı', '', function () {
        if (state.scene && state.scene.startMoveWholeCable) {
          state.scene.startMoveWholeCable(cable.id);
          setTinkerHint('Kabloyu kaydırmak için hedef deliğe tıklayın · ESC iptal');
        }
      }));
      els.tinkerBarActions.appendChild(makeTinkerButton('Kabloyu Sök', 'tinker-btn--danger', function () {
        if (solver && state.editedLayout) applyEditedLayout(solver.unplugCable(state.editedLayout, cable.id), true);
      }));
      if (cable.userAdded) {
        els.tinkerBarActions.appendChild(makeTinkerButton('Sil', 'tinker-btn--danger', function () {
          if (solver && state.editedLayout) applyEditedLayout(solver.removeCable(state.editedLayout, cable.id), true);
        }));
      }
    } else {
      els.tinkerBarLabel.textContent = 'Kablo Ekle';
    }
  }

  function renderUnpluggedTray() {
    if (!els.unpluggedTray || !els.unpluggedList) return;
    while (els.unpluggedList.firstChild) els.unpluggedList.removeChild(els.unpluggedList.firstChild);
    if (!state.editedLayout) {
      els.unpluggedTray.hidden = true;
      return;
    }

    var count = 0;
    var parts = Array.isArray(state.editedLayout.parts) ? state.editedLayout.parts : [];
    for (var i = 0; i < parts.length; i++) {
      (function (p) {
        if (!p || !p.unplugged) return;
        count++;
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'unplugged-chip';
        chip.textContent = '+ ' + (p.ref || p.id);
        chip.title = (p.ref || p.id) + ' parçasını tekrar yerleştir';
        chip.addEventListener('click', function () {
          if (state.scene && state.scene.startMovePart) {
            state.scene.startMovePart(p.id);
            setTinkerHint((p.ref || p.id) + ' için hedef deliğe tıklayın · ESC iptal');
          }
        });
        els.unpluggedList.appendChild(chip);
      })(parts[i]);
    }

    var cables = Array.isArray(state.editedLayout.cables) ? state.editedLayout.cables : [];
    for (var j = 0; j < cables.length; j++) {
      (function (c) {
        if (!c || !c.unplugged) return;
        count++;
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'unplugged-chip';
        var fromH = c.from && c.from.hole ? c.from.hole : '?';
        var toH = c.to && c.to.hole ? c.to.hole : '?';
        chip.textContent = '+ Kablo ' + fromH + '→' + toH;
        chip.title = 'Kabloyu eski yerine tak';
        chip.addEventListener('click', function () {
          replugCable(c.id);
        });
        els.unpluggedList.appendChild(chip);
      })(cables[j]);
    }

    els.unpluggedTray.hidden = count === 0;
  }

  function updateTinkerUi() {
    if (els.tinkerUndoBtn) els.tinkerUndoBtn.disabled = state.layoutUndoStack.length === 0;
    if (els.tinkerResetBtn) els.tinkerResetBtn.hidden = !isLayoutModified();
    renderUnpluggedTray();
    renderTinkerBar();
  }

  function bindTinkerEvents() {
    if (els.addCableBtn) {
      els.addCableBtn.addEventListener('click', function () {
        if (!state.scene || typeof state.scene.startAddCable !== 'function' || !state.editedLayout) return;
        state.selectedPartId = null;
        state.selectedCable = null;
        applySelectionDom();
        state.scene.startAddCable(state.activeCableColor);
        setTinkerHint('Başlangıç deliğine tıklayın · ESC iptal');
      });
    }

    if (els.colorSwatches && els.colorSwatches.length) {
      els.colorSwatches.forEach(function (sw) {
        sw.addEventListener('click', function () {
          var col = sw.getAttribute('data-color') || '#38bdf8';
          state.activeCableColor = col;
          els.colorSwatches.forEach(function (item) {
            item.classList.toggle('is-active', item === sw);
          });
          if (state.tinkerHint.indexOf('Başlangıç deliğine') === 0 && state.scene && state.scene.startAddCable) {
            state.scene.startAddCable(state.activeCableColor);
          }
        });
      });
    }

    if (els.tinkerUndoBtn) {
      els.tinkerUndoBtn.addEventListener('click', function () {
        undoTinkerLayout();
      });
    }

    if (els.tinkerResetBtn) {
      els.tinkerResetBtn.addEventListener('click', function () {
        var solver = getSolver();
        if (!state.originalLayout) return;
        var restored = solver && solver.cloneLayout ? solver.cloneLayout(state.originalLayout) : state.originalLayout;
        state.selectedPartId = null;
        state.selectedCable = null;
        applySelectionDom();
        // Reset goes onto undo stack so Ctrl+Z / Geri Al recovers accidental clicks
        applyEditedLayout(restored, true);
        toast('Board başlangıç düzenine döndü (Geri Al ile geri alınabilir).', 'info');
      });
    }
  }

  function showError(title, message, options) {
    options = options || {};
    state.lastError = {
      title: title || 'Hata',
      message: message || 'Bilinmeyen bir hata oluştu.'
    };

    if (els.panelEmpty) els.panelEmpty.hidden = true;
    if (els.panelContent) els.panelContent.hidden = true;
    if (els.errorCard) els.errorCard.hidden = false;
    if (els.errorTitle) els.errorTitle.textContent = state.lastError.title;
    if (els.errorText) els.errorText.textContent = state.lastError.message;

    if (els.errorRetryBtn) els.errorRetryBtn.hidden = options.retry === false;
    if (els.errorChooseBtn) els.errorChooseBtn.hidden = options.choose === false;
    if (els.errorSettingsBtn) els.errorSettingsBtn.hidden = !options.settings;

    if (els.panelScroll) els.panelScroll.scrollTop = 0;
  }

  function hideError() {
    if (els.errorCard) els.errorCard.hidden = true;
    state.lastError = null;
  }

  function showDropzone(show) {
    if (!els.dropzone) return;
    els.dropzone.hidden = !show;
    if (show) els.dropzone.classList.remove('is-dragover');
  }

  /* =========================================================
   * 11) YÜKLEME OVERLAY + İLERLEME
   * =========================================================*/

  function showLoading(options) {
    if (!els.loadingOverlay) return;

    options = options || {};

    if (els.loadingOverlay.hidden) {
      var active = document.activeElement;
      state.previousFocus = active && active !== document.body ? active : null;
    }

    if (els.loadingEyebrow) els.loadingEyebrow.textContent = options.eyebrow || 'VISION ANALİZİ';
    if (els.loadingTitle) els.loadingTitle.textContent = options.title || 'Föy taranıyor…';
    if (els.loadingText) els.loadingText.textContent = options.text || 'Görsel hazırlanıyor…';
    if (els.previewTag) els.previewTag.textContent = options.tag || 'FÖY';

    var hasImage = !!options.image;
    if (els.loadingPreview) els.loadingPreview.hidden = !hasImage;
    if (els.loadingPhoto) {
      if (hasImage) els.loadingPhoto.src = options.image;
      else els.loadingPhoto.removeAttribute('src');
    }

    els.loadingOverlay.hidden = false;
    els.loadingOverlay.setAttribute('aria-busy', 'true');

    setStage('read');
    setProgress(0, options.hint || 'Bu işlem 10–30 saniye sürebilir');

    if (els.cancelAnalysisBtn) {
      els.cancelAnalysisBtn.disabled = false;
      try { els.cancelAnalysisBtn.focus({ preventScroll: true }); } catch (error) { /* yoksay */ }
    }
  }

  function hideLoading() {
    if (!els.loadingOverlay) return;

    stopCreep();

    var focusInside = els.loadingOverlay.contains(document.activeElement);
    els.loadingOverlay.hidden = true;
    els.loadingOverlay.setAttribute('aria-busy', 'false');

    var target = state.previousFocus;
    state.previousFocus = null;
    if (focusInside && target && typeof target.focus === 'function') {
      try { target.focus({ preventScroll: true }); } catch (error) { /* yoksay */ }
    }
  }

  function setProgress(value, hint) {
    var percent = Number(value);
    if (!isFinite(percent)) percent = 0;
    percent = Math.max(0, Math.min(100, percent));
    state.progress = percent;

    if (els.progressBar) els.progressBar.style.width = percent + '%';
    if (els.progressPercent) els.progressPercent.textContent = Math.round(percent) + '%';
    if (els.progressTrack) els.progressTrack.setAttribute('aria-valuenow', String(Math.round(percent)));

    if (hint && els.progressHint) {
      var text = String(hint).trim();
      if (text) els.progressHint.textContent = text;
    }
  }

  function setStage(stage) {
    var order = ['read', 'vision', 'place', 'scene'];
    var current = order.indexOf(stage);
    if (current < 0) current = 0;

    for (var i = 0; i < els.loadingStageChips.length; i++) {
      var chip = els.loadingStageChips[i];
      var index = order.indexOf(chip.getAttribute('data-stage'));
      chip.classList.toggle('is-active', index === current);
      chip.classList.toggle('is-done', index >= 0 && index < current);
    }
  }

  function startCreep(ceiling) {
    stopCreep();
    var limit = isFinite(Number(ceiling)) ? Number(ceiling) : 92;

    state.progressTimer = window.setInterval(function () {
      if (state.progress >= limit) {
        stopCreep();
        return;
      }
      var step = limit - state.progress > 35 ? 2 : 1;
      setProgress(Math.min(limit, state.progress + step));
    }, 520);
  }

  function stopCreep() {
    if (state.progressTimer) {
      window.clearInterval(state.progressTimer);
      state.progressTimer = 0;
    }
  }

  /* =========================================================
   * 12) TOAST
   * =========================================================*/

  function toast(message, type, duration) {
    if (!els.toastHost) return;

    var kind = type === 'success' || type === 'error' ? type : 'info';
    var iconName = kind === 'success' ? 'success' : (kind === 'error' ? 'error' : 'info');
    var text = message == null ? '' : String(message);

    while (els.toastHost.children.length >= TOAST_LIMIT) {
      removeToast(els.toastHost.firstElementChild, true);
    }

    var node = document.createElement('div');
    node.className = 'toast toast--' + kind;
    node.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    var icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.innerHTML = iconMarkup(iconName, 18);

    var body = document.createElement('span');
    body.className = 'toast-message';
    body.textContent = text;

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Bildirimi kapat');
    close.innerHTML = iconMarkup('close', 14);
    close.addEventListener('click', function () { removeToast(node, false); });

    node.appendChild(icon);
    node.appendChild(body);
    node.appendChild(close);
    els.toastHost.appendChild(node);

    if (reducedMotion) {
      node.classList.add('is-visible');
    } else {
      window.requestAnimationFrame(function () { node.classList.add('is-visible'); });
    }

    var ms = Number(duration);
    if (!isFinite(ms) || ms <= 0) ms = kind === 'error' ? TOAST_ERROR_MS : TOAST_DEFAULT_MS;
    node._timer = window.setTimeout(function () { removeToast(node, false); }, ms);
  }

  function removeToast(node, immediate) {
    if (!node || !node.parentNode) return;

    if (node._timer) {
      window.clearTimeout(node._timer);
      node._timer = 0;
    }

    if (immediate) {
      node.parentNode.removeChild(node);
      return;
    }

    node.classList.remove('is-visible');
    node.classList.add('is-leaving');
    window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, reducedMotion ? 0 : 230);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  /* =========================================================
   * 13) SAHNE EYLEMLERİ
   * =========================================================*/

  function toggleAutoRotate() {
    if (!state.scene) {
      toast('3D sahne hazır değil.', 'info');
      return;
    }

    state.autoRotate = !state.autoRotate;
    try { state.scene.setAutoRotate(state.autoRotate); } catch (error) { /* yoksay */ }
    updateAutoRotateButton(state.autoRotate);
  }

  function resetCamera() {
    if (!state.scene || typeof state.scene.resetCamera !== 'function') {
      toast('3D sahne hazır değil.', 'info');
      return;
    }
    try { state.scene.resetCamera(); } catch (error) { /* yoksay */ }
  }

  function takeScreenshot() {
    if (!state.scene || typeof state.scene.screenshot !== 'function') {
      toast('Ekran görüntüsü için 3D sahne hazır olmalı.', 'info');
      return;
    }

    var dataUrl = null;
    try { dataUrl = state.scene.screenshot(); } catch (error) { dataUrl = null; }

    if (!dataUrl) {
      toast('Ekran görüntüsü alınamadı.', 'error');
      return;
    }

    var now = new Date();
    var stamp = [
      now.getFullYear(),
      pad2(now.getMonth() + 1),
      pad2(now.getDate())
    ].join('') + '-' + [pad2(now.getHours()), pad2(now.getMinutes()), pad2(now.getSeconds())].join('');

    var link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'microlab-3d-' + stamp + '.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast('Ekran görüntüsü indirildi.', 'success');
  }

  function pad2(value) {
    return (value < 10 ? '0' : '') + value;
  }

  /* =========================================================
   * 14) DURUM SORGUSU + TEST API
   * =========================================================*/

  function getState() {
    return {
      ready: !state.fatal,
      hasScene: !!state.scene,
      mode: state.mode,
      analyzing: state.analyzing,
      autoRotate: state.autoRotate,
      selectedPartId: state.selectedPartId,
      demoId: state.demo ? state.demo.id : null,
      hasPhoto: !!state.photoDataUrl,
      progress: state.progress,
      circuit: state.circuit,
      layout: state.layout,
      error: state.lastError
    };
  }

  MicroLab.app = {
    loadDemo: loadDemo,
    analyzeFile: analyzeFile,
    getState: getState,
    newSheet: newSheet,
    resetCamera: resetCamera,
    toggleAutoRotate: toggleAutoRotate,
    screenshot: takeScreenshot
  };

  /* =========================================================
   * 15) BAŞLAT
   * =========================================================*/

  function onLoadingKeydown(event) {
    if (event.key === 'Escape' || event.key === 'Esc') {
      if (event.preventDefault) event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      cancelCurrent(true);
      return;
    }

    if (event.key === 'Tab') {
      if (event.preventDefault) event.preventDefault();
      if (els.cancelAnalysisBtn) {
        try { els.cancelAnalysisBtn.focus({ preventScroll: true }); } catch (error) { /* yoksay */ }
      }
    }
  }

  function boot() {
    try {
      init();
      renderHistoryList();
      var savedHistory = loadHistory();
      if (!state.fatal && savedHistory.length > 0) {
        loadFromHistory(savedHistory[0]);
      }
    } catch (error) {
      if (window.console && window.console.error) window.console.error('[MicroLab] Başlatma hatası', error);
      if (els.dropzone) {
        fatalError('Arayüz başlatılamadı: ' + errorMessage(error, 'bilinmeyen hata'));
      }
    }

    if (els.loadingOverlay) {
      els.loadingOverlay.addEventListener('keydown', onLoadingKeydown, false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, false);
  } else {
    boot();
  }
})(window, document);
