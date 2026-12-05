/*!
 * MicroLab 3D — API Ayarları (v1.0.0)
 * -------------------------------------------------------------
 * Sağ üstte "⚙ API Ayarları" butonu + modal.
 * Endpoint / API key / model / sıcaklık / max token alanları,
 * hazır şablonlar, kaydet, bağlantı testi ve sıfırla.
 *
 * Depolama: localStorage["microlab.apiSettings.v1"]
 * Klasik <script>; dışa açılan API: window.MicroLab.settings
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};
  var doc = global.document;

  var VERSION = '1.0.0';
  var STORAGE_KEY = 'microlab.apiSettings.v1';
  var TEST_TIMEOUT_MS = 30000;
  var EVENT_NAME = 'microlab:settings-changed';

  var PRESETS = {
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'nvidia/nemotron-3.5-super-vl',
      temperature: 0.1,
      maxTokens: 3000
    },
    ollama: {
      id: 'ollama',
      label: 'Ollama (yerel)',
      endpoint: 'http://localhost:11434/v1/chat/completions',
      model: 'qwen2.5vl',
      temperature: 0.1,
      maxTokens: 3000
    },
    opencodezen: {
      id: 'opencodezen',
      label: 'OpenCode Zen',
      endpoint: 'https://opencode.ai/zen/v1/chat/completions',
      model: 'claude-sonnet-4-6',
      temperature: 0.1,
      maxTokens: 3000
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini (Ücretsiz)',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-3.5-flash-lite',
      temperature: 0.1,
      maxTokens: 8192
    },
    custom: {
      id: 'custom',
      label: 'Özel / Custom',
      endpoint: '',
      model: '',
      temperature: 0.1,
      maxTokens: 3000
    }
  };

  var DEFAULTS = {
    endpoint: PRESETS.openrouter.endpoint,
    apiKey: '',
    model: PRESETS.openrouter.model,
    temperature: 0.1,
    maxTokens: 3000
  };

  /* ---------- yardımcılar ---------- */

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function str(value, fallback) {
    if (value == null) return fallback == null ? '' : fallback;
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return fallback == null ? '' : fallback;
  }

  function num(value, fallback) {
    if (typeof value === 'number') return isFinite(value) ? value : fallback;
    var raw = String(value == null ? '' : value).replace(/\s+/g, '').replace(',', '.');
    if (!raw) return fallback;
    var parsed = parseFloat(raw);
    return isFinite(parsed) ? parsed : fallback;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function extend(base) {
    var out = {};
    var i;
    if (isPlainObject(base)) {
      for (i in base) {
        if (Object.prototype.hasOwnProperty.call(base, i)) out[i] = base[i];
      }
    }
    for (i = 1; i < arguments.length; i++) {
      var extra = arguments[i];
      if (!isPlainObject(extra)) continue;
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] !== undefined) out[k] = extra[k];
      }
    }
    return out;
  }

  function maskKey(key) {
    var value = str(key);
    if (!value) return '';
    if (value.length <= 8) return '••••';
    return value.slice(0, 3) + '••••' + value.slice(-3);
  }

  function isLocalUrl(url) {
    return /^https?:\/\/(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[\/?#]|$)/i.test(str(url));
  }

  function normalizeUrl(value) {
    var url = str(value).replace(/\/+$/, '');
    if (!url) return '';
    if (!/^https?:\/\//i.test(url)) return url;
    if (/\/chat\/completions$/i.test(url)) return url;
    if (/\/v1$/i.test(url)) return url + '/chat/completions';
    if (url.replace(/^https?:\/\//i, '').indexOf('/') < 0) return url + '/v1/chat/completions';
    return url;
  }

  /* ---------- depolama (bozuk JSON'a dayanıklı) ---------- */

  var memoryStore = {};
  var storageUsable = null;

  function getStorage() {
    if (storageUsable === false) return null;
    try {
      var store = global.localStorage;
      if (!store) { storageUsable = false; return null; }
      var probe = '__microlab_probe__';
      store.setItem(probe, '1');
      store.removeItem(probe);
      storageUsable = true;
      return store;
    } catch (e) {
      storageUsable = false;
      return null;
    }
  }

  function readRaw(key) {
    var store = getStorage();
    if (store) {
      try { return store.getItem(key); } catch (e) { /* yoksay */ }
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function writeRaw(key, value) {
    var store = getStorage();
    if (store) {
      try { store.setItem(key, value); return; } catch (e) { /* yoksay */ }
    }
    memoryStore[key] = value;
  }

  function removeRaw(key) {
    var store = getStorage();
    if (store) {
      try { store.removeItem(key); } catch (e) { /* yoksay */ }
    }
    delete memoryStore[key];
  }

  function sanitize(input) {
    var src = isPlainObject(input) ? input : {};
    var temperature = num(src.temperature, DEFAULTS.temperature);
    var maxTokens = Math.round(num(src.maxTokens, DEFAULTS.maxTokens));
    return {
      endpoint: str(src.endpoint) || DEFAULTS.endpoint,
      apiKey: str(src.apiKey),
      model: str(src.model) || DEFAULTS.model,
      temperature: Math.min(2, Math.max(0, isFinite(temperature) ? temperature : DEFAULTS.temperature)),
      maxTokens: Math.min(32000, Math.max(256, isFinite(maxTokens) ? maxTokens : DEFAULTS.maxTokens))
    };
  }

  var current = null;

  function emit(settings) {
    var detail = { settings: clone(settings) };
    try {
      if (doc) doc.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: detail }));
    } catch (e) { /* yoksay */ }
    try {
      global.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: detail }));
    } catch (e) { /* yoksay */ }
  }

  function load() {
    var parsed = null;
    var text = readRaw(STORAGE_KEY);
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        parsed = null; // bozuk JSON: varsayılanlara dön, çökme yok
      }
    }
    current = sanitize(parsed);
    return clone(current);
  }

  function get() {
    if (!current) load();
    return clone(current);
  }

  function save(patch) {
    var base = current || load();
    var merged = extend(base, isPlainObject(patch) ? patch : {});
    var next = sanitize(merged);
    current = next;
    try {
      writeRaw(STORAGE_KEY, JSON.stringify(next));
    } catch (e) { /* kota / gizli mod: bellekte tut */ }
    emit(next);
    return clone(next);
  }

  function reset() {
    removeRaw(STORAGE_KEY);
    current = clone(DEFAULTS);
    emit(current);
    return clone(current);
  }

  /* =========================================================
   * MODAL + BUTON
   * =======================================================*/

  var active = null;

  var MODAL_HTML = [
    '<div class="ml-settings-backdrop" data-ml-close="1"></div>',
    '<div class="ml-settings-panel" role="document">',
    '  <header class="ml-settings-header">',
    '    <div class="ml-settings-heading">',
    '      <span class="ml-settings-logo" aria-hidden="true">⚙</span>',
    '      <div>',
    '        <h2 id="apiSettingsTitle" class="ml-settings-title">API Ayarları</h2>',
    '        <p class="ml-settings-subtitle">Vision modeli bağlantısını yapılandırın.</p>',
    '      </div>',
    '    </div>',
    '    <button type="button" class="ml-settings-close" id="apiSettingsClose" aria-label="Ayarları kapat">✕</button>',
    '  </header>',
    '  <form class="ml-settings-form" id="apiSettingsForm" novalidate>',
    '    <div class="ml-settings-field">',
    '      <label class="ml-settings-label" for="apiSettingsPreset">Hazır şablon</label>',
    '      <select class="ml-settings-input" id="apiSettingsPreset"></select>',
    '    </div>',
    '    <div class="ml-settings-field">',
    '      <label class="ml-settings-label" for="apiSettingsEndpoint">Endpoint URL</label>',
    '      <input class="ml-settings-input" id="apiSettingsEndpoint" type="url" inputmode="url" spellcheck="false" autocomplete="off" placeholder="https://openrouter.ai/api/v1/chat/completions">',
    '      <span class="ml-settings-help">OpenAI uyumlu <code>/chat/completions</code> adresi.</span>',
    '    </div>',
    '    <div class="ml-settings-field">',
    '      <label class="ml-settings-label" for="apiSettingsKey">API Key</label>',
    '      <div class="ml-settings-keyrow">',
    '        <input class="ml-settings-input" id="apiSettingsKey" type="password" spellcheck="false" autocomplete="off" placeholder="sk-...">',
    '        <button type="button" class="ml-settings-iconbtn" id="apiSettingsToggleKey" aria-label="Anahtarı göster" aria-pressed="false" title="Anahtarı göster">👁</button>',
    '      </div>',
    '      <span class="ml-settings-help">Anahtar yalnızca bu tarayıcıda saklanır; hiçbir yere gönderilmez (endpoint hariç).</span>',
    '    </div>',
    '    <div class="ml-settings-grid">',
    '      <div class="ml-settings-field">',
    '        <label class="ml-settings-label" for="apiSettingsModel">Model</label>',
    '        <input class="ml-settings-input" id="apiSettingsModel" type="text" spellcheck="false" autocomplete="off" placeholder="nvidia/nemotron-3.5-super-vl">',
    '      </div>',
    '      <div class="ml-settings-field">',
    '        <label class="ml-settings-label" for="apiSettingsTemperature">Sıcaklık <em>(opsiyonel)</em></label>',
    '        <input class="ml-settings-input" id="apiSettingsTemperature" type="number" min="0" max="2" step="0.05" placeholder="0.1">',
    '      </div>',
    '      <div class="ml-settings-field">',
    '        <label class="ml-settings-label" for="apiSettingsMaxTokens">Maks. token</label>',
    '        <input class="ml-settings-input" id="apiSettingsMaxTokens" type="number" min="256" max="16000" step="256" placeholder="3000">',
    '      </div>',
    '    </div>',
    '    <p class="ml-settings-status" id="apiSettingsStatus" role="status" aria-live="polite" data-state="idle"></p>',
    '    <div class="ml-settings-actions">',
    '      <button type="submit" class="ml-settings-btn ml-settings-btn--primary" id="apiSettingsSave">Kaydet</button>',
    '      <button type="button" class="ml-settings-btn" id="apiSettingsTest">Bağlantıyı Test Et</button>',
    '      <button type="button" class="ml-settings-btn ml-settings-btn--ghost" id="apiSettingsReset">Sıfırla</button>',
    '    </div>',
    '    <p class="ml-settings-footnote">Anahtarınız <code>localStorage</code> içinde düz metin olarak tutulur. Ortak kullanılan bilgisayarlarda «Sıfırla» ile temizleyin.</p>',
    '  </form>',
    '</div>'
  ].join('\n');

  function resolveSlot(slot) {
    if (!slot) return null;
    if (typeof slot === 'string') {
      try { return doc.querySelector(slot); } catch (e) { return null; }
    }
    if (slot.nodeType === 1) return slot;
    return null;
  }

  function buildButton() {
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'ml-settings-fab';
    if (!doc.getElementById('apiSettingsBtn')) button.id = 'apiSettingsBtn';
    button.setAttribute('aria-label', 'API ayarlarını aç');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<span class="ml-settings-fab-icon" aria-hidden="true">⚙</span>' +
      '<span class="ml-settings-fab-text">API Ayarları</span>';
    return button;
  }

  function buildModal() {
    var modal = doc.createElement('div');
    modal.className = 'ml-settings-modal';
    modal.id = 'apiSettingsModal';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'apiSettingsTitle');
    modal.innerHTML = MODAL_HTML;
    return modal;
  }

  function guessPresetId(settings) {
    var endpoint = normalizeUrl(settings.endpoint).toLowerCase();
    if (!endpoint) return 'custom';
    if (endpoint === normalizeUrl(PRESETS.openrouter.endpoint).toLowerCase()) return 'openrouter';
    if (endpoint === normalizeUrl(PRESETS.ollama.endpoint).toLowerCase()) return 'ollama';
    if (endpoint === normalizeUrl(PRESETS.opencodezen.endpoint).toLowerCase()) return 'opencodezen';
    if (endpoint.indexOf('openrouter.ai') >= 0) return 'openrouter';
    if (endpoint.indexOf('localhost:11434') >= 0 || endpoint.indexOf('127.0.0.1:11434') >= 0) return 'ollama';
    if (endpoint.indexOf('opencode.ai/zen') >= 0) return 'opencodezen';
    if (endpoint.indexOf('generativelanguage.googleapis.com') >= 0 || endpoint.indexOf('aiplatform.googleapis.com') >= 0) return 'gemini';
    return 'custom';
  }

  function syncForm(ctrl) {
    var refs = ctrl.refs;
    var settings = get();
    refs.endpoint.value = settings.endpoint;
    refs.key.value = settings.apiKey;
    refs.model.value = settings.model;
    refs.temperature.value = String(settings.temperature);
    refs.maxTokens.value = String(settings.maxTokens);
    refs.preset.value = guessPresetId(settings);
    refs.key.type = 'password';
    refs.toggleKey.setAttribute('aria-pressed', 'false');
    refs.toggleKey.setAttribute('aria-label', 'Anahtarı göster');
    setStatus(ctrl, 'idle', '');
  }

  function readForm(ctrl) {
    var refs = ctrl.refs;
    return sanitize({
      endpoint: refs.endpoint.value,
      apiKey: refs.key.value,
      model: refs.model.value,
      temperature: refs.temperature.value,
      maxTokens: refs.maxTokens.value
    });
  }

  function setStatus(ctrl, state, message) {
    var status = ctrl.refs.status;
    status.dataset.state = state || 'idle';
    status.textContent = message || '';
  }

  function setBusy(ctrl, busy) {
    ctrl.busy = !!busy;
    ctrl.refs.save.disabled = ctrl.busy;
    ctrl.refs.test.disabled = ctrl.busy;
    ctrl.refs.reset.disabled = ctrl.busy;
    ctrl.refs.test.textContent = ctrl.busy ? 'Test ediliyor…' : 'Bağlantıyı Test Et';
  }

  function focusableElements(root) {
    var selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    var nodes = root.querySelectorAll(selector);
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent !== null || nodes[i] === doc.activeElement) list.push(nodes[i]);
    }
    return list;
  }

  function openModal(ctrl) {
    if (!ctrl) return;
    syncForm(ctrl);
    ctrl.lastFocus = doc.activeElement;
    ctrl.modal.hidden = false;
    ctrl.button.setAttribute('aria-expanded', 'true');
    if (doc.body) doc.body.classList.add('ml-settings-open');
    var first = ctrl.refs.endpoint;
    if (first && first.focus) {
      first.focus();
      if (first.select) first.select();
    }
    // Önceden eklenmiş dinleyici varsa önce kaldır (çift açmaya karşı).
    if (ctrl.onDocumentKeydown) {
      doc.removeEventListener('keydown', ctrl.onDocumentKeydown, true);
    }
    ctrl.onDocumentKeydown = function (event) {
      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        closeModal(ctrl);
      }
    };
    doc.addEventListener('keydown', ctrl.onDocumentKeydown, true);
  }

  function closeModal(ctrl) {
    if (!ctrl) return;
    ctrl.modal.hidden = true;
    ctrl.button.setAttribute('aria-expanded', 'false');
    if (doc.body) doc.body.classList.remove('ml-settings-open');
    if (ctrl.onDocumentKeydown) {
      doc.removeEventListener('keydown', ctrl.onDocumentKeydown, true);
      ctrl.onDocumentKeydown = null;
    }
    var target = ctrl.lastFocus;
    ctrl.lastFocus = null;
    if (target && target.focus) {
      try { target.focus(); } catch (e) { /* yoksay */ }
    }
  }

  /**
   * Ayarları yükler, sağ üstte butonu ve modalı oluşturur.
   * @param {{slot?: (Element|string), onSave?: function}} options
   */
  function mount(options) {
    var opts = isPlainObject(options) ? options : {};
    var slot = resolveSlot(opts.slot);
    var onSave = typeof opts.onSave === 'function' ? opts.onSave : null;

    if (active) {
      // Zaten kurulu: butonu yeni slota taşı, callback'i güncelle.
      if (onSave) active.onSave = onSave;
      if (slot) {
        if (active.button.parentNode !== slot) slot.appendChild(active.button);
        active.slotElement = slot;
      }
      syncForm(active);
      return active.api;
    }

    if (!doc || !doc.body) return null;

    var button = buildButton();
    var modal = buildModal();
    (slot || doc.body).appendChild(button);
    doc.body.appendChild(modal);

    var refs = {
      modal: modal,
      panel: modal.querySelector('.ml-settings-panel'),
      form: modal.querySelector('#apiSettingsForm'),
      preset: modal.querySelector('#apiSettingsPreset'),
      endpoint: modal.querySelector('#apiSettingsEndpoint'),
      key: modal.querySelector('#apiSettingsKey'),
      toggleKey: modal.querySelector('#apiSettingsToggleKey'),
      model: modal.querySelector('#apiSettingsModel'),
      temperature: modal.querySelector('#apiSettingsTemperature'),
      maxTokens: modal.querySelector('#apiSettingsMaxTokens'),
      status: modal.querySelector('#apiSettingsStatus'),
      save: modal.querySelector('#apiSettingsSave'),
      test: modal.querySelector('#apiSettingsTest'),
      reset: modal.querySelector('#apiSettingsReset'),
      close: modal.querySelector('#apiSettingsClose')
    };

    Object.keys(PRESETS).forEach(function (key) {
      var option = doc.createElement('option');
      option.value = key;
      option.textContent = PRESETS[key].label;
      refs.preset.appendChild(option);
    });

    var ctrl = {
      button: button,
      modal: modal,
      refs: refs,
      slotElement: slot,
      onSave: onSave,
      onDocumentKeydown: null,
      lastFocus: null,
      busy: false,
      api: null
    };

    /* ---------- olaylar ---------- */

    button.addEventListener('click', function () { openModal(ctrl); });
    refs.close.addEventListener('click', function () { closeModal(ctrl); });
    modal.addEventListener('click', function (event) {
      var target = event.target;
      if (target && target.closest && target.closest('[data-ml-close]')) closeModal(ctrl);
    });

    // Basit odak tuzağı: Tab modal içinde döner.
    modal.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var list = focusableElements(refs.panel);
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    refs.toggleKey.addEventListener('click', function () {
      var showing = refs.key.type === 'text';
      refs.key.type = showing ? 'password' : 'text';
      refs.toggleKey.setAttribute('aria-pressed', showing ? 'false' : 'true');
      refs.toggleKey.setAttribute('aria-label', showing ? 'Anahtarı göster' : 'Anahtarı gizle');
      try { refs.key.focus(); } catch (e) { /* yoksay */ }
    });

    refs.preset.addEventListener('change', function () {
      var preset = PRESETS[refs.preset.value];
      if (!preset) return;
      // URL'yi temizle: baştaki/sonundaki boşlukları .trim() ile kaldır
      if (preset.endpoint) refs.endpoint.value = String(preset.endpoint).trim();
      if (preset.model) refs.model.value = String(preset.model).trim();
      if (preset.temperature != null) refs.temperature.value = String(preset.temperature);
      if (preset.maxTokens != null) refs.maxTokens.value = String(preset.maxTokens);
      setStatus(ctrl, 'idle', '');
    });

    refs.form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (ctrl.busy) return;
      var saved = save(readForm(ctrl));
      if (typeof ctrl.onSave === 'function') {
        try { ctrl.onSave(clone(saved)); } catch (e) { /* callback hatası UI'yi bozmasın */ }
      }
      refs.preset.value = guessPresetId(saved);
      setStatus(ctrl, 'ok', 'Ayarlar kaydedildi. Fotoğraf yükleyerek deneyebilirsiniz.');
    });

    refs.reset.addEventListener('click', function () {
      var resetSettings = reset();
      syncForm(ctrl);
      if (typeof ctrl.onSave === 'function') {
        try { ctrl.onSave(clone(resetSettings)); } catch (e) { /* yoksay */ }
      }
      setStatus(ctrl, 'ok', 'Ayarlar varsayılanlara döndürüldü.');
    });

    refs.test.addEventListener('click', function () {
      if (ctrl.busy) return;
      var candidate = readForm(ctrl);
      if (!candidate.endpoint) {
        setStatus(ctrl, 'error', 'Test için endpoint adresi gerekli.');
        refs.endpoint.focus();
        return;
      }
      setBusy(ctrl, true);
      setStatus(ctrl, 'pending', 'Bağlantı test ediliyor… (anahtar loglanmaz)');
      testConnection(candidate).then(function (result) {
        setBusy(ctrl, false);
        setStatus(ctrl, result.ok ? 'ok' : 'error', result.message);
      }).catch(function (err) {
        setBusy(ctrl, false);
        setStatus(ctrl, 'error', (err && err.message) || 'Bağlantı testi başarısız oldu.');
      });
    });

    active = ctrl;

    active.api = {
      version: VERSION,
      button: button,
      modal: modal,
      open: function () { openModal(ctrl); },
      close: function () { closeModal(ctrl); },
      refresh: function () { syncForm(ctrl); },
      destroy: function () {
        closeModal(ctrl);
        if (button.parentNode) button.parentNode.removeChild(button);
        if (modal.parentNode) modal.parentNode.removeChild(modal);
        if (active === ctrl) active = null;
      }
    };

    syncForm(ctrl);
    return active.api;
  }

  /* =========================================================
   * BAĞLANTI TESTİ (görsel göndermez, anahtarı loglamaz)
   * =======================================================*/

  function testHeaders(settings, url) {
    var headers = { 'Content-Type': 'application/json' };
    var key = str(settings.apiKey);
    if (key) headers.Authorization = 'Bearer ' + key;
    if (/openrouter\.ai/i.test(url)) {
      var referer = 'https://microlab.local';
      try {
        if (global.location && /^https?:/i.test(global.location.protocol)) referer = global.location.origin;
      } catch (e) { /* yoksay */ }
      headers['HTTP-Referer'] = referer;
      headers['X-Title'] = 'MicroLab 3D';
    }
    return headers;
  }

  function fetchJson(url, headers, body, timeoutMs) {
    var controller = new AbortController();
    var finished = false;
    var timer = global.setTimeout(function () {
      if (finished) return;
      try { controller.abort(); } catch (e) { /* yoksay */ }
    }, timeoutMs);

    function done() {
      finished = true;
      global.clearTimeout(timer);
    }

    return global.fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body),
      signal: controller.signal
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        if (text) {
          try { data = JSON.parse(text); } catch (e) { data = null; }
        }
        done();
        return { ok: res.ok, status: res.status, data: data, text: text };
      });
    }).catch(function (err) {
      done();
      if (err && err.name === 'AbortError') {
        throw new Error('Bağlantı testi 30 saniye içinde yanıtlanmadı. Endpoint yavaş veya erişilemiyor olabilir.');
      }
      if (err && (err.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(String(err.message)))) {
        throw new Error('Sunucuya ulaşılamadı. Adresi, internet bağlantısını veya CORS izinlerini kontrol edin. ' +
          'Yerel Ollama kullanıyorsanız "ollama serve" çalışıyor mu?');
      }
      throw err;
    });
  }

  function serverMessage(data) {
    if (!data) return '';
    if (typeof data === 'string') return data.slice(0, 240);
    var err = data.error;
    if (err && typeof err === 'object') {
      return (str(err.message) || str(err.type) || '').slice(0, 240);
    }
    if (typeof err === 'string') return err.slice(0, 240);
    return (str(data.message) || str(data.detail) || '').slice(0, 240);
  }

  function describeStatus(status, data) {
    var detail = serverMessage(data);
    var suffix = detail ? ' Sunucu: "' + detail + '"' : '';
    if (status === 400) return 'İstek reddedildi (HTTP 400). Model adı veya istek biçimi hatalı olabilir.' + suffix;
    if (status === 401) return 'API anahtarı geçersiz (HTTP 401). Anahtarı kontrol edin.' + suffix;
    if (status === 403) return 'Erişim reddedildi (HTTP 403). Model izninizi kontrol edin.' + suffix;
    if (status === 404) return 'Endpoint bulunamadı (HTTP 404). URL /chat/completions ile bitiyor mu?' + suffix;
    if (status === 429) return 'İstek sınırı aşıldı veya kredi bitti (HTTP 429). Biraz bekleyip tekrar deneyin.' + suffix;
    if (status >= 500) return 'Sunucu hatası (HTTP ' + status + '). Birkaç dakika sonra tekrar deneyin.' + suffix;
    return 'Bağlantı başarısız (HTTP ' + status + ').' + suffix;
  }

  function extractReply(data) {
    if (!data) return '';
    if (typeof data === 'string') return data;
    var content = null;
    if (Array.isArray(data.choices) && data.choices[0]) {
      var choice = data.choices[0];
      content = choice.message ? choice.message.content : choice.text;
    }
    if (content == null && data.message) content = data.message.content;
    if (content == null) content = data.response != null ? data.response : data.content;
    if (Array.isArray(content)) {
      var parts = [];
      for (var i = 0; i < content.length; i++) {
        var part = content[i];
        if (typeof part === 'string') parts.push(part);
        else if (part && typeof part.text === 'string') parts.push(part.text);
      }
      content = parts.join(' ');
    }
    return typeof content === 'string' ? content.trim() : '';
  }

  async function testConnection(settings) {
    if (typeof global.fetch !== 'function') {
      return { ok: false, message: 'Tarayıcınız fetch API desteklemiyor.' };
    }
    var url = normalizeUrl(settings.endpoint);
    if (!url) return { ok: false, message: 'Endpoint adresi boş.' };
    if (!/^https?:\/\//i.test(url)) {
      return { ok: false, message: 'Endpoint http:// veya https:// ile başlamalı.' };
    }
    if (!str(settings.model)) {
      return { ok: false, message: 'Model adı boş. Örn. "llava", "qwen2.5vl" veya sağlayıcı model kimliği.' };
    }
    if (!str(settings.apiKey) && !isLocalUrl(url)) {
      return { ok: false, message: 'API anahtarı gerekli. Yerel (localhost) endpoint değilseniz anahtar girin.' };
    }

    var isGoogleGemini = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(String(url || ''));
    var headers = { 'Content-Type': 'application/json' };

    // Gemini için: API key URL parametresi ?key= ile gönderilir, body model içermiyor.
    // Diğer için Authorization header'ı eklenebilir.
    if (!isGoogleGemini) {
      var key = str(settings.apiKey);
      if (key) headers.Authorization = 'Bearer ' + key;
    } else {
      headers['x-goog-api-key'] = str(settings.apiKey);
    }

    // Gemini test body: görsel göndermeden sadece text parts
    var geminiTestBody = {
      contents: [
        {
          parts: [
            { text: 'Bağlantı testi. Yalnızca OK yaz.' }
          ]
        }
      ]
    };

    var base = {};
    var bodies = [];
    if (isGoogleGemini) {
      bodies = [geminiTestBody];
    } else {
      base = {
        model: settings.model,
        messages: [{ role: 'user', content: 'Bağlantı testi. Yalnızca OK yaz.' }],
        temperature: 0
      };
      bodies = [
        extend(base, { max_tokens: 16 }),
        extend(base, { max_completion_tokens: 16 }),
        base
      ];
    }

    var lastMessage = '';
    for (var i = 0; i < bodies.length; i++) {
      try {
        // Gemini için URL zready ?key= içerdiği için fetch direkt; diğerleri fetchJson kullanabilir.
        var result;
        if (isGoogleGemini) {
          // Gemini: fetch direkt, body contents formatında; apiKey ayrı gönderilir.
          var geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' +
            encodeURIComponent(settings.model.trim()) + ':generateContent';
          result = await testFetchGemini(geminiUrl, headers, bodies[i], TEST_TIMEOUT_MS);
        } else {
          result = await fetchJson(url, headers, bodies[i], TEST_TIMEOUT_MS);
        }
        if (result.ok) {
          var reply = '';
          if (isGoogleGemini) {
            // Gemini yanıtı: candidates[0].content.parts[0].text
            if (result.data && result.data.candidates && result.data.candidates[0] &&
                result.data.candidates[0].content && result.data.candidates[0].content.parts &&
                result.data.candidates[0].content.parts[0]) {
              reply = result.data.candidates[0].content.parts[0].text || '';
            }
          } else {
            reply = extractReply(result.data).replace(/\s+/g, ' ').slice(0, 80);
          }
          return {
            ok: true,
            message: 'Bağlantı başarılı (HTTP ' + result.status + '). Model: ' + settings.model +
              (reply ? ' · Yanıt: "' + reply + '"' : '')
          };
        }
        lastMessage = describeStatus(result.status, result.data);
        if ((result.status === 400 || result.status === 422) && i < bodies.length - 1) continue;
        return { ok: false, message: lastMessage };
      } catch (err) {
        // Kullanıcıya sunucudan gelen gerçek hata mesajını göster
        var errorMsg = (err && err.message) || 'Bağlantı testi başarısız oldu.';
        // Gemini için hata detayı olarak err.message kullan
        return { ok: false, message: isGoogleGemini ? errorMsg : (errorMsg + ' (Test during Gemini request)') };
      }
    }
    return { ok: false, message: lastMessage || 'Bağlantı testi başarısız oldu.' };
  }

  // Gemini için doğrudan fetch ile test isteği atan yardımcı fonksiyon
  // URL'nin zready ?key= içip içermediğini kontrol eder; eğer yoksa ekler.
  function testFetchGemini(fetchUrl, headers, body, timeout) {
    return new Promise(function (resolve, reject) {
      try {
        var payload = JSON.stringify(body);
        var controller = new AbortController();
        var timer = setTimeout(function () { controller.abort(); }, timeout);
        global.fetch(fetchUrl, {
          method: 'POST',
          headers: headers,
          body: payload,
          signal: controller.signal
        }).then(function (res) {
          return res.text().then(function (text) {
            clearTimeout(timer);
            var data = null;
            try { data = JSON.parse(text); } catch (e) { data = null; }
            if (!res.ok) {
              var msg = (data && data.error && data.error.message) || text || ('HTTP ' + res.status);
              reject(new Error('Gemini hatası (HTTP ' + res.status + '): ' + msg));
              return;
            }
            resolve({ ok: res.ok, status: res.status, data: data, text: text });
          });
        }).catch(function (e) {
          clearTimeout(timer);
          var aborted = e && e.name === 'AbortError';
          reject(new Error(aborted ? 'Bağlantı testi zaman aşımına uğradı.' : (e.message || 'fetch hatası')));
        });
      } catch (e) {
        reject({ ok: false, status: 0, data: null, text: e.message || 'test fetch hatası' });
      }
    });
  }

  /* =========================================================
   * DIŞA AÇILAN API
   * =======================================================*/

  MicroLab.settings = {
    version: VERSION,
    STORAGE_KEY: STORAGE_KEY,
    EVENT_NAME: EVENT_NAME,
    DEFAULTS: DEFAULTS,
    PRESETS: PRESETS,
    load: load,
    save: save,
    get: get,
    reset: reset,
    mount: mount,
    // Test ve ileri düzey kullanım için yardımcılar
    testConnection: testConnection,
    maskKey: maskKey
  };

})(window);
