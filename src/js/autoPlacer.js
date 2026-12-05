/*!
 * MicroLab 3D — Otomatik Breadboard Yerleştirici (v1.0.0)
 * -------------------------------------------------------------
 * Vision JSON'undaki bileşenleri ve bağlantı grafiğini 830 delikli
 * breadboard üzerinde deterministik olarak yerleştirir.
 *
 * Klasik <script> olarak yüklenir (ES module YOK, npm YOK).
 * Dışa açılan API: window.MicroLab.autoPlacer
 *
 * Bu dosyada hiçbir hazır deney yoktur. Yerleşim yalnızca bileşen
 * tipleri, pin tanımları ve bağlantı grafiğinden hesaplanır.
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};
  var VERSION = '1.0.0';

  /* =========================================================
   * 1) SABİTLER — BOARD ve PIC16F887
   * =========================================================*/

  var BOARD = {
    columns: 63,
    rows: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
    rails: { topPlus: 50, topMinus: 50, bottomPlus: 50, bottomMinus: 50 }
  };

  var ROWS = BOARD.rows;
  var ROW_INDEX = {};
  (function buildRowIndex() {
    for (var i = 0; i < ROWS.length; i++) ROW_INDEX[ROWS[i]] = i;
  })();

  var RAIL_HOLES = 50;
  var MAX_BOARDS = 2;
  var PIC_BODY = { col: 1, row: 'e', width: 20, height: 2 };
  var UPPER_ROWS = ['a', 'b', 'c', 'd'];
  var LOWER_ROWS = ['g', 'h', 'i', 'j'];

  // PDIP-40 PIC16F887 pin tablosu (visionService ile aynı sıra).
  var PIC_PIN_TABLE = [
    { n: 1, name: 'MCLR', role: 'control', alt: 'MCLR/VPP/RE3' },
    { n: 2, name: 'RA0', role: 'io', alt: 'RA0/AN0' },
    { n: 3, name: 'RA1', role: 'io', alt: 'RA1/AN1/VREF-/CVREF/C1OUT' },
    { n: 4, name: 'RA2', role: 'io', alt: 'RA2/AN2/C2IN+/VREF-/CVREF' },
    { n: 5, name: 'RA3', role: 'io', alt: 'RA3/AN3/VREF+/C1IN+' },
    { n: 6, name: 'RA4', role: 'io', alt: 'RA4/T0CKI/C1OUT' },
    { n: 7, name: 'RA5', role: 'io', alt: 'RA5/AN4/SS/C2OUT' },
    { n: 8, name: 'RE0', role: 'io', alt: 'RE0/AN5' },
    { n: 9, name: 'RE1', role: 'io', alt: 'RE1/AN6' },
    { n: 10, name: 'RE2', role: 'io', alt: 'RE2/AN7' },
    { n: 11, name: 'VDD', role: 'power', alt: 'VDD' },
    { n: 12, name: 'VSS', role: 'ground', alt: 'VSS' },
    { n: 13, name: 'RA7', role: 'osc', alt: 'RA7/OSC1/CLKIN' },
    { n: 14, name: 'RA6', role: 'osc', alt: 'RA6/OSC2/CLKOUT' },
    { n: 15, name: 'RC0', role: 'io', alt: 'RC0/T1OSO/T1CKI' },
    { n: 16, name: 'RC1', role: 'io', alt: 'RC1/T1OSI/CCP2' },
    { n: 17, name: 'RC2', role: 'io', alt: 'RC2/CCP1/P1A' },
    { n: 18, name: 'RC3', role: 'io', alt: 'RC3/SCK/SCL' },
    { n: 19, name: 'RD0', role: 'io', alt: 'RD0' },
    { n: 20, name: 'RD1', role: 'io', alt: 'RD1' },
    { n: 21, name: 'RD2', role: 'io', alt: 'RD2' },
    { n: 22, name: 'RD3', role: 'io', alt: 'RD3' },
    { n: 23, name: 'RC4', role: 'io', alt: 'RC4/SDI/SDA' },
    { n: 24, name: 'RC5', role: 'io', alt: 'RC5/SDO' },
    { n: 25, name: 'RC6', role: 'io', alt: 'RC6/TX/CK' },
    { n: 26, name: 'RC7', role: 'io', alt: 'RC7/RX/DT' },
    { n: 27, name: 'RD4', role: 'io', alt: 'RD4' },
    { n: 28, name: 'RD5', role: 'io', alt: 'RD5/P1B' },
    { n: 29, name: 'RD6', role: 'io', alt: 'RD6/P1C' },
    { n: 30, name: 'RD7', role: 'io', alt: 'RD7/P1D' },
    { n: 31, name: 'VSS', role: 'ground', alt: 'VSS' },
    { n: 32, name: 'VDD', role: 'power', alt: 'VDD' },
    { n: 33, name: 'RB0', role: 'io', alt: 'RB0/AN12/INT' },
    { n: 34, name: 'RB1', role: 'io', alt: 'RB1/AN10' },
    { n: 35, name: 'RB2', role: 'io', alt: 'RB2/AN8' },
    { n: 36, name: 'RB3', role: 'io', alt: 'RB3/AN9/PGM' },
    { n: 37, name: 'RB4', role: 'io', alt: 'RB4/AN11' },
    { n: 38, name: 'RB5', role: 'io', alt: 'RB5/AN13' },
    { n: 39, name: 'RB6', role: 'icsp', alt: 'RB6/ICSPCLK' },
    { n: 40, name: 'RB7', role: 'icsp', alt: 'RB7/ICSPDAT' }
  ];

  var PIC_PIN_BY_NUMBER = {};
  (function buildPicNumberMap() {
    for (var i = 0; i < PIC_PIN_TABLE.length; i++) {
      PIC_PIN_BY_NUMBER[PIC_PIN_TABLE[i].n] = PIC_PIN_TABLE[i];
    }
  })();

  // Dışa açılan pin haritası: { MCLR:1, RA0:2, ... , AN0:2, ICSPDAT:40 }
  var PIC_PIN_MAP = {};
  (function buildPicPinMap() {
    var i, j;
    for (i = 0; i < PIC_PIN_TABLE.length; i++) {
      var pin = PIC_PIN_TABLE[i];
      PIC_PIN_MAP[pin.name.toUpperCase()] = pin.n;
      PIC_PIN_MAP['PIN' + pin.n] = pin.n;
    }
    for (i = 0; i < PIC_PIN_TABLE.length; i++) {
      var alt = String(PIC_PIN_TABLE[i].alt || '').split('/');
      for (j = 0; j < alt.length; j++) {
        var token = alt[j].trim().toUpperCase();
        if (token && PIC_PIN_MAP[token] == null) PIC_PIN_MAP[token] = PIC_PIN_TABLE[i].n;
      }
    }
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
      AN8: 35, AN9: 36, AN10: 34, AN11: 37, AN12: 33, AN13: 38,
      OSC1: 13, OSC2: 14, CLKIN: 13, CLKOUT: 14
    };
    for (var key in extras) {
      if (Object.prototype.hasOwnProperty.call(extras, key) && PIC_PIN_MAP[key] == null) {
        PIC_PIN_MAP[key] = extras[key];
      }
    }
  })();

  /**
   * "RB0", "rb0", "pin 33", "RB7/ICSPDAT", 33 gibi referansları
   * 1..40 arası pin numarasına çevirir. Bulamazsa null döner.
   */
  function resolvePicPin(value) {
    if (value == null) return null;
    var s = str(value).toUpperCase().replace(/\s+/g, '');
    if (!s) return null;
    if (/^P(?:IN)?\d{1,2}$/.test(s)) s = s.replace(/^P(?:IN)?/, '');
    if (/^\d{1,2}$/.test(s)) {
      var direct = parseInt(s, 10);
      return (direct >= 1 && direct <= 40) ? direct : null;
    }
    if (PIC_PIN_MAP[s] != null) return PIC_PIN_MAP[s];
    var parts = s.split(/[\/,+(]/);
    for (var i = 0; i < parts.length; i++) {
      var token = parts[i].replace(/\)/g, '');
      if (token && PIC_PIN_MAP[token] != null) return PIC_PIN_MAP[token];
    }
    return null;
  }

  // Pin numarasından breadboard deliği: 1..20 -> f1..f20 (alt kenar), 40..21 -> e1..e20 (üst kenar)
  function picHole(number) {
    var n = parseInt(number, 10);
    if (!(n >= 1 && n <= 40)) return null;
    return n <= 20 ? 'f' + n : 'e' + (41 - n);
  }

  /* =========================================================
   * 2) KÜÇÜK YARDIMCILAR
   * =========================================================*/

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function str(value) {
    if (value == null) return '';
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return '';
  }

  function clamp(value, min, max) {
    var n = Number(value);
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  // Türkçe karakterleri ASCII'ye indirger (tip/renk eşleştirmesi için).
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

  function normalizeKey(value) {
    return asciify(str(value)).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function sanitizeId(value) {
    return str(value).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 32);
  }

  function uniquePush(list, value) {
    if (list.indexOf(value) < 0) list.push(value);
  }

  /* ---------- Delik / grid yardımcıları ---------- */

  function parseBoardHole(value) {
    var m = /^([a-j])([1-9]|[1-5][0-9]|6[0-3])$/.exec(str(value));
    if (!m) return null;
    return { row: m[1], col: parseInt(m[2], 10) };
  }

  function parseRailHole(value) {
    var m = /^(TP|TN|BP|BN)([1-9]|[1-4][0-9]|50)$/.exec(str(value));
    if (!m) return null;
    return { rail: m[1], index: parseInt(m[2], 10) };
  }

  function isBoardHole(value) {
    return !!parseBoardHole(value);
  }

  function isValidHole(value) {
    return !!parseBoardHole(value) || !!parseRailHole(value);
  }

  function hole(row, col) {
    return row + col;
  }

  // Bir grid'in kapladığı tüm delikleri döndürür.
  function gridCells(grid) {
    var out = [];
    if (!grid) return out;
    var start = ROW_INDEX[grid.row];
    if (start == null) return out;
    for (var y = 0; y < grid.height; y++) {
      var row = ROWS[start + y];
      if (!row) continue;
      for (var x = 0; x < grid.width; x++) {
        var col = grid.col + x;
        if (col < 1 || col > BOARD.columns) continue;
        out.push({ row: row, col: col });
      }
    }
    return out;
  }

  /* ---------- Doluluk haritası ---------- */

  function Occupancy() {
    this.cells = {};
    this.strips = {};
  }

  Occupancy.prototype.isFree = function (row, col) {
    if (ROW_INDEX[row] == null) return false;
    if (col < 1 || col > BOARD.columns) return false;
    return !this.cells[row + col];
  };

  Occupancy.prototype.isFreeRect = function (row, col, width, height) {
    var start = ROW_INDEX[row];
    if (start == null) return false;
    if (start + height > ROWS.length) return false;
    if (col < 1 || col + width - 1 > BOARD.columns) return false;
    for (var y = 0; y < height; y++) {
      var r = ROWS[start + y];
      for (var x = 0; x < width; x++) {
        if (this.cells[r + (col + x)]) return false;
      }
    }
    return true;
  };

  Occupancy.prototype.isFreeStrips = function (row, col, width, height) {
    var start = ROW_INDEX[row];
    if (start == null) return false;
    if (start + height > ROWS.length) return false;
    if (col < 1 || col + width - 1 > BOARD.columns) return false;
    for (var y = 0; y < height; y++) {
      var half = (start + y) < 5 ? 'U' : 'L';
      for (var x = 0; x < width; x++) {
        if (this.strips[half + ':' + (col + x)]) return false;
      }
    }
    return true;
  };

  Occupancy.prototype.reserve = function (grid) {
    var cells = gridCells(grid);
    var markStrips = !(grid && grid.offBoard);
    for (var i = 0; i < cells.length; i++) {
      this.cells[cells[i].row + cells[i].col] = true;
      if (markStrips) {
        var half = ROW_INDEX[cells[i].row] < 5 ? 'U' : 'L';
        this.strips[half + ':' + cells[i].col] = true;
      }
    }
  };

  Occupancy.prototype.occupyRect = function (row, col, width, height) {
    this.reserve({ row: row, col: col, width: width, height: height });
  };

  /* =========================================================
   * 3) DEĞER / RENK ÇÖZÜMLEME
   * =========================================================*/

  var DIGIT_BAND_NAMES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'gray', 'white'];
  var BAND_HEX = {
    black: '#1c1c1c', brown: '#6d4c41', red: '#d32f2f', orange: '#ef6c00',
    yellow: '#f9d423', green: '#43a047', blue: '#1e88e5', violet: '#8e24aa',
    gray: '#9e9e9e', white: '#f5f5f5', gold: '#d4af37', silver: '#b0bec5'
  };

  // "220R", "10k", "4k7", "1M", 220 gibi değerleri ohm'a çevirir.
  function parseOhms(value, unit) {
    var s = str(value).toLowerCase().replace(/\s+/g, '').replace(',', '.');
    if (!s) return null;
    s = s.replace(/ohms?/g, '').replace(/[Ωω]/g, '');
    var m;
    if ((m = /^(\d+)k(\d+)$/.exec(s))) return (parseFloat(m[1] + '.' + m[2])) * 1000;
    if ((m = /^(\d+)r(\d+)$/.exec(s))) return parseFloat(m[1] + '.' + m[2]);
    if ((m = /^([0-9]*\.?[0-9]+)([rkm]?)$/.exec(s))) {
      var multiplier = 1;
      if (m[2] === 'k') multiplier = 1000;
      else if (m[2] === 'm') multiplier = 1000000;
      var result = parseFloat(m[1]) * multiplier;
      var u = asciify(str(unit)).toLowerCase();
      if (u.indexOf('k') === 0 && m[2] !== 'k') result *= 1000;
      else if (u.indexOf('m') === 0 && m[2] !== 'm') result *= 1000000;
      return result > 0 ? result : null;
    }
    // "220R5%" gibi kirli yazımlarda ilk sayıyı al.
    if ((m = /([0-9]+(?:\.[0-9]+)?)/.exec(s))) {
      var fallback = parseFloat(m[1]);
      if (/k/.test(s)) fallback *= 1000;
      return fallback > 0 ? fallback : null;
    }
    return null;
  }

  // Ohm değerinden 4 bantlı direnç renkleri üretir (2 basamak + çarpan + tolerans).
  function bandsForOhms(ohms) {
    var v = isFinite(ohms) && ohms > 0 ? ohms : 220;
    var exp = 0;
    while (v >= 100 && exp < 9) { v = v / 10; exp++; }
    while (v < 10 && exp > -2) { v = v * 10; exp--; }
    var d1 = Math.floor(v / 10);
    var d2 = Math.round(v % 10);
    if (d2 === 10) { d2 = 0; d1 += 1; }
    if (d1 >= 10) { d1 = 1; d2 = 0; exp += 1; }
    d1 = clamp(d1, 0, 9);
    d2 = clamp(d2, 0, 9);
    var third;
    if (exp >= 0) third = DIGIT_BAND_NAMES[Math.min(exp, 9)];
    else third = exp === -1 ? 'gold' : 'silver';
    return [DIGIT_BAND_NAMES[d1], DIGIT_BAND_NAMES[d2], third, 'gold'];
  }

  var LED_HEX = {
    red: '#ef5350', kirmizi: '#ef5350',
    green: '#66bb6a', yesil: '#66bb6a',
    blue: '#42a5f5', mavi: '#42a5f5',
    yellow: '#ffd54f', sari: '#ffd54f',
    white: '#f5f5f5', beyaz: '#f5f5f5',
    orange: '#ff7043', turuncu: '#ff7043',
    purple: '#ab47bc', mor: '#ab47bc',
    amber: '#ffb300', rgb: '#b39ddb', turquoise: '#4dd0e1'
  };

  function ledColorInfo(raw) {
    var text = str(raw);
    var key = normalizeKey(text);
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) {
      return { name: text, hex: text };
    }
    var name = LED_HEX[key] ? key : '';
    return { name: name || 'red', hex: LED_HEX[name] || LED_HEX.red };
  }

  function capacitorDisplay(value, unit) {
    var v = str(value);
    var u = str(unit);
    if (!v) return u || '100nF';
    if (/f$/i.test(v)) return v;
    if (u) return v + u.replace(/^µ/, 'u');
    return v + 'F';
  }

  function frequencyDisplay(value, unit) {
    var v = str(value);
    var u = str(unit);
    if (!v) return u || '16MHz';
    if (/(mhz|khz|hz)$/i.test(v)) return v;
    if (u) return v + u;
    return v + 'Hz';
  }

  /* =========================================================
   * 4) BİLEŞEN TİPLERİ VE UÇ (TERMİNAL) TANIMLARI
   * =========================================================*/

  var TYPE_ALIASES = {
    pic16f887: 'pic16f887', pic16f877a: 'pic16f887', pic16f877: 'pic16f887',
    pic: 'pic16f887', pic16: 'pic16f887', mcu: 'pic16f887',
    mikrodenetleyici: 'pic16f887', microcontroller: 'pic16f887',
    mikroislemci: 'pic16f887', cpu: 'pic16f887', '16f887': 'pic16f887',
    lcd16x2: 'lcd16x2', lcd1602: 'lcd16x2', lcd: 'lcd16x2',
    lcddisplay: 'lcd16x2', '16x2lcd': 'lcd16x2', lcd2x16: 'lcd16x2',
    resistor: 'resistor', res: 'resistor', direnc: 'resistor',
    resistance: 'resistor', r: 'resistor', ohm: 'resistor',
    led: 'led', lightemittingdiode: 'led', isik: 'led',
    button: 'button', btn: 'button', buton: 'button',
    pushbutton: 'button', tact: 'button', tactswitch: 'button',
    switch: 'button', anahtar: 'button', tus: 'button',
    potentiometer: 'potentiometer', pot: 'potentiometer',
    potansiyometre: 'potentiometer', trimpot: 'potentiometer',
    trimmer: 'potentiometer', potansiometre: 'potentiometer',
    capacitor: 'capacitor', cap: 'capacitor', kondansator: 'capacitor',
    cond: 'capacitor', kondansatoru: 'capacitor',
    crystal: 'crystal', xtal: 'crystal', kristal: 'crystal',
    oscillator: 'crystal', osilator: 'crystal', resonator: 'crystal',
    buzzer: 'buzzer', piezo: 'buzzer', hoparlor: 'buzzer',
    pickit3: 'pickit3', pickit: 'pickit3', pk3: 'pickit3',
    pickitiii: 'pickit3', programmer: 'pickit3', programlayici: 'pickit3',
    sevenseg: 'sevenseg', sevensegment: 'sevenseg', '7seg': 'sevenseg',
    '7segment': 'sevenseg', segment7: 'sevenseg', display7: 'sevenseg',
    sevensegdisplay: 'sevenseg', '7seggosterge': 'sevenseg',
    '7segbcd': 'sevenseg', sevensegbcd: 'sevenseg', bcd7seg: 'sevenseg', bcddisplay: 'sevenseg',
    l293d: 'l293d', l293: 'l293d', l293b: 'l293d',
    motordriver: 'l293d', motorsurucu: 'l293d', hbridge: 'l293d',
    dcmotor: 'dcmotor', motor: 'dcmotor', motor_dc: 'dcmotor',
    motordc: 'dcmotor', dc_motor: 'dcmotor',
    stepmotor: 'stepmotor', stepper: 'stepmotor', steppermotor: 'stepmotor',
    step_motor: 'stepmotor', motorstepper: 'stepmotor', '28byj48': 'stepmotor',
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
    l293d: 'L293D Motor Sürücü',
    dcmotor: 'DC Motor',
    stepmotor: 'Step Motor',
    generic: 'Bilinmeyen Bileşen'
  };

  var TYPE_PREFIX = {
    pic16f887: 'U', lcd16x2: 'LCD', resistor: 'R', led: 'D',
    button: 'SW', potentiometer: 'RV', capacitor: 'C', crystal: 'Y',
    buzzer: 'BZ', pickit3: 'PK', sevenseg: 'DS',
    l293d: 'IC', dcmotor: 'M', stepmotor: 'SM', generic: 'X'
  };

  var STRUCTURAL_TYPES = { pic16f887: true, lcd16x2: true, pickit3: true, l293d: true };

  // Görsel genişlik: yatay yerleşimde bileşenin kapladığı sütun sayısı.
  var FOOTPRINTS = {
    resistor: { width: 4, height: 1 },
    led: { width: 2, height: 1 },
    button: { width: 3, height: 2 },
    capacitor: { width: 2, height: 1 },
    crystal: { width: 2, height: 1 },
    buzzer: { width: 2, height: 1 },
    potentiometer: { width: 3, height: 1 },
    sevenseg: { width: 5, height: 6 },
    l293d: { width: 8, height: 2 },
    dcmotor: { width: 2, height: 1 },
    stepmotor: { width: 4, height: 1 },
    generic: { width: 2, height: 1 }
  };

  var LCD_PIN_DEFS = [
    { n: 1, name: 'VSS', role: 'ground' },
    { n: 2, name: 'VDD', role: 'power' },
    { n: 3, name: 'V0', role: 'contrast' },
    { n: 4, name: 'RS', role: 'control' },
    { n: 5, name: 'RW', role: 'control' },
    { n: 6, name: 'E', role: 'control' },
    { n: 7, name: 'D0', role: 'data' },
    { n: 8, name: 'D1', role: 'data' },
    { n: 9, name: 'D2', role: 'data' },
    { n: 10, name: 'D3', role: 'data' },
    { n: 11, name: 'D4', role: 'data' },
    { n: 12, name: 'D5', role: 'data' },
    { n: 13, name: 'D6', role: 'data' },
    { n: 14, name: 'D7', role: 'data' },
    { n: 15, name: 'A', role: 'backlight' },
    { n: 16, name: 'K', role: 'ground' }
  ];

  var PICKIT_PIN_DEFS = [
    { n: 1, name: 'MCLR', role: 'control' },
    { n: 2, name: 'VDD', role: 'power' },
    { n: 3, name: 'VSS', role: 'ground' },
    { n: 4, name: 'RB7', role: 'icsp' },
    { n: 5, name: 'RB6', role: 'icsp' },
    { n: 6, name: 'NC', role: 'nc' }
  ];

  var SIMPLE_TERM_DEFS = {
    resistor: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    led: [{ n: 1, name: 'anode', role: 'anode' }, { n: 2, name: 'cathode', role: 'cathode' }],
    button: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    capacitor: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    crystal: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    buzzer: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    potentiometer: [
      { n: 1, name: '1', role: 'terminal' },
      { n: 2, name: '2', role: 'wiper' },
      { n: 3, name: '3', role: 'terminal' }
    ],
    generic: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }]
  };

  // 7 segment: 5 sütun x 2 satır = 10 bacak (gerçek gövde gibi).
  var SEVENSEG_TERM_DEFS = [
    { n: 10, name: 'g', role: 'segment' },
    { n: 9,  name: 'f', role: 'segment' },
    { n: 8,  name: 'com2', role: 'common' },
    { n: 7,  name: 'a', role: 'segment' },
    { n: 6,  name: 'b', role: 'segment' },
    { n: 1,  name: 'e', role: 'segment' },
    { n: 2,  name: 'd', role: 'segment' },
    { n: 3,  name: 'com1', role: 'common' },
    { n: 4,  name: 'c', role: 'segment' },
    { n: 5,  name: 'dp', role: 'segment' }
  ];

  // L293D: gerçek 16-pin DIP. Pin 1..8 f satırı (soldan sağa), 9..16 e satırı (sağdan sola).
  var L293D_PIN_DEFS = [
    { n: 1, name: 'EN1', role: 'control' },
    { n: 2, name: 'IN1', role: 'input' },
    { n: 3, name: 'OUT1', role: 'output' },
    { n: 4, name: 'GND', role: 'ground' },
    { n: 5, name: 'GND', role: 'ground' },
    { n: 6, name: 'OUT2', role: 'output' },
    { n: 7, name: 'IN2', role: 'input' },
    { n: 8, name: 'VS', role: 'power' },
    { n: 9, name: 'EN2', role: 'control' },
    { n: 10, name: 'IN3', role: 'input' },
    { n: 11, name: 'OUT3', role: 'output' },
    { n: 12, name: 'GND', role: 'ground' },
    { n: 13, name: 'GND', role: 'ground' },
    { n: 14, name: 'OUT4', role: 'output' },
    { n: 15, name: 'IN4', role: 'input' },
    { n: 16, name: 'VSS', role: 'power' }
  ];

  var MOTOR_TERM_DEFS = {
    dcmotor: [{ n: 1, name: '1', role: 'terminal' }, { n: 2, name: '2', role: 'terminal' }],
    stepmotor: [
      { n: 1, name: 'A', role: 'coil' },
      { n: 2, name: 'B', role: 'coil' },
      { n: 3, name: 'C', role: 'coil' },
      { n: 4, name: 'D', role: 'coil' }
    ]
  };

  /**
   * Kullanıcı pin etiketini bileşen tipine göre kanonik anahtara çevirir.
   * Anahtar ya sayı ("1".."16") ya da küçük harfli isimdir ("anode").
   */
  var TERMINAL_ALIASES = {
    resistor: {
      '1': '1', '2': '2', a: '1', b: '2', left: '1', right: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    led: {
      anode: 'anode', a: 'anode', '1': 'anode', '+': 'anode', anot: 'anode', plus: 'anode',
      cathode: 'cathode', k: 'cathode', '2': 'cathode', '-': 'cathode', katot: 'cathode', minus: 'cathode'
    },
    button: {
      '1': '1', '2': '2', a: '1', b: '2', no: '1', nc: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    capacitor: {
      '1': '1', '2': '2', a: '1', b: '2', '+': '1', '-': '2', plus: '1', minus: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    crystal: {
      '1': '1', '2': '2', a: '1', b: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    buzzer: {
      '1': '1', '2': '2', a: '1', b: '2', '+': '1', '-': '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    potentiometer: {
      '1': '1', '2': '2', '3': '3', a: '1', b: '3',
      w: '2', wiper: '2', mid: '2', middle: '2', orta: '2'
    },
    lcd16x2: {
      '1': '1', vss: '1', gnd: '1', ground: '1', toprak: '1',
      '2': '2', vdd: '2', vcc: '2', '5v': '2', '+5v': '2',
      '3': '3', v0: '3', vo: '3', contrast: '3', kontrast: '3',
      '4': '4', rs: '4', registerselect: '4',
      '5': '5', rw: '5', readwrite: '5',
      '6': '6', e: '6', en: '6', enable: '6',
      '7': '7', d0: '7', db0: '7',
      '8': '8', d1: '8', db1: '8',
      '9': '9', d2: '9', db2: '9',
      '10': '10', d3: '10', db3: '10',
      '11': '11', d4: '11', db4: '11',
      '12': '12', d5: '12', db5: '12',
      '13': '13', d6: '13', db6: '13',
      '14': '14', d7: '14', db7: '14',
      '15': '15', a: '15', anode: '15', backlight: '15', led: '15',
      '16': '16', k: '16', cathode: '16', minus: '16'
    },
    pickit3: {
      '1': 'mclr', mclr: 'mclr', vpp: 'mclr', reset: 'mclr',
      '2': 'vdd', vdd: 'vdd', vcc: 'vdd', '+5v': 'vdd',
      '3': 'vss', vss: 'vss', gnd: 'vss', ground: 'vss',
      '4': 'rb7', rb7: 'rb7', icspdat: 'rb7', dat: 'rb7', pgd: 'rb7', icdpdat: 'rb7',
      '5': 'rb6', rb6: 'rb6', icspclk: 'rb6', clk: 'rb6', pgc: 'rb6', icdpclk: 'rb6',
      '6': 'nc', nc: 'nc', aux: 'nc'
    },
    sevenseg: {
      a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g',
      d0: 'a', d1: 'b', d2: 'c', d3: 'd',
      in0: 'a', in1: 'b', in2: 'c', in3: 'd',
      bcd0: 'a', bcd1: 'b', bcd2: 'c', bcd3: 'd',
      dp: 'dp', dot: 'dp', nokta: 'dp', decimal: 'dp',
      com: 'com1', common: 'com1', com1: 'com1', com2: 'com2',
      vcc: 'com1', gnd: 'com2',
      k: 'com1', katot: 'com1', cathode: 'com1', cc: 'com1',
      anot: 'com1', anode: 'com1', ca: 'com1', '-': 'com1', '+': 'com1'
    },
    l293d: {
      '1': '1', en1: '1', '12en': '1', enable1: '1',
      '2': '2', in1: '2', '1a': '2',
      '3': '3', out1: '3', '1y': '3',
      '4': '4', gnd1: '4', gnd: '4',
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
    },
    dcmotor: {
      '1': '1', '+': '1', a: '1', p1: '1', plus: '1',
      '2': '2', '-': '2', b: '2', p2: '2', minus: '2'
    },
    stepmotor: {
      a: 'a', '1': 'a', in1: 'a',
      b: 'b', '2': 'b', in2: 'b',
      c: 'c', '3': 'c', in3: 'c',
      d: 'd', '4': 'd', in4: 'd',
      com: 'com', vcc: 'com', '+5v': 'com'
    },
    generic: { '1': '1', '2': '2', a: '1', b: '2' }
  };

  function detectType(comp) {
    var raw = comp.type != null ? comp.type
      : (comp.kind != null ? comp.kind : comp.componentType);
    var key = normalizeKey(raw);
    if (key && TYPE_ALIASES[key]) {
      return { type: TYPE_ALIASES[key], known: true, raw: str(raw) };
    }
    var guess = guessTypeFromText(comp.label) || guessTypeFromText(comp.ref) || guessTypeFromText(comp.id);
    if (guess) return { type: guess, known: false, raw: str(raw) };
    return { type: 'generic', known: false, raw: str(raw) };
  }

  function guessTypeFromText(value) {
    var key = normalizeKey(value);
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

  /* =========================================================
   * 5) GÜÇ UÇLARI VE RENK PALETİ
   * =========================================================*/

  // {component:"+5V"} gibi uçları kanonik güç düğümüne çevirir.
  function powerNode(value) {
    var key = str(value).toUpperCase().replace(/\s+/g, '');
    if (!key) return null;
    if (key === '+5V' || key === '5V' || key === '5V0' || key === 'VDD' ||
        key === '+5' || key === 'VCC' || key === '5VOLT') return '+5V';
    if (key === 'GND' || key === 'GROUND' || key === 'VSS' || key === '0V' ||
        key === 'TOPRAK' || key === 'GND0') return 'GND';
    return null;
  }

  var CABLE_COLORS = {
    power: '#ef5350',
    ground: '#2b3440',
    icsp: '#ff9f43',
    signal: [
      '#4da3ff', '#66bb6a', '#ab47bc', '#ffd54f', '#26c6da',
      '#f06292', '#9ccc65', '#7e57c2', '#ffb74d', '#4dd0e1',
      '#8d6e63', '#ba68c8'
    ]
  };

  // Güç ucunun bağlanacağı ray deliği: parçanın satırına göre üst/alt ray.
  function railHoleFor(powerName, partHole, usedRailHoles) {
    var info = parseBoardHole(partHole);
    var row = info ? info.row : 'e';
    var col = info ? info.col : 30;
    var upper = ROW_INDEX[row] <= 4;
    var rail;
    if (powerName === 'GND') rail = upper ? 'TN' : 'BN';
    else rail = upper ? 'TP' : 'BP';
    var railIdx = clamp(Math.round(1 + (col - 1) * (RAIL_HOLES - 1) / (BOARD.columns - 1)), 1, RAIL_HOLES);
    var chosen = rail + railIdx;
    if (usedRailHoles) {
      if (usedRailHoles[chosen]) {
        for (var d = 1; d < RAIL_HOLES; d++) {
          var rightIdx = railIdx + d;
          if (rightIdx <= RAIL_HOLES && !usedRailHoles[rail + rightIdx]) {
            chosen = rail + rightIdx;
            break;
          }
          var leftIdx = railIdx - d;
          if (leftIdx >= 1 && !usedRailHoles[rail + leftIdx]) {
            chosen = rail + leftIdx;
            break;
          }
        }
      }
      usedRailHoles[chosen] = true;
    }
    return chosen;
  }

  /* =========================================================
   * 6) HAM GİRDİ OKUMA (kirli veriye dayanıklı)
   * =========================================================*/

  function createContext(rawCircuit) {
    var src = rawCircuit;
    if (typeof src === 'string') {
      try { src = JSON.parse(src); } catch (e) { src = {}; }
    }
    if (!isPlainObject(src)) src = {};
    if (!src.components && isPlainObject(src.circuit)) src = src.circuit;

    var ctx = {
      src: src,
      title: str(src.title) || str(src.name) || 'Otomatik Breadboard Yerleşimi',
      summary: str(src.summary) || str(src.description) || '',
      warnings: [],
      warningIndex: {}
    };

    // Girdiden gelen uyarıları koru (anlamlıysa).
    var incoming = Array.isArray(src.warnings) ? src.warnings : (src.warnings ? [src.warnings] : []);
    for (var i = 0; i < incoming.length; i++) warn(ctx, incoming[i]);

    return ctx;
  }

  function warn(ctx, message) {
    var text = str(message);
    if (!text) return;
    var key = text.toLowerCase();
    if (ctx.warningIndex[key]) return;
    ctx.warningIndex[key] = true;
    ctx.warnings.push(text);
  }

  function collectComponentList(src, ctx) {
    var raw = src.components;
    var list = [];
    if (Array.isArray(raw)) {
      list = raw.slice();
    } else if (isPlainObject(raw)) {
      Object.keys(raw).forEach(function (key) {
        var value = raw[key];
        if (isPlainObject(value)) {
          var copy = {};
          for (var k in value) {
            if (Object.prototype.hasOwnProperty.call(value, k)) copy[k] = value[k];
          }
          if (!copy.id) copy.id = key;
          list.push(copy);
        } else if (typeof value === 'string') {
          list.push({ id: key, type: value });
        }
      });
    } else if (raw != null) {
      warn(ctx, 'components alanı dizi değil; bileşenler yok sayıldı.');
    }
    return list;
  }

  // Ham bileşenleri {type, rawId, ...} kayıtlarına dönüştürür.
  function stageComponents(src, ctx) {
    var raw = collectComponentList(src, ctx);
    var staged = [];
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      var comp = isPlainObject(item) ? item : (typeof item === 'string' ? { type: item } : null);
      if (!comp) {
        warn(ctx, 'Bileşen kaydı okunamadı; atlandı.');
        continue;
      }
      var detected = detectType(comp);
      if (!detected.known) {
        if (detected.type === 'generic' && detected.raw) {
          warn(ctx, 'Bilinmeyen bileşen tipi "' + detected.raw + '"; generic olarak yerleştirildi.');
        } else if (detected.type !== 'generic') {
          warn(ctx, 'Bileşen tipi net değil ("' + (detected.raw || '?') + '"); "' +
            detected.type + '" olarak tahmin edildi.');
        }
      }
      staged.push({
        type: detected.type,
        rawType: detected.raw,
        rawId: sanitizeId(comp.id != null ? comp.id : comp.ref),
        ref: str(comp.ref),
        label: str(comp.label),
        value: comp.value != null ? comp.value : (comp.val != null ? comp.val : ''),
        unit: str(comp.unit),
        color: str(comp.color),
        propsIn: isPlainObject(comp.props) ? comp.props : null,
        index: i
      });
    }
    return staged;
  }

  // Ham bağlantıları {a:{component,pin}, b:{...}, net, color} listesine çevirir.
  function readConnections(src, ctx) {
    var raw = Array.isArray(src.connections) ? src.connections
      : (Array.isArray(src.wires) ? src.wires : []);
    if (!Array.isArray(raw) && raw != null) {
      warn(ctx, 'connections alanı dizi değil; bağlantılar yok sayıldı.');
    }
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var conn = raw[i];
      var a = null;
      var b = null;
      var net = '';
      var color = '';
      if (Array.isArray(conn)) {
        a = { component: conn[0], pin: conn[1] };
        b = { component: conn[2], pin: conn[3] };
      } else if (isPlainObject(conn)) {
        a = conn.from != null ? conn.from
          : (conn.source != null ? conn.source : (conn.a != null ? conn.a : null));
        b = conn.to != null ? conn.to
          : (conn.target != null ? conn.target : (conn.b != null ? conn.b : null));
        if (a == null && conn.fromComponent != null) {
          a = { component: conn.fromComponent, pin: conn.fromPin };
        }
        if (b == null && conn.toComponent != null) {
          b = { component: conn.toComponent, pin: conn.toPin };
        }
        net = str(conn.net || conn.signal || conn.label);
        color = str(conn.color);
      } else {
        continue;
      }
      var ea = readEndpoint(a);
      var eb = readEndpoint(b);
      if (!ea || !eb) {
        warn(ctx, 'Eksik uçlu bağlantı atlandı (#' + (i + 1) + ').');
        continue;
      }
      out.push({ a: ea, b: eb, net: net, color: color, index: i });
    }
    return out;
  }

  function readEndpoint(value) {
    if (value == null) return null;
    if (typeof value === 'string') {
      var s = str(value);
      if (!s) return null;
      var sep = s.search(/[:/|.]/);
      if (sep > 0) return { component: s.slice(0, sep).trim(), pin: s.slice(sep + 1).trim() };
      return { component: s, pin: '' };
    }
    if (!isPlainObject(value)) return null;
    var comp = str(value.component != null ? value.component
      : (value.part != null ? value.part
        : (value.ref != null ? value.ref
          : (value.id != null ? value.id : value.name))));
    var pin = str(value.pin != null ? value.pin
      : (value.pinNumber != null ? value.pinNumber
        : (value.terminal != null ? value.terminal : '')));
    if (!comp) return null;
    return { component: comp, pin: pin };
  }

  /* =========================================================
   * 7) KİMLİK ATAMA VE PARÇA NESNESİ
   * =========================================================*/

  function syntheticStage(type) {
    return {
      type: type,
      rawId: '',
      ref: '',
      label: TYPE_LABELS[type] || type,
      value: '',
      unit: '',
      color: '',
      index: -1,
      synthetic: true
    };
  }

  /**
   * Ham kayıtları yapısal (PIC/LCD/PICkit) ve serbest bileşenlere ayırır,
   * çakışmayan kimlikler atar. PIC daima U1, PICkit daima PK1 olur.
   */
  function allocateIds(staged, ctx) {
    var picStage = null;
    var pkStage = null;
    var lcdStages = [];
    var restStages = [];
    var i;

    for (i = 0; i < staged.length; i++) {
      var s = staged[i];
      if (s.type === 'pic16f887') {
        if (!picStage) picStage = s;
        else warn(ctx, 'Birden fazla PIC16F887 algılandı; yalnızca ilki U1 olarak kullanıldı.');
      } else if (s.type === 'pickit3') {
        if (!pkStage) pkStage = s;
        else warn(ctx, 'Birden fazla PICkit3 algılandı; yalnızca ilki PK1 olarak kullanıldı.');
      } else if (s.type === 'lcd16x2') {
        lcdStages.push(s);
      } else {
        restStages.push(s);
      }
    }

    if (!picStage) {
      picStage = syntheticStage('pic16f887');
      warn(ctx, 'PIC16F887 (U1) devrede yoktu; otomatik olarak eklendi.');
    }
    if (!pkStage) {
      pkStage = syntheticStage('pickit3');
      warn(ctx, 'PICkit3 (PK1) devrede yoktu; otomatik olarak eklendi.');
    }

    var alias = {};
    var used = {};
    used.u1 = true;
    used.pk1 = true;

    function bindAlias(name, id) {
      var key = str(name).toLowerCase();
      if (!key || !id) return;
      if (!alias[key]) alias[key] = id;
    }

    function uniqueId(preferred, fallbackPrefix) {
      var base = sanitizeId(preferred);
      if (!base) base = fallbackPrefix || 'X';
      var candidate = base;
      var suffix = 2;
      while (used[candidate.toLowerCase()]) {
        candidate = base + '-' + suffix;
        suffix++;
      }
      used[candidate.toLowerCase()] = true;
      return candidate;
    }

    picStage.id = 'U1';
    picStage.finalId = 'U1';
    bindAlias(picStage.rawId, 'U1');
    bindAlias(picStage.ref, 'U1');
    bindAlias('U1', 'U1');

    pkStage.id = 'PK1';
    pkStage.finalId = 'PK1';
    bindAlias(pkStage.rawId, 'PK1');
    bindAlias(pkStage.ref, 'PK1');
    bindAlias('PK1', 'PK1');

    for (i = 0; i < lcdStages.length; i++) {
      var lcd = lcdStages[i];
      var lcdId = lcd.rawId ? uniqueId(lcd.rawId, 'LCD') : uniqueId('LCD' + (i + 1), 'LCD');
      if (lcd.rawId && lcd.rawId.toLowerCase() !== lcdId.toLowerCase()) {
        warn(ctx, '"' + lcd.rawId + '" kimliği kullanıldığı için "' + lcdId + '" olarak yeniden adlandırıldı.');
      }
      lcd.finalId = lcdId;
      bindAlias(lcd.rawId, lcdId);
      bindAlias(lcd.ref, lcdId);
      bindAlias(lcdId, lcdId);
    }

    var counters = {};
    for (i = 0; i < restStages.length; i++) {
      var rest = restStages[i];
      var prefix = TYPE_PREFIX[rest.type] || 'X';
      counters[prefix] = (counters[prefix] || 0) + 1;
      var preferred = rest.rawId || (prefix + counters[prefix]);
      var restId = uniqueId(preferred, prefix + counters[prefix]);
      if (rest.rawId && rest.rawId.toLowerCase() !== restId.toLowerCase()) {
        warn(ctx, '"' + rest.rawId + '" kimliği kullanıldığı için "' + restId + '" olarak yeniden adlandırıldı.');
      }
      rest.finalId = restId;
      bindAlias(rest.rawId, restId);
      bindAlias(rest.ref, restId);
      bindAlias(restId, restId);
    }

    return {
      picStage: picStage,
      pkStage: pkStage,
      lcdStages: lcdStages,
      restStages: restStages,
      alias: alias
    };
  }

  function makePart(stage, id) {
    var type = stage.type;
    return {
      id: id,
      type: type,
      ref: id,
      label: stage.label || TYPE_LABELS[type] || id,
      value: str(stage.value),
      unit: str(stage.unit),
      color: str(stage.color),
      grid: null,
      terms: [],
      termIndex: {},
      props: {},
      synthetic: !!stage.synthetic
    };
  }

  function termDefsFor(type) {
    if (type === 'pic16f887') {
      return PIC_PIN_TABLE.map(function (p) {
        return { n: p.n, name: p.name, role: p.role };
      });
    }
    if (type === 'lcd16x2') {
      return LCD_PIN_DEFS.map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
    }
    if (type === 'pickit3') {
      return PICKIT_PIN_DEFS.map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
    }
    if (type === 'sevenseg') {
      return SEVENSEG_TERM_DEFS.map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
    }
    if (type === 'l293d') {
      return L293D_PIN_DEFS.map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
    }
    if (MOTOR_TERM_DEFS[type]) {
      return MOTOR_TERM_DEFS[type].map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
    }
    var defs = SIMPLE_TERM_DEFS[type] || SIMPLE_TERM_DEFS.generic;
    return defs.map(function (p) { return { n: p.n, name: p.name, role: p.role }; });
  }

  /**
   * Grid'e göre terminallerin gerçek deliklerini hesaplar.
   * PIC/LCD/PICkit terminalleri `pins`, diğerleri `terminals` olarak da çıkar.
   */
  function layoutTerms(part) {
    var defs = termDefsFor(part.type);
    var grid = part.grid;
    var terms = [];
    var i;

    if (!grid) {
      part.terms = [];
      part.termIndex = {};
      return;
    }

    if (part.type === 'pic16f887') {
      for (i = 0; i < defs.length; i++) {
        var h = picHole(defs[i].n);
        var info = parseBoardHole(h);
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: info.row,
          col: info.col,
          hole: h,
          wirePin: String(defs[i].n)
        });
      }
    } else if (part.type === 'lcd16x2' || part.type === 'pickit3') {
      for (i = 0; i < defs.length; i++) {
        var row = grid.row;
        var col = grid.col + i;
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: row,
          col: col,
          hole: hole(row, col),
          // LCD'de pin numarası, PICkit'te sinyal adı kablo etiketi olur.
          wirePin: part.type === 'pickit3' ? defs[i].name : String(defs[i].n)
        });
      }
    } else if (part.type === 'sevenseg') {
      for (i = 0; i < defs.length; i++) {
        var srow = i < 5 ? grid.row : ROWS[ROW_INDEX[grid.row] + grid.height - 1];
        var scol = grid.col + (i % 5);
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: srow,
          col: scol,
          hole: hole(srow, scol),
          wirePin: defs[i].name
        });
      }
    } else if (part.type === 'l293d') {
      // Çentik solda: pin 1..8 → f(col..col+7), pin 9..16 → e(col+7..col).
      for (i = 0; i < defs.length; i++) {
        var lrow = i < 8 ? 'f' : 'e';
        var lcol = i < 8 ? grid.col + i : grid.col + (15 - i);
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: lrow,
          col: lcol,
          hole: hole(lrow, lcol),
          wirePin: String(defs[i].n)
        });
      }
    } else if (part.type === 'button' && grid.row === 'e' && grid.height === 2) {
      for (i = 0; i < defs.length; i++) {
        var brow = i === 0 ? 'e' : 'f';
        var bcol = i === 0 ? grid.col : (grid.col + grid.width - 1);
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: brow,
          col: bcol,
          hole: hole(brow, bcol),
          wirePin: defs[i].name
        });
      }
    } else {
      var count = defs.length;
      for (i = 0; i < count; i++) {
        var offset = count <= 1 ? 0 : Math.round(i * (grid.width - 1) / (count - 1));
        var trow = grid.row;
        var tcol = grid.col + offset;
        terms.push({
          number: defs[i].n,
          name: defs[i].name,
          role: defs[i].role,
          row: trow,
          col: tcol,
          hole: hole(trow, tcol),
          wirePin: defs[i].name
        });
      }
    }

    part.terms = terms;
    part.termIndex = {};
    for (i = 0; i < terms.length; i++) {
      var t = terms[i];
      part.termIndex[String(t.number)] = t;
      part.termIndex[t.name.toLowerCase()] = t;
    }
  }

  var BCD_SEVENSEG_PIN_MAP = {
    a: 'a', b: 'b', c: 'c', d: 'd',
    d0: 'a', d1: 'b', d2: 'c', d3: 'd',
    '1': 'a', '2': 'b', '3': 'c', '4': 'd',
    pin1: 'a', pin2: 'b', pin3: 'c', pin4: 'd',
    p1: 'a', p2: 'b', p3: 'c', p4: 'd',
    in0: 'a', in1: 'b', in2: 'c', in3: 'd',
    bcd0: 'a', bcd1: 'b', bcd2: 'c', bcd3: 'd'
  };

  function isBcdSevenSeg(item) {
    if (!item || item.type !== 'sevenseg') return false;
    var p = isPlainObject(item.props) ? item.props : (isPlainObject(item.propsIn) ? item.propsIn : null);
    var mode = p && p.mode != null ? str(p.mode).toLowerCase() : '';
    var val = str(item.value).toLowerCase();
    var lbl = str(item.label).toLowerCase();
    var rt = normalizeKey(item.rawType);
    return mode === 'bcd' || val === 'bcd' || lbl.indexOf('bcd') >= 0 ||
      rt === '7segbcd' || rt === 'sevensegbcd' || rt === 'bcd7seg' || rt === 'bcddisplay';
  }

  function termKeyFor(part, pinRef) {
    if (part.type === 'pic16f887') {
      var n = resolvePicPin(pinRef);
      return n ? String(n) : null;
    }
    var raw = str(pinRef);
    if (!raw) return null;
    var key = raw.toLowerCase().replace(/\s+/g, '').replace(/[\-_]/g, '');
    if (part.type === 'sevenseg' && isBcdSevenSeg(part) && BCD_SEVENSEG_PIN_MAP[key] != null) {
      return BCD_SEVENSEG_PIN_MAP[key];
    }
    var map = TERMINAL_ALIASES[part.type] || TERMINAL_ALIASES.generic;
    if (map[key] != null) return map[key];
    if (/^\d+$/.test(key)) return String(parseInt(key, 10));
    return key;
  }

  /* =========================================================
   * 8) PARÇA ÖZELLİKLERİ (props)
   * =========================================================*/

  function truncateLine(text, max) {
    var s = str(text);
    if (s.length <= max) return s;
    return s.slice(0, max);
  }

  // Metni 16 karakterlik LCD satırlarına kelime sınırından böler.
  function wrapTitleLines(text, max) {
    var words = str(text).split(/\s+/);
    var lines = [];
    var current = '';
    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      if (!word) continue;
      var candidate = current ? current + ' ' + word : word;
      if (candidate.length <= max) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word.slice(0, max);
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function deriveLcdLines(title, summary) {
    var wrapped = wrapTitleLines(str(title) || 'MicroLab 3D', 16);
    var line1 = wrapped[0] || 'MicroLab 3D';
    var line2 = wrapped[1] || '';
    if (!line2 && summary) {
      var fromSummary = wrapTitleLines(summary, 16);
      line2 = fromSummary[0] || '';
    }
    if (!line2) line2 = 'MicroLab 3D';
    return [truncateLine(line1, 16), truncateLine(line2, 16)];
  }

  // Ham bağlantılarda belirli bir bileşenin pinlerinden biri geçiyor mu?
  function rawHasEndpoint(rawConns, partId, pinKeys) {
    var id = str(partId).toLowerCase();
    for (var i = 0; i < rawConns.length; i++) {
      var ends = [rawConns[i].a, rawConns[i].b];
      for (var e = 0; e < ends.length; e++) {
        if (str(ends[e].component).toLowerCase() !== id) continue;
        var pin = str(ends[e].pin).toLowerCase().replace(/\s+/g, '');
        for (var k = 0; k < pinKeys.length; k++) {
          if (pin === pinKeys[k]) return true;
        }
      }
    }
    return false;
  }

  function buildProps(part, stage, ctx, rawConns) {
    var type = part.type;
    var props = {};
    var i;

    if (type === 'resistor') {
      var ohms = parseOhms(part.value, part.unit);
      if (!ohms) {
        ohms = 220;
        if (part.value || part.unit) {
          warn(ctx, part.id + ' direnç değeri okunamadı ("' + (part.value || part.unit) +
            '"); 220Ω varsayıldı.');
        }
      }
      var bands = bandsForOhms(ohms);
      props.ohms = ohms;
      props.bands = bands;
      props.bandColors = bands.map(function (name) { return BAND_HEX[name] || '#9e9e9e'; });
      props.tolerance = '±5%';
      props.power = '0.25W';
    } else if (type === 'led') {
      var led = ledColorInfo(part.color);
      props.hex = led.hex;
      props.color = led.name;
      props.forwardVoltage = 2.0;
      props.current = '10mA';
    } else if (type === 'lcd16x2') {
      var lines = deriveLcdLines(ctx.title, ctx.summary);
      var eightBit = rawHasEndpoint(rawConns, part.id, ['d0', 'd1', 'd2', 'd3', '7', '8', '9', '10', 'db0', 'db1', 'db2', 'db3']);
      props.columns = 16;
      props.rows = 2;
      props.lines = lines;
      props.backlight = true;
      props.controller = 'HD44780';
      props.mode = eightBit ? '8-bit' : '4-bit';
      props.contrast = 'RV1 / 10kΩ';
    } else if (type === 'button') {
      props.momentary = true;
      props.color = '#e05a4e';
      props.contacts = 'NO';
      props.bounce = '~5ms';
    } else if (type === 'potentiometer') {
      var potOhms = parseOhms(part.value, part.unit) || 10000;
      props.ohms = potOhms;
      props.taper = 'linear';
      props.wiper = '2';
      props.rotation = 270;
    } else if (type === 'capacitor') {
      props.capacitance = capacitorDisplay(part.value, part.unit);
      props.polarized = /elektro|polar|tantal/i.test(part.label + ' ' + part.value);
      props.voltage = '16V';
    } else if (type === 'crystal') {
      props.frequency = frequencyDisplay(part.value, part.unit);
      props.loadCap = '22pF';
    } else if (type === 'buzzer') {
      props.tone = 2300;
      props.active = true;
      props.voltage = '5V';
    } else if (type === 'sevenseg') {
      props.digits = 1;
      props.common = 'cathode';
      props.segments = 7;
      props.height = '14mm';
      if (isBcdSevenSeg(part) || isBcdSevenSeg(stage)) {
        props.mode = 'bcd';
      }
    } else if (type === 'pickit3') {
      props.header = 'ICSP';
      props.pins = 6;
      props.voltage = '5V';
      props.interface = 'ICSP';
    } else if (type === 'pic16f887') {
      props.family = 'PIC16F887';
      props.package = 'PDIP-40';
      props.pins = 40;
      props.voltage = '5V';
      props.architecture = '8-bit';
    } else {
      props.unknown = true;
      if (stage && stage.rawId) props.sourceType = stage.rawId;
    }

    // Girdiden gelen ek props'lar korunur (üzerine yazmadan).
    if (stage && isPlainObject(stage.propsIn)) {
      for (var key in stage.propsIn) {
        if (Object.prototype.hasOwnProperty.call(stage.propsIn, key) && props[key] === undefined) {
          props[key] = stage.propsIn[key];
        }
      }
    }
    return props;
  }

  /* =========================================================
   * 9) YERLEŞİM MOTORU
   * =========================================================*/

  function footprintFor(type) {
    return FOOTPRINTS[type] || FOOTPRINTS.generic;
  }

  function centerColOf(part) {
    if (!part.grid) return 30;
    return part.grid.col + (part.grid.width - 1) / 2;
  }

  function sameId(a, b) {
    return str(a).toLowerCase() === str(b).toLowerCase();
  }

  /**
   * Bağlantı grafiğinden bileşenin hedef sütununu ve tercih edilen yarısını
   * çıkarır. PIC pini varsa onun sütunu; yoksa bağlı parçanın merkezi.
   */
  function targetForPart(part, rawConns, lookupPart) {
    var cols = [];
    var btnCols = [];
    var upperVotes = 0;
    var lowerVotes = 0;
    var btnUpperVotes = 0;
    var btnLowerVotes = 0;
    var touchesPower = false;
    var boardCols = [[], []];
    var boardUpper = [0, 0];
    var boardLower = [0, 0];
    var nonPicVotes = [0, 0];

    for (var i = 0; i < rawConns.length; i++) {
      var conn = rawConns[i];
      var mine = null;
      var other = null;
      if (sameId(conn.a.component, part.id)) { mine = conn.a; other = conn.b; }
      else if (sameId(conn.b.component, part.id)) { mine = conn.b; other = conn.a; }
      if (!other) continue;

      if (powerNode(other.component)) touchesPower = true;

      var otherPart = lookupPart(other.component);
      if (otherPart && otherPart.type === 'pic16f887') {
        var n = resolvePicPin(other.pin);
        if (!n) continue;
        var h = picHole(n);
        var info = parseBoardHole(h);
        if (!info) continue;
        cols.push(info.col);
        boardCols[0].push(info.col);
        if (ROW_INDEX[info.row] <= 4) { upperVotes++; boardUpper[0]++; }
        else { lowerVotes++; boardLower[0]++; }
      } else if (otherPart && otherPart.grid) {
        // Bağlı terminalin sütunu varsa onu kullan (zincirler yan yana kalır).
        var obi = otherPart.grid.boardIndex || 0;
        if (!otherPart.grid.offBoard) {
          nonPicVotes[obi] = (nonPicVotes[obi] || 0) + 1;
        }
        var otherKey = termKeyFor(otherPart, other.pin);
        var otherTerm = otherKey ? otherPart.termIndex[otherKey] : null;
        var tCol = otherTerm ? otherTerm.col : centerColOf(otherPart);
        var tRow = otherTerm ? otherTerm.row : otherPart.grid.row;
        cols.push(tCol);
        if (!boardCols[obi]) boardCols[obi] = [];
        boardCols[obi].push(tCol);
        if (ROW_INDEX[tRow] <= 4) {
          upperVotes++;
          boardUpper[obi] = (boardUpper[obi] || 0) + 1;
        } else {
          lowerVotes++;
          boardLower[obi] = (boardLower[obi] || 0) + 1;
        }
        if (otherPart.type === 'button') {
          btnCols.push(tCol);
          if (ROW_INDEX[tRow] <= 4) btnUpperVotes++; else btnLowerVotes++;
        }
      }
    }

    var preferredBoard = (nonPicVotes[1] > 0 && nonPicVotes[1] >= nonPicVotes[0]) ? 1 : 0;

    if (part.type === 'resistor' && touchesPower && btnCols.length) {
      cols = btnCols;
      upperVotes = btnUpperVotes;
      lowerVotes = btnLowerVotes;
      preferredBoard = 0;
    } else if (preferredBoard === 1 && boardCols[1] && boardCols[1].length) {
      cols = boardCols[1];
      upperVotes = boardUpper[1] || 0;
      lowerVotes = boardLower[1] || 0;
    }

    var targetCol = 38;
    if (cols.length) {
      var sum = 0;
      for (var c = 0; c < cols.length; c++) sum += cols[c];
      targetCol = Math.round(sum / cols.length);
    }

    var half = upperVotes >= lowerVotes ? 'upper' : 'lower';
    if (!upperVotes && !lowerVotes) half = 'upper';
    return { targetCol: targetCol, half: half, preferredBoard: preferredBoard };
  }

  function rowStartsFor(half, height) {
    if (half === 'lower') {
      if (height >= 2) return ['g', 'h', 'i'];
      return ['i', 'h', 'j', 'g'];
    }
    if (height >= 2) return ['c', 'b', 'a'];
    return ['b', 'c', 'a', 'd'];
  }

  var PIC_COL_MIN = PIC_BODY.col;
  var PIC_COL_MAX = PIC_BODY.col + PIC_BODY.width - 1;
  var WIRE_CORRIDOR_MIN = 21;
  var WIRE_CORRIDOR_MAX = 24;

  // İlk geçiş: PIC'e bitişik d/g satırlarından, 21..24 kablo koridorundan kaçın ve yatayda 1 sütun nefes payı bırak.
  function isRoomyRect(occ, row, start, width, height) {
    var hasPic = !occ.isFree('e', PIC_COL_MIN);
    if (hasPic && (row === 'd' || row === 'g') && start <= PIC_COL_MAX && start + width - 1 >= PIC_COL_MIN) return false;
    if (hasPic && start <= WIRE_CORRIDOR_MAX && start + width - 1 >= WIRE_CORRIDOR_MIN) return false;
    var r0 = ROW_INDEX[row];
    for (var y = 0; y < height; y++) {
      var r = ROWS[r0 + y];
      if (start - 1 >= 1 && !occ.isFree(r, start - 1)) return false;
      if (start + width <= BOARD.columns && !occ.isFree(r, start + width)) return false;
    }
    return true;
  }

  function hasHorizontalGap(occ, row, start, width, height) {
    var r0 = ROW_INDEX[row];
    for (var y = 0; y < height; y++) {
      var r = ROWS[r0 + y];
      if (start - 1 >= 1 && !occ.isFree(r, start - 1)) return false;
      if (start + width <= BOARD.columns && !occ.isFree(r, start + width)) return false;
    }
    return true;
  }

  // 7-segment yerleştirici: tekli veya çoklu (2–6+) displayleri sütun 22+'dan itibaren
  // aralarında en az 1 sütun boşlukla orta kanala (e–f), sığmazsa üst/alt boş bölgeye yerleştirir.
  function placeSevenSeg(occ, width, height, targetCol, opts) {
    var maxStart = BOARD.columns - width + 1;
    if (maxStart < 1) return null;
    var minCol = 22;
    var isMulti = !!(opts && opts.multi);
    var centerConfigs = [
      { row: 'c', h: height },
      { row: 'd', h: 4 },
      { row: 'e', h: 2 }
    ];
    var ci, cfg, col, sd, scands, sci, sstart;

    if (isMulti) {
      var prefStart = clamp(Math.round(opts.minCol || minCol), minCol, maxStart);
      for (ci = 0; ci < centerConfigs.length; ci++) {
        cfg = centerConfigs[ci];
        for (col = prefStart; col <= maxStart; col++) {
          if (!occ.isFreeRect(cfg.row, col, width, cfg.h)) continue;
          if (!occ.isFreeStrips(cfg.row, col, width, cfg.h)) continue;
          if (!hasHorizontalGap(occ, cfg.row, col, width, cfg.h)) continue;
          return { row: cfg.row, col: col, height: cfg.h };
        }
        for (col = minCol; col < prefStart; col++) {
          if (!occ.isFreeRect(cfg.row, col, width, cfg.h)) continue;
          if (!occ.isFreeStrips(cfg.row, col, width, cfg.h)) continue;
          if (!hasHorizontalGap(occ, cfg.row, col, width, cfg.h)) continue;
          return { row: cfg.row, col: col, height: cfg.h };
        }
      }
    } else {
      var maxCol = Math.min(maxStart, 59);
      var segBase = clamp(Math.round(Math.max(25, targetCol)), minCol, maxCol);
      for (var spass = 0; spass < 2; spass++) {
        for (ci = 0; ci < centerConfigs.length; ci++) {
          cfg = centerConfigs[ci];
          if (spass === 0 && ci > 0) continue;
          for (sd = 0; sd <= BOARD.columns; sd++) {
            scands = sd === 0 ? [segBase] : [segBase + sd, segBase - sd];
            for (sci = 0; sci < scands.length; sci++) {
              sstart = scands[sci];
              if (sstart < minCol || sstart > maxStart) continue;
              if (!occ.isFreeRect(cfg.row, sstart, width, cfg.h)) continue;
              if (!occ.isFreeStrips(cfg.row, sstart, width, cfg.h)) continue;
              if (spass === 0 && !isRoomyRect(occ, cfg.row, sstart, width, cfg.h)) continue;
              if (spass === 1 && !hasHorizontalGap(occ, cfg.row, sstart, width, cfg.h)) continue;
              return { row: cfg.row, col: sstart, height: cfg.h };
            }
          }
        }
      }
    }

    // Orta kanal sıkışıksa yalnızca orta kanalı (c..h, d..g, e..f) dene;
    // aynı yarıda (a..d / g..j) kısa devreye veya PIC sütun aralığına asla izin verme.
    var overflowConfigs = [
      { row: 'c', h: height },
      { row: 'd', h: 4 },
      { row: 'e', h: 2 }
    ];
    for (var opass = 0; opass < 2; opass++) {
      var cMin = minCol;
      for (ci = 0; ci < overflowConfigs.length; ci++) {
        cfg = overflowConfigs[ci];
        for (col = cMin; col <= maxStart; col++) {
          if (col <= PIC_COL_MAX && col + width - 1 >= PIC_COL_MIN) continue;
          if (!occ.isFreeRect(cfg.row, col, width, cfg.h)) continue;
          if (!occ.isFreeStrips(cfg.row, col, width, cfg.h)) continue;
          if (opass === 0 && !hasHorizontalGap(occ, cfg.row, col, width, cfg.h)) continue;
          return { row: cfg.row, col: col, height: cfg.h };
        }
      }
    }
    if (opts && typeof opts.onOverflow === 'function') {
      return opts.onOverflow({ width: width, height: height, targetCol: targetCol });
    }
    return null;
  }

  /**
   * Hedef sütuna yakın, tercih edilen yarıda boş bir yatay alan arar.
   * Bulamazsa diğer yarıyı, en son olarak PIC dışı e/f bölgesini dener.
   */
  function findPlacement(occ, width, height, targetCol, preferredHalf, opts) {
    var maxStart = BOARD.columns - width + 1;
    if (maxStart < 1) return null;
    if ((opts && opts.partType === 'sevenseg') || height === 6) {
      return placeSevenSeg(occ, width, height, targetCol, opts);
    }
    var isButtonBridge = (opts && opts.partType === 'button') || height === 2;
    if (isButtonBridge && height === 2) {
      var segRight = (opts && opts.sevenSegMaxCol) ? opts.sevenSegMaxCol : (opts && opts.hasSevenSeg ? 29 : 0);
      var prefBridgeMin = segRight > 0 ? Math.max(32, segRight + 2) : 32;
      for (var bpass = 0; bpass < 3; bpass++) {
        var bMin = bpass === 0 ? Math.min(prefBridgeMin, maxStart) : (bpass === 1 ? 25 : 22);
        var bTarget = targetCol >= bMin ? Math.round(targetCol - width / 2) : bMin;
        var bBase = clamp(bTarget, bMin, maxStart);
        for (var bd = 0; bd <= BOARD.columns; bd++) {
          var bcands = bd === 0 ? [bBase] : [bBase + bd, bBase - bd];
          for (var bci = 0; bci < bcands.length; bci++) {
            var bstart = bcands[bci];
            if (bstart < bMin || bstart > maxStart) continue;
            if (bstart <= PIC_COL_MAX && bstart + width - 1 >= PIC_COL_MIN) continue;
            if (!occ.isFreeRect('e', bstart, width, 2)) continue;
            if (!occ.isFreeStrips('e', bstart, width, 2)) continue;
            if (bpass === 0 && !isRoomyRect(occ, 'e', bstart, width, 2)) continue;
            return { row: 'e', col: bstart };
          }
        }
      }
      var btnRows = ['h', 'i', 'g'];
      var btnFallbackBase = clamp(Math.max(25, Math.round(targetCol - width / 2)), 25, maxStart);
      for (var bfpass = 0; bfpass < 2; bfpass++) {
        for (var bri = 0; bri < btnRows.length; bri++) {
          var brow = btnRows[bri];
          for (var bfd = 0; bfd <= BOARD.columns; bfd++) {
            var bfcands = bfd === 0 ? [btnFallbackBase] : [btnFallbackBase + bfd, btnFallbackBase - bfd];
            for (var bfci = 0; bfci < bfcands.length; bfci++) {
              var bfstart = bfcands[bfci];
              if (bfstart < 1 || bfstart > maxStart) continue;
              if (bfstart <= PIC_COL_MAX && bfstart + width - 1 >= PIC_COL_MIN) continue;
              if (bfpass === 0 && bfstart <= WIRE_CORRIDOR_MAX && bfstart + width - 1 >= WIRE_CORRIDOR_MIN) continue;
              if (!occ.isFreeRect(brow, bfstart, width, height)) continue;
              if (!occ.isFreeStrips(brow, bfstart, width, height)) continue;
              if (bfpass === 0 && !isRoomyRect(occ, brow, bfstart, width, height)) continue;
              return { row: brow, col: bfstart };
            }
          }
        }
      }
    }
    var base = clamp(Math.round(targetCol - width / 2), 1, maxStart);
    var halves = preferredHalf === 'lower' ? ['lower', 'upper'] : ['upper', 'lower'];
    var orders = [];
    var i;
    for (i = 0; i < halves.length; i++) {
      var starts = rowStartsFor(halves[i], height);
      for (var s = 0; s < starts.length; s++) orders.push(starts[s]);
    }
    if (height === 1) orders.push('e', 'f');

    for (var pass = 0; pass < 3; pass++) {
      for (i = 0; i < orders.length; i++) {
        var row = orders[i];
        if (pass === 0 && (row === 'e' || row === 'f')) continue;
        for (var d = 0; d <= BOARD.columns; d++) {
          var candidates = d === 0 ? [base] : [base - d, base + d];
          for (var ci = 0; ci < candidates.length; ci++) {
            var start = candidates[ci];
            if (start < 1 || start > maxStart) continue;
            if (!occ.isFreeRect(row, start, width, height)) continue;
            if (pass < 2 && !occ.isFreeStrips(row, start, width, height)) continue;
            // PIC sütun şeritlerine bacak koymak pinleri kısa devre eder.
            if (pass < 2 && !(opts && opts.boardIndex > 0) && start <= PIC_COL_MAX && start + width - 1 >= PIC_COL_MIN) continue;
            if (pass === 0 && !isRoomyRect(occ, row, start, width, height)) continue;
            return { row: row, col: start };
          }
        }
      }
    }
    return null;
  }

  // LCD: 16 sütun, 'e' satırı. Tercihen e24..e39 (2. board'da e4..e19); yatay gövde f-j üzerine uzanır.
  function placeLcd(occ, ctx, label, boardIndex) {
    var width = 16;
    var height = 1;
    var maxStart = BOARD.columns - width + 1;
    var base = boardIndex > 0 ? 4 : 24;
    for (var d = 0; d <= BOARD.columns; d++) {
      var candidates = d === 0 ? [base] : [base - d, base + d];
      for (var ci = 0; ci < candidates.length; ci++) {
        var start = candidates[ci];
        if (start < 1 || start > maxStart) continue;
        if (occ.isFreeRect('e', start, 16, 1) && occ.isFreeRect('f', start, 16, 5)) {
          return { col: start, row: 'e', width: width, height: height, orientation: 'horizontal' };
        }
      }
    }
    warn(ctx, label + ' için 16 sütunluk boş LCD alanı bulunamadı; yerleştirilemedi.');
    return null;
  }

  // L293D: 16-pin DIP, orta kanal e–f üzerinde yatay, 8 sütun. Tercihen 24..31, değilse 21..55.
  function placeL293d(occ, ctx, label) {
    var width = 8;
    var lastStart = Math.min(55, BOARD.columns) - width + 1;
    var candidates = [24];
    for (var c = 21; c <= lastStart; c++) if (c !== 24) candidates.push(c);
    for (var i = 0; i < candidates.length; i++) {
      var col = candidates[i];
      if (occ.isFreeRect('e', col, width, 2) && occ.isFreeStrips('e', col, width, 2)) {
        return { col: col, row: 'e', width: width, height: 2, orientation: 'horizontal' };
      }
    }
    warn(ctx, label + ' için orta kanalda 8 sütunluk boş alan bulunamadı; yerleştirilemedi.');
    return null;
  }

  // DC/Step motor: gövde masada yatay; kablo uçları ön kenar j satırında.
  function placeMotor(occ, ctx, label, type, driverRight) {
    var width = type === 'stepmotor' ? 4 : 2;
    var maxStart = BOARD.columns - width + 1;
    var base = driverRight ? Math.max(34, driverRight + 3) : 34;
    var candidates = [];
    var c;
    for (c = base; c <= Math.min(45, maxStart); c++) candidates.push(c);
    for (c = 21; c <= maxStart; c++) if (candidates.indexOf(c) < 0) candidates.push(c);
    for (var i = 0; i < candidates.length; i++) {
      var col = candidates[i];
      if (occ.isFreeRect('j', col, width, 1) && occ.isFreeStrips('j', col, width, 1)) {
        return { col: col, row: 'j', width: width, height: 1, orientation: 'horizontal' };
      }
    }
    warn(ctx, label + ' için j satırında boş motor ucu alanı bulunamadı; yerleştirilemedi.');
    return null;
  }

  // PICkit3: breadboard dışında (masada) durur; delik rezerve etmez.
  // Grid yalnızca pin sırasını tanımlar; ICSP kabloları PIC pinlerine gider.
  function placePickit(occ, ctx, label) {
    return { col: 1, row: 'a', width: 6, height: 1, orientation: 'horizontal', offBoard: true };
  }

  /**
   * Yerleştirme sırası: PIC/LCD/PICkit çevresine doğrudan bağlı parçalar önce,
   * zincirin devamı sonra. Böylece LED + direnç aynı bölgede kalır.
   */
  function placementOrder(restStages, rawConns, structuralIds, alias) {
    var n = restStages.length;
    var idToIndex = {};
    var i, j;

    function canonical(name) {
      var key = str(name).toLowerCase();
      return alias[key] || '';
    }

    for (i = 0; i < n; i++) idToIndex[restStages[i].finalId.toLowerCase()] = i;

    var PASSIVE_ANCHOR_TYPES = { button: true, led: true, sevenseg: true, potentiometer: true };
    var depth = [];
    var adj = [];
    var hasPower = [];
    var hasStructural = [];
    for (i = 0; i < n; i++) {
      depth.push(Infinity);
      adj.push([]);
      hasPower.push(false);
      hasStructural.push(false);
    }

    for (i = 0; i < rawConns.length; i++) {
      var aId = canonical(rawConns[i].a.component);
      var bId = canonical(rawConns[i].b.component);
      var aIdx = idToIndex[aId.toLowerCase()];
      var bIdx = idToIndex[bId.toLowerCase()];
      var aStructural = !!(aId && structuralIds[aId.toLowerCase()]);
      var bStructural = !!(bId && structuralIds[bId.toLowerCase()]);
      var aPower = !!(aId === '' && powerNode(rawConns[i].a.component));
      var bPower = !!(bId === '' && powerNode(rawConns[i].b.component));

      if (aIdx != null && bIdx != null) {
        adj[aIdx].push(bIdx);
        adj[bIdx].push(aIdx);
      } else if (aIdx != null && bStructural) {
        depth[aIdx] = 1;
        hasStructural[aIdx] = true;
      } else if (bIdx != null && aStructural) {
        depth[bIdx] = 1;
        hasStructural[bIdx] = true;
      } else if (aIdx != null && bPower) {
        hasPower[aIdx] = true;
      } else if (bIdx != null && aPower) {
        hasPower[bIdx] = true;
      }
    }

    // BFS benzeri gevşetme (deterministik, n+1 turda yakınsar).
    for (var pass = 0; pass <= n; pass++) {
      for (i = 0; i < n; i++) {
        for (j = 0; j < adj[i].length; j++) {
          var other = adj[i][j];
          if (depth[other] + 1 < depth[i]) depth[i] = depth[other] + 1;
        }
      }
    }

    for (i = 0; i < n; i++) {
      if (!isFinite(depth[i]) && hasPower[i]) depth[i] = 2;
    }
    for (pass = 0; pass <= n; pass++) {
      for (i = 0; i < n; i++) {
        for (j = 0; j < adj[i].length; j++) {
          var other2 = adj[i][j];
          if (depth[other2] + 1 < depth[i]) depth[i] = depth[other2] + 1;
        }
      }
    }

    // Yalnızca +5V/GND + aktif/hedef bileşene (button/led/sevenseg/potentiometer)
    // bağlı pull-up/pull-down dirençleri hedef bileşenden SONRA yerleştirilsin.
    for (i = 0; i < n; i++) {
      if (restStages[i].type !== 'resistor' || !hasPower[i]) continue;
      var anchorNeighbors = [];
      var otherNeighbors = 0;
      var hasButtonNeighbor = false;
      for (j = 0; j < adj[i].length; j++) {
        var nb = adj[i][j];
        var nbType = restStages[nb].type;
        if (PASSIVE_ANCHOR_TYPES[nbType]) {
          anchorNeighbors.push(nb);
          if (nbType === 'button') hasButtonNeighbor = true;
        } else {
          otherNeighbors++;
        }
      }
      if (anchorNeighbors.length > 0 && otherNeighbors === 0 && (!hasStructural[i] || hasButtonNeighbor)) {
        var maxAnchorDepth = 1;
        for (j = 0; j < anchorNeighbors.length; j++) {
          var ad = depth[anchorNeighbors[j]];
          if (isFinite(ad) && ad > maxAnchorDepth) maxAnchorDepth = ad;
        }
        depth[i] = maxAnchorDepth + 1;
      }
    }

    var order = [];
    for (i = 0; i < n; i++) {
      order.push({ stage: restStages[i], depth: depth[i], index: restStages[i].index });
    }
    order.sort(function (x, y) {
      if (x.depth !== y.depth) return x.depth - y.depth;
      return x.index - y.index;
    });
    return order.map(function (entry) { return entry.stage; });
  }

  /* =========================================================
   * 10) BAĞLANTI ÇÖZÜMLEME VE KABLOLAR
   * =========================================================*/

  /**
   * Tek bir ucu kanonik hale getirir:
   *  - {kind:"power", name:"+5V"}
   *  - {kind:"part", part, term}
   *  - {ok:false, reason}
   */
  function canonicalEndpoint(ep, lookup, skipped, alias) {
    if (!ep) return { ok: false, reason: 'boş uç' };
    var comp = str(ep.component);
    if (!comp) return { ok: false, reason: 'bileşen adı yok' };

    var key = comp.toLowerCase();
    var resolvedId = alias[key] || key;
    var part = lookup(resolvedId);
    var power = powerNode(comp);

    if (!part) {
      if (skipped[resolvedId.toLowerCase()]) {
        return { ok: false, reason: '"' + comp + '" için boş alan bulunamadı' };
      }
      if (power) return { ok: true, ep: { kind: 'power', name: power } };
      return { ok: false, reason: 'bilinmeyen bileşen "' + comp + '"' };
    }

    if (!part.grid) {
      return { ok: false, reason: '"' + part.id + '" yerleştirilemedi' };
    }

    var pinRaw = str(ep.pin);
    var simpleDefs = SIMPLE_TERM_DEFS[part.type];
    if (!pinRaw && simpleDefs && simpleDefs.length === 2 && part.terms && part.terms.length === 2) {
      part._assignedTerms = part._assignedTerms || {};
      var explicit = part._explicitTerms || {};
      var chosen = null;
      for (var ti = 0; ti < part.terms.length; ti++) {
        var cand = part.terms[ti];
        if (!part._assignedTerms[cand.number] && !explicit[cand.number]) {
          chosen = cand;
          break;
        }
      }
      if (!chosen) {
        for (ti = 0; ti < part.terms.length; ti++) {
          if (!part._assignedTerms[part.terms[ti].number]) {
            chosen = part.terms[ti];
            break;
          }
        }
      }
      if (!chosen) chosen = part.terms[0];
      part._assignedTerms[chosen.number] = true;
      return { ok: true, ep: { kind: 'part', part: part, term: chosen } };
    }
    if (!pinRaw) {
      return { ok: false, reason: '"' + part.id + '" için pin belirtilmemiş' };
    }

    var termKey = termKeyFor(part, pinRaw);
    var term = termKey ? part.termIndex[termKey] : null;
    if (!term) {
      return { ok: false, reason: '"' + part.id + '" üzerinde "' + pinRaw + '" pini bulunamadı' };
    }
    part._assignedTerms = part._assignedTerms || {};
    part._assignedTerms[term.number] = true;
    return { ok: true, ep: { kind: 'part', part: part, term: term } };
  }

  function canonicalKey(ep) {
    if (ep.kind === 'power') return 'p:' + ep.name.toLowerCase();
    // Uç numarası parça içinde benzersizdir; isim (VDD/VSS) tekrarlayabilir.
    return 'c:' + ep.part.id.toLowerCase() + ':' + String(ep.term.number);
  }

  function isPickitPart(ep) {
    return ep.kind === 'part' && ep.part.type === 'pickit3';
  }

  /**
   * Ham bağlantıları çözer, yön bağımsız tekilleştirir ve güç/PICkit
   * garantilerini ekler. Geçersiz uçlar uyarı üretip atlanır.
   */
  function resolveConnections(rawConns, lookup, skipped, alias, ctx) {
    var guaranteed = guaranteedConnections();
    var all = rawConns.concat(guaranteed);
    for (var pi = 0; pi < all.length; pi++) {
      var ends = [all[pi].a, all[pi].b];
      for (var ei = 0; ei < 2; ei++) {
        var e = ends[ei];
        if (!e || !str(e.pin) || !str(e.component)) continue;
        var pKey = str(e.component).toLowerCase();
        var pObj = lookup(alias[pKey] || pKey);
        if (pObj && pObj.grid && SIMPLE_TERM_DEFS[pObj.type] && SIMPLE_TERM_DEFS[pObj.type].length === 2) {
          var tk = termKeyFor(pObj, str(e.pin));
          var tm = tk ? pObj.termIndex[tk] : null;
          if (tm) {
            pObj._explicitTerms = pObj._explicitTerms || {};
            pObj._explicitTerms[tm.number] = true;
          }
        }
      }
    }
    var out = [];
    var seen = {};
    var seenPickitPins = {};
    var powerWarned = false;

    for (var i = 0; i < all.length; i++) {
      var conn = all[i];
      var ra = canonicalEndpoint(conn.a, lookup, skipped, alias);
      var rb = canonicalEndpoint(conn.b, lookup, skipped, alias);
      if (!ra.ok) {
        warn(ctx, 'Bağlantı atlandı (' + ra.reason + ').');
        continue;
      }
      if (!rb.ok) {
        warn(ctx, 'Bağlantı atlandı (' + rb.reason + ').');
        continue;
      }
      var a = ra.ep;
      var b = rb.ep;
      if (a.kind === 'power' && b.kind === 'power') {
        if (!powerWarned) {
          warn(ctx, 'İki güç ucu arasındaki bağlantı atlandı (ray zaten bağlı).');
          powerWarned = true;
        }
        continue;
      }
      if (a.kind === 'part' && b.kind === 'part' &&
          a.part.id.toLowerCase() === b.part.id.toLowerCase() &&
          String(a.term.number) === String(b.term.number)) {
        continue;
      }
      var ka = canonicalKey(a);
      var kb = canonicalKey(b);
      var pairKey = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (seen[pairKey]) continue;
      var pkKeyA = isPickitPart(a) ? ka : null;
      var pkKeyB = isPickitPart(b) ? kb : null;
      if ((pkKeyA && seenPickitPins[pkKeyA]) || (pkKeyB && seenPickitPins[pkKeyB])) {
        continue;
      }
      if (pkKeyA) seenPickitPins[pkKeyA] = true;
      if (pkKeyB) seenPickitPins[pkKeyB] = true;
      seen[pairKey] = true;
      out.push({ a: a, b: b, net: str(conn.net), color: str(conn.color) });
    }
    return out;
  }

  // Sözleşmedeki zorunlu besleme ve 5 ICSP bağlantısı.
  function guaranteedConnections() {
    return [
      { a: { component: 'U1', pin: '11' }, b: { component: '+5V' }, net: 'VDD' },
      { a: { component: 'U1', pin: '32' }, b: { component: '+5V' }, net: 'VDD' },
      { a: { component: 'U1', pin: '12' }, b: { component: 'GND' }, net: 'VSS' },
      { a: { component: 'U1', pin: '31' }, b: { component: 'GND' }, net: 'VSS' },
      { a: { component: 'U1', pin: '1' }, b: { component: 'PK1', pin: 'MCLR' }, net: 'MCLR' },
      { a: { component: 'U1', pin: '11' }, b: { component: 'PK1', pin: 'VDD' }, net: 'VDD' },
      { a: { component: 'U1', pin: '12' }, b: { component: 'PK1', pin: 'VSS' }, net: 'VSS' },
      { a: { component: 'U1', pin: '40' }, b: { component: 'PK1', pin: 'RB7' }, net: 'ICSPDAT' },
      { a: { component: 'U1', pin: '39' }, b: { component: 'PK1', pin: 'RB6' }, net: 'ICSPCLK' }
    ];
  }

  function deriveNetName(a, b, explicit) {
    // Güç/ray bağlantısında ad daima güç düğümünden gelir; böylece aynı
    // net adı farklı kablo türlerinde farklı renge bürünmez.
    if (a.kind === 'power') return a.name;
    if (b.kind === 'power') return b.name;
    var name = str(explicit);
    if (name) return name;
    if (a.part.type === 'pic16f887') return a.term.name;
    if (b.part.type === 'pic16f887') return b.term.name;
    return a.part.id + '_' + a.term.name;
  }

  function cableKindFor(a, b, netKey) {
    if (a.kind === 'power' || b.kind === 'power') {
      var powerName = a.kind === 'power' ? a.name : b.name;
      return powerName === 'GND' ? 'ground' : 'power';
    }
    if (isPickitPart(a) || isPickitPart(b)) return 'icsp';
    if (netKey === 'mclr' || netKey === 'icspdat' || netKey === 'icspclk') return 'icsp';
    if (netKey === 'gnd' || netKey === 'vss' || netKey === 'ground') return 'ground';
    if (netKey === '5v' || netKey === 'vcc' || netKey === 'vdd') return 'power';
    return 'signal';
  }

  // Kablo ucunu bileşen bacağından ayırır: aynı sütun, aynı yarı (a-e / f-j), en az 1 satır öte.
  function pickWireHole(termHole, usedWireHoles, occ, minStep) {
    minStep = minStep || 1;
    var info = parseBoardHole(termHole);
    if (!info) return termHole;
    var col = info.col;
    var upper = ROW_INDEX[info.row] <= 4;
    var order;
    if (info.row === 'e') order = ['d', 'c', 'b', 'a'];
    else if (info.row === 'f') order = ['g', 'h', 'i', 'j'];
    else {
      var strip = upper ? ['a', 'b', 'c', 'd', 'e'] : ['f', 'g', 'h', 'i', 'j'];
      var pinIdx = ROW_INDEX[info.row];
      var outward = upper ? -1 : 1;
      order = strip.filter(function (r) { return r !== info.row; }).sort(function (x, y) {
        var dx = Math.abs(ROW_INDEX[x] - pinIdx);
        var dy = Math.abs(ROW_INDEX[y] - pinIdx);
        if (dx !== dy) return dx - dy;
        return ((ROW_INDEX[y] - pinIdx) * outward > 0 ? 1 : 0) - ((ROW_INDEX[x] - pinIdx) * outward > 0 ? 1 : 0);
      });
    }
    if (minStep > 1) {
      var termIdx = ROW_INDEX[info.row];
      var far = order.filter(function (r) { return Math.abs(ROW_INDEX[r] - termIdx) >= minStep; });
      order = far.concat(order.filter(function (r) { return far.indexOf(r) < 0; }));
    }
    for (var i = 0; i < order.length; i++) {
      var h = hole(order[i], col);
      if (occ.isFree(order[i], col) && !usedWireHoles[h]) {
        usedWireHoles[h] = true;
        return h;
      }
    }
    usedWireHoles[termHole] = true;
    return termHole;
  }

  function buildCables(canonConns, occupancies) {
    var cables = [];
    var netColors = {};
    var paletteIndex = 0;
    var sequence = 0;
    var usedWireHolesBy = [];
    var usedRailHolesBy = [];
    function wireMap(bi) { return usedWireHolesBy[bi] || (usedWireHolesBy[bi] = {}); }
    function railMap(bi) { return usedRailHolesBy[bi] || (usedRailHolesBy[bi] = {}); }
    function boardOf(ep) {
      return (ep && ep.kind !== 'power' && ep.part && ep.part.grid && ep.part.grid.boardIndex) || 0;
    }

    for (var i = 0; i < canonConns.length; i++) {
      var conn = canonConns[i];
      var a = conn.a;
      var b = conn.b;
      var net = deriveNetName(a, b, conn.net);
      var netKey = normalizeKey(net);
      var kind = cableKindFor(a, b, netKey);

      var color;
      if (kind === 'power') color = CABLE_COLORS.power;
      else if (kind === 'ground') color = CABLE_COLORS.ground;
      else if (kind === 'icsp') color = CABLE_COLORS.icsp;
      else {
        if (!netColors[netKey]) {
          netColors[netKey] = CABLE_COLORS.signal[paletteIndex % CABLE_COLORS.signal.length];
          paletteIndex++;
        }
        color = netColors[netKey];
      }

      var aBi = boardOf(a);
      var bBi = boardOf(b);
      if (a.kind === 'power') aBi = bBi;
      if (b.kind === 'power') bBi = aBi;

      var fromHole;
      var toHole;
      var aHole = (a.kind !== 'power' && !isPickitPart(a)) ? pickWireHole(a.term.hole, wireMap(aBi), occupancies[aBi], 1) : (a.term ? a.term.hole : null);
      var bHole = (b.kind !== 'power' && !isPickitPart(b)) ? pickWireHole(b.term.hole, wireMap(bBi), occupancies[bBi], 1) : (b.term ? b.term.hole : null);
      if (a.kind === 'power') {
        toHole = bHole;
        fromHole = railHoleFor(a.name, toHole, railMap(aBi));
      } else if (b.kind === 'power') {
        fromHole = aHole;
        toHole = railHoleFor(b.name, fromHole, railMap(bBi));
      } else {
        fromHole = aHole;
        toHole = bHole;
      }

      var fromInfo = a.kind === 'power'
        ? { hole: fromHole, partId: a.name, pin: 'ray', boardIndex: aBi }
        : { hole: fromHole, partId: a.part.id, pin: a.term.wirePin, boardIndex: aBi };
      var toInfo = b.kind === 'power'
        ? { hole: toHole, partId: b.name, pin: 'ray', boardIndex: bBi }
        : { hole: toHole, partId: b.part.id, pin: b.term.wirePin, boardIndex: bBi };

      sequence++;
      var cable = {
        id: 'w-' + sequence,
        net: net,
        color: color,
        from: fromInfo,
        to: toInfo,
        kind: kind
      };

      // Uzun yatay kablolarda bir ara delik (okunabilirlik).
      var fromBoard = parseBoardHole(fromHole);
      var toBoard = parseBoardHole(toHole);
      if (aBi === bBi && fromBoard && toBoard && Math.abs(fromBoard.col - toBoard.col) >= 10) {
        var midCol = Math.round((fromBoard.col + toBoard.col) / 2);
        var midRow = toBoard.row;
        if (occupancies[aBi].isFree(midRow, midCol) && midCol !== fromBoard.col && midCol !== toBoard.col) {
          cable.points = [fromHole, hole(midRow, midCol), toHole];
        }
      }

      cables.push(cable);
    }

    if (occupancies.length > 1) {
      function freeRail(prefix, map, pref) {
        for (var ri = pref; ri <= RAIL_HOLES; ri++) {
          if (!map[prefix + ri]) {
            map[prefix + ri] = true;
            return prefix + ri;
          }
        }
        return prefix + pref;
      }
      for (var bb = 1; bb < occupancies.length; bb++) {
        var prevBi = bb - 1;
        var prevRails = railMap(prevBi);
        var nextRails = railMap(bb);
        sequence++;
        cables.push({
          id: 'w-' + sequence,
          net: '+5V',
          color: CABLE_COLORS.power,
          from: { hole: freeRail('BP', prevRails, 1), partId: '+5V', pin: 'ray', boardIndex: prevBi },
          to: { hole: freeRail('TP', nextRails, 1), partId: '+5V', pin: 'ray', boardIndex: bb },
          kind: 'power',
          bridge: true
        });
        sequence++;
        cables.push({
          id: 'w-' + sequence,
          net: 'GND',
          color: CABLE_COLORS.ground,
          from: { hole: freeRail('BN', prevRails, 3), partId: 'GND', pin: 'ray', boardIndex: prevBi },
          to: { hole: freeRail('TN', nextRails, 3), partId: 'GND', pin: 'ray', boardIndex: bb },
          kind: 'ground',
          bridge: true
        });
      }
    }

    return cables;
  }

  /* =========================================================
   * 11) ADIMLAR VE İSTATİSTİK
   * =========================================================*/

  var TYPE_ACCUSATIVE = {
    resistor: 'direncini',
    led: "LED'ini",
    button: 'butonunu',
    potentiometer: 'potansiyometresini',
    capacitor: 'kondansatörünü',
    crystal: 'kristalini',
    buzzer: 'buzzerını',
    sevenseg: '7 segment göstergesini',
    generic: 'bileşenini'
  };

  var TYPE_STEP_ICON = {
    resistor: 'resistor',
    led: 'led',
    button: 'button',
    potentiometer: 'resistor',
    capacitor: 'resistor',
    crystal: 'resistor',
    buzzer: 'resistor',
    sevenseg: 'led',
    generic: 'wire'
  };

  function valueLabel(part) {
    var v = str(part.value);
    if (!v) return '';
    var u = str(part.unit);
    return u ? v + ' ' + u : v;
  }

  function buildSteps(ctx, parts, cables) {
    var steps = [];
    var pic = null;
    var lcd = null;
    var pickit = null;
    var drivers = [];
    var motors = [];
    var others = [];
    var i;

    for (i = 0; i < parts.length; i++) {
      if (parts[i].type === 'pic16f887') pic = parts[i];
      else if (parts[i].type === 'lcd16x2') { if (!lcd) lcd = parts[i]; }
      else if (parts[i].type === 'pickit3') { if (!pickit) pickit = parts[i]; }
      else if (parts[i].type === 'l293d') drivers.push(parts[i]);
      else if (parts[i].type === 'dcmotor' || parts[i].type === 'stepmotor') motors.push(parts[i]);
      else others.push(parts[i]);
    }

    steps.push({
      title: "PIC16F887'yi orta kanala yerleştir",
      detail: 'U1 gövdesi sütun 1–20, satır e–f arasında (çentik solda, Pin 1 noktası sol altta). Pin 1 f1, pin 20 f20, pin 40 e1, pin 21 e20 hizasında olacak.',
      icon: 'chip'
    });

    if (lcd) {
      var lg = lcd.grid;
      steps.push({
        title: '16x2 LCDyi yatay olarak oturt',
        detail: lcd.id + ' pinleri e' + lg.col + '–e' + (lg.col + 15) +
          ' deliklerine takılır; gövde f–j satırları üzerine yatay oturur, kablolar arkadaki a–d deliklerinden bağlanır.',
        icon: 'lcd'
      });
    }

    if (pickit) {
      steps.push({
        title: 'Harici PICkit3 kablo demetini bağla',
        detail: pickit.id + ' masada, breadboard dışında durur. Jumper demetini PIC pinlerine bağla: ' +
          'MCLR → f1, VDD → +5V rayı (f11), VSS → GND rayı (f12), RB7 (PGD) → e1, RB6 (PGC) → e2. NC boş kalır.',
        icon: 'pickit'
      });
    }

    for (i = 0; i < drivers.length; i++) {
      var dg = drivers[i].grid;
      steps.push({
        title: drivers[i].id + ' L293D sürücüyü orta kanala yerleştir',
        detail: 'Gövde e–f kanalını yatay olarak aşar, çentik solda. Pin 1 (EN1) f' + dg.col +
          ', pin 8 (VS) f' + (dg.col + 7) + ', pin 9 (EN2) e' + (dg.col + 7) + ', pin 16 (VSS) e' + dg.col + '.',
        icon: 'chip'
      });
    }

    for (i = 0; i < motors.length; i++) {
      var mg = motors[i].grid;
      var isStep = motors[i].type === 'stepmotor';
      steps.push({
        title: motors[i].id + (isStep ? ' step motorunu' : ' DC motorunu') + ' bağla',
        detail: 'Motor gövdesi masada, breadboard ön kenarında yatay durur. ' +
          (isStep ? 'A–D uçları' : '1–2 uçları') + ' j' + mg.col + '–j' + (mg.col + mg.width - 1) +
          ' deliklerine takılır; f–i satırları L293D OUT jumperları için açık kalır.',
        icon: 'wire'
      });
    }

    var individual = Math.min(others.length, 4);
    for (i = 0; i < individual; i++) {
      var part = others[i];
      var g = part.grid;
      var range = g.row + g.col + '–' + g.row + (g.col + g.width - 1);
      var half = ROW_INDEX[g.row] <= 4 ? 'üst yarı' : 'alt yarı';
      var value = valueLabel(part);
      steps.push({
        title: part.id + ' ' + (TYPE_ACCUSATIVE[part.type] || 'bileşenini') + ' yerleştir',
        detail: (value ? value + ' · ' : '') + range + ' (' + half + ')' +
          (g.height > 1 ? ', ' + g.height + ' satır' : '') + '.',
        icon: TYPE_STEP_ICON[part.type] || 'wire'
      });
    }

    if (others.length > individual) {
      steps.push({
        title: 'Kalan ' + (others.length - individual) + ' bileşeni yerleştir',
        detail: 'Yerleşim motorunun atadığı boş deliklere sırayla tak; bacakların aynı sütunda çakışmadığını doğrula.',
        icon: 'wire'
      });
    }

    steps.push({
      title: 'Besleme raylarını bağla',
      detail: 'U1 pin 11 (' + picHole(11) + ') ve 32 (' + picHole(32) + ') → +5V; pin 12 (' +
        picHole(12) + ') ve 31 (' + picHole(31) + ') → GND. LCD ve PICkit beslemelerini de raya çek.',
      icon: 'power'
    });

    if (pickit) {
      steps.push({
        title: 'ICSP kablolarını çek',
        detail: 'PK1 → U1: MCLR (pin 1), RB7 (pin 40), RB6 (pin 39); VDD/VSS için 11 ve 12 numaralı pinler.',
        icon: 'wire'
      });
    }

    steps.push({
      title: 'Devreyi kontrol et',
      detail: 'LED anot/katot yönünü, kondansatör kutuplarını ve ray bağlantılarını kontrol et. ' +
        cables.length + ' kablo, ' + parts.length + ' bileşen hazır.',
      icon: 'wire'
    });

    return steps.slice(0, 10);
  }

  function computeStats(parts, cables) {
    var used = {};
    var usedCount = 0;
    var nets = {};
    var netCount = 0;
    var i, j;

    for (i = 0; i < parts.length; i++) {
      if (parts[i].grid && parts[i].grid.offBoard) continue;
      var bk = (parts[i].grid && parts[i].grid.boardIndex) || 0;
      var cells = gridCells(parts[i].grid);
      for (j = 0; j < cells.length; j++) {
        var key = (bk ? bk + ':' : '') + cells[j].row + cells[j].col;
        if (!used[key]) { used[key] = true; usedCount++; }
      }
    }

    for (i = 0; i < cables.length; i++) {
      var nk = normalizeKey(cables[i].net);
      if (!nets[nk]) { nets[nk] = true; netCount++; }
    }

    return {
      components: parts.length,
      wires: cables.length,
      nets: netCount,
      conflicts: 0,
      usedHoles: usedCount
    };
  }

  function publicGrid(grid) {
    var out = {
      col: grid.col,
      row: grid.row,
      width: grid.width,
      height: grid.height,
      orientation: 'horizontal',
      boardIndex: grid.boardIndex || 0
    };
    if (grid.offBoard) out.offBoard = true;
    return out;
  }

  function publicPins(part) {
    return part.terms.map(function (t) {
      return { number: t.number, name: t.name, role: t.role, hole: t.hole, boardIndex: t.boardIndex || 0 };
    });
  }

  function publicTerminals(part) {
    return part.terms.map(function (t) {
      return { name: t.name, role: t.role, hole: t.hole, boardIndex: t.boardIndex || 0 };
    });
  }

  /* =========================================================
   * 12) ANA GİRİŞ: plan(circuit)
   * =========================================================*/

  /**
   * Devre JSON'undan deterministik breadboard yerleşimi üretir.
   * Girdi kirli olabilir; fonksiyon daima ok:true olan bir layout döndürür.
   */
  function plan(circuit) {
    var ctx = createContext(circuit);
    var rawConns = readConnections(ctx.src, ctx);
    var staged = stageComponents(ctx.src, ctx);
    var alloc = allocateIds(staged, ctx);
    var alias = alloc.alias;

    var parts = [];
    var lookupMap = {};
    var skipped = {};
    var occupancies = [new Occupancy()];
    var occ = occupancies[0];

    function tagBoard(part) {
      var bi = (part.grid && part.grid.boardIndex) || 0;
      for (var t = 0; t < part.terms.length; t++) {
        part.terms[t].boardIndex = bi;
      }
    }

    function rollbackWarnings(n) {
      var removed = ctx.warnings.splice(n);
      for (var r = 0; r < removed.length; r++) {
        delete ctx.warningIndex[removed[r].toLowerCase()];
      }
    }

    function placeOnBoards(fn, preferredBoard) {
      var wStart = ctx.warnings.length;
      var order = [];
      var b, g;
      if (preferredBoard != null && preferredBoard >= 0 && preferredBoard < occupancies.length) {
        order.push(preferredBoard);
      }
      for (b = 0; b < occupancies.length; b++) {
        if (order.indexOf(b) < 0) order.push(b);
      }
      for (var oi = 0; oi < order.length; oi++) {
        b = order[oi];
        g = fn(occupancies[b], b);
        if (g) {
          if (oi > 0) rollbackWarnings(wStart);
          return { grid: g, boardIndex: b };
        }
      }
      if (occupancies.length < MAX_BOARDS) {
        var fresh = new Occupancy();
        g = fn(fresh, occupancies.length);
        if (g) {
          rollbackWarnings(wStart);
          occupancies.push(fresh);
          warn(ctx, "Devre tek breadboard'a sığmadı; " + occupancies.length + '. breadboard eklendi (+5V/GND köprüleri otomatik).');
          return { grid: g, boardIndex: occupancies.length - 1 };
        }
      }
      return null;
    }

    function register(part) {
      parts.push(part);
      lookupMap[part.id.toLowerCase()] = part;
    }

    function lookup(name) {
      var key = str(name).toLowerCase();
      var id = alias[key] || key;
      return lookupMap[id.toLowerCase()] || null;
    }

    /* --- 12.1 PIC16F887: daima orta kanal --- */
    var pic = makePart(alloc.picStage, 'U1');
    pic.grid = {
      col: PIC_BODY.col,
      row: PIC_BODY.row,
      width: PIC_BODY.width,
      height: PIC_BODY.height,
      orientation: 'horizontal',
      boardIndex: 0
    };
    occ.reserve(pic.grid);
    layoutTerms(pic);
    tagBoard(pic);
    pic.props = buildProps(pic, alloc.picStage, ctx, rawConns);
    register(pic);

    /* --- Proaktif çift breadboard kararı (12.2 öncesi) --- */
    var DUAL_BOARD_MIN_COMPONENTS = 12;
    var DUAL_BOARD_MIN_CONNS = 30;
    var totalComponentCount = Math.max(staged.length, 2 + alloc.lcdStages.length + alloc.restStages.length);
    var totalConnCount = rawConns ? rawConns.length : 0;
    var useDualBoard = totalComponentCount >= DUAL_BOARD_MIN_COMPONENTS || totalConnCount >= DUAL_BOARD_MIN_CONNS;
    if (useDualBoard && occupancies.length < MAX_BOARDS) {
      occupancies.push(new Occupancy());
    }

    /* --- 12.2 LCD(ler): e satırında 16 sütun, gövde f-j üzerinde yatay --- */
    for (var li = 0; li < alloc.lcdStages.length; li++) {
      var lcdStage = alloc.lcdStages[li];
      var lcdPart = makePart(lcdStage, lcdStage.finalId);
      var lcdRes = placeOnBoards(function (o, bi) {
        return placeLcd(o, ctx, lcdPart.id, bi);
      }, useDualBoard ? 1 : 0);
      if (!lcdRes) {
        skipped[lcdPart.id.toLowerCase()] = true;
        continue;
      }
      var lcdGrid = lcdRes.grid;
      lcdGrid.boardIndex = lcdRes.boardIndex;
      lcdPart.grid = lcdGrid;
      occupancies[lcdRes.boardIndex].reserve(lcdGrid);
      occupancies[lcdRes.boardIndex].occupyRect('f', lcdGrid.col, 16, 5, lcdPart.id);
      layoutTerms(lcdPart);
      tagBoard(lcdPart);
      lcdPart.props = buildProps(lcdPart, lcdStage, ctx, rawConns);
      register(lcdPart);
    }

    /* --- 12.3 PICkit3: breadboard dışı (masada), delik rezerve edilmez --- */
    var pk = makePart(alloc.pkStage, 'PK1');
    var pkGrid = placePickit(occ, ctx, pk.id);
    if (pkGrid) {
      pkGrid.boardIndex = 0;
      pk.grid = pkGrid;
      layoutTerms(pk);
      tagBoard(pk);
      pk.props = buildProps(pk, alloc.pkStage, ctx, rawConns);
      register(pk);
    } else {
      skipped.pk1 = true;
    }

    /* --- 12.3b L293D (orta kanal e–f) ve motorlar (j satırı) --- */
    function placeFixed(st, res) {
      var fpart = makePart(st, st.finalId);
      var grid = res && res.grid;
      if (!grid) { skipped[fpart.id.toLowerCase()] = true; return null; }
      grid.boardIndex = res.boardIndex || 0;
      fpart.grid = grid;
      occupancies[grid.boardIndex].occupyRect(grid.row, grid.col, grid.width, grid.height, fpart.id);
      layoutTerms(fpart);
      tagBoard(fpart);
      fpart.props = buildProps(fpart, st, ctx, rawConns);
      register(fpart);
      return fpart;
    }

    var freeStages = [];
    var motorStages = [];
    var driverRightByBoard = [0, 0];
    var drvPrefBoard = useDualBoard ? 1 : 0;
    for (var di = 0; di < alloc.restStages.length; di++) {
      var dst = alloc.restStages[di];
      if (dst.type === 'l293d') {
        var drv = placeFixed(dst, placeOnBoards(function (o) {
          return placeL293d(o, ctx, dst.finalId);
        }, drvPrefBoard));
        if (drv) {
          var dbi = drv.grid.boardIndex || 0;
          driverRightByBoard[dbi] = Math.max(driverRightByBoard[dbi] || 0, drv.grid.col + drv.grid.width - 1);
        }
      } else if (dst.type === 'dcmotor' || dst.type === 'stepmotor') {
        motorStages.push(dst);
      } else {
        freeStages.push(dst);
      }
    }
    for (var mi = 0; mi < motorStages.length; mi++) {
      var mst = motorStages[mi];
      placeFixed(mst, placeOnBoards(function (o, bi) {
        return placeMotor(o, ctx, mst.finalId, mst.type, driverRightByBoard[bi] || 0);
      }, drvPrefBoard));
    }

    /* --- 12.4 Serbest bileşenler: bağlantı grafiğine göre sıralı --- */
    var structuralIds = { u1: true, pk1: true };
    for (var si = 0; si < parts.length; si++) {
      var sty = parts[si].type;
      if (STRUCTURAL_TYPES[sty] || sty === 'dcmotor' || sty === 'stepmotor') {
        structuralIds[parts[si].id.toLowerCase()] = true;
      }
    }

    var orderedStages = placementOrder(freeStages, rawConns, structuralIds, alias);
    var sevenSegStages = [];
    var otherFreeStages = [];
    for (var ssi = 0; ssi < orderedStages.length; ssi++) {
      if (orderedStages[ssi].type === 'sevenseg') sevenSegStages.push(orderedStages[ssi]);
      else otherFreeStages.push(orderedStages[ssi]);
    }
    var multiSevenSeg = sevenSegStages.length >= 2;
    if (sevenSegStages.length >= 1) {
      sevenSegStages.sort(function (a, b) { return a.index - b.index; });
      orderedStages = sevenSegStages.concat(otherFreeStages);
    }
    var hasSevenSeg = sevenSegStages.length > 0;
    var nextSevenSegCol = sevenSegStages.length >= 6 ? 22 : 25;
    var nextSevenSegCols = [nextSevenSegCol];
    for (var ri = 0; ri < orderedStages.length; ri++) {
      var stage = orderedStages[ri];
      var part = makePart(stage, stage.finalId);
      part.props = buildProps(part, stage, ctx, rawConns);
      var fp = footprintFor(part.type);
      var target = targetForPart(part, rawConns, lookup);
      var prefBoard = 0;
      if (useDualBoard) {
        if (part.type === 'sevenseg') prefBoard = 1;
        else if (part.type === 'button' || part.type === 'led' || part.type === 'crystal') prefBoard = 0;
        else prefBoard = target.preferredBoard || 0;
      }
      var res = placeOnBoards(function (o, bi) {
        var segMax = 0;
        var segOnBoard = false;
        for (var spi = 0; spi < parts.length; spi++) {
          if (parts[spi].type === 'sevenseg' && parts[spi].grid && (parts[spi].grid.boardIndex || 0) === bi) {
            segOnBoard = true;
            segMax = Math.max(segMax, parts[spi].grid.col + parts[spi].grid.width - 1);
          }
        }
        return findPlacement(o, fp.width, fp.height, target.targetCol, target.half, {
          partType: part.type,
          boardIndex: bi,
          hasSevenSeg: bi === 0 && !useDualBoard ? hasSevenSeg : segOnBoard,
          sevenSegMaxCol: segMax,
          multi: part.type === 'sevenseg' && multiSevenSeg,
          minCol: nextSevenSegCols[bi] != null ? nextSevenSegCols[bi] : nextSevenSegCol
        });
      }, prefBoard);
      var spot = res && res.grid;
      if (!spot) {
        warn(ctx, part.id + ' için boş yer bulunamadı; yerleşime eklenmedi.');
        skipped[part.id.toLowerCase()] = true;
        continue;
      }
      var bi = res.boardIndex || 0;
      if (part.type === 'sevenseg' && multiSevenSeg && (spot.row === 'c' || spot.row === 'd' || spot.row === 'e')) {
        nextSevenSegCols[bi] = spot.col + fp.width + 1;
      }
      part.grid = {
        col: spot.col,
        row: spot.row,
        width: fp.width,
        height: spot.height || fp.height,
        orientation: 'horizontal',
        boardIndex: bi
      };
      occupancies[bi].reserve(part.grid);
      layoutTerms(part);
      tagBoard(part);
      register(part);
    }

    /* --- 12.5 Bağlantılar ve kablolar --- */
    var canonConns = resolveConnections(rawConns, lookup, skipped, alias, ctx);
    var cables = buildCables(canonConns, occupancies);

    var connectedPartIds = {};
    for (var cci = 0; cci < canonConns.length; cci++) {
      if (canonConns[cci].a.kind === 'part') connectedPartIds[canonConns[cci].a.part.id.toLowerCase()] = true;
      if (canonConns[cci].b.kind === 'part') connectedPartIds[canonConns[cci].b.part.id.toLowerCase()] = true;
    }
    for (var opi = 0; opi < parts.length; opi++) {
      var op = parts[opi];
      if (op.type === 'pic16f887' || op.type === 'pickit3') continue;
      if (!connectedPartIds[op.id.toLowerCase()]) {
        warn(ctx, op.id + ' bileşeni hiçbir bağlantıya bağlı değil (şemadan bağlantı okunamamış olabilir).');
      }
    }

    /* --- 12.6 Çıktı --- */
    var publicParts = parts.map(function (p) {
      return {
        id: p.id,
        type: p.type,
        ref: p.ref,
        label: p.label,
        value: p.value,
        unit: p.unit,
        color: p.color,
        grid: publicGrid(p.grid),
        pins: publicPins(p),
        terminals: publicTerminals(p),
        props: p.props
      };
    });

    return {
      ok: true,
      circuitTitle: ctx.title,
      board: {
        count: occupancies.length,
        columns: BOARD.columns,
        rows: ROWS.slice(),
        rails: {
          topPlus: BOARD.rails.topPlus,
          topMinus: BOARD.rails.topMinus,
          bottomPlus: BOARD.rails.bottomPlus,
          bottomMinus: BOARD.rails.bottomMinus
        }
      },
      parts: publicParts,
      cables: cables,
      steps: buildSteps(ctx, parts, cables),
      stats: computeStats(parts, cables),
      warnings: ctx.warnings.slice()
    };
  }

  /* =========================================================
   * 13) DIŞA AÇILAN API
   * =========================================================*/

  MicroLab.autoPlacer = {
    plan: plan,
    PIC_PIN_MAP: PIC_PIN_MAP,
    resolvePicPin: resolvePicPin,
    version: VERSION
  };
})(window);
