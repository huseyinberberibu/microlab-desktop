/*!
 * MicroLab 3D — Vision Bridge (v1.0.0)
 * -------------------------------------------------------------
 * Deney föyü fotoğrafını OpenAI-uyumlu bir Vision LLM'e gönderir,
 * yanıtı temizler ve sözleşmede tanımlı normalize devre JSON'una
 * dönüştürür.
 *
 * Klasik <script> olarak yüklenir (ES module YOK).
 * Dışa açılan API: window.MicroLab.vision
 *
 * Bu dosya yalnızca window.MicroLab.vision'ı oluşturur,
 * başka global kirletmez.
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};

  var VERSION = '1.0.0';
  var REQUEST_TIMEOUT_MS = 90000;   // 90 sn
  var MAX_IMAGE_DIM = 2048;         // uzun kenar sınırı
  var JPEG_QUALITY = 0.92;

  /* =========================================================
   * 0) KÜÇÜK YARDIMCILAR
   * =======================================================*/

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
    var s = String(value == null ? '' : value).replace(/\s+/g, '').replace(',', '.');
    if (!s) return fallback;
    var n = parseFloat(s);
    return isFinite(n) ? n : fallback;
  }

  function clamp(n, min, max) {
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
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
        if (Object.prototype.hasOwnProperty.call(extra, k) && extra[k] !== undefined) {
          out[k] = extra[k];
        }
      }
    }
    return out;
  }

  // Türkçe karakterleri ASCII'ye indirger (type/alias eşleştirmesi için).
  function asciify(value) {
    return String(value == null ? '' : value)
      .replace(/[İIı]/g, 'i')
      .replace(/[Şş]/g, 's')
      .replace(/[Ğğ]/g, 'g')
      .replace(/[Çç]/g, 'c')
      .replace(/[Öö]/g, 'o')
      .replace(/[Üü]/g, 'u')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function userError(message, extra) {
    var err = new Error(message);
    err.isVisionError = true;
    if (isPlainObject(extra)) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) err[k] = extra[k];
      }
    }
    return err;
  }

  /* =========================================================
   * 1) PIC16F887 PIN TABLOSU (PDIP-40)
   * ---------------------------------------------------------
   * 13 ve 14 numaralı pinler OSC1/OSC2 (RA7/RA6) pinleridir.
   * =======================================================*/

  var PIC_PIN_TABLE = [
    { n: 1,  name: 'MCLR', role: 'control', alt: 'MCLR/VPP/RE3' },
    { n: 2,  name: 'RA0',  role: 'io',      alt: 'RA0/AN0' },
    { n: 3,  name: 'RA1',  role: 'io',      alt: 'RA1/AN1/VREF-/CVREF/C1OUT' },
    { n: 4,  name: 'RA2',  role: 'io',      alt: 'RA2/AN2/C2IN+/VREF-/CVREF' },
    { n: 5,  name: 'RA3',  role: 'io',      alt: 'RA3/AN3/VREF+/C1IN+' },
    { n: 6,  name: 'RA4',  role: 'io',      alt: 'RA4/T0CKI/C1OUT' },
    { n: 7,  name: 'RA5',  role: 'io',      alt: 'RA5/AN4/SS/C2OUT' },
    { n: 8,  name: 'RE0',  role: 'io',      alt: 'RE0/AN5' },
    { n: 9,  name: 'RE1',  role: 'io',      alt: 'RE1/AN6' },
    { n: 10, name: 'RE2',  role: 'io',      alt: 'RE2/AN7' },
    { n: 11, name: 'VDD',  role: 'power',   alt: 'VDD' },
    { n: 12, name: 'VSS',  role: 'ground',  alt: 'VSS' },
    { n: 13, name: 'RA7',  role: 'osc',     alt: 'RA7/OSC1/CLKIN' },
    { n: 14, name: 'RA6',  role: 'osc',     alt: 'RA6/OSC2/CLKOUT' },
    { n: 15, name: 'RC0',  role: 'io',      alt: 'RC0/T1OSO/T1CKI' },
    { n: 16, name: 'RC1',  role: 'io',      alt: 'RC1/T1OSI/CCP2' },
    { n: 17, name: 'RC2',  role: 'io',      alt: 'RC2/CCP1/P1A' },
    { n: 18, name: 'RC3',  role: 'io',      alt: 'RC3/SCK/SCL' },
    { n: 19, name: 'RD0',  role: 'io',      alt: 'RD0' },
    { n: 20, name: 'RD1',  role: 'io',      alt: 'RD1' },
    { n: 21, name: 'RD2',  role: 'io',      alt: 'RD2' },
    { n: 22, name: 'RD3',  role: 'io',      alt: 'RD3' },
    { n: 23, name: 'RC4',  role: 'io',      alt: 'RC4/SDI/SDA' },
    { n: 24, name: 'RC5',  role: 'io',      alt: 'RC5/SDO' },
    { n: 25, name: 'RC6',  role: 'io',      alt: 'RC6/TX/CK' },
    { n: 26, name: 'RC7',  role: 'io',      alt: 'RC7/RX/DT' },
    { n: 27, name: 'RD4',  role: 'io',      alt: 'RD4' },
    { n: 28, name: 'RD5',  role: 'io',      alt: 'RD5/P1B' },
    { n: 29, name: 'RD6',  role: 'io',      alt: 'RD6/P1C' },
    { n: 30, name: 'RD7',  role: 'io',      alt: 'RD7/P1D' },
    { n: 31, name: 'VSS',  role: 'ground',  alt: 'VSS' },
    { n: 32, name: 'VDD',  role: 'power',   alt: 'VDD' },
    { n: 33, name: 'RB0',  role: 'io',      alt: 'RB0/AN12/INT' },
    { n: 34, name: 'RB1',  role: 'io',      alt: 'RB1/AN10' },
    { n: 35, name: 'RB2',  role: 'io',      alt: 'RB2/AN8' },
    { n: 36, name: 'RB3',  role: 'io',      alt: 'RB3/AN9/PGM' },
    { n: 37, name: 'RB4',  role: 'io',      alt: 'RB4/AN11' },
    { n: 38, name: 'RB5',  role: 'io',      alt: 'RB5/AN13' },
    { n: 39, name: 'RB6',  role: 'icsp',    alt: 'RB6/ICSPCLK' },
    { n: 40, name: 'RB7',  role: 'icsp',    alt: 'RB7/ICSPDAT' }
  ];

  var PIC_NAME_BY_NUMBER = {};
  var PIC_PIN_MAP = {};

  (function buildPinMaps() {
    var i, j;
    // 1. geçiş: kanonik isimler ve numaralar
    for (i = 0; i < PIC_PIN_TABLE.length; i++) {
      var pin = PIC_PIN_TABLE[i];
      PIC_NAME_BY_NUMBER[pin.n] = pin.name;
      // VDD/VSS gibi iki kez geçen adlarda ilk pin (11/12) kanonik kalsın.
      if (PIC_PIN_MAP[pin.name.toUpperCase()] == null) {
        PIC_PIN_MAP[pin.name.toUpperCase()] = pin.n;
      }
      PIC_PIN_MAP['PIN' + pin.n] = pin.n;
    }
    // 2. geçiş: alternatif fonksiyon adları (ilk tanım kazanır)
    for (i = 0; i < PIC_PIN_TABLE.length; i++) {
      var alt = String(PIC_PIN_TABLE[i].alt || '').split('/');
      for (j = 0; j < alt.length; j++) {
        var key = alt[j].trim().toUpperCase();
        if (key && PIC_PIN_MAP[key] == null) PIC_PIN_MAP[key] = PIC_PIN_TABLE[i].n;
      }
    }
    // 3. geçiş: yaygın kısaltmalar (yalnızca boşsa)
    var extras = {
      ICSPDAT: 40, ICSPDATA: 40, PGD: 40, DAT: 40,
      ICSPCLK: 39, ICSPCK: 39, PGC: 39,
      MCLR: 1, VPP: 1,
      VDD: 11, VSS: 12,
      TX: 25, RX: 26, SDA: 23, SCL: 18,
      SCK: 18, SDI: 23, SDO: 24, SS: 7,
      INT: 33, T0CKI: 6, CCP1: 17, CCP2: 16,
      T1OSO: 15, T1OSI: 16, PGM: 36,
      P1A: 17, P1B: 28, P1C: 29, P1D: 30,
      AN0: 2, AN1: 3, AN2: 4, AN3: 5, AN4: 7,
      AN5: 8, AN6: 9, AN7: 10,
      AN8: 35, AN9: 36, AN10: 34, AN11: 37, AN12: 33, AN13: 38
    };
    for (var k in extras) {
      if (Object.prototype.hasOwnProperty.call(extras, k) && PIC_PIN_MAP[k] == null) {
        PIC_PIN_MAP[k] = extras[k];
      }
    }
  })();

  // "RB0", "pin 33", "RB0/AN12" gibi referansları 1..40 arası numaraya çevirir.
  function resolvePicPin(value) {
    if (value == null) return null;
    var s = String(value).trim().toUpperCase();
    if (!s) return null;
    s = s.replace(/\s+/g, '');
    if (/^P(?:IN)?\d{1,2}$/.test(s)) s = s.replace(/^P(?:IN)?/, '');
    if (/^\d{1,2}$/.test(s)) {
      var direct = parseInt(s, 10);
      return direct >= 1 && direct <= 40 ? direct : null;
    }
    if (PIC_PIN_MAP[s] != null) return PIC_PIN_MAP[s];
    // "RB0/AN12/INT" gibi birleşik yazımlar
    var parts = s.split(/[\/,+(]/);
    for (var i = 0; i < parts.length; i++) {
      var token = parts[i].replace(/\)/g, '').trim();
      if (token && PIC_PIN_MAP[token] != null) return PIC_PIN_MAP[token];
    }
    return null;
  }

  function picNameByNumber(n) {
    return PIC_NAME_BY_NUMBER[n] || String(n);
  }

  /* ---------- Pin / güç / renk sözlükleri ---------- */

  var PICKIT3_PINS = [
    { name: 'MCLR', number: '1', role: 'control' },
    { name: 'VDD',  number: '2', role: 'power' },
    { name: 'VSS',  number: '3', role: 'ground' },
    { name: 'RB7',  number: '4', role: 'icsp' },
    { name: 'RB6',  number: '5', role: 'icsp' },
    { name: 'AUX',  number: '6', role: 'nc' }
  ];

  var LCD_PIN_ALIASES = {
    vss: 'vss', gnd: 'vss', ground: 'vss', toprak: 'vss',
    vdd: 'vdd', vcc: 'vdd', '5v': 'vdd', '+5v': 'vdd',
    v0: 'v0', vo: 'v0', contrast: 'v0', kontrast: 'v0',
    rs: 'rs', registerselect: 'rs',
    rw: 'rw', readwrite: 'rw',
    e: 'e', en: 'e', enable: 'e',
    d0: 'd0', db0: 'd0', d1: 'd1', db1: 'd1', d2: 'd2', db2: 'd2',
    d3: 'd3', db3: 'd3', d4: 'd4', db4: 'd4', d5: 'd5', db5: 'd5',
    d6: 'd6', db6: 'd6', d7: 'd7', db7: 'd7',
    a: 'a', anode: 'a', backlight: 'a', led: 'a', ledplus: 'a',
    k: 'k', cathode: 'k', ledminus: 'k'
  };

  var SEVENSEG_PIN_ALIASES = {
    a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g',
    d0: 'a', d1: 'b', d2: 'c', d3: 'd',
    in0: 'a', in1: 'b', in2: 'c', in3: 'd',
    bcd0: 'a', bcd1: 'b', bcd2: 'c', bcd3: 'd',
    dp: 'dp', nokta: 'dp', dot: 'dp', decimal: 'dp',
    com: 'com', common: 'com', com1: 'com', com2: 'com',
    vcc: 'vcc', gnd: 'gnd'
  };

  var BCD_SEVENSEG_NUM_ALIASES = { '1': 'a', '2': 'b', '3': 'c', '4': 'd' };

  function isBcdSevenSegComp(comp) {
    if (!comp) return false;
    var mode = isPlainObject(comp.props) ? str(comp.props.mode).toLowerCase() : '';
    var val = str(comp.value).toLowerCase();
    var lbl = str(comp.label).toLowerCase();
    return mode === 'bcd' || val === 'bcd' || lbl.indexOf('bcd') >= 0;
  }

  var PICKIT_PIN_ALIASES = {
    mclr: 'MCLR', vpp: 'MCLR', reset: 'MCLR',
    vdd: 'VDD', vcc: 'VDD', '+5v': 'VDD',
    vss: 'VSS', gnd: 'VSS', ground: 'VSS',
    rb7: 'RB7', iscpdat: 'RB7', dat: 'RB7', icdpdat: 'RB7',
    rb6: 'RB6', iscpclk: 'RB6', clk: 'RB6', icdpclk: 'RB6',
    aux: 'AUX', nc: 'AUX'
  };

  var L293D_PIN_MAP = {
    '1': '1', en1: '1', '12en': '1', enable1: '1',
    '2': '2', in1: '2', '1a': '2',
    '3': '3', out1: '3', '1y': '3',
    '4': '4', gnd1: '4',
    '5': '5', gnd2: '5',
    '6': '6', out2: '6', '2y': '6',
    '7': '7', in2: '7', '2a': '7',
    '8': '8', vs: '8', vcc2: '8', vm: '8',
    '9': '9', en2: '9', '34en': '9', enable2: '9',
    '10': '10', in3: '10', '3a': '10',
    '11': '11', out3: '11', '3y': '11',
    '12': '12', gnd3: '12',
    '13': '13', gnd4: '13',
    '14': '14', out4: '14', '4y': '14',
    '15': '15', in4: '15', '4a': '15',
    '16': '16', vss: '16', vcc1: '16', vcc: '16'
  };

  var DCMOTOR_PIN_ALIASES = {
    '1': '1', '+': '1', a: '1', p1: '1',
    '2': '2', '-': '2', b: '2', p2: '2'
  };

  var STEPMOTOR_PIN_ALIASES = {
    a: 'A', '1': 'A', in1: 'A',
    b: 'B', '2': 'B', in2: 'B',
    c: 'C', '3': 'C', in3: 'C',
    d: 'D', '4': 'D', in4: 'D',
    com: 'COM', vcc: 'COM', '+5v': 'COM'
  };

  function canonicalPinForType(type, pin, comp) {
    var raw = str(pin);
    if (!raw) return '';
    if (type === 'pic16f887') {
      var n = resolvePicPin(raw);
      return n ? String(n) : '';
    }
    if (type === 'lcd16x2') {
      var lcdKey = raw.toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
      return LCD_PIN_ALIASES[lcdKey] || raw;
    }
    if (type === 'sevenseg') {
      var segKey = raw.toLowerCase().replace(/[\s\-_]/g, '');
      if (isBcdSevenSegComp(comp) && BCD_SEVENSEG_NUM_ALIASES[segKey]) {
        return BCD_SEVENSEG_NUM_ALIASES[segKey];
      }
      return SEVENSEG_PIN_ALIASES[segKey] || raw;
    }
    if (type === 'pickit3') {
      var pkKey = raw.toLowerCase().replace(/[\s\-_/]/g, '');
      return PICKIT_PIN_ALIASES[pkKey] || raw;
    }
    if (type === 'l293d') {
      var l293Key = raw.toLowerCase().replace(/[\s\-_/,]/g, '');
      return L293D_PIN_MAP[l293Key] || raw;
    }
    if (type === 'dcmotor') {
      var dcKey = raw.toLowerCase().replace(/[\s_]/g, '');
      return DCMOTOR_PIN_ALIASES[dcKey] || raw;
    }
    if (type === 'stepmotor') {
      var stKey = raw.toLowerCase().replace(/[\s\-_]/g, '');
      return STEPMOTOR_PIN_ALIASES[stKey] || raw;
    }
    if (/^\d+$/.test(raw)) return String(parseInt(raw, 10));
    return raw.toLowerCase().replace(/\s+/g, '');
  }

  function canonicalPowerNode(value) {
    var k = str(value).toUpperCase().replace(/\s+/g, '');
    if (!k) return null;
    if (k === '+5V' || k === '5V' || k === '5V0' || k === 'VDD' || k === '+5' || k === '5VOLT') return '+5V';
    if (k === 'GND' || k === 'GROUND' || k === 'VSS' || k === '0V' || k === 'TOPRAK' || k === 'GND0') return 'GND';
    if (k === 'VCC') return 'VCC';
    return null;
  }

  var COLOR_ALIASES = {
    red: 'red', kirmizi: 'red',
    green: 'green', yesil: 'green',
    blue: 'blue', mavi: 'blue',
    yellow: 'yellow', sari: 'yellow',
    white: 'white', beyaz: 'white',
    orange: 'orange', turuncu: 'orange',
    purple: 'purple', mor: 'purple',
    amber: 'amber', rgb: 'rgb'
  };

  function canonicalColor(value) {
    var s = str(value).toLowerCase().replace(/\s+/g, '');
    if (!s) return '';
    var ascii = asciify(s);
    if (COLOR_ALIASES[ascii]) return COLOR_ALIASES[ascii];
    if (COLOR_ALIASES[s]) return COLOR_ALIASES[s];
    if (/^#[0-9a-f]{3,8}$/.test(s)) return s;
    return s.slice(0, 24);
  }

  /* ---------- Bileşen tipleri ---------- */

  var TYPES = [
    'pic16f887', 'lcd16x2', 'resistor', 'led', 'button', 'potentiometer',
    'capacitor', 'crystal', 'buzzer', 'pickit3', 'sevenseg', 'l293d',
    'dcmotor', 'stepmotor', 'generic'
  ];

  var TYPE_ALIASES = {
    // PIC
    pic16f887: 'pic16f887', pic16f877a: 'pic16f887', pic16f877: 'pic16f887',
    pic: 'pic16f887', pic16: 'pic16f887', mcu: 'pic16f887',
    mikrodenetleyici: 'pic16f887', microcontroller: 'pic16f887',
    mikroislemci: 'pic16f887', cpu: 'pic16f887', '16f887': 'pic16f887',
    // LCD
    lcd16x2: 'lcd16x2', lcd1602: 'lcd16x2', lcd: 'lcd16x2',
    lcddisplay: 'lcd16x2', '16x2lcd': 'lcd16x2', lcd2x16: 'lcd16x2',
    // Direnç
    resistor: 'resistor', res: 'resistor', direnc: 'resistor',
    resistance: 'resistor', r: 'resistor', ohm: 'resistor',
    // LED
    led: 'led', lightemittingdiode: 'led', isik: 'led',
    // Buton
    button: 'button', btn: 'button', buton: 'button',
    pushbutton: 'button', tact: 'button', tactswitch: 'button',
    switch: 'button', anahtar: 'button', tus: 'button',
    // Potansiyometre
    potentiometer: 'potentiometer', pot: 'potentiometer',
    potansiyometre: 'potentiometer', trimpot: 'potentiometer',
    trimmer: 'potentiometer', potansiometre: 'potentiometer',
    // Kondansatör
    capacitor: 'capacitor', cap: 'capacitor', kondansator: 'capacitor',
    cond: 'capacitor', kondansatoru: 'capacitor',
    // Kristal
    crystal: 'crystal', xtal: 'crystal', kristal: 'crystal',
    oscillator: 'crystal', osilator: 'crystal', resonator: 'crystal',
    // Buzzer
    buzzer: 'buzzer', piezo: 'buzzer', hoparlor: 'buzzer',
    // PICkit3
    pickit3: 'pickit3', pickit: 'pickit3', pk3: 'pickit3',
    pickitiii: 'pickit3', programmer: 'pickit3', programlayici: 'pickit3',
    // 7 segment
    sevenseg: 'sevenseg', sevensegment: 'sevenseg', '7seg': 'sevenseg',
    '7segment': 'sevenseg', segment7: 'sevenseg', display7: 'sevenseg',
    sevensegdisplay: 'sevenseg', '7seggosterge': 'sevenseg',
    '7segbcd': 'sevenseg', sevensegbcd: 'sevenseg', bcd7seg: 'sevenseg', bcddisplay: 'sevenseg',
    // L293D motor sürücü
    l293d: 'l293d', l293: 'l293d', l293b: 'l293d',
    motordriver: 'l293d', motorsurucu: 'l293d', hbridge: 'l293d',
    // DC Motor
    dcmotor: 'dcmotor', motor: 'dcmotor', motor_dc: 'dcmotor',
    motordc: 'dcmotor', dc_motor: 'dcmotor',
    // Step Motor
    stepmotor: 'stepmotor', stepper: 'stepmotor', steppermotor: 'stepmotor',
    step_motor: 'stepmotor', motorstepper: 'stepmotor', '28byj48': 'stepmotor',
    // Genel
    generic: 'generic', other: 'generic', diger: 'generic'
  };

  var TYPE_LABELS = {
    pic16f887: 'PIC16F887',
    lcd16x2: 'LCD 16x2',
    resistor: 'Direnç',
    led: 'LED',
    button: 'Buton',
    potentiometer: 'Potansiyometre',
    capacitor: 'Kondansatör',
    crystal: 'Kristal',
    buzzer: 'Buzzer',
    pickit3: 'PICkit3',
    sevenseg: '7 Segment Gösterge',
    l293d: 'L293D Sürücü',
    dcmotor: 'DC Motor',
    stepmotor: 'Step Motor',
    generic: 'Bilinmeyen Bileşen'
  };

  var TYPE_PREFIX = {
    pic16f887: 'U',
    lcd16x2: 'LCD',
    resistor: 'R',
    led: 'D',
    button: 'SW',
    potentiometer: 'RV',
    capacitor: 'C',
    crystal: 'Y',
    buzzer: 'BZ',
    pickit3: 'PK',
    sevenseg: 'DS',
    l293d: 'U',
    dcmotor: 'M',
    stepmotor: 'M',
    generic: 'X'
  };

  function normalizeTypeKey(value) {
    return asciify(str(value)).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  // Bilinmeyen tipi etiketten tahmin etmeye çalışır (ör. label: "Direnç 220").
  function guessTypeFromText(value) {
    var key = normalizeTypeKey(value);
    if (!key) return null;
    if (TYPE_ALIASES[key]) return TYPE_ALIASES[key];
    var best = null;
    var bestLen = 0;
    for (var alias in TYPE_ALIASES) {
      if (!Object.prototype.hasOwnProperty.call(TYPE_ALIASES, alias)) continue;
      if (alias.length < 3) continue;
      if (key.indexOf(alias) >= 0 && alias.length > bestLen) {
        best = TYPE_ALIASES[alias];
        bestLen = alias.length;
      }
    }
    return best;
  }

  /* ---------- Varsayılan ayarlar ve hazır şablonlar ---------- */

  var DEFAULT_SETTINGS = {
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    apiKey: '',
    model: 'nvidia/nemotron-3.5-super-vl',
    temperature: 0.1,
    maxTokens: 6000
  };

  var PRESETS = {
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'nvidia/nemotron-3.5-super-vl',
      temperature: 0.1,
      maxTokens: 6000,
      needsKey: true,
      hint: 'OpenRouter anahtarı ile görsel destekli modeller (ör. Nemotron VL).'
    },
    ollama: {
      id: 'ollama',
      label: 'Ollama (yerel)',
      endpoint: 'http://localhost:11434/v1/chat/completions',
      model: 'qwen2.5vl',
      temperature: 0.1,
      maxTokens: 6000,
      needsKey: false,
      hint: 'Ollama yerel çalışır; API anahtarı boş bırakılabilir. Model adını değiştirebilirsiniz (ör. llava).'
    },
    opencodezen: {
      id: 'opencodezen',
      label: 'OpenCode Zen',
      endpoint: 'https://opencode.ai/zen/v1/chat/completions',
      model: 'claude-sonnet-4-6',
      temperature: 0.1,
      maxTokens: 6000,
      needsKey: true,
      hint: 'OpenCode anahtarınızla görsel destekli modeller. Model adını güncel katalogdan doğrulayın.'
    },
    custom: {
      id: 'custom',
      label: 'Özel / Custom',
      endpoint: '',
      model: '',
      temperature: 0.1,
      maxTokens: 6000,
      needsKey: true,
      hint: 'OpenAI uyumlu herhangi bir /chat/completions adresi kullanılabilir.'
    }
  };

  /* =========================================================
   * 2) SİSTEM PROMPTU
   * =======================================================*/

  var PIC_PINOUT_LINES = PIC_PIN_TABLE.map(function (p) {
    return '  pin ' + (p.n < 10 ? ' ' : '') + p.n + ' = ' + p.name + '   (' + p.alt + ')';
  });

  var SYSTEM_PROMPT_LINES = [
    'Sen "MicroLab 3D" uygulamasının devre görseli analiz modelisin.',
    'Görevin: Bir deney föyü fotoğrafındaki (Proteus şeması, breadboard veya Türkçe deney metni)',
    'elektronik devreyi okuyup YALNIZCA geçerli bir JSON nesnesi döndürmek.',
    '',
    '## OKUMA KURALLARI',
    '1. Görseldeki tüm yazıları oku: PIC pin etiketleri (RB0, RA1, MCLR, VDD, VSS...),',
    '   bileşen değerleri (220, 10k, 100nF, 16MHz...), LED renkleri, LCD/7 segment yazıları',
    '   ve fotoğrafın altındaki/yanındaki Türkçe açıklama metnini mutlaka dikkate al.',
    '   Açıklama metni bağlantı söylüyorsa (ör. "RB0 pinine 220 ohm direnç üzerinden kırmızı',
    '   LED bağlayın") bunu bağlantı olarak kullan.',
    '2. PIC16F887 pin ADLARINI her zaman aşağıdaki tablodan pin NUMARASINA çevir.',
    '   Örnek: RB0 -> 33, RA0 -> 2, MCLR -> 1, RD7 -> 30, RB7/ICSPDAT -> 40, OSC1 -> 13.',
    '3. Bileşenleri ve değerlerini çıkar: PIC16F887, direnç (ohm), LED (renk), buton,',
    '  16x2 LCD, potansiyometre, kristal, kondansatör, buzzer, 7 segment, PICkit3.',
    '   Direnç değerini renk bantlarından veya üzerindeki yazıdan oku; emin değilsen warnings.',
    '4. GİZLİ BESLEME PİNLERİNİ her zaman ekle (şemada çizilmemiş olsa bile):',
    '   U1 pin 11 -> +5V, U1 pin 32 -> +5V, U1 pin 12 -> GND, U1 pin 31 -> GND.',
    '5. PICkit3 (ICSP) bağlantılarını her zaman ekle ve pickit3 tipinde PK1 bileşeni oluştur:',
    '   U1 pin 1 (MCLR) -> PK1 MCLR, U1 pin 11 -> PK1 VDD, U1 pin 12 -> PK1 VSS,',
    '   U1 pin 40 (RB7/ICSPDAT) -> PK1 RB7, U1 pin 39 (RB6/ICSPCLK) -> PK1 RB6.',
    '6. Emin olmadığın hiçbir bağlantıyı UYDURMA. Şüpheli/okunamayan her şeyi',
    '   warnings dizisine kısa Türkçe cümlelerle yaz.',
    '7. Yalnızca JSON döndür. Markdown ```json fence, açıklama, selamlama, yorum YASAK.',
    '   Yanıtın ilk karakteri { ve son karakteri } olmalı.',
    '8. PROTEUS PIN OKUMA HASSASİYETİ: Her kablonun bağlandığı U1 bacağının ÜSTÜNDEKİ pin numarasını',
    '   VE kutu içindeki etiketi (RA5/AN4 = 7, RC4 = 23, RC5 = 24, RC6 = 25 gibi) birlikte okuyup çapraz doğrula;',
    '   potansiyometreyi ezbere RA0/AN0 (pin 2) yazma, LED\'leri 1 pin kaydırma.',
    '9. SANAL ÖLÇÜ ALETLERİNİ YOKSAY: Proteus şemalarındaki sanal ölçü aletlerini (Oscilloscope / Osiloskop,',
    '   DC Voltmeter / Voltmetre, Ammeter, Signal Generator, DCLOCK, Logic Analyzer, Probe) breadboard',
    '   bileşeni olarak ASLA "components" veya "connections" içine ekleme.'
  ];

  SYSTEM_PROMPT_LINES = SYSTEM_PROMPT_LINES.concat([
    '',
    '## PIC16F887 40 PIN TABLOSU (PDIP-40)',
    '13 ve 14 numaralı pinler OSC1/OSC2 (RA7/RA6) pinleridir.'
  ]).concat(PIC_PINOUT_LINES).concat([
    '',
    '## ÇIKTI ŞEMASI (tam olarak bu yapı)',
    '{',
    '  "title": "Kısa Türkçe devre adı",',
    '  "summary": "1-2 cümlelik Türkçe açıklama",',
    '  "confidence": 0.86,',
    '  "board": "830",',
    '  "components": [',
    '    { "id": "U1", "type": "pic16f887", "ref": "U1", "label": "PIC16F887", "value": "", "unit": "", "color": "" },',
    '    { "id": "R1", "type": "resistor", "ref": "R1", "label": "Direnç", "value": "220", "unit": "ohm", "color": "" },',
    '    { "id": "D1", "type": "led", "ref": "D1", "label": "LED", "value": "", "unit": "", "color": "red" },',
    '    { "id": "PK1", "type": "pickit3", "ref": "PK1", "label": "PICkit3", "value": "", "unit": "", "color": "" }',
    '  ],',
    '  "connections": [',
    '    { "from": { "component": "U1", "pin": "23" }, "to": { "component": "R1", "pin": "1" }, "net": "RC4_LED" },',
    '    { "from": { "component": "R1", "pin": "2" }, "to": { "component": "D1", "pin": "anode" } },',
    '    { "from": { "component": "D1", "pin": "cathode" }, "to": { "component": "GND" } },',
    '    { "from": { "component": "U1", "pin": "11" }, "to": { "component": "+5V" } }',
    '  ],',
    '  "notes": ["..."],',
    '  "warnings": ["..."],',
    '  "code": "void main() {\\n  ANSEL = 0;\\n  ANSELH = 0;\\n  TRISC.F4 = 0;\\n  PORTC.F4 = 0;\\n  while(1) {\\n    PORTC.F4 = 1;\\n    Delay_ms(500);\\n    PORTC.F4 = 0;\\n    Delay_ms(500);\\n  }\\n}",',
    '  "stages": []',
    '}'
  ]);

  SYSTEM_PROMPT_LINES = SYSTEM_PROMPT_LINES.concat([
    '',
    '## DESTEKLENEN TYPE DEĞERLERİ',
    'pic16f887 | lcd16x2 | resistor | led | button | potentiometer | capacitor |',
    'crystal | buzzer | pickit3 | sevenseg | l293d | dcmotor | stepmotor | generic',
    'Başka bir tip yazma; tanımadığın bileşeni "generic" yap ve warnings ekle.',
    '',
    '## BAĞLANTI KURALLARI',
    '- Pin numaralarını string olarak yaz: "33", "1", "40".',
    '- Güç uçları yalnızca component alanıyla: {"component":"+5V"}, {"component":"GND"}',
    '  (bu uçlarda pin alanı yazılmasın).',
    '- İki uçlu bileşenlerde pinler "1" ve "2" (direnç/kondansatör/buton/buzzer/kristal/dcmotor),',
    '  LED için "anode" ve "cathode", potansiyometre için "1", "2", "3",',
    '  l293d (16-pin DIP) için pin "1".."16", stepmotor için "A", "B", "C", "D" (varsa "COM") kullan.',
    '- ZORUNLU: "components" dizisinde yer alan HER bileşenin (özellikle buton pull-up/pull-down dirençleri R1 vb.)',
    '  "connections" dizisinde en az 2 geçerli bağlantısı (ve her uçta açık "pin" alanı: "1" / "2") OLMALIDIR. Bağlantısız bileşen bırakma.',
    '- 16x2 LCD pinleri: vss, vdd, v0, rs, rw, e, d0..d7, a, k.',
    '- 7SEG-BCD ve ÇOKLU 7-SEGMENT: Proteus şemasında altta sadece 4 giriş pini olan `7SEG-BCD` display görülürse `type: "sevenseg"`, `props: { "mode": "bcd" }` (veya `value: "bcd"`) olarak tanımla ve 4 giriş pinini LSB→MSB sırasıyla `"A"`, `"B"`, `"C"`, `"D"` (`D0→A, D1→B, D2→C, D3→D`; com/ortak uç ekleme) olarak çıkar. 2 veya 6 haneli (veya çoklu) displaylerde her haneyi soldan sağa ayrı `sevenseg` bileşeni (`DS1`, `DS2`, ...) olarak ver.',
    '- PIC16F887 bileşeni MUTLAKA "U1" id ile, tek bir tane olsun. Diğer id örnekleri:',
    '  R1, R2, D1, SW1, RV1, C1, Y1, BZ1, DS1, LCD1, PK1.',
    '- Aynı bağlantıyı iki kez yazma; net adı verebiliyorsan "net" alanına yaz (ör. "RB0_LED").',
    '- Analog/alternatif pin adlarını (AN0, INT, TX, RX, SDA, SCL, CCP1...) numaraya çevir.',
    '- Fotoğrafta okunamayan bağlantı varsa ekleme; "warnings" içine Türkçe yaz.',
    '',
    '## ÇOK AŞAMALI DENEYLER (opsiyonel "stages")',
    '- Föyde/"İşlemler" altında 2 veya daha fazla numaralı aşama varsa (ör. "1) 0→9 otomatik sayaç", "2) Butona basıldıkça artan sayaç"),',
    '  her aşamayı "stages" dizisine ekle: {"index":1,"title":"1. Aşama — ...","description":"...","confidence":0.85,"components":[...],"connections":[...],"code":"..."}.',
    '- ZORUNLU: Her stages[] elemanı KENDİ tam "components" (tam bileşen nesneleri listesi; yalnızca ID listesi yazma, boş components: [] bırakma),',
    '  "connections" dizilerini ve o aşamanın amacına uygun derlenebilir mikroC PRO for PIC "code" stringini içermelidir.',
    '- Her aşamada SADECE o aşamada gerçekten kullanılan bileşen/bağlantıları yaz (ör. 1. aşamada buton yoksa buton ve pull-up direnci koyma;',
    '  2. aşamada buton isteniyorsa buton + direnci ekle).',
    '- PIC16F887 (U1), PICkit3 (PK1), gizli besleme (11/32->+5V, 12/31->GND) ve ICSP bağlantıları sistem tarafından OTOMATİK eklenir;',
    '  bunları yazma. Çok aşamalı föylerde kökteki components/connections dizilerini boş bırakabilirsin;',
    '  tüm dikkatini stages[] içindeki gerçek bileşen ve pin bağlantılarına ver.',
    '- Şema doğruluğu: 7-segment varsa kullanılan tüm segment pinlerini (a..g, dp) ve ortak ucu (com -> +5V veya GND) birebir oku (4-pinli 7SEG-BCD ise ortak uç uydurma, yalnız A, B, C, D girişlerini bağla).',
    '- DİRENÇ KURALI (KESİN): Şemada veya föy metninde açıkça direnç çizilmemiş/yazılmamışsa ASLA kendi kendine segment direnci (7x 220Ω vb.) UYDURMA; PIC pinlerini doğrudan 7-segment pinlerine bağla. Sadece ortak uçta (COM) tek bir direnç varsa yalnızca o 1 direnci ekle; şemada gerçekten her segmentte ayrı direnç çizilmişse o zaman her birini yaz.',
    '- Buton varsa şemadaki pull-up/pull-down direncini ve gerçek PIC pinini birebir oku; emin olmadığın bağlantıyı UYDURMA, warnings ekle ve confidence değerini düşür (ör. 0.5 veya altı).',
    '- Tek aşamalı föylerde "stages" boş bırakılabilir veya tek elemanlı olabilir. Köke yine genel components/connections ve "code" yaz.',
    '',
    '## MİKROC PRO FOR PIC KODU ("code")',
    '- Kök "code" alanına (ve çok aşamalıysa her stages[] elemanının "code" alanına) çıkardığın gerçek PIC16F887 pinlerine',
    '  birebir uyumlu, derlenebilir mikroC PRO for PIC C kodu yaz (JSON string içinde \\n ile satır sonu kullan).',
    '- Analog pinleri dijital yapmak için "ANSEL = 0; ANSELH = 0;" (ADC kullanılıyorsa ilgili AN kanalını açık bırak),',
    '  giriş/çıkış yönleri için doğru TRISx/PORTx kayıtçılarını ayarla.',
    '- Standart mikroC PRO for PIC yapıları kullan: void main(), Delay_ms(...), Button(&PORTx, pin, ms, active),',
    '  LCD varsa sbit LCD_RS/EN/D4..D7 tanımları ile Lcd_Init/Lcd_Cmd/Lcd_Out, potansiyometre varsa ADC_Init/ADC_Read.',
    '- ZORUNLU PİN-KOD BİREBİR TUTARLILIK: "code" alanındaki TRISx, PORTx ve Button(&PORTx, bit, ...) pinleri,',
    '  aynı JSON/stage nesnesinin "connections" dizisinde çıkarılan gerçek U1 pin numaralarıyla (ör. pin 23 = RC4 -> TRISC/PORTC.F4,',
    '  pin 24 = RC5 -> PORTC.F5, pin 4 = RA2 -> TRISA.F2) %100 birebir aynı olmalıdır. Örnek şemadaki PORTB asla ezbere kopyalanmamalıdır.',
    '- BUTON POLARİTESİ: Buton pull-up (direnç +5V\'a, buton GND\'ye veya seri direnç üzerinden GND\'ye bağlı) ise',
    '  Active-LOW\'dur ve Button(&PORTx, bit, 10, 0) kullanılmalıdır; pull-down (direnç GND\'ye, buton +5V\'a bağlı) ise',
    '  Active-HIGH\'dır ve Button(&PORTx, bit, 10, 1) kullanılmalıdır.',
    '- GÖRSELDE KOD YOKSA ALGORİTMA / TEST KODU: Görselde yazılı C kodu olmasa bile föyün "Amaç / İşlemler" metninde',
    '  bir algoritma tanımlıysa (ör. "3-bit ADC çevrimi, 0-5V -> 0-7 arası yuvarlayarak 3 LED ile gösterim", sayaç, bar-graph vb.)',
    '  MUTLAKA föydeki algoritmayı uygula; yalnızca hiçbir amaç/işlem metni yoksa sade test kodu üret.',
    '- ADC / POTANSİYOMETRE KURALI: ADC_Read(ch) kanal numarası ve ANSEL/ANSELH biti, potansiyometre orta ucunun (pin "2")',
    '  bağlı olduğu gerçek U1 pininin ANx kanalına göre ayarlanmalıdır (ör. pin 7 = RA5/AN4 -> ANSEL = 0x10; ANSELH = 0; TRISA.F5 = 1; ADC_Read(4);).',
    '- N-BİT İKİLİK (BINARY) ADC LED GÖSTERİMİ: "N-bit ADC çevrimi / 0-(2^N-1) arası ikilik (binary) LED gösterimi" isteniyorsa',
    '  bar-graph (< 341, < 682) YAZMA; yuvarlama isteniyorsa sonuc = (adc_deger * ((1<<N)-1) + 511) / 1023; (3-bit için (adc_deger * 7 + 511) / 1023)',
    '  hesapla ve sonuc\'un bitlerini LSB->MSB sırasıyla LED 0..N-1 pinlerine yaz ((sonuc >> i) & 1).',
    '',
    '## ÖRNEK YORUM',
    'Fotoğrafta "RB0 pinine 220 ohm üzerinden kırmızı LED, buton RB1 ile GND arası"',
    'yazıyorsa: R1=220 ohm, D1=red LED, SW1=buton; U1.33->R1.1, R1.2->D1.anode,',
    'D1.cathode->GND, SW1.1->U1.34, SW1.2->GND bağlantılarını üret.',
    'Güç (VDD/VSS) ve PICkit3 ICSP bağlantıları otomatik eklendiği için bunları ayrıca yazma.',
    '',
    'Şimdi verilen görseli incele ve SADECE JSON döndür.'
  ]);

  var SYSTEM_PROMPT = SYSTEM_PROMPT_LINES.join('\n');

  var USER_PROMPT = [
    'Bu fotoğraftaki deney devresini incele.',
    'PIC16F887 bacaklarının üstündeki pin numarasını ve kutu içindeki pin etiketini (ör. RA5/AN4 = 7, RC4 = 23) birlikte okuyup çapraz doğrula; bileşen değerlerini ve alttaki Türkçe açıklamayı/amaç metnini oku.',
    'Föyde 2+ numaralı aşama varsa her aşama için "stages" dizisinde KENDİ tam bileşen nesneleriyle "components" (boş bırakma, yalnızca ID yazma) ve "connections" ver.',
    'Önce components ve connections dizilerini (gerçek U1 pin numaralarıyla) oluştur, "code" alanını her zaman EN SONDA ve sadece connections içindeki gerçek pinlere, ADC kanalına (ANx) ve buton polaritesine (pull-up=0, pull-down=1) göre yaz.',
    'Sözleşmedeki şemaya uygun, yalnızca JSON döndür.'
  ].join(' ');

  var MULTI_IMAGE_PROMPT_SUFFIX = [
    'ÖNEMLİ (ÇOKLU GÖRSEL): Gönderilen tüm görseller/sayfalar AYNI deneyin farklı sayfalarıdır (ör. bir sayfada Proteus şeması, diğerinde mikroC kodu veya açıklama bulunabilir).',
    'Tüm görsellerdeki bilgileri birleştir, şemadaki U1 pinleriyle koddaki sbit/TRIS/PORT tanımlarını çapraz doğrula ve tek bir birleşik devre JSON\'u ile tam "code" alanı üret.'
  ].join(' ');

  /* =========================================================
   * 3) JSON TEMİZLEME
   * =======================================================*/

  // Metin içindeki ilk '{' ile dengeli kapanış '}' arasını döndürür.
  // String içindeki kaçış karakterlerine dikkat eder.
  function extractBalancedObject(text) {
    var start = text.indexOf('{');
    if (start < 0) return null;
    var depth = 0;
    var inString = false;
    var escaped = false;
    for (var i = start; i < text.length; i++) {
      var ch = text.charAt(i);
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') { inString = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) return text.slice(start, i + 1);
      }
    }
    // Dengesizse son '}' karakterine kadar dene.
    var last = text.lastIndexOf('}');
    if (last > start) return text.slice(start, last + 1);
    return null;
  }

  function tryParseJson(text) {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch (e) {
      return { ok: false, error: e };
    }
  }

  /**
   * Model yanıtındaki markdown fence'leri, ön/arka metni temizler ve
   * ilk dengeli JSON nesnesini ayrıştırır.
   * @param {string|object} text
   * @returns {object}
   */
  function parseJsonResponse(text) {
    if (isPlainObject(text)) return text;
    var raw = str(text);
    if (!raw) throw userError('Model boş yanıt döndürdü. Farklı bir model veya daha net bir fotoğraf deneyin.');

    var cleaned = raw.replace(/^\uFEFF/, '').trim();

    // ```json ... ``` fence'lerini ayıkla
    var fence = cleaned.match(/```[a-zA-Z0-9_-]*\s*([\s\S]*?)```/);
    if (fence && fence[1] && fence[1].trim()) {
      cleaned = fence[1].trim();
    } else {
      cleaned = cleaned.replace(/```/g, ' ').trim();
    }

    var candidate = extractBalancedObject(cleaned);
    if (!candidate) {
      throw userError('Model yanıtı içinde JSON nesnesi bulunamadı. Lütfen tekrar deneyin.');
    }

    var parsed = tryParseJson(candidate);
    if (!parsed.ok) {
      // Sık görülen hataları onar: sondaki virgüller, akıllı tırnaklar.
      var repaired = candidate
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/,\s*([}\]])/g, '$1');
      parsed = tryParseJson(repaired);
    }
    if (!parsed.ok) {
      throw userError('Modelden geçerli JSON alınamadı. Yanıt bozuk geldi; tekrar deneyin veya modeli değiştirin.');
    }

    var value = parsed.value;
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        if (isPlainObject(value[i])) return value[i];
      }
      throw userError('Model bir dizi döndürdü; devre nesnesi bekleniyordu.');
    }
    if (!isPlainObject(value)) {
      throw userError('Model yanıtı bir JSON nesnesi değil.');
    }
    return value;
  }

  /* =========================================================
   * 4) NORMALİZASYON YARDIMCILARI
   * =======================================================*/

  // "220Ω" / "10K" / "100nF" / "16MHz" gibi değerleri value + unit'e ayırır.
  function cleanMeasure(value, unit, type) {
    var v = str(value).replace(/\s+/g, '');
    var u = str(unit);
    if (!v) return { value: '', unit: u };
    var m;

    if (type === 'resistor') {
      v = v.replace(/(ohms?|Ω|R)$/i, '');
      m = v.match(/^([0-9]+(?:[.,][0-9]+)?)([kKmMrR])?$/);
      if (m) {
        v = m[1].replace(',', '.') + (m[2] ? m[2].toLowerCase().replace('r', '') : '');
        u = 'ohm';
      } else if (!u) {
        u = 'ohm';
      }
    } else if (type === 'capacitor') {
      m = v.match(/^([0-9]+(?:[.,][0-9]+)?)([pnumµ]?)(?:F|f)$/);
      if (m) {
        v = m[1].replace(',', '.') + (m[2] || '');
        u = (m[2] ? m[2].replace('µ', 'u') : '') + 'F';
      }
    } else if (type === 'crystal') {
      m = v.match(/^([0-9]+(?:[.,][0-9]+)?)(MHz|mhz|kHz|khz|Hz|hz)$/);
      if (m) {
        v = m[1].replace(',', '.');
        var mult = m[2].toLowerCase();
        u = mult === 'mhz' ? 'MHz' : (mult === 'khz' ? 'kHz' : 'Hz');
      }
    }
    return { value: v, unit: u };
  }

  function sanitizeId(value) {
    return str(value).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 32);
  }

  // "r1" -> "R1", "buton1" -> "BUTON1" gibi kısa kimlikleri kanonikleştirir.
  // Tire/alt çizgi içeren kimlikler olduğu gibi korunur.
  function canonicalId(value) {
    var s = sanitizeId(value);
    if (!s) return '';
    if (/^[A-Za-z]+\d{1,3}$/.test(s)) return s.toUpperCase();
    return s;
  }

  function picPins() {
    return PIC_PIN_TABLE.map(function (p) {
      return { name: p.name, number: String(p.n), role: p.role };
    });
  }

  function pickitPins() {
    return PICKIT3_PINS.map(function (p) {
      return { name: p.name, number: p.number, role: p.role };
    });
  }

  function normalizePins(rawPins, type, comp) {
    if (!Array.isArray(rawPins)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < rawPins.length; i++) {
      var item = rawPins[i];
      var name = '';
      var number = '';
      var role = '';
      if (isPlainObject(item)) {
        name = str(item.name);
        number = str(item.number != null ? item.number : item.num);
        role = str(item.role);
      } else {
        name = str(item);
      }
      if (type === 'pic16f887') {
        var n = resolvePicPin(name) || resolvePicPin(number);
        if (!n) continue;
        name = picNameByNumber(n);
        number = String(n);
        for (var t = 0; t < PIC_PIN_TABLE.length; t++) {
          if (PIC_PIN_TABLE[t].n === n) { role = PIC_PIN_TABLE[t].role; break; }
        }
      } else {
        name = canonicalPinForType(type, name || number, comp);
        if (!number && /^\d+$/.test(name)) number = name;
      }
      var key = (name || number).toLowerCase();
      if (!key || seen[key]) continue;
      seen[key] = true;
      var entry = { name: name };
      if (number) entry.number = number;
      if (role) entry.role = role;
      out.push(entry);
    }
    return out;
  }

  /* =========================================================
   * 5) NORMALİZASYON (saf fonksiyon, idempotent)
   * =======================================================*/

  /**
   * Ham model çıktısını sözleşmedeki normalize devre JSON'una dönüştürür.
   * Altı garanti uygulanır:
   *  1) U1 (PIC16F887) her zaman vardır.
   *  2) Gizli besleme pinleri (11/32 -> +5V, 12/31 -> GND) eklenir.
   *  3) PICkit3 (PK1) ve ICSP bağlantıları eklenir.
   *  4) PIC pin adları numaraya çevrilir.
   *  5) Bağlantılar yön bağımsız tekilleştirilir.
   *  6) Girdi zaten normalize ise çıktı değişmez (idempotent).
   */
  function normalize(raw, opts) {
    var src = raw;

    if (typeof src === 'string') {
      try { src = parseJsonResponse(src); } catch (e) { src = {}; }
    }
    if (!isPlainObject(src)) src = {};
    if (!src.components && isPlainObject(src.circuit)) src = src.circuit;

    var warnings = [];
    var notes = [];
    var warnIndex = {};

    function warn(message) {
      var text = str(message);
      if (!text) return;
      var key = text.toLowerCase();
      if (warnIndex[key]) return;
      warnIndex[key] = true;
      warnings.push(text);
    }

    function addNote(message) {
      var text = str(message);
      if (!text) return;
      if (notes.indexOf(text) < 0) notes.push(text);
    }

    // Girdiden gelen uyarı/notları koru (önce onlar görünsün).
    var incomingWarnings = Array.isArray(src.warnings) ? src.warnings : (src.warnings ? [src.warnings] : []);
    for (var w = 0; w < incomingWarnings.length; w++) warn(incomingWarnings[w]);
    var incomingNotes = Array.isArray(src.notes) ? src.notes : (src.notes ? [src.notes] : []);
    for (var nt = 0; nt < incomingNotes.length; nt++) addNote(incomingNotes[nt]);

    /* ---------- 5.1 Ham bileşen listesi ---------- */

    var rawComponents = [];
    if (Array.isArray(src.components)) {
      rawComponents = src.components.slice();
    } else if (isPlainObject(src.components)) {
      Object.keys(src.components).forEach(function (key) {
        var value = src.components[key];
        if (isPlainObject(value)) {
          var copy = extend({}, value);
          if (!copy.id) copy.id = key;
          rawComponents.push(copy);
        } else {
          rawComponents.push({ id: key, type: value });
        }
      });
    }

    function detectType(comp) {
      var rawType = comp.type != null ? comp.type
        : (comp.kind != null ? comp.kind : comp.componentType);
      var key = normalizeTypeKey(rawType);
      if (key && TYPE_ALIASES[key]) {
        return { type: TYPE_ALIASES[key], guessed: false, rawType: str(rawType) };
      }
      // Etiket / id üzerinden tahmin
      var guess = guessTypeFromText(comp.label) || guessTypeFromText(comp.id) || guessTypeFromText(comp.ref);
      if (guess) {
        return { type: guess, guessed: true, rawType: str(rawType) };
      }
      return { type: 'generic', guessed: false, rawType: str(rawType) };
    }

    var VIRTUAL_INSTRUMENT_RE = /oscilloscope|osiloskop|voltmeter|voltmetre|ammeter|ampermetre|signalgen|dclock|logicanalyzer|probe/i;
    var ignoredVirtualIds = {};

    function isVirtualInstrumentText(value) {
      var text = asciify(str(value)).toLowerCase().replace(/[\s_\-]/g, '');
      return !!text && VIRTUAL_INSTRUMENT_RE.test(text);
    }

    var staged = [];
    for (var ci = 0; ci < rawComponents.length; ci++) {
      var item = rawComponents[ci];
      if (item == null) continue;
      var comp = isPlainObject(item) ? item : { type: item };
      var rawTypeStr = comp.type != null ? comp.type
        : (comp.kind != null ? comp.kind : comp.componentType);
      if (isVirtualInstrumentText(rawTypeStr) || isVirtualInstrumentText(comp.label) ||
          isVirtualInstrumentText(comp.id) || isVirtualInstrumentText(comp.ref)) {
        var virtId = sanitizeId(str(comp.id) || str(comp.ref)).toLowerCase();
        var virtRef = sanitizeId(str(comp.ref)).toLowerCase();
        if (virtId) ignoredVirtualIds[virtId] = true;
        if (virtRef) ignoredVirtualIds[virtRef] = true;
        continue;
      }
      var detected = detectType(comp);
      if (detected.guessed) {
        warn('Bileşen tipi net değil ("' + (detected.rawType || comp.label || comp.id || '?') +
          '"); "' + detected.type + '" olarak tahmin edildi.');
      } else if (detected.type === 'generic' && normalizeTypeKey(detected.rawType) !== 'generic' &&
                 normalizeTypeKey(detected.rawType) !== 'other' && normalizeTypeKey(detected.rawType) !== 'diger') {
        warn('Bilinmeyen bileşen tipi "' + (detected.rawType || '?') + '"; "generic" olarak işaretlendi.');
      }
      staged.push({
        comp: comp,
        type: detected.type,
        rawId: sanitizeId(str(comp.id) || str(comp.ref)),
        refRaw: sanitizeId(str(comp.ref)),
        index: ci,
        finalId: ''
      });
    }

    /* ---------- 5.2 Kimlik ataması (U1 ve PK1 rezerve) ---------- */

    var picEntry = null;
    var pkEntry = null;
    var rest = [];
    var extraPicCount = 0;

    for (var si = 0; si < staged.length; si++) {
      var s = staged[si];
      if (!picEntry && s.type === 'pic16f887') { picEntry = s; continue; }
      if (!pkEntry && s.type === 'pickit3') { pkEntry = s; continue; }
      if (s.type === 'pic16f887') extraPicCount++;
      rest.push(s);
    }
    if (extraPicCount > 0) {
      warn('Birden fazla PIC16F887 algılandı; yalnızca ilki U1 olarak kullanılıyor.');
    }

    var seenIds = {};
    var lookup = {};
    var idCounters = {};
    var renameWarnings = [];

    function claimId(preferred) {
      var base = canonicalId(preferred) || 'X';
      var id = base;
      var suffix = 2;
      while (seenIds[id.toLowerCase()]) {
        id = base + '-' + suffix;
        suffix++;
      }
      seenIds[id.toLowerCase()] = true;
      return id;
    }

    function registerAlias(alias, id) {
      var key = str(alias).toLowerCase();
      if (!key || !id) return;
      if (!lookup[key]) lookup[key] = id;
    }

    // Otomatik eklenecek U1/PK1 kimliklerini önceden rezerve et; böylece
    // modelin verdiği aynı id'li bileşenler çakışmaz.
    if (!picEntry) seenIds.u1 = true;
    if (!pkEntry) seenIds.pk1 = true;

    if (picEntry) {
      picEntry.finalId = claimId('U1');
      if (picEntry.rawId && picEntry.rawId.toLowerCase() !== 'u1') {
        renameWarnings.push('PIC bileşeni "' + picEntry.rawId + '" -> "U1" olarak adlandırıldı.');
      }
    }

    if (pkEntry) {
      pkEntry.finalId = claimId('PK1');
      if (pkEntry.rawId && pkEntry.rawId.toLowerCase() !== 'pk1') {
        renameWarnings.push('PICkit3 bileşeni "' + pkEntry.rawId + '" -> "PK1" olarak adlandırıldı.');
      }
    }

    for (var ri = 0; ri < rest.length; ri++) {
      var entry = rest[ri];
      var preferred = entry.rawId ? canonicalId(entry.rawId) : '';
      if (!preferred) {
        var prefix = TYPE_PREFIX[entry.type] || 'X';
        idCounters[prefix] = (idCounters[prefix] || 0) + 1;
        preferred = prefix + idCounters[prefix];
        while (seenIds[preferred.toLowerCase()]) {
          idCounters[prefix]++;
          preferred = prefix + idCounters[prefix];
        }
      }
      entry.finalId = claimId(preferred);
      if (entry.rawId && entry.rawId.toLowerCase() !== entry.finalId.toLowerCase()) {
        renameWarnings.push('"' + entry.rawId + '" kimliği kullanıldığı için "' +
          entry.finalId + '" olarak yeniden adlandırıldı.');
      }
    }

    for (var rw = 0; rw < renameWarnings.length; rw++) warn(renameWarnings[rw]);

    /* ---------- 5.3 Bileşen nesneleri ---------- */

    function buildComponent(entry, id) {
      var c = entry.comp;
      var type = entry.type;
      var rawValue = c.value != null ? c.value : (c.val != null ? c.val : (c.deger != null ? c.deger : ''));
      var cleaned = cleanMeasure(rawValue, c.unit, type);
      var out = {
        id: id,
        type: type,
        ref: id,
        label: str(c.label) || TYPE_LABELS[type] || id,
        value: cleaned.value,
        unit: cleaned.unit,
        color: canonicalColor(c.color)
      };
      var rawTypeKey = normalizeTypeKey(c.type != null ? c.type : (c.kind != null ? c.kind : c.componentType));
      var isBcdAlias = rawTypeKey === '7segbcd' || rawTypeKey === 'sevensegbcd' ||
        rawTypeKey === 'bcd7seg' || rawTypeKey === 'bcddisplay';
      if (isPlainObject(c.props)) out.props = extend({}, c.props);
      if (type === 'sevenseg' && (isBcdAlias || isBcdSevenSegComp(out))) {
        out.props = extend({ mode: 'bcd' }, out.props);
      }
      var pins;
      if (type === 'pic16f887') pins = picPins();
      else if (type === 'pickit3') pins = pickitPins();
      else pins = normalizePins(c.pins, type, out);
      if (pins && pins.length) out.pins = pins;
      return out;
    }

    function makePicComponent() {
      return {
        id: 'U1',
        type: 'pic16f887',
        ref: 'U1',
        label: 'PIC16F887',
        value: '',
        unit: '',
        color: '',
        pins: picPins()
      };
    }

    function makePickitComponent() {
      return {
        id: 'PK1',
        type: 'pickit3',
        ref: 'PK1',
        label: 'PICkit3',
        value: '',
        unit: '',
        color: '',
        pins: pickitPins()
      };
    }

    var components = [];
    var picAdded = false;
    var pickitAdded = false;

    if (picEntry) {
      components.push(buildComponent(picEntry, 'U1'));
    } else {
      components.push(makePicComponent());
      picAdded = true;
    }

    if (pkEntry) {
      components.push(buildComponent(pkEntry, 'PK1'));
    } else {
      components.push(makePickitComponent());
      pickitAdded = true;
    }

    for (var ei = 0; ei < rest.length; ei++) {
      components.push(buildComponent(rest[ei], rest[ei].finalId));
    }

    var byId = {};
    for (var bi = 0; bi < components.length; bi++) {
      byId[components[bi].id.toLowerCase()] = components[bi];
      registerAlias(components[bi].id, components[bi].id);
    }

    // Eski (ham) kimlikleri yeni kimliklere bağla.
    var allEntries = [];
    if (picEntry) allEntries.push(picEntry);
    if (pkEntry) allEntries.push(pkEntry);
    for (var ae = 0; ae < rest.length; ae++) allEntries.push(rest[ae]);

    for (var ai = 0; ai < allEntries.length; ai++) {
      var e2 = allEntries[ai];
      if (e2.rawId) registerAlias(e2.rawId, e2.finalId);
      if (e2.refRaw) registerAlias(e2.refRaw, e2.finalId);
    }

    function getComponent(ref) {
      var key = str(ref).toLowerCase();
      if (!key) return null;
      return byId[key] || null;
    }

    /* ---------- 5.4 Uç (endpoint) çözümleme ---------- */

    function splitEndpointString(value) {
      var s = str(value);
      if (!s) return { component: '', pin: '' };
      var pinMatch = s.match(/^([A-Za-z][A-Za-z0-9_\-]*)\s+(?:pin|pino|bacak|numarali|numaralı)\s*[:#]?\s*([A-Za-z0-9_+\-]+)$/i);
      if (pinMatch) return { component: pinMatch[1], pin: pinMatch[2] };
      var sep = s.search(/[:/|]/);
      if (sep > 0) return { component: s.slice(0, sep), pin: s.slice(sep + 1) };
      var dot = s.lastIndexOf('.');
      if (dot > 0) return { component: s.slice(0, dot), pin: s.slice(dot + 1) };
      return { component: s, pin: '' };
    }

    function lookupId(ref) {
      var key = str(ref).toLowerCase();
      if (!key) return null;
      return lookup[key] || lookup[key.replace(/\s+/g, '')] || null;
    }

    // Dönüş: { ok:true, ep } veya { ok:false, reason }
    function normalizeEndpoint(value) {
      var compName = '';
      var pin = '';

      if (value == null) return { ok: false, reason: 'boş uç' };

      if (typeof value === 'string') {
        var s = str(value);
        if (!s) return { ok: false, reason: 'boş uç' };
        var parts = splitEndpointString(s);
        compName = parts.component;
        pin = parts.pin;
      } else if (isPlainObject(value)) {
        compName = str(value.component != null ? value.component
          : (value.part != null ? value.part
            : (value.ref != null ? value.ref
              : (value.id != null ? value.id : value.name))));
        pin = str(value.pin != null ? value.pin
          : (value.pinNumber != null ? value.pinNumber
            : (value.terminal != null ? value.terminal : '')));
      } else {
        return { ok: false, reason: 'geçersiz uç' };
      }

      compName = str(compName);
      if (!compName) return { ok: false, reason: 'bileşen adı yok' };

      var targetId = lookupId(compName);
      if (targetId) {
        var component = getComponent(targetId);
        var type = component ? component.type : 'generic';
        var outPin = '';
        if (pin !== '') {
          outPin = canonicalPinForType(type, pin, component);
          if (!outPin) {
            warn('"' + targetId + '" için tanınmayan pin "' + pin + '"; olduğu gibi bırakıldı.');
            outPin = str(pin);
          }
        }
        return { ok: true, ep: { component: targetId, pin: outPin } };
      }

      var power = canonicalPowerNode(compName);
      if (power) return { ok: true, ep: { component: power } };

      var compKey = sanitizeId(compName).toLowerCase();
      if (ignoredVirtualIds[compKey] || isVirtualInstrumentText(compName)) {
        return { ok: false, ignored: true, reason: 'sanal ölçü aleti "' + compName + '"' };
      }

      return { ok: false, reason: 'bilinmeyen bileşen "' + compName + '"' };
    }

    /* ---------- 5.5 Bağlantılar (dedupe + zorunlu eklemeler) ---------- */

    var connections = [];
    var connectionKeys = {};

    function endpointKey(ep) {
      return String(ep.component).toLowerCase() + (ep.pin ? ':' + String(ep.pin).toLowerCase() : '');
    }

    function addConnection(a, b, info) {
      if (!a || !b) return false;
      var ka = endpointKey(a);
      var kb = endpointKey(b);
      if (ka === kb) return false;
      var key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (connectionKeys[key]) return false;
      connectionKeys[key] = true;
      var conn = { from: a, to: b };
      if (info && info.net) conn.net = info.net;
      if (info && info.color) conn.color = info.color;
      connections.push(conn);
      return true;
    }

    var rawConnections = Array.isArray(src.connections) ? src.connections.slice()
      : (Array.isArray(src.wires) ? src.wires.slice() : []);

    var hadRawRoot = rawComponents.length > 0 || rawConnections.length > 0;
    var droppedConnections = 0;
    var userConnections = 0;

    for (var qi = 0; qi < rawConnections.length; qi++) {
      var conn = rawConnections[qi];
      var fromRaw = null;
      var toRaw = null;
      var net = '';
      var color = '';

      if (Array.isArray(conn)) {
        fromRaw = { component: conn[0], pin: conn[1] };
        toRaw = { component: conn[2], pin: conn[3] };
      } else if (isPlainObject(conn)) {
        fromRaw = conn.from != null ? conn.from
          : (conn.source != null ? conn.source : (conn.a != null ? conn.a : null));
        toRaw = conn.to != null ? conn.to
          : (conn.target != null ? conn.target : (conn.b != null ? conn.b : null));
        if (fromRaw == null && conn.fromComponent != null) {
          fromRaw = { component: conn.fromComponent, pin: conn.fromPin };
        }
        if (toRaw == null && conn.toComponent != null) {
          toRaw = { component: conn.toComponent, pin: conn.toPin };
        }
        net = str(conn.net || conn.signal || conn.label);
        color = canonicalColor(conn.color);
      } else {
        continue;
      }

      var nf = normalizeEndpoint(fromRaw);
      var nt = normalizeEndpoint(toRaw);
      if (!nf.ok) {
        if (!nf.ignored) {
          warn('Bağlantı atlandı (' + nf.reason + ').');
          droppedConnections++;
        }
        continue;
      }
      if (!nt.ok) {
        if (!nt.ignored) {
          warn('Bağlantı atlandı (' + nt.reason + ').');
          droppedConnections++;
        }
        continue;
      }
      if (addConnection(nf.ep, nt.ep, { net: net, color: color })) userConnections++;
    }

    // Garanti 2: gizli besleme pinleri
    var powerAdded = 0;
    if (addConnection({ component: 'U1', pin: '11' }, { component: '+5V' }, { net: 'VDD' })) powerAdded++;
    if (addConnection({ component: 'U1', pin: '32' }, { component: '+5V' }, { net: 'VDD' })) powerAdded++;
    if (addConnection({ component: 'U1', pin: '12' }, { component: 'GND' }, { net: 'VSS' })) powerAdded++;
    if (addConnection({ component: 'U1', pin: '31' }, { component: 'GND' }, { net: 'VSS' })) powerAdded++;

    for (var li = 0; li < components.length; li++) {
      if (components[li].type !== 'l293d') continue;
      var lid = components[li].id;
      addConnection({ component: lid, pin: '4' }, { component: 'GND' }, { net: 'GND' });
      addConnection({ component: lid, pin: '5' }, { component: 'GND' }, { net: 'GND' });
      addConnection({ component: lid, pin: '16' }, { component: '+5V' }, { net: 'VCC1' });
      addConnection({ component: lid, pin: '8' }, { component: '+5V' }, { net: 'VS' });
    }

    // Garanti 3: PICkit3 ICSP bağlantıları
    var icspAdded = 0;
    if (addConnection({ component: 'U1', pin: '1' }, { component: 'PK1', pin: 'MCLR' }, { net: 'MCLR' })) icspAdded++;
    if (addConnection({ component: 'U1', pin: '11' }, { component: 'PK1', pin: 'VDD' }, { net: 'VDD' })) icspAdded++;
    if (addConnection({ component: 'U1', pin: '12' }, { component: 'PK1', pin: 'VSS' }, { net: 'VSS' })) icspAdded++;
    if (addConnection({ component: 'U1', pin: '40' }, { component: 'PK1', pin: 'RB7' }, { net: 'ICSPDAT' })) icspAdded++;
    if (addConnection({ component: 'U1', pin: '39' }, { component: 'PK1', pin: 'RB6' }, { net: 'ICSPCLK' })) icspAdded++;

    if (picAdded) addNote('PIC16F887 (U1) bileşeni otomatik eklendi.');
    if (pickitAdded) addNote('PICkit3 (PK1) bileşeni otomatik eklendi.');
    if (powerAdded > 0) addNote('Gizli besleme pinleri eklendi: 11/32 -> +5V, 12/31 -> GND.');
    if (icspAdded > 0) addNote('PICkit3 ICSP bağlantıları eklendi (MCLR, VDD, VSS, RB7/ICSPDAT, RB6/ICSPCLK).');

    /* ---------- 5.6 Başlık, özet, güven, board ---------- */

    function deriveTitle(list) {
      var labels = [];
      for (var i = 0; i < list.length; i++) {
        var t = list[i].type;
        if (t === 'pic16f887' || t === 'pickit3' || t === 'generic') continue;
        var label = TYPE_LABELS[t];
        if (label && labels.indexOf(label) < 0) labels.push(label);
      }
      if (!labels.length) return 'Fotoğraftan Okunan Devre';
      return labels.slice(0, 3).join(' + ') + ' Devresi';
    }

    function normalizeBoard(value) {
      var s = str(value).toLowerCase();
      if (!s) return '830';
      if (s.indexOf('400') >= 0 || s.indexOf('half') >= 0 || s.indexOf('yarim') >= 0) return '400';
      return '830';
    }

    var title = str(src.title) || str(src.name) || deriveTitle(components);
    var summary = str(src.summary) || str(src.description);

    var rawConfidence = num(src.confidence, NaN);
    var confidence;
    if (!isFinite(rawConfidence)) {
      if (opts && opts._isStage && isFinite(opts.parentConfidence)) {
        confidence = opts.parentConfidence;
      } else {
        confidence = 0.5;
        warn('Model güven skoru (confidence) vermedi veya geçersizdi; 0.5 kabul edildi.');
      }
    } else {
      if (rawConfidence > 1 && rawConfidence <= 100) rawConfidence = rawConfidence / 100;
      confidence = clamp(rawConfidence, 0, 1);
    }
    if (droppedConnections > 0 || (hadRawRoot && userConnections === 0)) {
      confidence = Math.min(confidence, 0.5);
    }

    function hasRealParts(list) {
      if (!Array.isArray(list)) return false;
      for (var hi = 0; hi < list.length; hi++) {
        var ht = list[hi] && list[hi].type;
        if (ht && ht !== 'pic16f887' && ht !== 'pickit3') return true;
      }
      return false;
    }

    function cloneJson(v) {
      return JSON.parse(JSON.stringify(v));
    }

    function resolveRootComponent(ref) {
      var id = lookupId(ref);
      if (id) {
        var found = getComponent(id);
        if (found) return found;
      }
      return getComponent(ref);
    }

    function extractEndpointCompRef(ep) {
      if (ep == null) return '';
      if (typeof ep === 'string') return splitEndpointString(ep).component;
      if (isPlainObject(ep)) {
        return str(ep.component != null ? ep.component
          : (ep.part != null ? ep.part
            : (ep.ref != null ? ep.ref
              : (ep.id != null ? ep.id : ep.name))));
      }
      return '';
    }

    var STAGE_FALLBACK_WARNING = 'Bu aşama için ayrı bileşen listesi verilmedi; ana devre kullanıldı.';
    var CODE_AUTOCORRECT_WARNING = 'Kod devre pinlerine göre otomatik düzeltildi';
    var rootHasReal = hasRealParts(components);
    function normalizeCode(obj) {
      if (!obj || typeof obj !== 'object') return '';
      var raw = obj.code != null ? obj.code
        : (obj.mikroC != null ? obj.mikroC
        : (obj.mikroc != null ? obj.mikroc
        : (obj.sourceCode != null ? obj.sourceCode : '')));
      if (typeof raw !== 'string') return '';
      return raw
        .replace(/\r\n/g, '\n')
        .replace(/^\s*```(?:c|cpp|mikroc)?\s*\n?/i, '')
        .replace(/\n?\s*```\s*$/i, '')
        .trim();
    }

    function extractCircuitIoPins(compList, connList) {
      var comps = Array.isArray(compList) ? compList : [];
      var conns = Array.isArray(connList) ? connList : [];
      var compById = {};
      var picId = 'U1';
      var i;

      for (i = 0; i < comps.length; i++) {
        var c = comps[i];
        if (!c || !c.id) continue;
        var uid = str(c.id).toUpperCase();
        compById[uid] = c;
        if (str(c.type).toLowerCase() === 'pic16f887') picId = uid;
      }

      var adj = {};
      var compPins = {};
      function addEdge(a, b) {
        if (!a || !b || a === b) return;
        if (!adj[a]) adj[a] = [];
        if (!adj[b]) adj[b] = [];
        if (adj[a].indexOf(b) < 0) adj[a].push(b);
        if (adj[b].indexOf(a) < 0) adj[b].push(a);
      }
      function endpointKey(ep) {
        if (!ep) return '';
        var cid = str(ep.component);
        var pin = str(ep.pin);
        var pwr = canonicalPowerNode(cid) || canonicalPowerNode(pin);
        if (pwr) return 'PWR:' + pwr;
        if (!cid) return '';
        var ucid = cid.toUpperCase();
        var upin = pin ? pin.toUpperCase() : '1';
        if (!compPins[ucid]) compPins[ucid] = [];
        if (compPins[ucid].indexOf(upin) < 0) compPins[ucid].push(upin);
        return ucid + ':' + upin;
      }

      for (i = 0; i < conns.length; i++) {
        var cn = conns[i];
        if (!cn || !cn.from || !cn.to) continue;
        addEdge(endpointKey(cn.from), endpointKey(cn.to));
      }

      // Dirençlerin iki ucu arasında seri geçiş kenarı ekle
      for (var cidKey in compById) {
        if (!Object.prototype.hasOwnProperty.call(compById, cidKey)) continue;
        if (str(compById[cidKey].type).toLowerCase() === 'resistor') {
          var rPins = compPins[cidKey] || [];
          for (var rp = 1; rp < rPins.length; rp++) {
            addEdge(cidKey + ':' + rPins[0], cidKey + ':' + rPins[rp]);
          }
        }
      }

      function parsePicIo(nodeKey) {
        if (nodeKey.indexOf(picId + ':') !== 0) return null;
        var pinPart = nodeKey.slice(picId.length + 1);
        var pinNum = resolvePicPin(pinPart);
        var pinName = pinNum ? PIC_NAME_BY_NUMBER[pinNum] : pinPart;
        var m = /^R([A-E])([0-7])$/i.exec(str(pinName));
        if (!m) return null;
        return { pin: pinNum, port: m[1].toUpperCase(), bit: parseInt(m[2], 10), pinName: 'R' + m[1].toUpperCase() + m[2] };
      }

      function findAnChannel(pinNum) {
        if (!pinNum) return null;
        for (var pk = 0; pk < PIC_PIN_TABLE.length; pk++) {
          if (PIC_PIN_TABLE[pk].n === pinNum) {
            var anMatch = /\bAN(\d+)\b/i.exec(String(PIC_PIN_TABLE[pk].alt || ''));
            return anMatch ? parseInt(anMatch[1], 10) : null;
          }
        }
        return null;
      }

      function traceFromNode(startKey) {
        var visited = {};
        var queue = [startKey];
        visited[startKey] = true;
        var foundPic = null;
        var foundPower = null;
        while (queue.length > 0) {
          var cur = queue.shift();
          var nexts = adj[cur] || [];
          for (var ni = 0; ni < nexts.length; ni++) {
            var nxt = nexts[ni];
            if (visited[nxt]) continue;
            visited[nxt] = true;
            if (nxt === 'PWR:+5V' || nxt === 'PWR:GND') {
              if (!foundPower) foundPower = nxt.slice(4);
              continue;
            }
            var picInfo = parsePicIo(nxt);
            if (picInfo) {
              if (!foundPic) foundPic = picInfo;
              continue;
            }
            var colonIdx = nxt.indexOf(':');
            var nxtCompId = colonIdx >= 0 ? nxt.slice(0, colonIdx) : nxt;
            var nxtComp = compById[nxtCompId];
            if (nxtComp && str(nxtComp.type).toLowerCase() === 'resistor') {
              queue.push(nxt);
            }
          }
        }
        return { pic: foundPic, power: foundPower };
      }

      var leds = [];
      var buttons = [];
      var sevensegs = [];
      var pots = [];

      for (i = 0; i < comps.length; i++) {
        var comp = comps[i];
        if (!comp || !comp.id) continue;
        var idUp = str(comp.id).toUpperCase();
        var type = str(comp.type).toLowerCase();
        var pins = compPins[idUp] || [];

        if (type === 'led') {
          var ledPin = null;
          var activeLow = false;
          var anodeRes = pins.indexOf('ANODE') >= 0 ? traceFromNode(idUp + ':ANODE') : null;
          var cathodeRes = pins.indexOf('CATHODE') >= 0 ? traceFromNode(idUp + ':CATHODE') : null;
          if (anodeRes && anodeRes.pic) {
            ledPin = anodeRes.pic;
          } else if (cathodeRes && cathodeRes.pic) {
            ledPin = cathodeRes.pic;
            activeLow = !!(anodeRes && anodeRes.power === '+5V');
          } else {
            for (var lp = 0; lp < pins.length && !ledPin; lp++) {
              var tr = traceFromNode(idUp + ':' + pins[lp]);
              if (tr.pic) ledPin = tr.pic;
            }
          }
          if (ledPin) {
            leds.push({ id: comp.id, port: ledPin.port, bit: ledPin.bit, pinName: ledPin.pinName, activeLow: activeLow });
          }
        } else if (type === 'button') {
          var btnPin = null;
          var picSidePins = {};
          var otherPower = null;
          var picSidePower = null;
          var bp;
          for (bp = 0; bp < pins.length; bp++) {
            var btr = traceFromNode(idUp + ':' + pins[bp]);
            if (btr.pic && !btnPin) {
              btnPin = btr.pic;
              picSidePins[pins[bp]] = true;
              if (btr.power) picSidePower = btr.power;
            }
          }
          for (bp = 0; bp < pins.length; bp++) {
            if (picSidePins[pins[bp]]) continue;
            var otr = traceFromNode(idUp + ':' + pins[bp]);
            if (otr.power) {
              otherPower = otr.power;
              break;
            }
          }
          if (btnPin) {
            var activeLevel = 0;
            if (otherPower === '+5V') activeLevel = 1;
            else if (otherPower === 'GND') activeLevel = 0;
            else if (picSidePower === 'GND') activeLevel = 1;
            else if (picSidePower === '+5V') activeLevel = 0;
            buttons.push({ id: comp.id, port: btnPin.port, bit: btnPin.bit, pinName: btnPin.pinName, activeLevel: activeLevel });
          }
        } else if (type === 'sevenseg') {
          var portCounts = {};
          var segPins = [];
          var isCommonAnode = str(comp.common).toLowerCase() === 'anode';
          for (var sp = 0; sp < pins.length; sp++) {
            var spName = pins[sp];
            var strRes = traceFromNode(idUp + ':' + spName);
            if (spName === 'COM' || spName === 'COMMON') {
              if (strRes.power === '+5V') isCommonAnode = true;
              else if (strRes.power === 'GND') isCommonAnode = false;
            } else if (strRes.pic) {
              segPins.push(strRes.pic);
              portCounts[strRes.pic.port] = (portCounts[strRes.pic.port] || 0) + 1;
            }
          }
          var bestPort = null;
          var bestCount = 0;
          for (var pk in portCounts) {
            if (Object.prototype.hasOwnProperty.call(portCounts, pk) && portCounts[pk] > bestCount) {
              bestCount = portCounts[pk];
              bestPort = pk;
            }
          }
          if (bestPort) {
            sevensegs.push({ id: comp.id, port: bestPort, pins: segPins, commonAnode: isCommonAnode });
          }
        } else if (type === 'potentiometer') {
          var potPin = null;
          var wiperRes = pins.indexOf('2') >= 0 ? traceFromNode(idUp + ':2') : null;
          if (wiperRes && wiperRes.pic) {
            potPin = wiperRes.pic;
          } else {
            for (var pp = 0; pp < pins.length && !potPin; pp++) {
              var ptr = traceFromNode(idUp + ':' + pins[pp]);
              if (ptr.pic) potPin = ptr.pic;
            }
          }
          if (potPin) {
            pots.push({
              id: comp.id,
              pin: potPin.pin,
              port: potPin.port,
              bit: potPin.bit,
              pinName: potPin.pinName,
              anChannel: findAnChannel(potPin.pin)
            });
          }
        }
      }

      return { leds: leds, buttons: buttons, sevensegs: sevensegs, pots: pots };
    }

    function synthesizeMikroCCode(compList, connList) {
      var io = extractCircuitIoPins(compList, connList);
      var leds = io.leds;
      var buttons = io.buttons;
      var sevensegs = io.sevensegs;
      var pots = io.pots || [];
      var lines = [];
      var outPorts = {};
      var i;

      if (sevensegs.length > 0) {
        var isAnode = sevensegs[0].commonAnode;
        lines.push(
          isAnode
            ? 'const unsigned char SEG_DIGITS[10] = {0xC0, 0xF9, 0xA4, 0xB0, 0x99, 0x92, 0x82, 0xF8, 0x80, 0x90};'
            : 'const unsigned char SEG_DIGITS[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};'
        );
        lines.push('');
      }

      lines.push('void main() {');
      if (sevensegs.length > 0) {
        lines.push('  unsigned char digit = 0;');
      }
      if (pots.length > 0) {
        lines.push('  unsigned int adc_deger;');
        lines.push('  unsigned char sonuc;');
      }
      var anselMask = 0;
      var anselhMask = 0;
      for (i = 0; i < pots.length; i++) {
        if (pots[i].anChannel != null) {
          if (pots[i].anChannel < 8) anselMask |= (1 << pots[i].anChannel);
          else if (pots[i].anChannel <= 13) anselhMask |= (1 << (pots[i].anChannel - 8));
        }
      }
      lines.push('  ANSEL = ' + (anselMask ? ('0x' + anselMask.toString(16).toUpperCase()) : '0') + ';');
      lines.push('  ANSELH = ' + (anselhMask ? ('0x' + anselhMask.toString(16).toUpperCase()) : '0') + ';');

      for (i = 0; i < leds.length; i++) outPorts[leds[i].port] = true;
      for (i = 0; i < sevensegs.length; i++) outPorts[sevensegs[i].port] = true;

      var portOrder = ['A', 'B', 'C', 'D', 'E'];
      for (i = 0; i < portOrder.length; i++) {
        var p = portOrder[i];
        if (outPorts[p]) {
          lines.push('  TRIS' + p + ' = 0x00;');
          lines.push('  PORT' + p + ' = 0x00;');
        }
      }
      for (i = 0; i < buttons.length; i++) {
        lines.push('  TRIS' + buttons[i].port + '.F' + buttons[i].bit + ' = 1;');
      }
      for (i = 0; i < pots.length; i++) {
        lines.push('  TRIS' + pots[i].port + '.F' + pots[i].bit + ' = 1;');
      }
      if (pots.length > 0) {
        lines.push('  ADC_Init();');
      }

      lines.push('');
      lines.push('  while (1) {');

      if (sevensegs.length > 0) {
        var segPort = sevensegs[0].port;
        if (buttons.length > 0) {
          var b0 = buttons[0];
          lines.push('    PORT' + segPort + ' = SEG_DIGITS[digit];');
          lines.push('    if (PORT' + b0.port + '.F' + b0.bit + ' == ' + b0.activeLevel + ') {');
          lines.push('      digit = (digit + 1) % 10;');
          lines.push('      PORT' + segPort + ' = SEG_DIGITS[digit];');
          for (i = 0; i < leds.length; i++) {
            lines.push('      PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 0 : 1) + ';');
          }
          lines.push('      Delay_ms(250);');
          for (i = 0; i < leds.length; i++) {
            lines.push('      PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 1 : 0) + ';');
          }
          lines.push('    }');
          lines.push('    Delay_ms(20);');
        } else {
          lines.push('    PORT' + segPort + ' = SEG_DIGITS[digit];');
          for (i = 0; i < leds.length; i++) {
            lines.push('    PORT' + leds[i].port + '.F' + leds[i].bit + ' = (digit & 1) ? ' + (leds[i].activeLow ? 0 : 1) + ' : ' + (leds[i].activeLow ? 1 : 0) + ';');
          }
          lines.push('    digit = (digit + 1) % 10;');
          lines.push('    Delay_ms(500);');
        }
      } else if (pots.length > 0 && leds.length > 0) {
        var potCh = pots[0].anChannel != null ? pots[0].anChannel : 0;
        var bitCount = leds.length > 8 ? 8 : leds.length;
        var maxVal = (1 << bitCount) - 1;
        lines.push('    adc_deger = ADC_Read(' + potCh + ');');
        lines.push('    sonuc = (unsigned char)(((unsigned long)adc_deger * ' + maxVal + ' + 511) / 1023);');
        for (i = 0; i < bitCount; i++) {
          var onVal = leds[i].activeLow ? 0 : 1;
          var offVal = leds[i].activeLow ? 1 : 0;
          lines.push('    PORT' + leds[i].port + '.F' + leds[i].bit + ' = ((sonuc >> ' + i + ') & 1) ? ' + onVal + ' : ' + offVal + ';');
        }
        lines.push('    Delay_ms(50);');
      } else if (buttons.length > 0 && leds.length > 0) {
        if (buttons.length === leds.length && buttons.length > 1) {
          for (i = 0; i < buttons.length; i++) {
            var bi = buttons[i];
            var li = leds[i];
            lines.push('    if (PORT' + bi.port + '.F' + bi.bit + ' == ' + bi.activeLevel + ') {');
            lines.push('      PORT' + li.port + '.F' + li.bit + ' = ' + (li.activeLow ? 0 : 1) + ';');
            lines.push('    } else {');
            lines.push('      PORT' + li.port + '.F' + li.bit + ' = ' + (li.activeLow ? 1 : 0) + ';');
            lines.push('    }');
          }
        } else {
          var condParts = [];
          for (i = 0; i < buttons.length; i++) {
            condParts.push('(PORT' + buttons[i].port + '.F' + buttons[i].bit + ' == ' + buttons[i].activeLevel + ')');
          }
          lines.push('    if (' + condParts.join(' || ') + ') {');
          for (i = 0; i < leds.length; i++) {
            lines.push('      PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 0 : 1) + ';');
          }
          lines.push('    } else {');
          for (i = 0; i < leds.length; i++) {
            lines.push('      PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 1 : 0) + ';');
          }
          lines.push('    }');
        }
        lines.push('    Delay_ms(50);');
      } else if (leds.length > 0) {
        var delayMs = leds.length === 1 ? 500 : 300;
        for (i = 0; i < leds.length; i++) {
          lines.push('    PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 0 : 1) + ';');
          lines.push('    Delay_ms(' + delayMs + ');');
          lines.push('    PORT' + leds[i].port + '.F' + leds[i].bit + ' = ' + (leds[i].activeLow ? 1 : 0) + ';');
          if (leds.length === 1) lines.push('    Delay_ms(' + delayMs + ');');
        }
      } else if (buttons.length > 0) {
        lines.push('    if (PORT' + buttons[0].port + '.F' + buttons[0].bit + ' == ' + buttons[0].activeLevel + ') {');
        lines.push('      Delay_ms(50);');
        lines.push('    }');
      } else {
        lines.push('    Delay_ms(500);');
      }

      lines.push('  }');
      lines.push('}');
      return lines.join('\n');
    }

    function isCodeConsistentWithCircuit(codeText, compList, connList) {
      if (!codeText || typeof codeText !== 'string' || !codeText.trim()) return false;
      if (!/\bvoid\s+main\s*\(/i.test(codeText)) return false;
      if (!/\bANSEL\b/i.test(codeText)) return false;
      if (!/\bTRIS[A-E]\b/i.test(codeText)) return false;

      var io = extractCircuitIoPins(compList, connList);
      var requiredPorts = {};
      var usesRB0to5 = false;
      var i;
      for (i = 0; i < io.leds.length; i++) {
        requiredPorts[io.leds[i].port] = true;
        if (io.leds[i].port === 'B' && io.leds[i].bit >= 0 && io.leds[i].bit <= 5) usesRB0to5 = true;
      }
      for (i = 0; i < io.buttons.length; i++) {
        requiredPorts[io.buttons[i].port] = true;
        if (io.buttons[i].port === 'B' && io.buttons[i].bit >= 0 && io.buttons[i].bit <= 5) usesRB0to5 = true;
      }
      for (i = 0; i < io.sevensegs.length; i++) {
        requiredPorts[io.sevensegs[i].port] = true;
        if (io.sevensegs[i].port === 'B') usesRB0to5 = true;
      }

      if (usesRB0to5 && !/\bANSELH\b/i.test(codeText)) return false;

      for (var port in requiredPorts) {
        if (!Object.prototype.hasOwnProperty.call(requiredPorts, port)) continue;
        var portRe = new RegExp('\\b(?:PORT' + port + '|R' + port + '[0-7]_bit)\\b', 'i');
        if (!portRe.test(codeText)) return false;
      }

      for (i = 0; i < io.buttons.length; i++) {
        var btn = io.buttons[i];
        var wrongActive = btn.activeLevel ? 0 : 1;
        var wrongButtonCallRe = new RegExp('\\bButton\\s*\\(\\s*&PORT' + btn.port + '\\s*,\\s*' + btn.bit + '\\s*,[^,)]+,\\s*' + wrongActive + '\\s*\\)', 'i');
        var wrongPortEqRe = new RegExp('\\bPORT' + btn.port + '\\.F' + btn.bit + '\\s*==\\s*' + wrongActive + '\\b', 'i');
        if (wrongButtonCallRe.test(codeText) || wrongPortEqRe.test(codeText)) return false;
      }

      if (io.sevensegs.length > 0) {
        if (!/(?:\bSEG_[A-Z0-9_]*\b|0x(?:3F|06|5B|4F|66|6D|7D|07|7F|6F|C0|F9|A4|B0|99|92|82|F8|80|90)\b)/i.test(codeText)) {
          return false;
        }
      }

      if (io.pots && io.pots.length > 0) {
        if (!/\bADC_Init\s*\(/i.test(codeText)) return false;
        for (i = 0; i < io.pots.length; i++) {
          var pot = io.pots[i];
          if (pot.anChannel != null) {
            if (pot.anChannel >= 8 && !/\bANSELH\b/i.test(codeText)) return false;
            var adcReadRe = new RegExp('\\bADC_Read\\s*\\(\\s*' + pot.anChannel + '\\s*\\)', 'i');
            if (!adcReadRe.test(codeText)) return false;
          }
        }
      }

      return true;
    }

    var code = normalizeCode(src);

    var stages = [];
    if (!(opts && opts._isStage) && Array.isArray(src.stages) && src.stages.length > 0) {
      for (var si = 0; si < src.stages.length; si++) {
        var stageObj = src.stages[si];
        if (!isPlainObject(stageObj)) continue;
        var stageBase = (!stageObj.components && !stageObj.componentIds && isPlainObject(stageObj.circuit))
          ? stageObj.circuit
          : stageObj;

        var rawStageComps = Array.isArray(stageBase.components) && stageBase.components.length > 0
          ? stageBase.components
          : (Array.isArray(stageBase.parts) && stageBase.parts.length > 0
            ? stageBase.parts
            : (Array.isArray(stageBase.componentIds) && stageBase.componentIds.length > 0
              ? stageBase.componentIds
              : []));
        var rawStageConns = Array.isArray(stageBase.connections) && stageBase.connections.length > 0
          ? stageBase.connections
          : (Array.isArray(stageBase.wires) && stageBase.wires.length > 0
            ? stageBase.wires
            : []);

        var stageComps = [];
        var stageSeenIds = {};
        for (var scIdx = 0; scIdx < rawStageComps.length; scIdx++) {
          var scItem = rawStageComps[scIdx];
          if (typeof scItem === 'string') {
            var rootMatch = resolveRootComponent(scItem);
            if (rootMatch) {
              var rmKey = rootMatch.id.toLowerCase();
              if (!stageSeenIds[rmKey]) {
                stageSeenIds[rmKey] = true;
                stageComps.push(cloneJson(rootMatch));
              }
            } else {
              stageComps.push(scItem);
            }
          } else if (isPlainObject(scItem)) {
            stageComps.push(scItem);
            var scId = str(scItem.id || scItem.ref);
            if (scId) {
              var resolvedId = lookupId(scId) || scId;
              stageSeenIds[resolvedId.toLowerCase()] = true;
              stageSeenIds[scId.toLowerCase()] = true;
            }
          }
        }

        if (stageComps.length === 0 && rawStageConns.length > 0 && rootHasReal) {
          for (var rci = 0; rci < rawStageConns.length; rci++) {
            var rc = rawStageConns[rci];
            var refs = [];
            if (Array.isArray(rc)) {
              refs.push(str(rc[0]), str(rc[2]));
            } else if (isPlainObject(rc)) {
              refs.push(
                extractEndpointCompRef(rc.from != null ? rc.from : (rc.source != null ? rc.source : rc.a)),
                extractEndpointCompRef(rc.to != null ? rc.to : (rc.target != null ? rc.target : rc.b))
              );
              if (rc.fromComponent != null) refs.push(str(rc.fromComponent));
              if (rc.toComponent != null) refs.push(str(rc.toComponent));
            }
            for (var rfi = 0; rfi < refs.length; rfi++) {
              if (!refs[rfi]) continue;
              var refComp = resolveRootComponent(refs[rfi]);
              if (refComp) {
                var rKey = refComp.id.toLowerCase();
                if (!stageSeenIds[rKey]) {
                  stageSeenIds[rKey] = true;
                  stageComps.push(cloneJson(refComp));
                }
              }
            }
          }
        }

        var stageConns = rawStageConns.slice();
        if (stageComps.length > 0 && stageConns.length === 0 && connections.length > 0) {
          stageSeenIds.u1 = true;
          stageSeenIds.pk1 = true;
          for (var cci = 0; cci < connections.length; cci++) {
            var rootConn = connections[cci];
            var fc = rootConn && rootConn.from ? str(rootConn.from.component) : '';
            var tc = rootConn && rootConn.to ? str(rootConn.to.component) : '';
            var fOk = fc && (stageSeenIds[fc.toLowerCase()] || Boolean(canonicalPowerNode(fc)));
            var tOk = tc && (stageSeenIds[tc.toLowerCase()] || Boolean(canonicalPowerNode(tc)));
            if (fOk && tOk) stageConns.push(cloneJson(rootConn));
          }
        }

        var stageInput = extend(stageBase, {
          components: stageComps,
          connections: stageConns
        });
        if (!str(stageInput.board) && str(src.board)) {
          stageInput = extend(stageInput, { board: src.board });
        }
        var stageCircuit = normalize(
          stageInput,
          { _isStage: true, parentConfidence: confidence, parentBoard: normalizeBoard(src.board) }
        );
        if (!hasRealParts(stageCircuit.components) && rootHasReal) {
          stageCircuit.components = cloneJson(components);
          stageCircuit.connections = cloneJson(connections);
          if (stageCircuit.warnings.indexOf(STAGE_FALLBACK_WARNING) < 0) {
            stageCircuit.warnings.push(STAGE_FALLBACK_WARNING);
          }
        }
        var stageCode = stageCircuit.code || normalizeCode(stageObj) || code;
        if (!isCodeConsistentWithCircuit(stageCode, stageCircuit.components, stageCircuit.connections)) {
          stageCode = synthesizeMikroCCode(stageCircuit.components, stageCircuit.connections);
          if (stageCircuit.warnings.indexOf(CODE_AUTOCORRECT_WARNING) < 0) {
            stageCircuit.warnings.push(CODE_AUTOCORRECT_WARNING);
          }
        }
        stageCircuit.code = stageCode;
        stages.push({
          index: si + 1,
          title: str(stageObj.title) || ('Aşama ' + (si + 1)),
          description: str(stageObj.description) || str(stageObj.summary),
          code: stageCode,
          circuit: stageCircuit
        });
      }
      if (stages.length > 1 && !hadRawRoot) {
        components = stages[0].circuit.components;
        connections = stages[0].circuit.connections;
        if (!code && stages[0].code) code = stages[0].code;
      }
    }

    if (!isCodeConsistentWithCircuit(code, components, connections)) {
      code = synthesizeMikroCCode(components, connections);
      if (warnings.indexOf(CODE_AUTOCORRECT_WARNING) < 0) {
        warnings.push(CODE_AUTOCORRECT_WARNING);
      }
    }

    return {
      title: title,
      summary: summary,
      confidence: confidence,
      board: (opts && opts._isStage && !str(src.board) && opts.parentBoard) ? opts.parentBoard : normalizeBoard(src.board),
      code: code,
      components: components,
      connections: connections,
      stages: stages,
      notes: notes,
      warnings: warnings
    };
  }

  /* =========================================================
   * 6) GÖRSEL HAZIRLAMA (canvas ile küçültme)
   * =======================================================*/

  function loadImageElement(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () {
        reject(userError('Görsel açılamadı. Dosya bozuk olabilir veya desteklenmeyen bir biçimde.'));
      };
      img.src = src;
    });
  }

  function loadBitmap(src) {
    if (typeof global.createImageBitmap === 'function' && typeof global.fetch === 'function') {
      return global.fetch(src)
        .then(function (res) { return res.blob(); })
        .then(function (blob) { return global.createImageBitmap(blob); })
        .catch(function () { return loadImageElement(src); });
    }
    return loadImageElement(src);
  }

  /**
   * Görseli en fazla maxDim px uzun kenara küçültür ve JPEG data URL döndürür.
   * Küçültme başarısız olursa orijinal data URL ile devam eder.
   */
  function resizeImage(dataUrl, maxDim, quality) {
    if (typeof dataUrl === 'string' && dataUrl.indexOf('data:application/pdf') === 0) {
      return Promise.resolve(dataUrl);
    }
    var max = maxDim || MAX_IMAGE_DIM;
    var q = quality || JPEG_QUALITY;
    if (typeof dataUrl !== 'string' || dataUrl.indexOf('data:image/') !== 0) {
      return Promise.reject(userError('Geçersiz görsel verisi. Lütfen JPG/PNG bir fotoğraf veya PDF seçin.'));
    }

    return loadBitmap(dataUrl).then(function (source) {
      var w = source.width || source.naturalWidth || 0;
      var h = source.height || source.naturalHeight || 0;
      if (!w || !h) throw userError('Görsel boyutu okunamadı.');
      var scale = Math.min(1, max / Math.max(w, h));
      var tw = Math.max(1, Math.round(w * scale));
      var th = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw userError('Canvas oluşturulamadı (tarayıcı desteklemiyor).');
      // PNG şeffaflığı JPEG'de siyah olmasın diye beyaz zemin.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tw, th);
      ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, tw, th);
      if (source.close) {
        try { source.close(); } catch (e) { /* yoksay */ }
      }
      return canvas.toDataURL('image/jpeg', q);
    }).catch(function (err) {
      if (err && err.isVisionError && /Geçersiz görsel/.test(err.message)) throw err;
      return dataUrl;
    });
  }

  /* =========================================================
   * 7) HTTP KATMANI
   * =======================================================*/

  function isLocalEndpoint(url) {
    return /^https?:\/\/(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[\/?#]|$)/i.test(str(url));
  }

  function normalizeEndpointUrl(value) {
    var url = str(value);
    if (!url) return '';
    url = url.replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(url)) return url;
    if (/\/chat\/completions$/i.test(url)) return url;
    if (/\/v1$/i.test(url)) return url + '/chat/completions';
    var withoutProtocol = url.replace(/^https?:\/\//i, '');
    if (withoutProtocol.indexOf('/') < 0) return url + '/v1/chat/completions';
    return url;
  }

  function buildHeaders(settings, url) {
    var headers = { 'Content-Type': 'application/json' };
    var key = str(settings.apiKey);
    if (key) headers.Authorization = 'Bearer ' + key;
    if (/openrouter\.ai/i.test(url)) {
      var referer = '';
      try {
        if (global.location && /^https?:/i.test(global.location.protocol)) {
          referer = global.location.origin;
        }
      } catch (e) { referer = ''; }
      headers['HTTP-Referer'] = referer || 'https://microlab.local';
      headers['X-Title'] = 'MicroLab 3D';
    }
    return headers;
  }

  function createAbortEnvelope(externalSignal, timeoutMs) {
    var controller = new AbortController();
    var timedOut = false;
    var timer = global.setTimeout(function () {
      timedOut = true;
      try { controller.abort(); } catch (e) { /* yoksay */ }
    }, timeoutMs);

    function onAbort() {
      try { controller.abort(); } catch (e) { /* yoksay */ }
    }
    if (externalSignal) {
      if (externalSignal.aborted) onAbort();
      else if (externalSignal.addEventListener) externalSignal.addEventListener('abort', onAbort);
    }

    return {
      signal: controller.signal,
      isTimedOut: function () { return timedOut; },
      cleanup: function () {
        global.clearTimeout(timer);
        if (externalSignal && externalSignal.removeEventListener) {
          externalSignal.removeEventListener('abort', onAbort);
        }
      }
    };
  }

  function serverMessage(data) {
    if (!data) return '';
    if (typeof data === 'string') return data.slice(0, 300);
    var err = data.error;
    if (err && typeof err === 'object') {
      var nested = str(err.message) || str(err.type);
      if (nested) return nested.slice(0, 300);
    }
    if (typeof err === 'string') return err.slice(0, 300);
    return (str(data.message) || str(data.detail) || '').slice(0, 300);
  }

  function makeHttpError(status, data, rawText) {
    var detail = serverMessage(data) || str(rawText).slice(0, 200);
    var suffix = detail ? ' Sunucu mesajı: "' + detail + '"' : '';
    var err;

    if (status === 400) {
      err = userError('Model isteği reddetti (HTTP 400). Endpoint, model adı ve istek biçimini kontrol edin.' + suffix);
    } else if (status === 401) {
      err = userError('API anahtarı geçersiz veya tanınmadı (HTTP 401). Ayarlardan anahtarı kontrol edin.' + suffix);
    } else if (status === 403) {
      err = userError('Bu model/anahtar için erişim reddedildi (HTTP 403). Hesabınızın model iznini kontrol edin.' + suffix);
    } else if (status === 404) {
      err = userError('Endpoint bulunamadı (HTTP 404). Adresin /chat/completions ile bittiğinden emin olun.' + suffix);
    } else if (status === 413) {
      err = userError('Görsel veya istek çok büyük (HTTP 413). Daha küçük bir fotoğraf deneyin.' + suffix);
    } else if (status === 422) {
      err = userError('İstek biçimi bu sunucuda desteklenmiyor (HTTP 422).' + suffix);
    } else if (status === 429) {
      err = userError('İstek sınırı aşıldı veya kredi bitti (HTTP 429). Biraz bekleyip tekrar deneyin.' + suffix);
    } else if (status >= 500) {
      err = userError('Vision sunucusu geçici bir hata verdi (HTTP ' + status + '). Birkaç dakika sonra tekrar deneyin.' + suffix);
    } else {
      err = userError('Vision isteği başarısız oldu (HTTP ' + status + ').' + suffix);
    }

    err.status = status;
    err.detail = detail;
    // 400/422 çoğunlukla desteklenmeyen parametrelerden kaynaklanır: alternatif gövde denenebilir.
    err.retryable = status === 400 || status === 422;
    err.transient = (status === 429 || status === 500 || status === 502 || status === 503 || status === 504);
    return err;
  }

  function extractContentParts(content) {
    if (content == null) return '';
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      var parts = [];
      for (var i = 0; i < content.length; i++) {
        var part = content[i];
        if (typeof part === 'string') parts.push(part);
        else if (part && typeof part === 'object') {
          if (typeof part.text === 'string') parts.push(part.text);
          else if (typeof part.content === 'string') parts.push(part.content);
        }
      }
      return parts.join('\n').trim();
    }
    if (typeof content === 'object' && typeof content.text === 'string') return content.text;
    return '';
  }

  /**
   * OpenAI uyumlu (choices[0].message.content), Ollama (message.content) ve
   * düz metin yanıtlarını tek bir metne indirger.
   */
  function extractAssistantText(payload) {
    if (!payload) return '';
    if (typeof payload === 'string') return payload;

    var candidates = [];
    if (Array.isArray(payload.choices) && payload.choices.length) {
      var choice = payload.choices[0];
      if (choice) {
        if (choice.message) candidates.push(choice.message.content);
        candidates.push(choice.text);
        candidates.push(choice.delta ? choice.delta.content : null);
      }
    }
    if (payload.message) candidates.push(payload.message.content);
    if (payload.response != null) candidates.push(payload.response);
    if (payload.content != null) candidates.push(payload.content);
    if (Array.isArray(payload.output)) {
      for (var i = 0; i < payload.output.length; i++) {
        var out = payload.output[i];
        if (out && Array.isArray(out.content)) candidates.push(out.content);
        else if (out && out.content != null) candidates.push(out.content);
      }
    }

    for (var c = 0; c < candidates.length; c++) {
      var text = extractContentParts(candidates[c]);
      if (text) return text;
    }
    return '';
  }

  function requestOnce(url, headers, body, options, isGoogleGemini, proxyOpts) {
    // proxyOpts: { useProxy: boolean, apiKey?: string, model?: string }
    var useProxy = false;
    var apiKey = '';
    var model = '';

    if (proxyOpts && proxyOpts.useProxy) {
      useProxy = true;
      apiKey = proxyOpts.apiKey || '';
      model = proxyOpts.model || '';
    }

    headers = extend({ 'Content-Type': 'application/json' }, headers || {});
    var envelope = createAbortEnvelope(options.signal, REQUEST_TIMEOUT_MS);
    var payload;

    // Proxy kullanılıyorsa, gövde {apiKey, model, payload} formatında olmalı
    if (useProxy) {
      // body zready {contents:..., generationConfig:...} formatındaysa, apiKey ve model ile birlikte gönder
      var sendBody = {};
      if (body && body.contents) {
        sendBody = {
          apiKey: apiKey,
          model: model,
          payload: body
        };
      } else {
        sendBody = {
          apiKey: apiKey,
          model: model,
          payload: body || {}
        };
      }
      try {
        payload = JSON.stringify(sendBody);
      } catch (e) {
        envelope.cleanup();
        return Promise.reject(userError('İstek gövdesi oluşturulamadı.'));
      }
    } else {
      try {
        payload = JSON.stringify(body);
      } catch (e) {
        envelope.cleanup();
        return Promise.reject(userError('İstek gövdesi oluşturulamadı.'));
      }
    }

    // Proxy kullanılıyorsa URL /api/gemini, aksi halde orijinal URL
    var targetUrl = useProxy ? '/api/gemini' : url;

    return global.fetch(targetUrl, {
      method: 'POST',
      headers: headers,
      body: payload,
      signal: envelope.signal
    }).then(function (res) {
      return res.text().then(function (text) {
        return { res: res, text: text };
      });
    }).then(function (result) {
      envelope.cleanup();
      var status = result.res.status;
      var data = null;
      var rawText = result.text || '';

      // Proxy kullanılıyorsa, sunucu Gemini yanıtını {status, data} formatında döndürür.
      // Aksi halde orijinal Gemini/OpenAI yanıt işleme mantığı geçerlidir.
      if (useProxy) {
        // Proxy'den gelen cevap: {status: number, data: string(JSON)}
        try {
          data = JSON.parse(rawText || '{}');
        } catch (e) {
          data = null;
        }
        // Başarı durumunda data içerir, hata durumunda status kodu yeterli
        if (!result.res.ok) {
          // Hata durumunda sunucudan hata mesajını al
          var errMsg = '';
          if (data && data.error) errMsg = data.error;
          throw userError('Gemini proxy hatası: ' + (errMsg || 'Bilinmeyen hata'), { original: null });
        }
        // Başarılı yanıtı parse et; Gemini yapısı: candidates[0].content.parts[0].text
        if (data && data.candidates && data.candidates[0] &&
            data.candidates[0].content && data.candidates[0].content.parts &&
            data.candidates[0].content.parts[0]) {
          data = data.candidates[0].content.parts[0].text;
        } else if (data && data.text) {
          data = data.text;
        }
        if (!data) throw userError('Proxy yanıtı işlenemedi (HTTP ' + status + ').');
        return data;
      }

      // Gemini yanıtı: data.candidates[0].content.parts[0].text şeklinde olur.
      // Önce JSON.parse deneyelim; başarısız olursa Gemini metin ekstresini çıkar.
      if (isGoogleGemini) {
        var finishReason = '';
        try {
          var parsed = JSON.parse(rawText);
          // Gemini yanıt yapısı: candidates -> content -> parts -> text
          var cand = parsed && parsed.candidates && parsed.candidates[0];
          finishReason = cand && cand.finishReason ? String(cand.finishReason) : '';
          var parts = cand && cand.content && cand.content.parts;
          if (Array.isArray(parts) && parts.length > 0) {
            var answerParts = [];
            var fallbackParts = [];
            for (var pi = 0; pi < parts.length; pi++) {
              var pt = parts[pi];
              if (pt && typeof pt.text === 'string') {
                if (!pt.thought) answerParts.push(pt.text);
                fallbackParts.push(pt.text);
              }
            }
            data = answerParts.length > 0 ? answerParts.join('') : (fallbackParts.length > 0 ? fallbackParts.join('') : null);
          } else {
            data = null;
          }
        } catch (e) {
          data = null;
        }
        // JSON parse succeeded but didn't have Gemini structure; fall back to raw text search
        if (!data && rawText) {
          var m = rawText.match(/"text"\s*:\s*"([^"]*)"/i);
          if (m) data = m[1];
        }
        if (result.res.ok && finishReason === 'MAX_TOKENS') {
          var isCompleteJson = false;
          if (typeof data === 'string') {
            try {
              JSON.parse(data.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
              isCompleteJson = true;
            } catch (e) {
              isCompleteJson = false;
            }
          }
          if (!isCompleteJson) {
            throw userError('Model yanıtı token sınırında yarıda kesildi (MAX_TOKENS). Ayarlardan Max Tokens değerini artırıp tekrar deneyin.');
          }
        }
      } else {
        // OpenAI uyumlu endpoint'ler için normal JSON parse
        if (result.text) {
          try { data = JSON.parse(result.text); } catch (e) { data = null; }
        }
      }

      if (!result.res.ok) {
        // Hata mesajını sunucudan çıkar; sabit "URL /chat/completions ile bitiyor mu?" yazmıyoruz.
        throw makeHttpError(status, data, rawText);
      }
      if (!data) throw userError('Sunucu yanıtında işlenebilir veri bulunamadı (HTTP ' + status + ').');
      return data;
    }).catch(function (err) {
      envelope.cleanup();
      if (envelope.isTimedOut()) {
        throw userError('Vision isteği 90 saniye içinde yanıtlanmadı. Bağlantınızı veya modeli kontrol edip tekrar deneyin.');
      }
      if (err && err.isVisionError) throw err;
      if (err && err.name === 'AbortError') throw userError('İstek iptal edildi.');
      if (err && (err.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(String(err.message)))) {
        throw userError('Sunucuya ulaşılamadı. İnternet bağlantınızı, endpoint adresini ve CORS izinlerini kontrol edin. ' +
          '(Yerel Ollama kullanıyorsanız Ollama\'nın çalıştığından emin olun.)');
      }
      throw err;
    });
  }

  // Aynı isteğin, farklı sunucuların desteklediği parametrelerle varyantları.
  function buildRequestBodies(settings, messages) {
    var base = { model: str(settings.model) || DEFAULT_SETTINGS.model, messages: messages };
    var temperature = num(settings.temperature, DEFAULT_SETTINGS.temperature);
    var maxTokens = Math.round(clamp(num(settings.maxTokens, DEFAULT_SETTINGS.maxTokens), 256, 16000));
    var isGoogleGemini = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(String(settings.endpoint || ''));
    // Gemini body: { contents: [{ parts: [{ text: systemPrompt }, { inline_data: { mime_type, data } }] }], generationConfig: { temperature } }
    // Diğer modeller için OpenAI uyumlu body'lar.
    var body1, body2, body3;
    if (isGoogleGemini) {
      // Gemini için tek body; response_format ve max_tokens yerine generationConfig kullanılır.
      var gSys = '', gParts = [];
      for (var mi = 0; mi < messages.length; mi++) {
        var mc = messages[mi];
        if (mc.role === 'system') { gSys = typeof mc.content === 'string' ? mc.content : ''; continue; }
        if (Array.isArray(mc.content)) {
          for (var pi = 0; pi < mc.content.length; pi++) {
            var part = mc.content[pi];
            if (part.type === 'text') {
              gParts.push({ text: part.text || '' });
            } else if ((part.type === 'image_url' && part.image_url && part.image_url.url) ||
                       (part.type === 'file' && part.file && part.file.file_data)) {
              var du = part.type === 'file' ? String(part.file.file_data) : String(part.image_url.url);
              var mm = du.match(/^data:([^;,]+)[^,]*,/i);
              var mime = mm ? mm[1] : 'image/jpeg';
              var b64 = du.slice(du.indexOf(',') + 1);
              if (mime === 'application/pdf' && b64.length > 14 * 1024 * 1024) {
                throw userError('PDF dosyası çok büyük (yaklaşık 10 MB sınırı aşıldı). Föyün sayfasını PNG/JPG olarak yükleyin veya daha küçük bir PDF seçin.');
              }
              gParts.push({ inline_data: { mime_type: mime, data: b64 } });
            }
          }
        } else if (typeof mc.content === 'string') {
          gParts.push({ text: mc.content });
        }
      }
      body1 = {
        systemInstruction: { parts: [{ text: gSys }] },
        contents: [{
          role: 'user',
          parts: gParts
        }],
        generationConfig: {
          temperature: temperature,
          maxOutputTokens: Math.max(maxTokens, 8192),
          responseMimeType: 'application/json'
        }
      };
      return [body1];
    } else {
      body1 = extend(base, {
        temperature: temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' }
      });
      body2 = extend(base, {
        temperature: temperature,
        max_tokens: maxTokens
      });
      body3 = extend(base, {
        temperature: temperature,
        max_completion_tokens: maxTokens
      });
    }
    return [body1, body2, body3];
  }

  /**
   * OpenAI uyumlu /chat/completions isteği. 400/422 alındığında
   * response_format ve max_tokens alanlarını kaldırarak yeniden dener.
   */
  function completeChat(settings, messages, options) {
    options = options || {};
    if (typeof global.fetch !== 'function') {
      return Promise.reject(userError('Tarayıcınız fetch API desteklemiyor. Güncel bir tarayıcı kullanın.'));
    }

    var url = normalizeEndpointUrl(settings.endpoint);
    if (!url) return Promise.reject(userError('API adresi boş. Sağ üstteki "⚙ API Ayarları" bölümünden endpoint girin.'));
    if (!/^https?:\/\//i.test(url)) {
      return Promise.reject(userError('API adresi http:// veya https:// ile başlamalı.'));
    }
    if (!str(settings.model)) {
      return Promise.reject(userError('Model adı boş. Ayarlardan bir model seçin (ör. llava, qwen2.5vl).'));
    }
    if (!str(settings.apiKey) && !isLocalEndpoint(url)) {
      return Promise.reject(userError('API anahtarı girilmemiş. Sağ üstteki "⚙ API Ayarları" bölümünden anahtarınızı ekleyin.'));
    }

    var isGoogleGemini = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(String(url || ''));
    // Eğer Gemini seçildiyse, tarayıcı CORS nedeniyle doğrudan API'ye istek atamaz.
    // Bu yüzden_local proxy (/api/gemini) üzerinden istek atacağız.
    var useProxy = false;

    // Sıcaklık değerini güvenli bir sayıya çevir (virgül nokta dönüşümü)
    var temperature = num(settings.temperature, DEFAULT_SETTINGS.temperature);
    try {
      temperature = parseFloat(String(temperature).replace(',', '.')) || 0.1;
    } catch (e) {
      temperature = 0.1;
    }

    var bodies = buildRequestBodies(settings, messages);
    var attempt = 0;
    var lastError = null;

    function run() {
      if (attempt >= bodies.length) {
        return Promise.reject(lastError || userError('Vision isteği tamamlanamadı.'));
      }
      var current = attempt;
      attempt++;
      // Eğer proxy modundayse, /api/gemini endpoint'ine POST at; aksi halde orijinal requestOnce kullan.
      var targetUrl = url;
      var reqHeaders = { 'Content-Type': 'application/json' };
      if (isGoogleGemini && !useProxy) {
        targetUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(str(settings.model)) + ':generateContent';
        reqHeaders['x-goog-api-key'] = str(settings.apiKey);
      } else if (!isGoogleGemini) {
        reqHeaders = buildHeaders(settings, url);
      }
      var transientTries = 0;
      function send() {
        return requestOnce(targetUrl, reqHeaders, bodies[current], options, isGoogleGemini, undefined).catch(function (err) {
          if (err && err.transient && transientTries < 2 && !(options.signal && options.signal.aborted)) {
            var delay = transientTries === 0 ? 2500 : 5000;
            transientTries++;
            if (typeof options.onProgress === 'function') {
              try { options.onProgress(38, 'Sunucu meşgul (HTTP ' + err.status + '), tekrar deneniyor (' + transientTries + '/2)…'); } catch (e) { /* yoksay */ }
            }
            return new Promise(function (resolve, reject) {
              var sig = options.signal;
              var timer = global.setTimeout(function () {
                if (sig && sig.removeEventListener) sig.removeEventListener('abort', onAbort);
                resolve();
              }, delay);
              function onAbort() {
                global.clearTimeout(timer);
                reject(err);
              }
              if (sig && sig.addEventListener) sig.addEventListener('abort', onAbort, { once: true });
            }).then(send);
          }
          throw err;
        });
      }
      return send().catch(function (err) {
        lastError = err;
        var serverDetail = '';
        if (err && err.message) {
          serverDetail = err.message;
        }
        if (err && err.retryable && attempt < bodies.length) {
          lastError = err;
          if (typeof options.onProgress === 'function') {
            try { options.onProgress(38, 'Sunucu istek biçimini reddetti, alternatif parametrelerle deneniyor…'); } catch (e) { /* yoksay */ }
          }
          return run();
        }
        // Zaten HTTP kodu ve sunucu detayını içeren hata: çift sarmalama yapma.
        if (err && err.isVisionError) throw err;
        throw userError('Vision isteği reddedildi. Sunucu yanıtı: ' + String(serverDetail).slice(0, 300), { original: err });
      });
    }

    return run();
  }

  /* =========================================================
   * 8) ANA AKIŞ
   * =======================================================*/

  function resolveSettings(value) {
    var src = isPlainObject(value) ? value : {};
    return {
      endpoint: str(src.endpoint) || DEFAULT_SETTINGS.endpoint,
      apiKey: str(src.apiKey),
      model: str(src.model) || DEFAULT_SETTINGS.model,
      temperature: isFinite(num(src.temperature, NaN))
        ? num(src.temperature, DEFAULT_SETTINGS.temperature)
        : DEFAULT_SETTINGS.temperature,
      maxTokens: isFinite(num(src.maxTokens, NaN))
        ? Math.round(num(src.maxTokens, DEFAULT_SETTINGS.maxTokens))
        : DEFAULT_SETTINGS.maxTokens
    };
  }

  function buildMessages(dataUrls, settings) {
    var list = Array.isArray(dataUrls) ? dataUrls : [dataUrls];
    var endpoint = String((settings && settings.endpoint) || '');
    var isGemini = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(endpoint);
    var isOpenRouter = /openrouter\.ai/i.test(endpoint);
    var promptText = list.length > 1 ? (USER_PROMPT + ' ' + MULTI_IMAGE_PROMPT_SUFFIX) : USER_PROMPT;
    var content = [{ type: 'text', text: promptText }];

    for (var i = 0; i < list.length; i++) {
      var url = list[i];
      if (typeof url !== 'string' || !url) continue;
      if (url.indexOf('data:application/pdf') === 0) {
        if (isGemini) {
          content.push({ type: 'image_url', image_url: { url: url } });
        } else if (isOpenRouter) {
          content.push({ type: 'file', file: { filename: 'deney-foyu-' + (i + 1) + '.pdf', file_data: url } });
        } else {
          throw userError('Bu API/model ham PDF desteklemiyor. Föyün ekran görüntüsünü PNG/JPG olarak yükleyin veya Ayarlardan Google Gemini / OpenRouter seçin.');
        }
      } else {
        content.push({ type: 'image_url', image_url: { url: url, detail: 'high' } });
      }
    }

    return [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: content }
    ];
  }

  /**
   * Fotoğraf(lar)ı analiz eder ve normalize edilmiş devre JSON'u döndürür.
   *
   * @param {object} options
   * @param {string} [options.dataUrl]   Tekil data:image/... veya PDF base64 verisi
   * @param {string[]} [options.dataUrls] 1-5 arası data:image/... veya PDF base64 dizisi
   * @param {object} [options.settings] MicroLab.settings.get() çıktısı
   * @param {function} [options.onProgress] (percent, message) => void
   * @param {AbortSignal} [options.signal]
   * @returns {Promise<object>} circuit
   */
  async function analyzeImage(options) {
    var opts = isPlainObject(options) ? options : {};
    var rawList = Array.isArray(opts.dataUrls)
      ? opts.dataUrls.filter(function (u) { return typeof u === 'string' && u.length > 0; })
      : (typeof opts.dataUrl === 'string' && opts.dataUrl ? [opts.dataUrl] : []);
    var onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    var outerSignal = opts.signal;
    var settings = resolveSettings(opts.settings);
    var isGoogleGemini = /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(String(settings.endpoint || ''));

    function report(percent, message) {
      if (!onProgress) return;
      try { onProgress(percent, message); } catch (e) { /* UI hatası analizi bozmasın */ }
    }

    if (outerSignal && outerSignal.aborted) throw userError('İstek iptal edildi.');
    if (!rawList.length) {
      throw userError('Görsel verisi bulunamadı. Lütfen bir fotoğraf seçin veya sürükleyin.');
    }
    if (rawList.length > 5) rawList = rawList.slice(0, 5);

    var count = rawList.length;
    var hasPdf = rawList.some(function (u) { return u.indexOf('data:application/pdf') === 0; });
    report(5, count > 1
      ? (count + ' dosya hazırlanıyor…')
      : (hasPdf ? 'PDF dosyası hazırlanıyor…' : 'Görsel hazırlanıyor…'));
    var preparedList = await Promise.all(rawList.map(function (url) {
      return resizeImage(url, MAX_IMAGE_DIM, JPEG_QUALITY);
    }));
    var optimizedCount = 0;
    for (var oi = 0; oi < preparedList.length; oi++) {
      if (preparedList[oi] !== rawList[oi]) optimizedCount++;
    }
    if (optimizedCount > 0) {
      report(20, count > 1
        ? (optimizedCount + '/' + count + ' görsel 1600 px sınırına göre optimize edildi.')
        : 'Görsel 1600 px sınırına göre optimize edildi.');
    }

    // Hazırlık sırasında iptal edilmiş olabilir.
    if (outerSignal && outerSignal.aborted) throw userError('İstek iptal edildi.');

    report(28, (count > 1 ? (count + ' dosya Vision modeliyle okunuyor… ') : 'Vision modeli okuyor… ') + 'Bu işlem 10-60 saniye sürebilir.');

    var payload = await completeChat(settings, buildMessages(preparedList, settings), {
      signal: outerSignal,
      onProgress: function (percent, message) {
        report(percent || 36, message || 'Vision modeli okuyor…');
      }
    });

    report(72, 'Yanıt alındı, içerik ayıklanıyor…');
    var text;
    if (typeof payload === 'string') {
      text = payload.trim();
    } else if (isGoogleGemini) {
      // Gemini body'sinden parsed text direkt payload içinde; choices yok, content parçası var.
      if (payload && payload.parts) {
        // { contents: [{ parts: [{ text: ... }] }] } formatından text çıkar
        text = (payload.contents && payload.contents[0] && payload.contents[0].parts && payload.contents[0].parts[0] && payload.contents[0].parts[0].text)
          ? payload.contents[0].parts[0].text
          : '';
      } else if (payload && payload.text) {
        text = payload.text;
      } else {
        // Fallback: extractAssistantText ile dene (uyumluluk)
        text = extractAssistantText(payload);
      }
    } else {
      text = extractAssistantText(payload);
    }
    if (!text) {
      throw userError('Model boş yanıt döndürdü. Farklı bir model veya daha net bir fotoğraf deneyin.');
    }

    report(84, 'JSON doğrulanıyor…');
    var parsed = parseJsonResponse(text);
    var circuit = normalize(parsed);

    report(100, 'Devre hazır.');
    return circuit;
  }

  /* =========================================================
   * 9) DIŞA AÇILAN API
   * =======================================================*/

  MicroLab.vision = {
    version: VERSION,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    PRESETS: PRESETS,
    SYSTEM_PROMPT: SYSTEM_PROMPT,
    TYPES: TYPES.slice(),
    PIC_PIN_TABLE: PIC_PIN_TABLE.map(function (p) {
      return { number: p.n, name: p.name, role: p.role, alt: p.alt };
    }),
    PIC_PIN_MAP: extend({}, PIC_PIN_MAP),
    resolvePicPin: resolvePicPin,
    analyzeImage: analyzeImage,
    normalize: normalize,
    parseJsonResponse: parseJsonResponse
  };

})(window);
