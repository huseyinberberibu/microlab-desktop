/*!
 * MicroLab 3D — Etkileşimli mikroC + PIC16F887 Simülasyon Motoru (v1.0.0)
 * -------------------------------------------------------------------------
 * İki katmanlı mimari (ileride .hex emülatörü ile değiştirilebilir arayüz):
 *   1) CircuitBridge(circuit) : Elektriksel ağ & otomatik polarite analizörü
 *   2) MikroCRuntime          : mikroC PRO for PIC alt küme → güvenli async JS
 *
 * Klasik <script> (IIFE) olarak yüklenir; ES module (import/export) KULLANILMAZ.
 * Dışa açılan API: window.MicroLab.sim
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};
  var VERSION = '1.0.0';

  /* =========================================================
   * 1) PIC16F887 PİN, PORT VE BİLEŞEN SABİTLERİ
   * ========================================================= */

  var PIC_PIN_TABLE = [
    { n: 1, name: 'RE3', port: 'E', bit: 3, an: null, aliases: ['MCLR', 'VPP', 'RE3'] },
    { n: 2, name: 'RA0', port: 'A', bit: 0, an: 0, aliases: ['RA0', 'AN0'] },
    { n: 3, name: 'RA1', port: 'A', bit: 1, an: 1, aliases: ['RA1', 'AN1'] },
    { n: 4, name: 'RA2', port: 'A', bit: 2, an: 2, aliases: ['RA2', 'AN2', 'VREF-'] },
    { n: 5, name: 'RA3', port: 'A', bit: 3, an: 3, aliases: ['RA3', 'AN3', 'VREF+'] },
    { n: 6, name: 'RA4', port: 'A', bit: 4, an: null, aliases: ['RA4', 'T0CKI'] },
    { n: 7, name: 'RA5', port: 'A', bit: 5, an: 4, aliases: ['RA5', 'AN4', 'SS'] },
    { n: 8, name: 'RE0', port: 'E', bit: 0, an: 5, aliases: ['RE0', 'AN5'] },
    { n: 9, name: 'RE1', port: 'E', bit: 1, an: 6, aliases: ['RE1', 'AN6'] },
    { n: 10, name: 'RE2', port: 'E', bit: 2, an: 7, aliases: ['RE2', 'AN7'] },
    { n: 11, name: 'VDD', port: null, bit: null, an: null, power: '+5V', aliases: ['VDD'] },
    { n: 12, name: 'VSS', port: null, bit: null, an: null, power: 'GND', aliases: ['VSS'] },
    { n: 13, name: 'RA7', port: 'A', bit: 7, an: null, aliases: ['RA7', 'OSC1', 'CLKIN'] },
    { n: 14, name: 'RA6', port: 'A', bit: 6, an: null, aliases: ['RA6', 'OSC2', 'CLKOUT'] },
    { n: 15, name: 'RC0', port: 'C', bit: 0, an: null, aliases: ['RC0', 'T1OSO', 'T1CKI'] },
    { n: 16, name: 'RC1', port: 'C', bit: 1, an: null, aliases: ['RC1', 'T1OSI', 'CCP2'] },
    { n: 17, name: 'RC2', port: 'C', bit: 2, an: null, aliases: ['RC2', 'CCP1', 'P1A'] },
    { n: 18, name: 'RC3', port: 'C', bit: 3, an: null, aliases: ['RC3', 'SCK', 'SCL'] },
    { n: 19, name: 'RD0', port: 'D', bit: 0, an: null, aliases: ['RD0'] },
    { n: 20, name: 'RD1', port: 'D', bit: 1, an: null, aliases: ['RD1'] },
    { n: 21, name: 'RD2', port: 'D', bit: 2, an: null, aliases: ['RD2'] },
    { n: 22, name: 'RD3', port: 'D', bit: 3, an: null, aliases: ['RD3'] },
    { n: 23, name: 'RC4', port: 'C', bit: 4, an: null, aliases: ['RC4', 'SDI', 'SDA'] },
    { n: 24, name: 'RC5', port: 'C', bit: 5, an: null, aliases: ['RC5', 'SDO'] },
    { n: 25, name: 'RC6', port: 'C', bit: 6, an: null, aliases: ['RC6', 'TX', 'CK'] },
    { n: 26, name: 'RC7', port: 'C', bit: 7, an: null, aliases: ['RC7', 'RX', 'DT'] },
    { n: 27, name: 'RD4', port: 'D', bit: 4, an: null, aliases: ['RD4'] },
    { n: 28, name: 'RD5', port: 'D', bit: 5, an: null, aliases: ['RD5', 'P1B'] },
    { n: 29, name: 'RD6', port: 'D', bit: 6, an: null, aliases: ['RD6', 'P1C'] },
    { n: 30, name: 'RD7', port: 'D', bit: 7, an: null, aliases: ['RD7', 'P1D'] },
    { n: 31, name: 'VSS', port: null, bit: null, an: null, power: 'GND', aliases: ['VSS'] },
    { n: 32, name: 'VDD', port: null, bit: null, an: null, power: '+5V', aliases: ['VDD'] },
    { n: 33, name: 'RB0', port: 'B', bit: 0, an: 12, aliases: ['RB0', 'AN12', 'INT'] },
    { n: 34, name: 'RB1', port: 'B', bit: 1, an: 10, aliases: ['RB1', 'AN10'] },
    { n: 35, name: 'RB2', port: 'B', bit: 2, an: 8, aliases: ['RB2', 'AN8'] },
    { n: 36, name: 'RB3', port: 'B', bit: 3, an: 9, aliases: ['RB3', 'AN9', 'PGM'] },
    { n: 37, name: 'RB4', port: 'B', bit: 4, an: 11, aliases: ['RB4', 'AN11'] },
    { n: 38, name: 'RB5', port: 'B', bit: 5, an: 13, aliases: ['RB5', 'AN13'] },
    { n: 39, name: 'RB6', port: 'B', bit: 6, an: null, aliases: ['RB6', 'ICSPCLK', 'PGC'] },
    { n: 40, name: 'RB7', port: 'B', bit: 7, an: null, aliases: ['RB7', 'ICSPDAT', 'PGD'] }
  ];

  var PIC_BY_NUM = {};
  var PIC_BY_NAME = {};
  var PIC_BY_ALIAS = {};
  var AN_TO_PIN_NAME = {};

  (function initPicMaps() {
    for (var i = 0; i < PIC_PIN_TABLE.length; i++) {
      var info = PIC_PIN_TABLE[i];
      PIC_BY_NUM[info.n] = info;
      PIC_BY_ALIAS['PIN' + info.n] = info;
      PIC_BY_ALIAS[String(info.n)] = info;
      if (info.port) {
        PIC_BY_NAME[info.name] = info;
      }
      if (info.an != null) {
        AN_TO_PIN_NAME[info.an] = info.name;
      }
      for (var j = 0; j < info.aliases.length; j++) {
        var al = info.aliases[j].toUpperCase();
        if (!PIC_BY_ALIAS[al]) PIC_BY_ALIAS[al] = info;
      }
    }
  })();

  var PORTS = ['A', 'B', 'C', 'D', 'E'];
  var SEG_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];
  var BCD_SEG_MASK = [
    0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07,
    0x7F, 0x6F, 0x77, 0x7C, 0x39, 0x5E, 0x79, 0x71
  ];
  var BLANK_LCD_LINE = '                ';

  var TYPE_ALIASES = {
    pic16f887: 'pic16f887', pic16f877a: 'pic16f887', pic16f877: 'pic16f887',
    pic: 'pic16f887', pic16: 'pic16f887', mcu: 'pic16f887', '16f887': 'pic16f887',
    mikrodenetleyici: 'pic16f887', microcontroller: 'pic16f887',
    lcd16x2: 'lcd16x2', lcd1602: 'lcd16x2', lcd: 'lcd16x2', lcddisplay: 'lcd16x2',
    '16x2lcd': 'lcd16x2', lcd2x16: 'lcd16x2',
    resistor: 'resistor', res: 'resistor', direnc: 'resistor', r: 'resistor', ohm: 'resistor',
    led: 'led', lightemittingdiode: 'led', isik: 'led',
    button: 'button', btn: 'button', buton: 'button', pushbutton: 'button',
    tact: 'button', tactswitch: 'button', switch: 'button', anahtar: 'button', tus: 'button',
    potentiometer: 'potentiometer', pot: 'potentiometer', potansiyometre: 'potentiometer',
    trimpot: 'potentiometer', trimmer: 'potentiometer',
    capacitor: 'capacitor', cap: 'capacitor', kondansator: 'capacitor',
    crystal: 'crystal', xtal: 'crystal', kristal: 'crystal', oscillator: 'crystal',
    buzzer: 'buzzer', piezo: 'buzzer', hoparlor: 'buzzer',
    pickit3: 'pickit3', pickit: 'pickit3', pk3: 'pickit3', programmer: 'pickit3',
    sevenseg: 'sevenseg', sevensegment: 'sevenseg', '7seg': 'sevenseg',
    '7segbcd': 'sevenseg', '7segment': 'sevenseg', segment7: 'sevenseg', display7: 'sevenseg',
    l293d: 'l293d', l293: 'l293d', l293b: 'l293d',
    motordriver: 'l293d', motorsurucu: 'l293d', hbridge: 'l293d',
    dcmotor: 'dcmotor', motor: 'dcmotor', motordc: 'dcmotor', dcm: 'dcmotor',
    stepmotor: 'stepmotor', stepper: 'stepmotor', steppermotor: 'stepmotor',
    motorstepper: 'stepmotor', '28byj48': 'stepmotor',
    generic: 'generic', other: 'generic'
  };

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
      '1': '1', '2': '2', '3': '1', '4': '2', a: '1', b: '2', no: '1', nc: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    buzzer: {
      '1': '1', '2': '2', a: '1', b: '2', '+': '1', '-': '2', plus: '1', minus: '2',
      anode: '1', cathode: '2', pos: '1', neg: '2',
      pin1: '1', p1: '1', t1: '1', 'in': '1', leg1: '1',
      pin2: '2', p2: '2', t2: '2', out: '2', leg2: '2'
    },
    potentiometer: {
      '1': '1', '2': '2', '3': '3', a: '1', b: '3', ccw: '1', cw: '3',
      w: '2', wiper: '2', mid: '2', middle: '2', orta: '2', out: '2', sig: '2'
    },
    lcd16x2: {
      '1': '1', vss: '1', gnd: '1', ground: '1',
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
    sevenseg: {
      a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g',
      dp: 'dp', dot: 'dp', nokta: 'dp', decimal: 'dp', h: 'dp',
      com: 'com', common: 'com', com1: 'com', com2: 'com',
      cc: 'com', ca: 'com', vcc: 'com', gnd: 'com',
      k: 'com', katot: 'com', cathode: 'com', anot: 'com', anode: 'com',
      '1': 'e', '2': 'd', '3': 'com', '4': 'c', '5': 'dp',
      '6': 'b', '7': 'a', '8': 'com', '9': 'f', '10': 'g'
    },
    l293d: {
      '1': '1', en1: '1', '12en': '1', enable1: '1', en12: '1',
      '2': '2', in1: '2', '1a': '2', a1: '2',
      '3': '3', out1: '3', '1y': '3', y1: '3',
      '4': '4', gnd1: '4', gnd: '4',
      '5': '5', gnd2: '5',
      '6': '6', out2: '6', '2y': '6', y2: '6',
      '7': '7', in2: '7', '2a': '7', a2: '7',
      '8': '8', vs: '8', vcc2: '8', vm: '8',
      '9': '9', en2: '9', '34en': '9', enable2: '9', en34: '9',
      '10': '10', in3: '10', '3a': '10', a3: '10',
      '11': '11', out3: '11', '3y': '11', y3: '11',
      '12': '12', gnd3: '12',
      '13': '13', gnd4: '13',
      '14': '14', out4: '14', '4y': '14', y4: '14',
      '15': '15', in4: '15', '4a': '15', a4: '15',
      '16': '16', vss: '16', vcc1: '16', vcc: '16'
    },
    dcmotor: {
      '1': '1', '+': '1', a: '1', p1: '1', pin1: '1', t1: '1', plus: '1', pos: '1', m1: '1',
      '2': '2', '-': '2', b: '2', p2: '2', pin2: '2', t2: '2', minus: '2', neg: '2', m2: '2'
    },
    stepmotor: {
      a: 'a', '1': 'a', in1: 'a', coil1: 'a', a1: 'a',
      b: 'b', '2': 'b', in2: 'b', coil2: 'b', b1: 'b',
      c: 'c', '3': 'c', in3: 'c', coil3: 'c', a2: 'c',
      d: 'd', '4': 'd', in4: 'd', coil4: 'd', b2: 'd',
      com: 'com', common: 'com', vcc: 'com', '+5v': 'com', '5': 'com', gnd: 'com'
    }
  };

  function str(v) {
    if (v == null) return '';
    return String(v).trim();
  }

  function asciify(v) {
    return str(v)
      .replace(/[İIı]/g, 'i')
      .replace(/[Şş]/g, 's')
      .replace(/[Ğğ]/g, 'g')
      .replace(/[Çç]/g, 'c')
      .replace(/[Öö]/g, 'o')
      .replace(/[Üü]/g, 'u');
  }

  function normKey(v) {
    return asciify(v).toLowerCase().replace(/[^a-z0-9+\-]/g, '');
  }

  function clamp(v, min, max) {
    var n = Number(v);
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function detectPowerRail(rawComp) {
    var s = str(rawComp).toUpperCase().replace(/\s+/g, '');
    if (s === '+5V' || s === '5V' || s === 'VCC' || s === 'VDD' || s === '+VCC') return '+5V';
    if (s === 'GND' || s === 'VSS' || s === '0V' || s === 'GROUND' || s === 'TOPRAK') return 'GND';
    return null;
  }

  function resolvePicPinInfo(rawPin) {
    var s = str(rawPin).toUpperCase().replace(/\s+/g, '');
    if (!s) return null;
    if (/^P(?:IN)?\d{1,2}$/.test(s)) s = s.replace(/^P(?:IN)?/, '');
    if (PIC_BY_ALIAS[s]) return PIC_BY_ALIAS[s];
    var parts = s.split(/[\/,+(]/);
    for (var i = 0; i < parts.length; i++) {
      var tok = parts[i].replace(/\)/g, '');
      if (tok && PIC_BY_ALIAS[tok]) return PIC_BY_ALIAS[tok];
    }
    return null;
  }

  function normalizeComponentType(comp) {
    if (!comp) return 'generic';
    var raw = comp.type || comp.kind || comp.componentType || '';
    var key = normKey(raw).replace(/[+\-]/g, '');
    if (TYPE_ALIASES[key]) return TYPE_ALIASES[key];
    var ref = str(comp.id || comp.ref).toUpperCase();
    if (/^U\d*$/.test(ref)) return 'pic16f887';
    if (/^LCD/.test(ref)) return 'lcd16x2';
    if (/^DS|^SEG/.test(ref)) return 'sevenseg';
    if (/^RV|^POT/.test(ref)) return 'potentiometer';
    if (/^BZ|^LS/.test(ref)) return 'buzzer';
    if (/^S\d|^SW|^BTN/.test(ref)) return 'button';
    if (/^D\d|^LED/.test(ref)) return 'led';
    if (/^R\d/.test(ref)) return 'resistor';
    if (/^IC\d|^L293/.test(ref)) return 'l293d';
    if (/^SM\d|^STEP/.test(ref)) return 'stepmotor';
    if (/^M\d|^MOT/.test(ref)) return 'dcmotor';
    return 'generic';
  }

  /* =========================================================
   * 2) KATMAN 1 — CircuitBridge (Elektriksel Ağ Analizörü)
   * ========================================================= */

  function createBridge(circuit) {
    var c = circuit || {};
    var rawComps = Array.isArray(c.components) ? c.components : [];
    var rawConns = Array.isArray(c.connections) ? c.connections : [];

    var compById = {};
    var compIdCaseMap = {};
    var picIds = {};

    for (var i = 0; i < rawComps.length; i++) {
      var rc = rawComps[i];
      if (!rc || !rc.id) continue;
      var id = str(rc.id);
      var type = normalizeComponentType(rc);
      compById[id] = {
        id: id,
        type: type,
        label: str(rc.label || rc.ref || id),
        value: str(rc.value),
        raw: rc,
        autoPinSeq: 0
      };
      compIdCaseMap[id.toUpperCase()] = id;
      if (type === 'pic16f887') picIds[id] = true;
    }

    // U1 örtük olarak bağlantılarda kullanılmışsa kaydet
    if (Object.keys(picIds).length === 0) {
      compById.U1 = { id: 'U1', type: 'pic16f887', label: 'PIC16F887', value: '', raw: {}, autoPinSeq: 0 };
      compIdCaseMap.U1 = 'U1';
      picIds.U1 = true;
    }

    function resolveCompId(rawId) {
      var s = str(rawId);
      if (!s) return '';
      if (compById[s]) return s;
      var upper = s.toUpperCase();
      return compIdCaseMap[upper] || s;
    }

    function canonicalizeEndpoint(end) {
      if (!end) return null;
      var rawComp = typeof end === 'string' ? end : end.component;
      var rawPin = typeof end === 'string' ? '' : end.pin;

      var rail = detectPowerRail(rawComp);
      if (rail) return 'POWER:' + rail;

      var cid = resolveCompId(rawComp);
      if (!cid) {
        var pinRail = detectPowerRail(rawPin);
        return pinRail ? ('POWER:' + pinRail) : null;
      }

      var comp = compById[cid];
      if (!comp) {
        if (/^U\d*$/i.test(cid)) {
          comp = { id: cid, type: 'pic16f887', label: cid, value: '', raw: {}, autoPinSeq: 0 };
          compById[cid] = comp;
          picIds[cid] = true;
        } else {
          return 'COMP:' + cid + ':' + (str(rawPin) || '1');
        }
      }

      if (comp.type === 'pic16f887') {
        var pInfo = resolvePicPinInfo(rawPin);
        if (!pInfo) {
          var pr = detectPowerRail(rawPin);
          if (pr) return 'POWER:' + pr;
          return null;
        }
        if (pInfo.power) return 'POWER:' + pInfo.power;
        return 'PIC:' + pInfo.name;
      }

      if (comp.type === 'pickit3') {
        return null; // ICSP programlayıcı simülasyon ağını etkilemez
      }

      var pKey = normKey(rawPin);
      var aliasMap = TERMINAL_ALIASES[comp.type];
      var canonPin = null;

      if (aliasMap && pKey && aliasMap[pKey]) {
        canonPin = aliasMap[pKey];
      } else if (pKey) {
        canonPin = pKey;
      } else {
        comp.autoPinSeq += 1;
        if (comp.type === 'led') {
          canonPin = comp.autoPinSeq === 1 ? 'anode' : 'cathode';
        } else if (comp.type === 'stepmotor') {
          canonPin = ['a', 'b', 'c', 'd', 'com'][comp.autoPinSeq - 1] || String(comp.autoPinSeq);
        } else {
          canonPin = String(comp.autoPinSeq);
        }
      }

      // 7-segment ca/cc pin adı ipucunu sakla
      if (comp.type === 'sevenseg') {
        if (pKey === 'ca') comp.commonHint = '+5V';
        else if (pKey === 'cc') comp.commonHint = 'GND';
      }

      return 'COMP:' + cid + ':' + canonPin;
    }

    // Doğrudan kablo grafiği (Union-Find)
    var ufParent = {};
    function ufFind(x) {
      if (ufParent[x] === undefined) ufParent[x] = x;
      while (ufParent[x] !== x) {
        ufParent[x] = ufParent[ufParent[x]];
        x = ufParent[x];
      }
      return x;
    }
    function ufUnion(a, b) {
      var ra = ufFind(a);
      var rb = ufFind(b);
      if (ra !== rb) ufParent[ra] = rb;
    }

    for (var ci = 0; ci < rawConns.length; ci++) {
      var conn = rawConns[ci];
      if (!conn) continue;
      var epA = canonicalizeEndpoint(conn.from);
      var epB = canonicalizeEndpoint(conn.to);
      if (epA && epB && epA !== epB) {
        ufUnion(epA, epB);
      }
    }

    // Her net kökünde hangi PIC pinleri ve güç rayları var?
    var netPicPins = {};
    var netPowers = {};

    function ensureNetMeta(net) {
      if (!netPicPins[net]) netPicPins[net] = [];
      if (!netPowers[net]) netPowers[net] = {};
    }

    var allNodes = Object.keys(ufParent);
    for (var ni = 0; ni < allNodes.length; ni++) {
      var node = allNodes[ni];
      var root = ufFind(node);
      ensureNetMeta(root);
      if (node.indexOf('PIC:') === 0) {
        var pName = node.slice(4);
        if (netPicPins[root].indexOf(pName) < 0) netPicPins[root].push(pName);
      } else if (node === 'POWER:+5V') {
        netPowers[root]['+5V'] = true;
      } else if (node === 'POWER:GND') {
        netPowers[root].GND = true;
      }
    }

    // Seri direnç geçiş grafiği (güç rayları ve PIC pinleri köprü olarak geçilmez!)
    var resistorAdj = {};
    function addResEdge(n1, n2) {
      if (!n1 || !n2 || n1 === n2) return;
      if (!resistorAdj[n1]) resistorAdj[n1] = [];
      if (!resistorAdj[n2]) resistorAdj[n2] = [];
      if (resistorAdj[n1].indexOf(n2) < 0) resistorAdj[n1].push(n2);
      if (resistorAdj[n2].indexOf(n1) < 0) resistorAdj[n2].push(n1);
    }

    var compIds = Object.keys(compById);
    for (var ri = 0; ri < compIds.length; ri++) {
      var rComp = compById[compIds[ri]];
      if (rComp.type !== 'resistor') continue;
      var net1 = ufFind('COMP:' + rComp.id + ':1');
      var net2 = ufFind('COMP:' + rComp.id + ':2');
      ensureNetMeta(net1);
      ensureNetMeta(net2);
      addResEdge(net1, net2);
    }

    function isTerminalNet(net) {
      ensureNetMeta(net);
      return netPicPins[net].length > 0 || netPowers[net]['+5V'] || netPowers[net].GND;
    }

    /**
     * Bir bileşen ucundan ulaşılabilen doğrudan (0 direnç) ve
     * seri dirençli (>=1 direnç) PIC pinlerini ve güç raylarını bulur.
     */
    function traceNode(nodeKey) {
      var startNet = ufFind(nodeKey);
      ensureNetMeta(startNet);

      var result = {
        directPic: netPicPins[startNet].slice(),
        resistivePic: [],
        directPower: netPowers[startNet]['+5V'] ? '+5V' : (netPowers[startNet].GND ? 'GND' : null),
        resistivePower: null
      };

      // Doğrudan +5V veya GND rayına bağlı bir uç sabit gerilimdedir; ray üzerinden başka dirençlere atlanmaz
      if (result.directPower) {
        result.anyPic = result.directPic.length ? result.directPic[0] : null;
        result.anyPower = result.directPower;
        return result;
      }

      var visited = {};
      visited[startNet] = 0;
      var queue = [{ net: startNet, hops: 0 }];

      while (queue.length > 0) {
        var cur = queue.shift();
        // Başlangıç neti haricinde, bir güç rayına veya PIC pinine ulaştıysak onun ötesine geçme
        if (cur.hops > 0 && isTerminalNet(cur.net)) {
          var pics = netPicPins[cur.net];
          for (var pi = 0; pi < pics.length; pi++) {
            if (result.directPic.indexOf(pics[pi]) < 0 && result.resistivePic.indexOf(pics[pi]) < 0) {
              result.resistivePic.push(pics[pi]);
            }
          }
          if (!result.resistivePower) {
            if (netPowers[cur.net]['+5V']) result.resistivePower = '+5V';
            else if (netPowers[cur.net].GND) result.resistivePower = 'GND';
          }
          continue;
        }

        var neighbors = resistorAdj[cur.net] || [];
        for (var k = 0; k < neighbors.length; k++) {
          var nxt = neighbors[k];
          if (visited[nxt] !== undefined) continue;
          visited[nxt] = cur.hops + 1;
          ensureNetMeta(nxt);
          queue.push({ net: nxt, hops: cur.hops + 1 });
        }
      }

      result.anyPic = result.directPic.length ? result.directPic[0]
        : (result.resistivePic.length ? result.resistivePic[0] : null);
      result.anyPower = result.directPower || result.resistivePower;
      return result;
    }

    // Bileşen eşlemeleri
    var leds = [];
    var buttons = [];
    var buttonById = {};
    var sevenSegs = [];
    var lcds = [];
    var lcdById = {};
    var buzzers = [];
    var potentiometers = [];
    var potById = {};
    var l293ds = [];
    var l293OutByNet = {};
    var motors = [];

    function toSignalRef(tr) {
      return { pic: tr.anyPic || null, power: tr.anyPower || null };
    }

    for (var di0 = 0; di0 < compIds.length; di0++) {
      var drvComp = compById[compIds[di0]];
      if (drvComp.type !== 'l293d') continue;
      var en1Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':1'));
      var in1Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':2'));
      var in2Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':7'));
      var en2Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':9'));
      var in3Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':10'));
      var in4Ref = toSignalRef(traceNode('COMP:' + drvComp.id + ':15'));

      var out1Net = ufFind('COMP:' + drvComp.id + ':3');
      var out2Net = ufFind('COMP:' + drvComp.id + ':6');
      var out3Net = ufFind('COMP:' + drvComp.id + ':11');
      var out4Net = ufFind('COMP:' + drvComp.id + ':14');

      l293OutByNet[out1Net] = { driverId: drvComp.id, chan: 1, en: en1Ref, 'in': in1Ref };
      l293OutByNet[out2Net] = { driverId: drvComp.id, chan: 2, en: en1Ref, 'in': in2Ref };
      l293OutByNet[out3Net] = { driverId: drvComp.id, chan: 3, en: en2Ref, 'in': in3Ref };
      l293OutByNet[out4Net] = { driverId: drvComp.id, chan: 4, en: en2Ref, 'in': in4Ref };

      l293ds.push({
        id: drvComp.id,
        en1: en1Ref, in1: in1Ref, out1Net: out1Net,
        out2Net: out2Net, in2: in2Ref,
        en2: en2Ref, in3: in3Ref, out3Net: out3Net,
        out4Net: out4Net, in4: in4Ref
      });
    }

    function findL293Out(nodeKey) {
      var startNet = ufFind(nodeKey);
      if (l293OutByNet[startNet]) return l293OutByNet[startNet];
      var visited = {};
      visited[startNet] = true;
      var q = [startNet];
      while (q.length > 0) {
        var cur = q.shift();
        if (cur !== startNet && isTerminalNet(cur)) continue;
        var nbrs = resistorAdj[cur] || [];
        for (var i = 0; i < nbrs.length; i++) {
          var nx = nbrs[i];
          if (visited[nx]) continue;
          if (l293OutByNet[nx]) return l293OutByNet[nx];
          visited[nx] = true;
          q.push(nx);
        }
      }
      return null;
    }

    for (var bi = 0; bi < compIds.length; bi++) {
      var comp = compById[compIds[bi]];

      if (comp.type === 'led') {
        var anodeTrace = traceNode('COMP:' + comp.id + ':anode');
        var cathodeTrace = traceNode('COMP:' + comp.id + ':cathode');
        var ledDesc = {
          id: comp.id,
          anodePic: anodeTrace.anyPic,
          cathodePic: cathodeTrace.anyPic,
          anodePower: anodeTrace.anyPower,
          cathodePower: cathodeTrace.anyPower,
          activeHigh: true,
          picPin: null,
          alwaysOn: false
        };

        if (ledDesc.anodePic && !ledDesc.cathodePic) {
          ledDesc.picPin = ledDesc.anodePic;
          ledDesc.activeHigh = true; // Anot -> PIC, Katot -> GND (veya örtük GND)
        } else if (ledDesc.cathodePic && !ledDesc.anodePic) {
          ledDesc.picPin = ledDesc.cathodePic;
          ledDesc.activeHigh = false; // Anot -> +5V, Katot -> PIC (active-low)
        } else if (!ledDesc.anodePic && !ledDesc.cathodePic) {
          if (ledDesc.anodePower === '+5V' && ledDesc.cathodePower === 'GND') {
            ledDesc.alwaysOn = true;
          }
        }
        leds.push(ledDesc);
      } else if (comp.type === 'button') {
        var t1 = traceNode('COMP:' + comp.id + ':1');
        var t2 = traceNode('COMP:' + comp.id + ':2');

        // Hangi uç PIC pinine bağlı, diğer uç hangi güç rayına gidiyor?
        var senseSide = null;
        var railSide = null;

        if (t1.directPic.length && !t2.directPic.length) {
          senseSide = t1; railSide = t2;
        } else if (t2.directPic.length && !t1.directPic.length) {
          senseSide = t2; railSide = t1;
        } else if (t1.anyPic && !t2.anyPic) {
          senseSide = t1; railSide = t2;
        } else if (t2.anyPic && !t1.anyPic) {
          senseSide = t2; railSide = t1;
        } else {
          senseSide = t1.anyPic ? t1 : t2;
          railSide = senseSide === t1 ? t2 : t1;
        }

        var sensePins = senseSide.directPic.length ? senseSide.directPic.slice() : senseSide.resistivePic.slice();
        var switchPower = railSide.directPower || railSide.resistivePower;
        var pullPower = senseSide.resistivePower || senseSide.directPower;

        var pressedLevel = 1;
        var idleLevel = 0;

        if (switchPower === 'GND') {
          pressedLevel = 0;
          idleLevel = 1; // Pull-up (basılı = 0, serbest = 1)
        } else if (switchPower === '+5V') {
          pressedLevel = 1;
          idleLevel = 0; // Pull-down (basılı = 1, serbest = 0)
        } else if (pullPower === '+5V') {
          pressedLevel = 0;
          idleLevel = 1;
        } else {
          pressedLevel = 1;
          idleLevel = 0;
        }

        var btnDesc = {
          id: comp.id,
          pins: sensePins,
          pressedLevel: pressedLevel,
          idleLevel: idleLevel,
          polarity: pressedLevel === 1 ? 'pull-down' : 'pull-up',
          pressed: false
        };
        buttons.push(btnDesc);
        buttonById[comp.id] = btnDesc;
        buttonById[comp.id.toUpperCase()] = btnDesc;
      } else if (comp.type === 'sevenseg') {
        var segPinMap = {};
        for (var si = 0; si < SEG_KEYS.length; si++) {
          var sk = SEG_KEYS[si];
          var st = traceNode('COMP:' + comp.id + ':' + sk);
          segPinMap[sk] = st.anyPic || null;
        }
        var comTrace = traceNode('COMP:' + comp.id + ':com');
        var comPower = comTrace.anyPower || comp.commonHint || null;
        if (!comPower) {
          var rawText = (comp.label + ' ' + comp.value + ' ' + str(comp.raw && comp.raw.common)).toLowerCase();
          if (rawText.indexOf('anode') >= 0 || rawText.indexOf('anot') >= 0 || rawText === 'ca') {
            comPower = '+5V';
          } else {
            comPower = 'GND';
          }
        }
        var bcdHint = (str(comp.raw && comp.raw.mode).toLowerCase() === 'bcd') ||
          (comp.value.toLowerCase().indexOf('bcd') >= 0) ||
          (comp.label.toLowerCase().indexOf('bcd') >= 0) ||
          (str(comp.raw && comp.raw.type).toLowerCase().indexOf('bcd') >= 0);
        var onlyAbcdConnected = !!(segPinMap.a && segPinMap.b && segPinMap.c && segPinMap.d &&
          !segPinMap.e && !segPinMap.f && !segPinMap.g);
        sevenSegs.push({
          id: comp.id,
          segments: segPinMap,
          commonPic: comTrace.anyPic || null,
          commonAnode: comPower === '+5V',
          activeHigh: comPower !== '+5V',
          bcdMode: bcdHint || onlyAbcdConnected
        });
      } else if (comp.type === 'lcd16x2') {
        var rsTrace = traceNode('COMP:' + comp.id + ':4');
        var enTrace = traceNode('COMP:' + comp.id + ':6');
        var d4Trace = traceNode('COMP:' + comp.id + ':11');
        var d5Trace = traceNode('COMP:' + comp.id + ':12');
        var d6Trace = traceNode('COMP:' + comp.id + ':13');
        var d7Trace = traceNode('COMP:' + comp.id + ':14');
        var lcdDesc = {
          id: comp.id,
          rsPin: rsTrace.anyPic,
          enPin: enTrace.anyPic,
          dataPins: [d4Trace.anyPic, d5Trace.anyPic, d6Trace.anyPic, d7Trace.anyPic],
          lines: [BLANK_LCD_LINE, BLANK_LCD_LINE],
          cursorRow: 0,
          cursorCol: 0,
          displayOn: true
        };
        lcds.push(lcdDesc);
        lcdById[comp.id] = lcdDesc;
      } else if (comp.type === 'buzzer') {
        var bz1 = traceNode('COMP:' + comp.id + ':1');
        var bz2 = traceNode('COMP:' + comp.id + ':2');
        var bzPic = bz1.anyPic || bz2.anyPic || null;
        buzzers.push({
          id: comp.id,
          picPin: bzPic
        });
      } else if (comp.type === 'potentiometer') {
        var wTrace = traceNode('COMP:' + comp.id + ':2');
        var p1Trace = traceNode('COMP:' + comp.id + ':1');
        var p3Trace = traceNode('COMP:' + comp.id + ':3');
        var potPic = wTrace.anyPic || p1Trace.anyPic || p3Trace.anyPic || null;
        var pInfo = potPic ? PIC_BY_NAME[potPic] : null;
        var potDesc = {
          id: comp.id,
          picPin: potPic,
          analogChannel: pInfo && pInfo.an != null ? pInfo.an : null,
          value01: 0.5
        };
        potentiometers.push(potDesc);
        potById[comp.id] = potDesc;
        potById[comp.id.toUpperCase()] = potDesc;
      } else if (comp.type === 'dcmotor') {
        var dcCh1 = findL293Out('COMP:' + comp.id + ':1');
        var dcCh2 = findL293Out('COMP:' + comp.id + ':2');
        var dcTr1 = traceNode('COMP:' + comp.id + ':1');
        var dcTr2 = traceNode('COMP:' + comp.id + ':2');
        motors.push({
          id: comp.id,
          kind: 'dc',
          driverId: (dcCh1 && dcCh1.driverId) || (dcCh2 && dcCh2.driverId) || null,
          en: dcCh1 ? dcCh1.en : (dcCh2 ? dcCh2.en : null),
          in1: dcCh1 ? dcCh1['in'] : toSignalRef(dcTr1),
          in2: dcCh2 ? dcCh2['in'] : toSignalRef(dcTr2)
        });
      } else if (comp.type === 'stepmotor') {
        var coilKeys = ['a', 'b', 'c', 'd'];
        var coils = {};
        var stepDrvId = null;
        for (var cki = 0; cki < coilKeys.length; cki++) {
          var ck = coilKeys[cki];
          var stCh = findL293Out('COMP:' + comp.id + ':' + ck);
          if (stCh) {
            if (!stepDrvId) stepDrvId = stCh.driverId;
            coils[ck] = { en: stCh.en, 'in': stCh['in'] };
          } else {
            coils[ck] = { en: null, 'in': toSignalRef(traceNode('COMP:' + comp.id + ':' + ck)) };
          }
        }
        motors.push({
          id: comp.id,
          kind: 'step',
          driverId: stepDrvId,
          coils: coils,
          angle: 0,
          stepIdx: 0
        });
      }
    }

    function selectTargetLcds(pinHints) {
      if (lcds.length <= 1 || !pinHints || !pinHints.rs) return lcds;
      var matched = [];
      for (var i = 0; i < lcds.length; i++) {
        if (lcds[i].rsPin === pinHints.rs) matched.push(lcds[i]);
      }
      return matched.length ? matched : lcds;
    }

    function writeCharsToLcd(lcd, row, col, text) {
      if (row < 0 || row > 1 || !text) return;
      var chars = lcd.lines[row].split('');
      var c = col;
      for (var i = 0; i < text.length; i++) {
        if (c >= 0 && c < 16) {
          chars[c] = text.charAt(i);
        }
        c++;
      }
      lcd.lines[row] = chars.join('');
      lcd.cursorRow = row;
      lcd.cursorCol = clamp(c, 0, 16);
    }

    return {
      getMetadata: function () {
        return {
          leds: leds,
          buttons: buttons,
          sevenSegs: sevenSegs,
          lcds: lcds,
          buzzers: buzzers,
          potentiometers: potentiometers,
          l293ds: l293ds,
          motors: motors
        };
      },

      setButton: function (compId, pressed) {
        var key = str(compId);
        var b = buttonById[key] || buttonById[key.toUpperCase()];
        if (!b && !key && buttons.length === 1) b = buttons[0];
        if (!b) return false;
        b.pressed = !!pressed;
        return true;
      },

      getButton: function (compId) {
        var key = str(compId);
        var b = buttonById[key] || buttonById[key.toUpperCase()];
        return b ? b.pressed : false;
      },

      setPotentiometer: function (compId, val01) {
        var key = str(compId);
        var p = potById[key] || potById[key.toUpperCase()];
        if (!p && (!key || potentiometers.length === 1) && potentiometers.length === 1 && !potById[key]) {
          if (!key) p = potentiometers[0];
        }
        if (!p) return false;
        p.value01 = clamp(val01, 0, 1);
        return true;
      },

      getPotentiometer: function (compId) {
        var key = str(compId);
        var p = potById[key] || potById[key.toUpperCase()];
        return p ? p.value01 : 0;
      },

      readDigitalPin: function (pinRef) {
        var info = PIC_BY_NAME[pinRef] || resolvePicPinInfo(pinRef);
        if (!info || !info.port) return 0;
        var pinName = info.name;

        // 1) Pin üzerinde basılı veya bağlı buton var mı?
        var matchedBtns = [];
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].pins.indexOf(pinName) >= 0) {
            matchedBtns.push(buttons[i]);
          }
        }
        if (matchedBtns.length > 0) {
          for (var j = 0; j < matchedBtns.length; j++) {
            if (matchedBtns[j].pressed) return matchedBtns[j].pressedLevel;
          }
          return matchedBtns[0].idleLevel;
        }

        // 2) Doğrudan veya pull direnci ile güç rayına bağlı mı?
        var tr = traceNode('PIC:' + pinName);
        if (tr.anyPower === '+5V') return 1;
        if (tr.anyPower === 'GND') return 0;
        return 0;
      },

      readAnalogChannel: function (channel) {
        var ch = Math.trunc(Number(channel) || 0);
        for (var i = 0; i < potentiometers.length; i++) {
          if (potentiometers[i].analogChannel === ch) {
            return clamp(Math.round(potentiometers[i].value01 * 1023), 0, 1023);
          }
        }
        // Kanal adına göre doğrudan ray kontrolü
        var pinName = AN_TO_PIN_NAME[ch];
        if (pinName) {
          var tr = traceNode('PIC:' + pinName);
          if (tr.directPower === '+5V') return 1023;
          if (tr.directPower === 'GND') return 0;
        }
        return 0;
      },

      resetOutputs: function () {
        for (var i = 0; i < lcds.length; i++) {
          lcds[i].lines = [BLANK_LCD_LINE, BLANK_LCD_LINE];
          lcds[i].cursorRow = 0;
          lcds[i].cursorCol = 0;
          lcds[i].displayOn = true;
        }
        for (var mi = 0; mi < motors.length; mi++) {
          if (motors[mi].kind === 'step') {
            motors[mi].angle = 0;
            motors[mi].stepIdx = 0;
          }
        }
      },

      lcdInit: function (pinHints) {
        var targets = selectTargetLcds(pinHints);
        for (var i = 0; i < targets.length; i++) {
          targets[i].lines = [BLANK_LCD_LINE, BLANK_LCD_LINE];
          targets[i].cursorRow = 0;
          targets[i].cursorCol = 0;
          targets[i].displayOn = true;
        }
      },

      lcdCmd: function (cmdByte, pinHints) {
        var cmd = (Number(cmdByte) || 0) & 0xFF;
        var targets = selectTargetLcds(pinHints);
        for (var i = 0; i < targets.length; i++) {
          var lcd = targets[i];
          if (cmd === 0x01) {
            lcd.lines = [BLANK_LCD_LINE, BLANK_LCD_LINE];
            lcd.cursorRow = 0;
            lcd.cursorCol = 0;
          } else if (cmd === 0x02) {
            lcd.cursorRow = 0;
            lcd.cursorCol = 0;
          } else if (cmd === 0x08) {
            lcd.displayOn = false;
          } else if (cmd === 0x0C || cmd === 0x0E || cmd === 0x0F) {
            lcd.displayOn = true;
          } else if (cmd === 0x10) {
            lcd.cursorCol = Math.max(0, lcd.cursorCol - 1);
          } else if (cmd === 0x14) {
            lcd.cursorCol = Math.min(15, lcd.cursorCol + 1);
          } else if (cmd === 0x18) {
            lcd.lines[0] = lcd.lines[0].slice(1) + ' ';
            lcd.lines[1] = lcd.lines[1].slice(1) + ' ';
          } else if (cmd === 0x1C) {
            lcd.lines[0] = ' ' + lcd.lines[0].slice(0, 15);
            lcd.lines[1] = ' ' + lcd.lines[1].slice(0, 15);
          } else if (cmd >= 0x80 && cmd < 0xA0) {
            lcd.cursorRow = 0;
            lcd.cursorCol = clamp(cmd - 0x80, 0, 15);
          } else if (cmd >= 0xC0 && cmd < 0xE0) {
            lcd.cursorRow = 1;
            lcd.cursorCol = clamp(cmd - 0xC0, 0, 15);
          }
        }
      },

      lcdOut: function (row1Based, col1Based, text, pinHints) {
        var r = clamp((Math.trunc(Number(row1Based)) || 1) - 1, 0, 1);
        var c = (Math.trunc(Number(col1Based)) || 1) - 1;
        var targets = selectTargetLcds(pinHints);
        for (var i = 0; i < targets.length; i++) {
          writeCharsToLcd(targets[i], r, c, text);
        }
      },

      lcdOutCp: function (text, pinHints) {
        var targets = selectTargetLcds(pinHints);
        for (var i = 0; i < targets.length; i++) {
          writeCharsToLcd(targets[i], targets[i].cursorRow, targets[i].cursorCol, text);
        }
      },

      evaluateSnapshot: function (getPinDrivenLevel, running, getPinPwmDuty) {
        var ledSnap = {};
        var segSnap = {};
        var lcdSnap = {};
        var buzSnap = {};
        var motorSnap = {};

        function evalLogicRef(ref) {
          if (!ref) return 0;
          if (ref.pic) {
            var lv = getPinDrivenLevel(ref.pic);
            if (lv !== null) return lv ? 1 : 0;
          }
          return ref.power === '+5V' ? 1 : 0;
        }

        function evalDriveRef(ref) {
          if (!ref) return 0;
          if (ref.pic) {
            if (getPinPwmDuty) {
              var pd = getPinPwmDuty(ref.pic);
              if (pd !== null && pd !== undefined) return clamp(pd, 0, 1);
            }
            var lv = getPinDrivenLevel(ref.pic);
            if (lv !== null) return lv ? 1 : 0;
          }
          return ref.power === '+5V' ? 1 : 0;
        }

        function evalEnableRef(ref) {
          if (!ref) return 1;
          if (ref.pic) {
            if (getPinPwmDuty) {
              var pd = getPinPwmDuty(ref.pic);
              if (pd !== null && pd !== undefined) return clamp(pd, 0, 1);
            }
            var lv = getPinDrivenLevel(ref.pic);
            if (lv !== null) return lv ? 1 : 0;
            return ref.power === '+5V' ? 1 : 0;
          }
          if (ref.power === '+5V') return 1;
          if (ref.power === 'GND') return 0;
          return 1;
        }

        for (var li = 0; li < leds.length; li++) {
          var l = leds[li];
          if (!running) {
            ledSnap[l.id] = 0;
          } else if (l.alwaysOn) {
            ledSnap[l.id] = 1;
          } else if (l.anodePic && l.cathodePic) {
            var aLvl = getPinDrivenLevel(l.anodePic);
            var kLvl = getPinDrivenLevel(l.cathodePic);
            ledSnap[l.id] = (aLvl === 1 && kLvl === 0) ? 1 : 0;
          } else if (l.picPin) {
            var pLvl = getPinDrivenLevel(l.picPin);
            if (pLvl === null) {
              ledSnap[l.id] = 0;
            } else {
              ledSnap[l.id] = l.activeHigh ? (pLvl === 1 ? 1 : 0) : (pLvl === 0 ? 1 : 0);
            }
          } else {
            ledSnap[l.id] = 0;
          }
        }

        for (var si = 0; si < sevenSegs.length; si++) {
          var s = sevenSegs[si];
          var segObj = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, dp: 0 };
          if (running) {
            var digitEnabled = true;
            if (s.commonPic) {
              var comLvl = getPinDrivenLevel(s.commonPic);
              digitEnabled = s.commonAnode ? (comLvl === 1) : (comLvl === 0);
            }
            if (digitEnabled) {
              if (s.bcdMode) {
                var bitA = (s.segments.a && getPinDrivenLevel(s.segments.a) === 1) ? 1 : 0;
                var bitB = (s.segments.b && getPinDrivenLevel(s.segments.b) === 1) ? 1 : 0;
                var bitC = (s.segments.c && getPinDrivenLevel(s.segments.c) === 1) ? 1 : 0;
                var bitD = (s.segments.d && getPinDrivenLevel(s.segments.d) === 1) ? 1 : 0;
                var bcdVal = bitA | (bitB << 1) | (bitC << 2) | (bitD << 3);
                var bcdMask = BCD_SEG_MASK[bcdVal & 0x0F] || 0;
                segObj.a = (bcdMask >> 0) & 1;
                segObj.b = (bcdMask >> 1) & 1;
                segObj.c = (bcdMask >> 2) & 1;
                segObj.d = (bcdMask >> 3) & 1;
                segObj.e = (bcdMask >> 4) & 1;
                segObj.f = (bcdMask >> 5) & 1;
                segObj.g = (bcdMask >> 6) & 1;
                if (s.segments.dp) {
                  var dpLvl = getPinDrivenLevel(s.segments.dp);
                  segObj.dp = dpLvl === 1 ? 1 : 0;
                }
              } else {
                for (var k = 0; k < SEG_KEYS.length; k++) {
                  var sk = SEG_KEYS[k];
                  var sp = s.segments[sk];
                  if (!sp) continue;
                  var sLvl = getPinDrivenLevel(sp);
                  if (sLvl === null) {
                    segObj[sk] = 0;
                  } else {
                    segObj[sk] = s.activeHigh ? (sLvl === 1 ? 1 : 0) : (sLvl === 0 ? 1 : 0);
                  }
                }
              }
            }
          }
          segSnap[s.id] = segObj;
        }

        for (var di = 0; di < lcds.length; di++) {
          var d = lcds[di];
          if (!running || !d.displayOn) {
            lcdSnap[d.id] = [BLANK_LCD_LINE, BLANK_LCD_LINE];
          } else {
            lcdSnap[d.id] = [d.lines[0], d.lines[1]];
          }
        }

        for (var zi = 0; zi < buzzers.length; zi++) {
          var z = buzzers[zi];
          if (!running || !z.picPin) {
            buzSnap[z.id] = false;
          } else {
            buzSnap[z.id] = getPinDrivenLevel(z.picPin) === 1;
          }
        }

        for (var mti = 0; mti < motors.length; mti++) {
          var m = motors[mti];
          if (m.kind === 'dc') {
            var spd = 0;
            if (running) {
              var enDuty = evalEnableRef(m.en);
              var in1Val = evalDriveRef(m.in1);
              var in2Val = evalDriveRef(m.in2);
              spd = enDuty * (in1Val - in2Val);
              if (Math.abs(spd) < 1e-9) spd = 0;
            }
            motorSnap[m.id] = { id: m.id, kind: 'dc', speed: spd };
          } else if (m.kind === 'step') {
            if (!running) {
              motorSnap[m.id] = { id: m.id, kind: 'step', angle: 0 };
            } else {
              var ca = (evalEnableRef(m.coils.a.en) > 0 && evalLogicRef(m.coils.a['in']) === 1) ? 1 : 0;
              var cb = (evalEnableRef(m.coils.b.en) > 0 && evalLogicRef(m.coils.b['in']) === 1) ? 1 : 0;
              var cc = (evalEnableRef(m.coils.c.en) > 0 && evalLogicRef(m.coils.c['in']) === 1) ? 1 : 0;
              var cd = (evalEnableRef(m.coils.d.en) > 0 && evalLogicRef(m.coils.d['in']) === 1) ? 1 : 0;
              var vx = ca - cc;
              var vy = cb - cd;
              var targetIdx = -1;
              if (vx === 1 && vy === 0) targetIdx = 0;
              else if (vx === 1 && vy === 1) targetIdx = 1;
              else if (vx === 0 && vy === 1) targetIdx = 2;
              else if (vx === -1 && vy === 1) targetIdx = 3;
              else if (vx === -1 && vy === 0) targetIdx = 4;
              else if (vx === -1 && vy === -1) targetIdx = 5;
              else if (vx === 0 && vy === -1) targetIdx = 6;
              else if (vx === 1 && vy === -1) targetIdx = 7;

              if (targetIdx >= 0 && targetIdx !== m.stepIdx) {
                var diff = targetIdx - m.stepIdx;
                if (diff > 4) diff -= 8;
                else if (diff < -4) diff += 8;
                m.stepIdx = targetIdx;
                m.angle += diff * (Math.PI / 4);
              }
              motorSnap[m.id] = { id: m.id, kind: 'step', angle: m.angle };
            }
          }
        }

        return {
          running: !!running,
          leds: ledSnap,
          sevenSegs: segSnap,
          lcds: lcdSnap,
          buzzers: buzSnap,
          motors: motorSnap
        };
      }
    };
  }

  /* =========================================================
   * 3) KATMAN 2 — MikroCRuntime (mikroC → Güvenli Async JS)
   * ========================================================= */

  function SimAbortError() {
    this.name = 'SimAbortError';
    this.message = 'Simülasyon durduruldu.';
  }
  SimAbortError.prototype = Object.create(Error.prototype);

  var BUILTIN_MACROS = {
    _LCD_CLEAR: [{ type: 'num', value: '1', line: 0 }],
    _LCD_RETURN_HOME: [{ type: 'num', value: '2', line: 0 }],
    _LCD_TURN_OFF: [{ type: 'num', value: '8', line: 0 }],
    _LCD_TURN_ON: [{ type: 'num', value: '12', line: 0 }],
    _LCD_CURSOR_OFF: [{ type: 'num', value: '12', line: 0 }],
    _LCD_UNDERLINE_ON: [{ type: 'num', value: '14', line: 0 }],
    _LCD_BLINK_CURSOR_ON: [{ type: 'num', value: '15', line: 0 }],
    _LCD_MOVE_CURSOR_LEFT: [{ type: 'num', value: '16', line: 0 }],
    _LCD_MOVE_CURSOR_RIGHT: [{ type: 'num', value: '20', line: 0 }],
    _LCD_SHIFT_LEFT: [{ type: 'num', value: '24', line: 0 }],
    _LCD_SHIFT_RIGHT: [{ type: 'num', value: '28', line: 0 }],
    _LCD_FIRST_ROW: [{ type: 'num', value: '128', line: 0 }],
    _LCD_SECOND_ROW: [{ type: 'num', value: '192', line: 0 }],
    _LCD_THIRD_ROW: [{ type: 'num', value: '148', line: 0 }],
    _LCD_FOURTH_ROW: [{ type: 'num', value: '212', line: 0 }],
    TRUE: [{ type: 'num', value: '1', line: 0 }],
    FALSE: [{ type: 'num', value: '0', line: 0 }],
    HIGH: [{ type: 'num', value: '1', line: 0 }],
    LOW: [{ type: 'num', value: '0', line: 0 }]
  };

  var C_TYPE_WORDS = {
    'void': true, 'char': true, 'short': true, 'int': true, 'long': true,
    'float': true, 'double': true, 'signed': true, 'unsigned': true,
    'const': true, 'volatile': true, 'static': true, 'extern': true,
    'register': true, 'auto': true, 'code': true, 'data': true, 'bit': true,
    'bool': true, 'uint8_t': true, 'uint16_t': true, 'uint32_t': true,
    'int8_t': true, 'int16_t': true, 'int32_t': true
  };

  var FORBIDDEN_IDENTS = {
    constructor: true, __proto__: true, prototype: true,
    eval: true, Function: true, importScripts: true
  };

  var BASE_REGISTERS = {
    PORTA: true, PORTB: true, PORTC: true, PORTD: true, PORTE: true,
    LATA: true, LATB: true, LATC: true, LATD: true, LATE: true,
    TRISA: true, TRISB: true, TRISC: true, TRISD: true, TRISE: true,
    ANSEL: true, ANSELH: true, ADCON0: true, ADCON1: true,
    CMCON: true, CM1CON0: true, CM2CON0: true, INTCON: true,
    OPTION_REG: true, WPUB: true, IOCB: true, OSCCON: true,
    T1CON: true, T2CON: true, CCP1CON: true, CCP2CON: true,
    CCPR1L: true, CCPR2L: true, PR2: true, TMR0: true, TMR1L: true, TMR1H: true, TMR2: true
  };

  var SFR_NAMED_BITS = {
    INTCON: {
      GIE: 7, PEIE: 6, T0IE: 5, TMR0IE: 5, INTE: 4, RBIE: 3,
      T0IF: 2, TMR0IF: 2, INTF: 1, RBIF: 0
    },
    OPTION_REG: {
      RBPU: 7, NOT_RBPU: 7, INTEDG: 6, T0CS: 5, T0SE: 4, PSA: 3,
      PS2: 2, PS1: 1, PS0: 0
    },
    T1CON: { TMR1ON: 0, TMR1CS: 1 },
    T2CON: { TMR2ON: 2 }
  };

  var SFR_BIT_ALIASES = {};

  (function addBitRegisterNames() {
    for (var pi = 0; pi < PORTS.length; pi++) {
      var p = PORTS[pi];
      var maxB = p === 'E' ? 4 : 8;
      for (var b = 0; b < maxB; b++) {
        BASE_REGISTERS['R' + p + b + '_bit'] = true;
        BASE_REGISTERS['TRIS' + p + b + '_bit'] = true;
        BASE_REGISTERS['LAT' + p + b + '_bit'] = true;
      }
    }
    var sfrNames = Object.keys(SFR_NAMED_BITS);
    for (var si = 0; si < sfrNames.length; si++) {
      var sReg = sfrNames[si];
      var bMap = SFR_NAMED_BITS[sReg];
      var bKeys = Object.keys(bMap);
      for (var bi = 0; bi < bKeys.length; bi++) {
        var bName = bKeys[bi] + '_bit';
        BASE_REGISTERS[bName] = true;
        SFR_BIT_ALIASES[bName] = { reg: sReg, bit: bMap[bKeys[bi]] };
      }
    }
  })();

  var BUILTIN_FUNCS = {
    delay_ms: { name: 'Delay_ms', async: true },
    vdelay_ms: { name: 'Delay_ms', async: true },
    delay_us: { name: 'Delay_us', async: true },
    delay_1sec: { name: 'Delay_1sec', async: true },
    delay_100ms: { name: 'Delay_100ms', async: true },
    button: { name: 'Button', async: true },
    adc_init: { name: 'ADC_Init', async: false },
    adc_read: { name: 'ADC_Read', async: true },
    adc_get_sample: { name: 'ADC_Read', async: true },
    pwm1_init: { name: 'PWM1_Init', async: false },
    pwm1_start: { name: 'PWM1_Start', async: false },
    pwm1_stop: { name: 'PWM1_Stop', async: false },
    pwm1_set_duty: { name: 'PWM1_Set_Duty', async: false },
    pwm2_init: { name: 'PWM2_Init', async: false },
    pwm2_start: { name: 'PWM2_Start', async: false },
    pwm2_stop: { name: 'PWM2_Stop', async: false },
    pwm2_set_duty: { name: 'PWM2_Set_Duty', async: false },
    lcd_init: { name: 'Lcd_Init', async: false },
    lcd_cmd: { name: 'Lcd_Cmd', async: false },
    lcd_out: { name: 'Lcd_Out', async: false },
    lcd_out_cp: { name: 'Lcd_Out_Cp', async: false },
    lcd_chr: { name: 'Lcd_Chr', async: false },
    lcd_chr_cp: { name: 'Lcd_Chr_Cp', async: false },
    inttostr: { name: 'IntToStr', async: false },
    bytetostr: { name: 'ByteToStr', async: false },
    wordtostr: { name: 'WordToStr', async: false },
    shorttostr: { name: 'ShortToStr', async: false },
    longtostr: { name: 'LongToStr', async: false },
    longwordtostr: { name: 'LongWordToStr', async: false },
    floattostr: { name: 'FloatToStr', async: false },
    ltrim: { name: 'Ltrim', async: false },
    rtrim: { name: 'Rtrim', async: false },
    dec2bcd: { name: 'Dec2Bcd', async: false },
    bcd2dec: { name: 'Bcd2Dec', async: false },
    sound_init: { name: 'Sound_Init', async: false },
    sound_play: { name: 'Sound_Play', async: true }
  };

  function syntaxError(line, msg) {
    var prefix = line > 0 ? ('Satır ' + line + ': ') : '';
    return new Error('mikroC Sözdizimi Hatası — ' + prefix + msg);
  }

  function unescapeCharCode(raw, line) {
    if (!raw) throw syntaxError(line, 'Boş karakter sabiti (\'\').');
    if (raw.charAt(0) !== '\\') return raw.charCodeAt(0) & 0xFF;
    var c = raw.charAt(1);
    if (c === '0') return 0;
    if (c === 'n') return 10;
    if (c === 'r') return 13;
    if (c === 't') return 9;
    if (c === '\\') return 92;
    if (c === '\'') return 39;
    if (c === '"') return 34;
    if (c === 'x' || c === 'X') {
      var hex = parseInt(raw.slice(2), 16);
      return isFinite(hex) ? (hex & 0xFF) : 0;
    }
    return c.charCodeAt(0) & 0xFF;
  }

  function tokenizeFragment(src, startLine) {
    var tokens = [];
    var i = 0;
    var n = src.length;
    var line = startLine || 1;

    while (i < n) {
      var ch = src.charAt(i);

      if (ch === '\n') { line++; i++; continue; }
      if (ch === '\r' || ch === ' ' || ch === '\t' || ch === '\f') { i++; continue; }

      // Yorumlar
      if (ch === '/' && src.charAt(i + 1) === '/') {
        i += 2;
        while (i < n && src.charAt(i) !== '\n') i++;
        continue;
      }
      if (ch === '/' && src.charAt(i + 1) === '*') {
        var cStart = line;
        i += 2;
        var closed = false;
        while (i < n) {
          if (src.charAt(i) === '\n') line++;
          if (src.charAt(i) === '*' && src.charAt(i + 1) === '/') {
            i += 2;
            closed = true;
            break;
          }
          i++;
        }
        if (!closed) throw syntaxError(cStart, 'Kapatılmamış /* ... */ yorum bloğu.');
        continue;
      }

      // String sabiti
      if (ch === '"') {
        var sLine = line;
        var rawStr = '"';
        i++;
        while (i < n && src.charAt(i) !== '"') {
          var sc = src.charAt(i);
          if (sc === '\n') throw syntaxError(sLine, 'Kapatılmamış metin sabiti (").');
          if (sc === '\\') {
            rawStr += sc + (src.charAt(i + 1) || '');
            i += 2;
          } else {
            rawStr += sc;
            i++;
          }
        }
        if (i >= n) throw syntaxError(sLine, 'Kapatılmamış metin sabiti (").');
        rawStr += '"';
        i++;
        tokens.push({ type: 'str', value: rawStr, line: sLine });
        continue;
      }

      // Karakter sabiti ('A' -> 65)
      if (ch === '\'') {
        var cLine = line;
        var inner = '';
        i++;
        while (i < n && src.charAt(i) !== '\'') {
          if (src.charAt(i) === '\n') throw syntaxError(cLine, 'Kapatılmamış karakter sabiti (\').');
          if (src.charAt(i) === '\\') {
            inner += src.slice(i, i + 4);
            i += 2;
            while (i < n && src.charAt(i) !== '\'' && inner.charAt(1) === 'x' && /[0-9a-fA-F]/.test(src.charAt(i))) {
              i++;
            }
            if (inner.charAt(1) !== 'x' && inner.charAt(1) !== 'X') inner = inner.slice(0, 2);
          } else {
            inner += src.charAt(i);
            i++;
          }
        }
        if (i >= n) throw syntaxError(cLine, 'Kapatılmamış karakter sabiti (\').');
        i++;
        tokens.push({ type: 'num', value: String(unescapeCharCode(inner, cLine)), isFloat: false, line: cLine });
        continue;
      }

      // Sayı sabitleri
      if ((ch >= '0' && ch <= '9') || (ch === '.' && src.charAt(i + 1) >= '0' && src.charAt(i + 1) <= '9')) {
        var start = i;
        var isFloat = false;
        if (ch === '0' && (src.charAt(i + 1) === 'x' || src.charAt(i + 1) === 'X')) {
          i += 2;
          while (i < n && /[0-9a-fA-F]/.test(src.charAt(i))) i++;
        } else if (ch === '0' && (src.charAt(i + 1) === 'b' || src.charAt(i + 1) === 'B')) {
          i += 2;
          while (i < n && (src.charAt(i) === '0' || src.charAt(i) === '1')) i++;
        } else {
          while (i < n && src.charAt(i) >= '0' && src.charAt(i) <= '9') i++;
          if (src.charAt(i) === '.') {
            isFloat = true;
            i++;
            while (i < n && src.charAt(i) >= '0' && src.charAt(i) <= '9') i++;
          }
          if (src.charAt(i) === 'e' || src.charAt(i) === 'E') {
            isFloat = true;
            i++;
            if (src.charAt(i) === '+' || src.charAt(i) === '-') i++;
            while (i < n && src.charAt(i) >= '0' && src.charAt(i) <= '9') i++;
          }
        }
        var numRaw = src.slice(start, i);
        // C sayısal soneklerini (U, L, UL, F) temizle
        while (i < n && /[uUlLfF]/.test(src.charAt(i))) {
          if (src.charAt(i) === 'f' || src.charAt(i) === 'F') isFloat = true;
          i++;
        }
        // Strict mode'da '00', '08' gibi başı sıfırlı tamsayıları normalize et
        if (!isFloat && /^0\d+$/.test(numRaw)) {
          numRaw = /^[0-7]+$/.test(numRaw) ? String(parseInt(numRaw, 8)) : String(parseInt(numRaw, 10));
        }
        tokens.push({ type: 'num', value: numRaw, isFloat: isFloat, line: line });
        continue;
      }

      // Tanımlayıcı
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
        var idStart = i;
        i++;
        while (i < n) {
          var ic = src.charAt(i);
          if ((ic >= 'a' && ic <= 'z') || (ic >= 'A' && ic <= 'Z') || (ic >= '0' && ic <= '9') || ic === '_') i++;
          else break;
        }
        var ident = src.slice(idStart, i);
        if (FORBIDDEN_IDENTS[ident]) {
          throw syntaxError(line, 'Güvenlik kısıtı nedeniyle yasaklı tanımlayıcı: ' + ident);
        }
        tokens.push({ type: 'id', value: ident, line: line });
        continue;
      }

      // 3 ve 2 karakterli operatörler
      var three = src.slice(i, i + 3);
      if (three === '<<=' || three === '>>=') {
        tokens.push({ type: 'op', value: three, line: line });
        i += 3;
        continue;
      }
      var two = src.slice(i, i + 2);
      if (
        two === '==' || two === '!=' || two === '<=' || two === '>=' ||
        two === '&&' || two === '||' || two === '<<' || two === '>>' ||
        two === '++' || two === '--' || two === '+=' || two === '-=' ||
        two === '*=' || two === '/=' || two === '%=' || two === '&=' ||
        two === '|=' || two === '^='
      ) {
        tokens.push({ type: 'op', value: two, line: line });
        i += 2;
        continue;
      }

      // Tek karakterli operatör / noktalama
      if ('+-*/%&|^~!=<>?:.,;(){}[]'.indexOf(ch) >= 0) {
        tokens.push({ type: 'op', value: ch, line: line });
        i++;
        continue;
      }

      throw syntaxError(line, 'Beklenmeyen karakter: "' + ch + '"');
    }

    return tokens;
  }

  function preprocessAndTokenize(rawSource) {
    var src = String(rawSource == null ? '' : rawSource).replace(/\r\n?/g, '\n');
    // Ters eğik çizgi ile satır birleştirme (\\\n)
    src = src.replace(/\\\n/g, ' ');

    // Blok yorumları satır sayılarını bozmadan boşluğa çevir
    src = src.replace(/\/\*[\s\S]*?\*\//g, function (m) {
      return m.replace(/[^\n]/g, ' ');
    });

    var lines = src.split('\n');
    var macros = {};
    var k;
    for (k in BUILTIN_MACROS) {
      if (Object.prototype.hasOwnProperty.call(BUILTIN_MACROS, k)) {
        macros[k] = { params: null, body: BUILTIN_MACROS[k] };
      }
    }

    var condStack = [];
    var outTokens = [];

    function isActive() {
      for (var ci = 0; ci < condStack.length; ci++) {
        if (!condStack[ci].active) return false;
      }
      return true;
    }

    for (var li = 0; li < lines.length; li++) {
      var lineNo = li + 1;
      var lineStr = lines[li];
      var trimmed = lineStr.replace(/\/\/.*$/, '').trim();

      if (trimmed.charAt(0) === '#') {
        var dirMatch = /^#\s*([A-Za-z_]+)\s*(.*)$/.exec(trimmed);
        if (!dirMatch) continue;
        var dir = dirMatch[1].toLowerCase();
        var rest = dirMatch[2].trim();

        if (dir === 'ifdef' || dir === 'ifndef') {
          var sym = rest.split(/\s+/)[0];
          var exists = Object.prototype.hasOwnProperty.call(macros, sym);
          var cond = dir === 'ifdef' ? exists : !exists;
          condStack.push({ active: isActive() && cond, seenTrue: cond });
          continue;
        }
        if (dir === 'else') {
          if (condStack.length > 0) {
            var top = condStack[condStack.length - 1];
            var parentActive = condStack.length > 1 ? condStack[condStack.length - 2].active : true;
            top.active = parentActive && !top.seenTrue;
            top.seenTrue = true;
          }
          continue;
        }
        if (dir === 'endif') {
          if (condStack.length > 0) condStack.pop();
          continue;
        }

        if (!isActive()) continue;

        if (dir === 'define') {
          var fnMacro = /^([A-Za-z_][A-Za-z0-9_]*)\(([^)]*)\)\s*(.*)$/.exec(rest);
          var objMacro = !fnMacro && /^([A-Za-z_][A-Za-z0-9_]*)(?:\s+(.*))?$/.exec(rest);
          if (fnMacro) {
            var mName = fnMacro[1];
            var pRaw = fnMacro[2].trim();
            var params = pRaw ? pRaw.split(',').map(function (s) { return s.trim(); }) : [];
            macros[mName] = { params: params, body: tokenizeFragment(fnMacro[3] || '', lineNo) };
          } else if (objMacro) {
            macros[objMacro[1]] = { params: null, body: tokenizeFragment(objMacro[2] || '1', lineNo) };
          }
        } else if (dir === 'undef') {
          var uSym = rest.split(/\s+/)[0];
          delete macros[uSym];
        }
        continue;
      }

      if (!isActive()) continue;
      var lineToks = tokenizeFragment(lineStr, lineNo);
      for (var ti = 0; ti < lineToks.length; ti++) {
        outTokens.push(lineToks[ti]);
      }
    }

    return expandMacros(outTokens, macros, 0);
  }

  function expandMacros(tokens, macros, depth) {
    if (depth > 16) return tokens;
    var out = [];
    var changed = false;
    var i = 0;

    while (i < tokens.length) {
      var tok = tokens[i];
      if (tok.type === 'id' && Object.prototype.hasOwnProperty.call(macros, tok.value)) {
        var def = macros[tok.value];
        if (def.params === null) {
          changed = true;
          for (var bi = 0; bi < def.body.length; bi++) {
            out.push({
              type: def.body[bi].type,
              value: def.body[bi].value,
              isFloat: def.body[bi].isFloat,
              line: tok.line
            });
          }
          i++;
          continue;
        } else if (tokens[i + 1] && tokens[i + 1].value === '(') {
          var args = [];
          var curArg = [];
          var pDepth = 1;
          var j = i + 2;
          while (j < tokens.length && pDepth > 0) {
            var tj = tokens[j];
            if (tj.value === '(') {
              pDepth++;
              curArg.push(tj);
            } else if (tj.value === ')') {
              pDepth--;
              if (pDepth === 0) {
                if (curArg.length > 0 || args.length > 0) args.push(curArg);
                j++;
                break;
              }
              curArg.push(tj);
            } else if (tj.value === ',' && pDepth === 1) {
              args.push(curArg);
              curArg = [];
            } else {
              curArg.push(tj);
            }
            j++;
          }
          changed = true;
          for (var mb = 0; mb < def.body.length; mb++) {
            var bt = def.body[mb];
            var pIdx = bt.type === 'id' ? def.params.indexOf(bt.value) : -1;
            if (pIdx >= 0 && args[pIdx]) {
              for (var ai = 0; ai < args[pIdx].length; ai++) out.push(args[pIdx][ai]);
            } else {
              out.push({ type: bt.type, value: bt.value, isFloat: bt.isFloat, line: tok.line });
            }
          }
          i = j;
          continue;
        }
      }
      out.push(tok);
      i++;
    }

    return changed ? expandMacros(out, macros, depth + 1) : out;
  }

  /**
   * mikroC donanım bit erişimlerini (PORTB.B0, PORTB.F0, sbit X at ..., &PORTB)
   * standart token dizisine normalize eder.
   */
  function normalizeHardwareTokens(rawTokens) {
    // 1) Bitişik C string sabitlerini birleştir ("A" "B" -> "AB")
    var merged = [];
    for (var mi = 0; mi < rawTokens.length; mi++) {
      var cur = rawTokens[mi];
      if (cur.type === 'str' && merged.length > 0 && merged[merged.length - 1].type === 'str') {
        var prev = merged[merged.length - 1];
        prev.value = prev.value.slice(0, -1) + cur.value.slice(1);
      } else {
        merged.push(cur);
      }
    }

    // 2) PORTx.By / PORTx.Fy / TRISx.By / LATx.By noktalı bit erişimlerini tek id yap
    var dotted = [];
    var extraBitDefs = [];
    var di = 0;
    while (di < merged.length) {
      var t0 = merged[di];
      var t1 = merged[di + 1];
      var t2 = merged[di + 2];
      if (t0 && t0.type === 'id' && t1 && t1.value === '.' && t2 && t2.type === 'id') {
        var regUpper = t0.value.toUpperCase();
        var subUpper = t2.value.toUpperCase();
        var bitMatch = /^[BFbf]([0-7])$/.exec(t2.value);
        if (bitMatch) {
          var bitNo = parseInt(bitMatch[1], 10);
          var plMatch = /^(PORT|LAT)([A-E])$/.exec(regUpper);
          var trMatch = /^TRIS([A-E])$/.exec(regUpper);
          if (plMatch) {
            dotted.push({ type: 'id', value: 'R' + plMatch[2] + bitNo + '_bit', line: t0.line });
            di += 3;
            continue;
          }
          if (trMatch) {
            dotted.push({ type: 'id', value: 'TRIS' + trMatch[1] + bitNo + '_bit', line: t0.line });
            di += 3;
            continue;
          }
          if (BASE_REGISTERS[regUpper]) {
            var dynKey = '__REG_' + regUpper + '_' + bitNo;
            extraBitDefs.push({ key: dynKey, reg: regUpper, bit: bitNo });
            dotted.push({ type: 'id', value: dynKey, line: t0.line });
            di += 3;
            continue;
          }
        } else if (SFR_NAMED_BITS[regUpper] && SFR_NAMED_BITS[regUpper][subUpper] !== undefined) {
          var namedBit = SFR_NAMED_BITS[regUpper][subUpper];
          var namedKey = '__REG_' + regUpper + '_' + namedBit;
          extraBitDefs.push({ key: namedKey, reg: regUpper, bit: namedBit });
          dotted.push({ type: 'id', value: namedKey, line: t0.line });
          di += 3;
          continue;
        }
      }
      dotted.push(t0);
      di++;
    }

    // 3) sbit NAME at TARGET; bildirimlerini topla ve &PORTx adreslerini normalize et
    var sbits = [];
    var lcdHints = {};
    var clean = [];
    var i = 0;

    while (i < dotted.length) {
      var tok = dotted[i];

      if (tok.type === 'id' && (tok.value === 'sbit' || tok.value === 'sfr')) {
        if (tok.value === 'sbit') {
          var nameTok = dotted[i + 1];
          var atTok = dotted[i + 2];
          var targetTok = dotted[i + 3];
          var semiTok = dotted[i + 4];
          if (!nameTok || nameTok.type !== 'id' || !atTok || atTok.value.toLowerCase() !== 'at' || !targetTok || targetTok.type !== 'id') {
            throw syntaxError(tok.line, 'Geçersiz sbit tanımı. Örnek: sbit LED at RB0_bit;');
          }
          sbits.push({ name: nameTok.value, target: targetTok.value });
          var pinMatch = /^R([A-E])([0-7])_bit$/i.exec(targetTok.value);
          if (pinMatch) {
            var pCode = 'R' + pinMatch[1].toUpperCase() + pinMatch[2];
            var sUpper = nameTok.value.toUpperCase();
            if (sUpper === 'LCD_RS') lcdHints.rs = pCode;
            else if (sUpper === 'LCD_EN' || sUpper === 'LCD_E') lcdHints.en = pCode;
          }
          i += 4;
          if (semiTok && semiTok.value === ';') i++;
          continue;
        }
        // sfr bildirimini noktalı virgüle kadar atla
        while (i < dotted.length && dotted[i].value !== ';') i++;
        if (i < dotted.length) i++;
        continue;
      }

      // &PORTB / &PORTC -> "B" / "C" (Button ve Sound_Init için)
      if (tok.value === '&' && dotted[i + 1] && dotted[i + 1].type === 'id') {
        var addrMatch = /^(?:PORT|LAT|TRIS)([A-E])$/i.exec(dotted[i + 1].value);
        if (addrMatch) {
          clean.push({ type: 'str', value: '"' + addrMatch[1].toUpperCase() + '"', line: tok.line });
          i += 2;
          continue;
        }
      }

      clean.push(tok);
      i++;
    }

    return {
      tokens: clean,
      sbits: sbits,
      extraBitDefs: extraBitDefs,
      lcdHints: lcdHints
    };
  }

  /**
   * Token dizisini güvenli, kooperatif yield'li async JS koduna derler.
   */
  function compileMikroC(sourceCode) {
    var rawTokens = preprocessAndTokenize(sourceCode);
    var hw = normalizeHardwareTokens(rawTokens);
    var tokens = hw.tokens;

    var regSet = {};
    var k;
    for (k in BASE_REGISTERS) {
      if (Object.prototype.hasOwnProperty.call(BASE_REGISTERS, k)) regSet[k] = true;
    }
    for (var si = 0; si < hw.sbits.length; si++) {
      regSet[hw.sbits[si].name] = true;
    }
    for (var ei = 0; ei < hw.extraBitDefs.length; ei++) {
      regSet[hw.extraBitDefs[ei].key] = true;
    }

    // 1. Geçiş: Kullanıcı tanımlı fonksiyon adlarını önceden bul (ileri çağrılar için)
    var userFuncs = {};
    (function scanFunctionNames() {
      var idx = 0;
      var braceDepth = 0;
      while (idx < tokens.length) {
        var t = tokens[idx];
        if (t.value === '{') { braceDepth++; idx++; continue; }
        if (t.value === '}') { braceDepth = Math.max(0, braceDepth - 1); idx++; continue; }
        if (braceDepth === 0 && t.type === 'id' && C_TYPE_WORDS[t.value]) {
          var scan = idx;
          while (scan < tokens.length && ((tokens[scan].type === 'id' && C_TYPE_WORDS[tokens[scan].value]) || tokens[scan].value === '*')) {
            scan++;
          }
          if (tokens[scan] && tokens[scan].type === 'id' && tokens[scan + 1] && tokens[scan + 1].value === '(') {
            userFuncs[tokens[scan].value] = true;
          }
        }
        idx++;
      }
    })();

    if (!userFuncs.main) {
      throw syntaxError(tokens.length ? tokens[0].line : 1, "mikroC kodunda 'void main()' fonksiyonu bulunamadı.");
    }

    // Kapsam (scope) takibi: değişkenin float mı integer mı olduğunu izler
    var scopes = [{}];
    var staticHoists = [];
    var staticSeq = 0;
    var currentFuncName = '';

    function currentScope() {
      return scopes[scopes.length - 1];
    }
    function pushScope() {
      scopes.push({});
    }
    function popScope() {
      if (scopes.length > 1) scopes.pop();
    }
    function declareVar(name, kind, alias) {
      currentScope()[name] = { kind: kind, alias: alias || name };
    }
    function lookupVar(name) {
      for (var s = scopes.length - 1; s >= 0; s--) {
        if (Object.prototype.hasOwnProperty.call(scopes[s], name)) {
          return scopes[s][name];
        }
      }
      return null;
    }

    var pos = 0;
    function peek(offset) {
      return tokens[pos + (offset || 0)] || null;
    }
    function next() {
      return tokens[pos++] || null;
    }
    function expect(val, errMsg) {
      var t = peek();
      if (!t || t.value !== val) {
        var ln = t ? t.line : (tokens.length ? tokens[tokens.length - 1].line : 1);
        throw syntaxError(ln, errMsg || ('"' + val + '" bekleniyordu' + (t ? (', "' + t.value + '" bulundu.') : '.')));
      }
      pos++;
      return t;
    }

    function isTypeStartAt(index) {
      var t = tokens[index];
      return !!(t && t.type === 'id' && C_TYPE_WORDS[t.value]);
    }

    // Parantez içi ifade C tip dönüşümü mü? Örn: (int)x, (unsigned short)y, (float)z
    function tryReadTypeCast() {
      if (!peek() || peek().value !== '(' || !isTypeStartAt(pos + 1)) return null;
      var save = pos;
      pos++; // '('
      var hasFloat = false;
      var hasUnsignedByte = false;
      var hasShort = false;
      var hasChar = false;
      var hasUnsigned = false;
      while (peek() && ((peek().type === 'id' && C_TYPE_WORDS[peek().value]) || peek().value === '*')) {
        var w = peek().value;
        if (w === 'float' || w === 'double') hasFloat = true;
        if (w === 'unsigned') hasUnsigned = true;
        if (w === 'short') hasShort = true;
        if (w === 'char' || w === 'uint8_t') hasChar = true;
        pos++;
      }
      if (!peek() || peek().value !== ')') {
        pos = save;
        return null;
      }
      pos++; // ')'
      // Sonraki token geçerli bir unary ifade başlangıcı olmalı
      var after = peek();
      if (!after || (after.type !== 'id' && after.type !== 'num' && after.type !== 'str' && '+-~!('.indexOf(after.value) < 0 && after.value !== '++' && after.value !== '--')) {
        pos = save;
        return null;
      }
      if (hasUnsigned && (hasShort || hasChar)) hasUnsignedByte = true;
      return {
        isFloat: hasFloat,
        isU8: hasUnsignedByte || (!hasFloat && hasChar && hasUnsigned)
      };
    }

    function parseTypeSpecifiers() {
      var info = {
        isFloat: false,
        isChar: false,
        isUnsigned: false,
        isShort: false,
        isBit: false,
        isStatic: false,
        pointerCount: 0
      };
      while (peek() && peek().type === 'id' && C_TYPE_WORDS[peek().value]) {
        var kw = next().value;
        if (kw === 'float' || kw === 'double') info.isFloat = true;
        else if (kw === 'char') info.isChar = true;
        else if (kw === 'unsigned') info.isUnsigned = true;
        else if (kw === 'short') info.isShort = true;
        else if (kw === 'bit' || kw === 'bool') info.isBit = true;
        else if (kw === 'static') info.isStatic = true;
        else if (kw === 'uint8_t') { info.isChar = true; info.isUnsigned = true; }
      }
      while (peek() && peek().value === '*') {
        info.pointerCount++;
        pos++;
      }
      return info;
    }

    /* ---------- İfade Çözümleyici (Pratt Precedence Climbing) ---------- */

    var BIN_PREC = {
      '||': 1,
      '&&': 2,
      '|': 3,
      '^': 4,
      '&': 5,
      '==': 6, '!=': 6,
      '<': 7, '<=': 7, '>': 7, '>=': 7,
      '<<': 8, '>>': 8,
      '+': 9, '-': 9,
      '*': 10, '/': 10, '%': 10
    };

    var ASSIGN_OPS = {
      '=': true, '+=': true, '-=': true, '*=': true, '/=': true, '%=': true,
      '&=': true, '|=': true, '^=': true, '<<=': true, '>>=': true
    };

    function resolveIdentifierExpr(name) {
      var v = lookupVar(name);
      if (v) {
        return { code: v.alias, isFloat: v.kind === 'float', varInfo: v };
      }
      if (regSet[name]) {
        return { code: 'rt.r.' + name, isFloat: false, isReg: true };
      }
      var upper = name.toUpperCase();
      if (regSet[upper]) {
        return { code: 'rt.r.' + upper, isFloat: false, isReg: true };
      }
      return { code: name, isFloat: false, varInfo: null };
    }

    function parseInitializerList() {
      expect('{', '"{" bekleniyordu.');
      var items = [];
      while (peek() && peek().value !== '}') {
        if (peek().value === '{') {
          items.push(parseInitializerList());
        } else {
          items.push(parseAssignmentExpr().code);
        }
        if (peek() && peek().value === ',') {
          pos++;
        } else {
          break;
        }
      }
      expect('}', '"}" bekleniyordu.');
      return '[' + items.join(', ') + ']';
    }

    function parsePrimary() {
      var cast = tryReadTypeCast();
      if (cast) {
        var sub = parseUnary();
        if (cast.isFloat) return { code: 'Number(' + sub.code + ')', isFloat: true };
        if (cast.isU8) return { code: '((' + sub.code + ') & 0xFF)', isFloat: false };
        return { code: 'rt.trunc(' + sub.code + ')', isFloat: false };
      }

      var t = peek();
      if (!t) throw syntaxError(tokens.length ? tokens[tokens.length - 1].line : 1, 'Beklenmeyen kod sonu (ifade eksik).');

      if (t.value === '(') {
        pos++;
        var inner = parseExpression();
        expect(')', '")" bekleniyordu.');
        return { code: '(' + inner.code + ')', isFloat: inner.isFloat };
      }

      if (t.type === 'num') {
        pos++;
        return { code: t.value, isFloat: !!t.isFloat };
      }

      if (t.type === 'str') {
        pos++;
        return { code: t.value, isFloat: false, isString: true };
      }

      if (t.type === 'id') {
        if (t.value === 'sizeof') {
          pos++;
          expect('(', 'sizeof sonrası "(" bekleniyordu.');
          var d = 1;
          var szToks = [];
          while (peek() && d > 0) {
            if (peek().value === '(') d++;
            else if (peek().value === ')') { d--; if (d === 0) { pos++; break; } }
            szToks.push(next());
          }
          if (szToks.length === 1 && szToks[0].type === 'id' && !C_TYPE_WORDS[szToks[0].value]) {
            var sv = resolveIdentifierExpr(szToks[0].value);
            return { code: 'rt.sizeofVal(' + sv.code + ')', isFloat: false };
          }
          return { code: '2', isFloat: false };
        }
        pos++;
        return resolveIdentifierExpr(t.value);
      }

      throw syntaxError(t.line, 'Geçersiz ifade başlangıcı: "' + t.value + '"');
    }

    function parsePostfix() {
      var startTok = peek();
      var expr = parsePrimary();

      while (peek()) {
        var op = peek().value;
        if (op === '(' && startTok && startTok.type === 'id') {
          pos++; // '('
          var args = [];
          while (peek() && peek().value !== ')') {
            args.push(parseAssignmentExpr().code);
            if (peek() && peek().value === ',') pos++;
            else break;
          }
          expect(')', 'Fonksiyon çağrısında ")" bekleniyordu.');

          var fnName = startTok.value;
          var lowerFn = fnName.toLowerCase();
          var builtin = !userFuncs[fnName] ? BUILTIN_FUNCS[lowerFn] : null;

          if (builtin) {
            var callCode = 'rt.' + builtin.name + '(' + args.join(', ') + ')';
            expr = {
              code: builtin.async ? ('(await ' + callCode + ')') : callCode,
              isFloat: false
            };
          } else if (userFuncs[fnName]) {
            expr = {
              code: '(await ' + fnName + '(' + args.join(', ') + '))',
              isFloat: false
            };
          } else {
            throw syntaxError(startTok.line, 'Tanımsız fonksiyon: "' + fnName + '"');
          }
          startTok = null;
        } else if (op === '[') {
          pos++;
          var idxExpr = parseExpression();
          expect(']', 'Dizi erişiminde "]" bekleniyordu.');
          expr = {
            code: expr.code + '[((' + idxExpr.code + ') | 0)]',
            isFloat: expr.isFloat
          };
          startTok = null;
        } else if (op === '++' || op === '--') {
          pos++;
          expr = { code: '(' + expr.code + op + ')', isFloat: expr.isFloat };
          startTok = null;
        } else {
          break;
        }
      }

      return expr;
    }

    function parseUnary() {
      var cast = tryReadTypeCast();
      if (cast) {
        var sub = parseUnary();
        if (cast.isFloat) return { code: 'Number(' + sub.code + ')', isFloat: true };
        if (cast.isU8) return { code: '((' + sub.code + ') & 0xFF)', isFloat: false };
        return { code: 'rt.trunc(' + sub.code + ')', isFloat: false };
      }

      var t = peek();
      if (t && (t.value === '++' || t.value === '--' || t.value === '+' || t.value === '-' || t.value === '~')) {
        pos++;
        var u = parseUnary();
        return { code: '(' + t.value + u.code + ')', isFloat: t.value === '~' ? false : u.isFloat };
      }
      if (t && t.value === '!') {
        pos++;
        var nu = parseUnary();
        return { code: '(' + nu.code + ' ? 0 : 1)', isFloat: false };
      }
      return parsePostfix();
    }

    function parseBinary(minPrec) {
      var left = parseUnary();
      while (peek() && BIN_PREC[peek().value] >= minPrec) {
        var op = next().value;
        var prec = BIN_PREC[op];
        var right = parseBinary(prec + 1);
        var eitherFloat = !!(left.isFloat || right.isFloat);

        if (op === '/' && !eitherFloat) {
          left = { code: 'rt.idiv(' + left.code + ', ' + right.code + ')', isFloat: false };
        } else if (op === '%' && !eitherFloat) {
          left = { code: 'rt.imod(' + left.code + ', ' + right.code + ')', isFloat: false };
        } else if (op === '==' || op === '!=' || op === '<' || op === '<=' || op === '>' || op === '>=' || op === '&&' || op === '||') {
          left = { code: '((' + left.code + ' ' + op + ' ' + right.code + ') ? 1 : 0)', isFloat: false };
        } else {
          var resFloat = eitherFloat && (op === '+' || op === '-' || op === '*' || op === '/');
          left = { code: '(' + left.code + ' ' + op + ' ' + right.code + ')', isFloat: resFloat };
        }
      }
      return left;
    }

    function parseConditional() {
      var cond = parseBinary(1);
      if (peek() && peek().value === '?') {
        pos++;
        var tBranch = parseExpression();
        expect(':', 'Koşul ifadesinde ":" bekleniyordu.');
        var fBranch = parseConditional();
        return {
          code: '(' + cond.code + ' ? ' + tBranch.code + ' : ' + fBranch.code + ')',
          isFloat: !!(tBranch.isFloat || fBranch.isFloat)
        };
      }
      return cond;
    }

    function parseAssignmentExpr() {
      var left = parseConditional();
      if (peek() && ASSIGN_OPS[peek().value]) {
        var op = next().value;
        var right = parseAssignmentExpr();
        var lhsIsIntVar = !!(left.varInfo && left.varInfo.kind !== 'float');

        if (op === '/=' && lhsIsIntVar) {
          return { code: '(' + left.code + ' = rt.idiv(' + left.code + ', ' + right.code + '))', isFloat: false };
        }
        if (op === '=' && lhsIsIntVar) {
          if (left.varInfo.kind === 'u8') {
            return { code: '(' + left.code + ' = ((' + right.code + ') & 0xFF))', isFloat: false };
          }
          if (left.varInfo.kind === 'bit') {
            return { code: '(' + left.code + ' = (' + right.code + ' ? 1 : 0))', isFloat: false };
          }
          if (right.isFloat) {
            return { code: '(' + left.code + ' = rt.trunc(' + right.code + '))', isFloat: false };
          }
        }
        return {
          code: '(' + left.code + ' ' + op + ' ' + right.code + ')',
          isFloat: !!(left.varInfo && left.varInfo.kind === 'float')
        };
      }
      return left;
    }

    function parseExpression() {
      var expr = parseAssignmentExpr();
      while (peek() && peek().value === ',') {
        pos++;
        var nxt = parseAssignmentExpr();
        expr = { code: '(' + expr.code + ', ' + nxt.code + ')', isFloat: nxt.isFloat };
      }
      return expr;
    }

    /* ---------- Bildirim ve Deyim Çözümleyici ---------- */

    function varKindFromType(tInfo) {
      if (tInfo.isFloat) return 'float';
      if (tInfo.isBit) return 'bit';
      if (tInfo.isUnsigned && (tInfo.isChar || tInfo.isShort)) return 'u8';
      return 'int';
    }

    function parseVarDeclarations(tInfo, consumeSemi) {
      var kind = varKindFromType(tInfo);
      var declParts = [];

      while (peek()) {
        while (peek() && peek().value === '*') {
          tInfo.pointerCount++;
          pos++;
        }
        var idTok = expectId('Değişken adı bekleniyordu.');
        var varName = idTok.value;

        var dims = [];
        while (peek() && peek().value === '[') {
          pos++;
          if (peek() && peek().value === ']') {
            dims.push(null);
            pos++;
          } else {
            dims.push(parseExpression().code);
            expect(']', 'Dizi boyutunda "]" bekleniyordu.');
          }
        }

        var initCode = null;
        if (peek() && peek().value === '=') {
          pos++;
          if (peek() && peek().value === '{') {
            initCode = parseInitializerList();
          } else {
            var rhs = parseAssignmentExpr();
            if ((dims.length > 0 || tInfo.pointerCount > 0) && tInfo.isChar && !tInfo.isUnsigned && rhs.isString) {
              initCode = 'rt.charBufFrom(' + rhs.code + ', ' + (dims[0] || '0') + ')';
            } else if (kind === 'u8') {
              initCode = '((' + rhs.code + ') & 0xFF)';
            } else if (kind === 'bit') {
              initCode = '(' + rhs.code + ' ? 1 : 0)';
            } else if (kind === 'int' && rhs.isFloat) {
              initCode = 'rt.trunc(' + rhs.code + ')';
            } else {
              initCode = rhs.code;
            }
          }
        } else {
          if (dims.length > 0) {
            if (tInfo.isChar && !tInfo.isUnsigned && dims.length === 1) {
              initCode = 'rt.charBuf(' + (dims[0] || '16') + ')';
            } else {
              var cleanDims = dims.map(function (d) { return d || '0'; });
              initCode = 'rt.zeroArray([' + cleanDims.join(', ') + '])';
            }
          } else {
            initCode = '0';
          }
        }

        if (tInfo.isStatic && scopes.length > 1) {
          staticSeq++;
          var hoisted = '__static_' + currentFuncName + '_' + varName + '_' + staticSeq;
          staticHoists.push('let ' + hoisted + ' = ' + initCode + ';');
          declareVar(varName, dims.length > 0 ? 'arr' : kind, hoisted);
        } else {
          declareVar(varName, dims.length > 0 ? 'arr' : kind, varName);
          declParts.push(varName + ' = ' + initCode);
        }

        if (peek() && peek().value === ',') {
          pos++;
        } else {
          break;
        }
      }

      if (consumeSemi) expect(';', 'Bildirim sonunda ";" bekleniyordu.');
      return declParts.length ? ('let ' + declParts.join(', ') + (consumeSemi ? ';' : '')) : '';
    }

    function expectId(msg) {
      var t = peek();
      if (!t || t.type !== 'id') {
        var ln = t ? t.line : (tokens.length ? tokens[tokens.length - 1].line : 1);
        throw syntaxError(ln, msg || 'Tanımlayıcı bekleniyordu.');
      }
      pos++;
      return t;
    }

    function parseBlock(skipScopePush) {
      expect('{', '"{" bekleniyordu.');
      if (!skipScopePush) pushScope();
      var lines = [];
      while (peek() && peek().value !== '}') {
        lines.push(parseStatement());
      }
      expect('}', '"}" bekleniyordu.');
      if (!skipScopePush) popScope();
      return '{\n' + lines.join('\n') + '\n}';
    }

    function parseStatement() {
      var t = peek();
      if (!t) throw syntaxError(1, 'Beklenmeyen kod sonu.');

      if (t.value === ';') {
        pos++;
        return ';';
      }

      if (t.value === '{') {
        return parseBlock(false);
      }

      if (t.type === 'id') {
        if (t.value === 'if') {
          pos++;
          expect('(', 'if sonrası "(" bekleniyordu.');
          var cond = parseExpression();
          expect(')', 'if koşulunda ")" bekleniyordu.');
          var thenStmt = parseStatement();
          var elsePart = '';
          if (peek() && peek().value === 'else') {
            pos++;
            elsePart = ' else ' + parseStatement();
          }
          return 'if (' + cond.code + ') ' + thenStmt + elsePart;
        }

        if (t.value === 'while') {
          pos++;
          expect('(', 'while sonrası "(" bekleniyordu.');
          var wCond = parseExpression();
          expect(')', 'while koşulunda ")" bekleniyordu.');
          pushScope();
          var wBody = parseStatement();
          popScope();
          return 'while ((await rt.tick(), (' + wCond.code + '))) {\n' + wBody + '\n}';
        }

        if (t.value === 'do') {
          pos++;
          pushScope();
          var dBody = parseStatement();
          popScope();
          var wKw = expectId('do bloğu sonunda "while" bekleniyordu.');
          if (wKw.value !== 'while') throw syntaxError(wKw.line, '"while" bekleniyordu.');
          expect('(', 'do-while sonrası "(" bekleniyordu.');
          var dCond = parseExpression();
          expect(')', 'do-while koşulunda ")" bekleniyordu.');
          expect(';', 'do-while sonunda ";" bekleniyordu.');
          return 'do {\nawait rt.tick();\n' + dBody + '\n} while ((await rt.tick(), (' + dCond.code + ')));';
        }

        if (t.value === 'for') {
          pos++;
          expect('(', 'for sonrası "(" bekleniyordu.');
          pushScope();
          var fInit = '';
          if (peek() && peek().value === ';') {
            pos++;
          } else if (isTypeStartAt(pos)) {
            var fType = parseTypeSpecifiers();
            fInit = parseVarDeclarations(fType, true);
            if (fInit.slice(-1) === ';') fInit = fInit.slice(0, -1);
          } else {
            fInit = parseExpression().code;
            expect(';', 'for başlatıcısı sonunda ";" bekleniyordu.');
          }

          var fCond = 'true';
          if (peek() && peek().value === ';') {
            pos++;
          } else {
            fCond = parseExpression().code;
            expect(';', 'for koşulu sonunda ";" bekleniyordu.');
          }

          var fStep = '';
          if (peek() && peek().value !== ')') {
            fStep = parseExpression().code;
          }
          expect(')', 'for başlığında ")" bekleniyordu.');
          var fBody = parseStatement();
          popScope();
          return 'for (' + fInit + '; (await rt.tick(), (' + fCond + ')); ' + fStep + ') {\n' + fBody + '\n}';
        }

        if (t.value === 'switch') {
          pos++;
          expect('(', 'switch sonrası "(" bekleniyordu.');
          var swExpr = parseExpression();
          expect(')', 'switch başlığında ")" bekleniyordu.');
          expect('{', 'switch gövdesinde "{" bekleniyordu.');
          pushScope();
          var swLines = [];
          while (peek() && peek().value !== '}') {
            if (peek().type === 'id' && peek().value === 'case') {
              pos++;
              var cVal = parseConditional();
              expect(':', 'case sonrası ":" bekleniyordu.');
              swLines.push('case ' + cVal.code + ':');
            } else if (peek().type === 'id' && peek().value === 'default') {
              pos++;
              expect(':', 'default sonrası ":" bekleniyordu.');
              swLines.push('default:');
            } else {
              swLines.push(parseStatement());
            }
          }
          expect('}', 'switch gövdesi sonunda "}" bekleniyordu.');
          popScope();
          return 'switch (' + swExpr.code + ') {\n' + swLines.join('\n') + '\n}';
        }

        if (t.value === 'return') {
          pos++;
          if (peek() && peek().value === ';') {
            pos++;
            return 'return;';
          }
          var rExpr = parseExpression();
          expect(';', 'return sonunda ";" bekleniyordu.');
          return 'return ' + rExpr.code + ';';
        }

        if (t.value === 'break') {
          pos++;
          expect(';', 'break sonunda ";" bekleniyordu.');
          return 'break;';
        }

        if (t.value === 'continue') {
          pos++;
          expect(';', 'continue sonunda ";" bekleniyordu.');
          return 'continue;';
        }

        if (C_TYPE_WORDS[t.value]) {
          var vType = parseTypeSpecifiers();
          return parseVarDeclarations(vType, true);
        }
      }

      var eStmt = parseExpression();
      expect(';', 'Deyim sonunda ";" bekleniyordu.');
      return eStmt.code + ';';
    }

    function parseTopLevel() {
      var topLines = [];
      while (peek()) {
        if (peek().value === ';') {
          pos++;
          continue;
        }
        if (isTypeStartAt(pos)) {
          var save = pos;
          var tSpec = parseTypeSpecifiers();
          var nameTok = peek();
          if (nameTok && nameTok.type === 'id' && peek(1) && peek(1).value === '(') {
            var fnName = next().value;
            pos++; // '('
            var params = [];
            if (peek() && peek().type === 'id' && peek().value === 'void' && peek(1) && peek(1).value === ')') {
              pos++; // (void)
            } else {
              while (peek() && peek().value !== ')') {
                var pType = parseTypeSpecifiers();
                var pId = expectId('Parametre adı bekleniyordu.');
                var isArr = false;
                while (peek() && peek().value === '[') {
                  isArr = true;
                  pos++;
                  if (peek() && peek().value !== ']') parseExpression();
                  expect(']', 'Parametrede "]" bekleniyordu.');
                }
                params.push({ name: pId.value, kind: isArr ? 'arr' : varKindFromType(pType) });
                if (peek() && peek().value === ',') pos++;
                else break;
              }
            }
            expect(')', 'Fonksiyon parametre listesinde ")" bekleniyordu.');

            // İleri bildirim (prototip): void foo(int x);
            if (peek() && peek().value === ';') {
              pos++;
              continue;
            }

            currentFuncName = fnName;
            pushScope();
            for (var pi = 0; pi < params.length; pi++) {
              declareVar(params[pi].name, params[pi].kind, params[pi].name);
            }
            var bodyCode = parseBlock(true);
            popScope();
            currentFuncName = '';

            var paramNames = params.map(function (p) { return p.name; }).join(', ');
            topLines.push('async function ' + fnName + '(' + paramNames + ') ' + bodyCode);
            continue;
          }
          pos = save;
          var gType = parseTypeSpecifiers();
          topLines.push(parseVarDeclarations(gType, true));
          continue;
        }
        topLines.push(parseStatement());
      }
      return topLines;
    }

    var bodyLines = parseTopLevel();
    var interruptFnName = userFuncs.interrupt ? 'interrupt' : (userFuncs.Interrupt ? 'Interrupt' : null);
    var jsSource =
      staticHoists.join('\n') + '\n' +
      bodyLines.join('\n') + '\n' +
      (interruptFnName ? 'rt.__setIsr(' + interruptFnName + ');\n' : '') +
      'await main();\n';

    // Güvenli kum havuzu (window / document / fetch / globalThis parametre gölgelemesi ile kapalı)
    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    var sandboxFn = new AsyncFunction(
      'rt',
      'window', 'document', 'globalThis', 'self', 'top', 'parent', 'frames',
      'fetch', 'XMLHttpRequest', 'WebSocket', 'Worker', 'SharedWorker',
      'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'location',
      'history', 'alert', 'prompt', 'confirm',
      '"use strict";\nreturn (async () => {\n' + jsSource + '})();'
    );

    return {
      execute: function (rt) {
        return sandboxFn(rt);
      },
      sbits: hw.sbits,
      extraBitDefs: hw.extraBitDefs,
      lcdHints: hw.lcdHints,
      jsSource: jsSource
    };
  }

  /* =========================================================
   * 4) DONANIM KAYITÇI DURUMU VE OTURUM YÖNETİCİSİ
   * ========================================================= */

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function createRegisterBank(bridge, onOutputsDirty, compiledMeta) {
    var latches = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    var tris = { A: 0xFF, B: 0xFF, C: 0xFF, D: 0xFF, E: 0xFF };
    var misc = {
      ANSEL: 0, ANSELH: 0, ADCON0: 0, ADCON1: 0,
      CMCON: 0, CM1CON0: 0, CM2CON0: 0, INTCON: 0,
      OPTION_REG: 0xFF, WPUB: 0xFF, IOCB: 0, OSCCON: 0x60,
      T1CON: 0, T2CON: 0, CCP1CON: 0, CCP2CON: 0,
      CCPR1L: 0, CCPR2L: 0, PR2: 0xFF, TMR0: 0, TMR1L: 0, TMR1H: 0, TMR2: 0
    };

    var regs = {};

    function readPortByte(port) {
      var maxB = port === 'E' ? 4 : 8;
      var val = 0;
      for (var b = 0; b < maxB; b++) {
        var isInput = ((tris[port] >> b) & 1) === 1;
        var bitVal;
        if (isInput) {
          bitVal = bridge.readDigitalPin('R' + port + b) ? 1 : 0;
        } else {
          bitVal = (latches[port] >> b) & 1;
        }
        if (bitVal) val |= (1 << b);
      }
      return val & 0xFF;
    }

    function writePortByte(port, v) {
      var masked = (Number(v) || 0) & (port === 'E' ? 0x07 : 0xFF);
      if (latches[port] !== masked) {
        latches[port] = masked;
        onOutputsDirty();
      }
    }

    function writePortBit(port, bit, v) {
      var bVal = (Number(v) || 0) & 1;
      var nextLatch = bVal ? (latches[port] | (1 << bit)) : (latches[port] & ~(1 << bit));
      nextLatch &= (port === 'E' ? 0x07 : 0xFF);
      if (latches[port] !== nextLatch) {
        latches[port] = nextLatch;
        onOutputsDirty();
      }
    }

    function readPortBit(port, bit) {
      var isInput = ((tris[port] >> bit) & 1) === 1;
      if (isInput) {
        return bridge.readDigitalPin('R' + port + bit) ? 1 : 0;
      }
      return (latches[port] >> bit) & 1;
    }

    for (var pi = 0; pi < PORTS.length; pi++) {
      (function (port) {
        Object.defineProperty(regs, 'PORT' + port, {
          enumerable: true,
          get: function () { return readPortByte(port); },
          set: function (v) { writePortByte(port, v); }
        });
        Object.defineProperty(regs, 'LAT' + port, {
          enumerable: true,
          get: function () { return latches[port]; },
          set: function (v) { writePortByte(port, v); }
        });
        Object.defineProperty(regs, 'TRIS' + port, {
          enumerable: true,
          get: function () { return tris[port]; },
          set: function (v) {
            var m = (Number(v) || 0) & 0xFF;
            if (port === 'E') m |= 0x08; // RE3/MCLR daima giriştir
            if (tris[port] !== m) {
              tris[port] = m;
              onOutputsDirty();
            }
          }
        });

        var maxB = port === 'E' ? 4 : 8;
        for (var b = 0; b < maxB; b++) {
          (function (bit) {
            Object.defineProperty(regs, 'R' + port + bit + '_bit', {
              enumerable: true,
              get: function () { return readPortBit(port, bit); },
              set: function (v) { writePortBit(port, bit, v); }
            });
            Object.defineProperty(regs, 'LAT' + port + bit + '_bit', {
              enumerable: true,
              get: function () { return (latches[port] >> bit) & 1; },
              set: function (v) { writePortBit(port, bit, v); }
            });
            Object.defineProperty(regs, 'TRIS' + port + bit + '_bit', {
              enumerable: true,
              get: function () { return (tris[port] >> bit) & 1; },
              set: function (v) {
                if (port === 'E' && bit === 3) return;
                var bv = (Number(v) || 0) & 1;
                var nt = bv ? (tris[port] | (1 << bit)) : (tris[port] & ~(1 << bit));
                if (tris[port] !== nt) {
                  tris[port] = nt;
                  onOutputsDirty();
                }
              }
            });
          })(b);
        }
      })(PORTS[pi]);
    }

    var miscKeys = Object.keys(misc);
    var optionRegWritten = false;
    var onTmr0Write = null;
    for (var mi = 0; mi < miscKeys.length; mi++) {
      (function (mk) {
        Object.defineProperty(regs, mk, {
          enumerable: true,
          get: function () { return misc[mk]; },
          set: function (v) {
            misc[mk] = (Number(v) || 0) & 0xFF;
            if (mk === 'OPTION_REG') optionRegWritten = true;
            if (mk === 'TMR0' && onTmr0Write) onTmr0Write();
            if (mk === 'CCP1CON' || mk === 'CCP2CON' || mk === 'CCPR1L' || mk === 'CCPR2L' || mk === 'PR2') {
              onOutputsDirty();
            }
          }
        });
      })(miscKeys[mi]);
    }

    var sfrAliasKeys = Object.keys(SFR_BIT_ALIASES);
    for (var sai = 0; sai < sfrAliasKeys.length; sai++) {
      (function (ak, info) {
        Object.defineProperty(regs, ak, {
          enumerable: true,
          get: function () { return (regs[info.reg] >> info.bit) & 1; },
          set: function (v) {
            var bv = (Number(v) || 0) & 1;
            regs[info.reg] = bv ? (regs[info.reg] | (1 << info.bit)) : (regs[info.reg] & ~(1 << info.bit));
          }
        });
      })(sfrAliasKeys[sai], SFR_BIT_ALIASES[sfrAliasKeys[sai]]);
    }

    if (compiledMeta && compiledMeta.extraBitDefs) {
      for (var xi = 0; xi < compiledMeta.extraBitDefs.length; xi++) {
        (function (def) {
          if (Object.prototype.hasOwnProperty.call(regs, def.key)) return;
          Object.defineProperty(regs, def.key, {
            enumerable: true,
            get: function () { return (regs[def.reg] >> def.bit) & 1; },
            set: function (v) {
              var bv = (Number(v) || 0) & 1;
              regs[def.reg] = bv ? (regs[def.reg] | (1 << def.bit)) : (regs[def.reg] & ~(1 << def.bit));
            }
          });
        })(compiledMeta.extraBitDefs[xi]);
      }
    }

    if (compiledMeta && compiledMeta.sbits) {
      for (var si = 0; si < compiledMeta.sbits.length; si++) {
        (function (sb) {
          if (Object.prototype.hasOwnProperty.call(regs, sb.name)) return;
          Object.defineProperty(regs, sb.name, {
            enumerable: true,
            get: function () { return regs[sb.target] ? 1 : 0; },
            set: function (v) { regs[sb.target] = (Number(v) || 0) & 1; }
          });
        })(compiledMeta.sbits[si]);
      }
    }

    return {
      regs: regs,
      readPortBit: readPortBit,
      writePortBit: writePortBit,
      setPinOutputMode: function (port, bit) {
        if (!tris[port] && tris[port] !== 0) return;
        tris[port] &= ~(1 << bit);
      },
      getPinDrivenLevel: function (pinName) {
        var info = PIC_BY_NAME[pinName];
        if (!info || !info.port) return null;
        var isInput = ((tris[info.port] >> info.bit) & 1) === 1;
        if (isInput) return null;
        return (latches[info.port] >> info.bit) & 1;
      },
      isOptionRegWritten: function () {
        return optionRegWritten;
      },
      setTmr0Raw: function (v) {
        misc.TMR0 = (Number(v) || 0) & 0xFF;
      },
      setOnTmr0Write: function (fn) {
        onTmr0Write = fn;
      },
      setBridge: function (nextBridge) {
        if (nextBridge) bridge = nextBridge;
      }
    };
  }

  function writePaddedIntoCharBuf(strVal, buf) {
    if (!Array.isArray(buf)) return;
    for (var i = 0; i < strVal.length; i++) {
      buf[i] = strVal.charCodeAt(i) & 0xFF;
    }
    buf[strVal.length] = 0;
  }

  function formatRightAligned(numStr, width) {
    if (numStr.length >= width) return numStr.slice(-width);
    return new Array(width - numStr.length + 1).join(' ') + numStr;
  }

  function createSession(circuit, callbacks) {
    var cb = callbacks || {};
    var onState = typeof cb.onState === 'function' ? cb.onState : function () {};
    var onStatus = typeof cb.onStatus === 'function' ? cb.onStatus : function () {};
    var onError = typeof cb.onError === 'function' ? cb.onError : function () {};

    var bridge = createBridge(circuit);
    var activeRunId = 0;
    var running = false;
    var disposed = false;
    var currentBank = null;
    var currentPwm = null;
    var onRb0Edge = null;
    var stopTmr0Interval = null;
    var pendingCancel = null;
    var lastSnapshotJson = '';

    function getPinPwmDuty(pinName) {
      if (!running || !currentPwm) return null;
      var ch = currentPwm[pinName];
      if (ch && ch.active) return ch.duty;
      if (currentBank) {
        if (pinName === 'RC2' && (currentBank.regs.CCP1CON & 0x0C) === 0x0C) {
          return clamp(currentBank.regs.CCPR1L / ((currentBank.regs.PR2 || 255) + 1), 0, 1);
        }
        if (pinName === 'RC1' && (currentBank.regs.CCP2CON & 0x0C) === 0x0C) {
          return clamp(currentBank.regs.CCPR2L / ((currentBank.regs.PR2 || 255) + 1), 0, 1);
        }
      }
      return null;
    }

    function computeSnapshot() {
      var getter = (running && currentBank)
        ? currentBank.getPinDrivenLevel
        : function () { return null; };
      return bridge.evaluateSnapshot(getter, running, getPinPwmDuty);
    }

    function emitSnapshot(force) {
      var snap = computeSnapshot();
      var encoded = JSON.stringify(snap);
      if (force || encoded !== lastSnapshotJson) {
        lastSnapshotJson = encoded;
        onState(snap);
      }
    }

    function cancelPendingWait() {
      if (pendingCancel) {
        var fn = pendingCancel;
        pendingCancel = null;
        fn();
      }
    }

    function stop() {
      activeRunId++;
      var wasRunning = running;
      running = false;
      currentBank = null;
      currentPwm = null;
      onRb0Edge = null;
      if (stopTmr0Interval) {
        var clr = stopTmr0Interval;
        stopTmr0Interval = null;
        clr();
      }
      cancelPendingWait();
      bridge.resetOutputs();
      emitSnapshot(true);
      if (wasRunning) {
        onStatus('stopped', 'Simülasyon durduruldu.');
      }
    }

    function start(code) {
      if (disposed) return Promise.resolve({ ok: false, error: 'Oturum kapatıldı.' });
      if (running) stop();

      var src = String(code == null ? '' : code);
      if (!src.trim()) {
        var emptyMsg = 'Çalıştırılacak mikroC kodu boş.';
        onStatus('error', emptyMsg);
        onError(emptyMsg);
        return Promise.resolve({ ok: false, error: emptyMsg });
      }

      var compiled;
      try {
        compiled = compileMikroC(src);
      } catch (compileErr) {
        var cMsg = compileErr && compileErr.message ? compileErr.message : String(compileErr);
        running = false;
        emitSnapshot(true);
        onStatus('error', cMsg);
        onError(cMsg);
        return Promise.resolve({ ok: false, error: cMsg });
      }

      var myRunId = ++activeRunId;
      bridge.resetOutputs();

      var bank = createRegisterBank(bridge, function () {
        if (myRunId === activeRunId && running) emitSnapshot(false);
      }, compiled);

      var pwm = {
        RC2: { inited: false, active: false, freq: 0, duty: 0 },
        RC1: { inited: false, active: false, freq: 0, duty: 0 }
      };

      currentBank = bank;
      currentPwm = pwm;
      running = true;
      onStatus('running', 'Simülasyon çalışıyor...');
      emitSnapshot(true);

      var stepsSinceYield = 0;
      var lastYieldAt = nowMs();
      var lastTickStepAt = nowMs();
      var usAccum = 0;
      var soundPort = null;
      var soundBit = 0;
      var isrFn = null;
      var inInterrupt = false;
      var queuedExtEdge = false;
      var tmr0CycleAccum = 0;

      bank.setOnTmr0Write(function () {
        tmr0CycleAccum = 0;
      });

      function handleRuntimeError(err) {
        if (err instanceof SimAbortError || myRunId !== activeRunId) return;
        running = false;
        currentBank = null;
        currentPwm = null;
        onRb0Edge = null;
        if (stopTmr0Interval) {
          var clr = stopTmr0Interval;
          stopTmr0Interval = null;
          clr();
        }
        cancelPendingWait();
        bridge.resetOutputs();
        emitSnapshot(true);
        var rMsg = 'Çalışma Zamanı Hatası — ' + (err && err.message ? err.message : String(err));
        onStatus('error', rMsg);
        onError(rMsg);
      }

      function invokeIsr() {
        if (!running || disposed || myRunId !== activeRunId || !isrFn || inInterrupt) return undefined;
        inInterrupt = true;
        var p;
        try {
          p = isrFn();
        } catch (err) {
          inInterrupt = false;
          handleRuntimeError(err);
          return undefined;
        }
        emitSnapshot(false);
        if (p && typeof p.then === 'function') {
          return p.then(function () {
            inInterrupt = false;
            if (myRunId === activeRunId && running) {
              emitSnapshot(false);
              if (queuedExtEdge) {
                queuedExtEdge = false;
                if ((bank.regs.INTCON & 0x90) === 0x90) {
                  bank.regs.INTCON = (bank.regs.INTCON | 0x02) & 0xFF;
                  return invokeIsr();
                }
              }
            }
          }, function (err) {
            inInterrupt = false;
            handleRuntimeError(err);
          });
        }
        inInterrupt = false;
        return undefined;
      }

      function advanceTimer0(instrCycles) {
        if (!running || disposed || myRunId !== activeRunId) return undefined;
        var prescale = 64;
        if (bank.isOptionRegWritten()) {
          var psa = (bank.regs.OPTION_REG >> 3) & 1;
          var ps = bank.regs.OPTION_REG & 0x07;
          prescale = psa ? 1 : (2 << ps);
        }
        tmr0CycleAccum += instrCycles;
        var incs = Math.floor(tmr0CycleAccum / prescale);
        if (incs <= 0) return undefined;
        tmr0CycleAccum -= incs * prescale;

        var nextVal = bank.regs.TMR0 + incs;
        if (nextVal >= 256) {
          bank.setTmr0Raw(0);
          if ((bank.regs.INTCON & 0xA0) === 0xA0) {
            bank.regs.INTCON = (bank.regs.INTCON | 0x04) & 0xFF;
            return invokeIsr();
          }
        } else {
          bank.setTmr0Raw(nextVal);
        }
        return undefined;
      }

      onRb0Edge = function (prevRb0, nextRb0, isPressed) {
        if (!running || disposed || myRunId !== activeRunId) return;
        var edgeMatched = false;
        if (bank.isOptionRegWritten()) {
          var intedg = (bank.regs.OPTION_REG >> 6) & 1;
          edgeMatched = intedg ? (prevRb0 === 0 && nextRb0 === 1) : (prevRb0 === 1 && nextRb0 === 0);
        } else {
          edgeMatched = isPressed;
        }
        if (!edgeMatched) return;
        if ((bank.regs.INTCON & 0x90) === 0x90) {
          if (inInterrupt) {
            queuedExtEdge = true;
          } else {
            bank.regs.INTCON = (bank.regs.INTCON | 0x02) & 0xFF;
            invokeIsr();
          }
        }
      };

      var tmr0Iv = setInterval(function () {
        if (disposed || myRunId !== activeRunId || !running) return;
        if ((nowMs() - lastTickStepAt) >= 16) {
          advanceTimer0(16384);
        }
      }, 20);
      stopTmr0Interval = function () {
        clearInterval(tmr0Iv);
      };

      function ensureAlive() {
        if (disposed || myRunId !== activeRunId || !running) {
          throw new SimAbortError();
        }
      }

      function sleepCancelable(ms) {
        ensureAlive();
        return new Promise(function (resolve, reject) {
          var timer = setTimeout(function () {
            if (pendingCancel === cancel) pendingCancel = null;
            if (disposed || myRunId !== activeRunId || !running) {
              reject(new SimAbortError());
            } else {
              lastYieldAt = nowMs();
              stepsSinceYield = 0;
              resolve();
            }
          }, ms);

          function cancel() {
            clearTimeout(timer);
            reject(new SimAbortError());
          }
          pendingCancel = cancel;
        });
      }

      function holdUntilStopped() {
        ensureAlive();
        return new Promise(function (resolve, reject) {
          function cancel() {
            reject(new SimAbortError());
          }
          pendingCancel = cancel;
        });
      }

      function toStr(val) {
        if (val == null) return '';
        if (typeof val === 'string') return val;
        if (Array.isArray(val)) {
          var chars = [];
          for (var i = 0; i < val.length; i++) {
            var item = val[i];
            if (item === 0 || item === null || item === undefined) break;
            if (typeof item === 'string') chars.push(item.charAt(0));
            else chars.push(String.fromCharCode(Number(item) & 0xFF));
          }
          return chars.join('');
        }
        return String(val);
      }

      function toChar(ch) {
        if (typeof ch === 'string') return ch.length ? ch.charAt(0) : ' ';
        var code = (Number(ch) || 32) & 0xFF;
        return code === 0 ? ' ' : String.fromCharCode(code);
      }

      var rt = {
        r: bank.regs,

        __setIsr: function (fn) {
          isrFn = typeof fn === 'function' ? fn : null;
        },

        tick: function () {
          ensureAlive();
          lastTickStepAt = nowMs();
          stepsSinceYield++;
          var isrPromise = advanceTimer0(256);
          if (stepsSinceYield >= 128 || (lastTickStepAt - lastYieldAt) >= 8) {
            emitSnapshot(false);
            if (isrPromise) {
              return isrPromise.then(function () { return sleepCancelable(0); });
            }
            return sleepCancelable(0);
          }
          return isrPromise;
        },

        trunc: function (v) {
          var n = Number(v);
          return isFinite(n) ? (n < 0 ? Math.ceil(n) : Math.floor(n)) : 0;
        },

        idiv: function (a, b) {
          var na = Number(a) || 0;
          var nb = Number(b) || 0;
          if (nb === 0) return 0;
          var q = na / nb;
          return q < 0 ? Math.ceil(q) : Math.floor(q);
        },

        imod: function (a, b) {
          var na = Math.trunc(Number(a) || 0);
          var nb = Math.trunc(Number(b) || 0);
          if (nb === 0) return 0;
          return na % nb;
        },

        charBuf: function (len) {
          var sz = clamp(Math.trunc(Number(len) || 16), 1, 512);
          var arr = new Array(sz);
          for (var i = 0; i < sz; i++) arr[i] = 0;
          return arr;
        },

        charBufFrom: function (strLiteral, fixedSize) {
          var s = String(strLiteral == null ? '' : strLiteral);
          var targetLen = Math.max(s.length + 1, Math.trunc(Number(fixedSize) || 0));
          var arr = new Array(targetLen);
          for (var i = 0; i < targetLen; i++) {
            arr[i] = i < s.length ? (s.charCodeAt(i) & 0xFF) : 0;
          }
          return arr;
        },

        zeroArray: function (dims) {
          function build(level) {
            var len = clamp(Math.trunc(Number(dims[level]) || 1), 1, 1024);
            var a = new Array(len);
            for (var i = 0; i < len; i++) {
              a[i] = (level + 1 < dims.length) ? build(level + 1) : 0;
            }
            return a;
          }
          return build(0);
        },

        sizeofVal: function (v) {
          if (Array.isArray(v)) return v.length;
          if (typeof v === 'string') return v.length + 1;
          return 2;
        },

        Delay_ms: function (ms) {
          ensureAlive();
          emitSnapshot(false);
          var d = clamp(Number(ms) || 0, 0, 60000);
          return sleepCancelable(d);
        },

        Delay_1sec: function () {
          return rt.Delay_ms(1000);
        },

        Delay_100ms: function () {
          return rt.Delay_ms(100);
        },

        Delay_us: function (us) {
          ensureAlive();
          var u = Math.max(0, Number(us) || 0);
          if (u >= 1000) {
            return rt.Delay_ms(u / 1000);
          }
          usAccum += u;
          if (usAccum >= 1000) {
            var ms = Math.floor(usAccum / 1000);
            usAccum = usAccum % 1000;
            return rt.Delay_ms(ms);
          }
          return rt.tick();
        },

        Button: async function (portRef, pin, timeMs, activeState) {
          ensureAlive();
          var p = str(portRef).toUpperCase().replace(/^PORT/, '');
          if (PORTS.indexOf(p) < 0) p = 'B';
          var bit = clamp(Math.trunc(Number(pin) || 0), 0, 7);
          var target = (Number(activeState) || 0) ? 1 : 0;

          await rt.tick();
          if (bank.readPortBit(p, bit) !== target) {
            return 0;
          }
          var debounce = clamp(Number(timeMs) || 0, 0, 25);
          if (debounce > 0) {
            await sleepCancelable(Math.min(debounce, 8));
          }
          return bank.readPortBit(p, bit) === target ? 1 : 0;
        },

        ADC_Init: function () {
          ensureAlive();
          return 0;
        },

        ADC_Read: async function (channel) {
          await rt.tick();
          return bridge.readAnalogChannel(channel);
        },

        PWM1_Init: function (freq) {
          ensureAlive();
          pwm.RC2.inited = true;
          pwm.RC2.freq = Math.max(0, Number(freq) || 0);
          bank.setPinOutputMode('C', 2);
        },

        PWM1_Start: function () {
          ensureAlive();
          bank.setPinOutputMode('C', 2);
          pwm.RC2.active = true;
          emitSnapshot(false);
        },

        PWM1_Stop: function () {
          ensureAlive();
          pwm.RC2.active = false;
          emitSnapshot(false);
        },

        PWM1_Set_Duty: function (d) {
          ensureAlive();
          pwm.RC2.duty = clamp(Number(d) || 0, 0, 255) / 255;
          emitSnapshot(false);
        },

        PWM2_Init: function (freq) {
          ensureAlive();
          pwm.RC1.inited = true;
          pwm.RC1.freq = Math.max(0, Number(freq) || 0);
          bank.setPinOutputMode('C', 1);
        },

        PWM2_Start: function () {
          ensureAlive();
          bank.setPinOutputMode('C', 1);
          pwm.RC1.active = true;
          emitSnapshot(false);
        },

        PWM2_Stop: function () {
          ensureAlive();
          pwm.RC1.active = false;
          emitSnapshot(false);
        },

        PWM2_Set_Duty: function (d) {
          ensureAlive();
          pwm.RC1.duty = clamp(Number(d) || 0, 0, 255) / 255;
          emitSnapshot(false);
        },

        Lcd_Init: function () {
          ensureAlive();
          bridge.lcdInit(compiled.lcdHints);
          emitSnapshot(false);
        },

        Lcd_Cmd: function (cmd) {
          ensureAlive();
          bridge.lcdCmd(cmd, compiled.lcdHints);
          emitSnapshot(false);
        },

        Lcd_Out: function (row, col, text) {
          ensureAlive();
          bridge.lcdOut(row, col, toStr(text), compiled.lcdHints);
          emitSnapshot(false);
        },

        Lcd_Out_Cp: function (text) {
          ensureAlive();
          bridge.lcdOutCp(toStr(text), compiled.lcdHints);
          emitSnapshot(false);
        },

        Lcd_Chr: function (row, col, ch) {
          ensureAlive();
          bridge.lcdOut(row, col, toChar(ch), compiled.lcdHints);
          emitSnapshot(false);
        },

        Lcd_Chr_Cp: function (ch) {
          ensureAlive();
          bridge.lcdOutCp(toChar(ch), compiled.lcdHints);
          emitSnapshot(false);
        },

        ByteToStr: function (val, buf) {
          var n = (Math.trunc(Number(val) || 0)) & 0xFF;
          writePaddedIntoCharBuf(formatRightAligned(String(n), 3), buf);
        },

        ShortToStr: function (val, buf) {
          var n = (Math.trunc(Number(val) || 0)) & 0xFF;
          if (n > 127) n -= 256;
          writePaddedIntoCharBuf(formatRightAligned(String(n), 4), buf);
        },

        WordToStr: function (val, buf) {
          var n = (Math.trunc(Number(val) || 0)) & 0xFFFF;
          writePaddedIntoCharBuf(formatRightAligned(String(n), 5), buf);
        },

        IntToStr: function (val, buf) {
          var n = Math.trunc(Number(val) || 0);
          if (n > 32767 || n < -32768) {
            n = ((n + 32768) & 0xFFFF) - 32768;
          }
          writePaddedIntoCharBuf(formatRightAligned(String(n), 6), buf);
        },

        LongToStr: function (val, buf) {
          var n = Math.trunc(Number(val) || 0);
          writePaddedIntoCharBuf(formatRightAligned(String(n), 11), buf);
        },

        LongWordToStr: function (val, buf) {
          var n = (Math.trunc(Number(val) || 0)) >>> 0;
          writePaddedIntoCharBuf(formatRightAligned(String(n), 10), buf);
        },

        FloatToStr: function (val, buf) {
          var num = Number(val) || 0;
          var s = String(Math.round(num * 10000) / 10000);
          writePaddedIntoCharBuf(s, buf);
        },

        Ltrim: function (buf) {
          if (Array.isArray(buf)) {
            var s = toStr(buf).replace(/^\s+/, '');
            writePaddedIntoCharBuf(s, buf);
            return buf;
          }
          return String(buf == null ? '' : buf).replace(/^\s+/, '');
        },

        Rtrim: function (buf) {
          if (Array.isArray(buf)) {
            var s = toStr(buf).replace(/\s+$/, '');
            writePaddedIntoCharBuf(s, buf);
            return buf;
          }
          return String(buf == null ? '' : buf).replace(/\s+$/, '');
        },

        Dec2Bcd: function (val) {
          var v = (Math.trunc(Number(val) || 0)) & 0xFF;
          return (((Math.floor(v / 10) % 10) << 4) | (v % 10)) & 0xFF;
        },

        Bcd2Dec: function (val) {
          var v = (Math.trunc(Number(val) || 0)) & 0xFF;
          return ((((v >> 4) & 0x0F) * 10) + (v & 0x0F)) & 0xFF;
        },

        Sound_Init: function (portRef, pin) {
          var p = str(portRef).toUpperCase().replace(/^PORT/, '');
          soundPort = PORTS.indexOf(p) >= 0 ? p : 'C';
          soundBit = clamp(Math.trunc(Number(pin) || 0), 0, 7);
          bank.setPinOutputMode(soundPort, soundBit);
        },

        Sound_Play: async function (freqHz, durationMs) {
          ensureAlive();
          if (soundPort) {
            bank.setPinOutputMode(soundPort, soundBit);
            bank.writePortBit(soundPort, soundBit, 1);
            emitSnapshot(false);
          }
          await rt.Delay_ms(durationMs);
          if (soundPort && myRunId === activeRunId && running) {
            bank.writePortBit(soundPort, soundBit, 0);
            emitSnapshot(false);
          }
        }
      };

      return compiled.execute(rt).then(function () {
        if (myRunId !== activeRunId || !running) return { ok: true };
        emitSnapshot(false);
        // mikroC PRO for PIC sonundaki örtük sonsuz bekleme (L_end_main):
        // main() bitse bile kullanıcı Durdur diyene kadar LCD/LED durumunu koru
        return holdUntilStopped().then(
          function () { return { ok: true }; },
          function (e) {
            if (e instanceof SimAbortError) return { ok: true };
            throw e;
          }
        );
      }).catch(function (err) {
        if (err instanceof SimAbortError || myRunId !== activeRunId) {
          return { ok: true };
        }
        handleRuntimeError(err);
        var rMsg = 'Çalışma Zamanı Hatası — ' + (err && err.message ? err.message : String(err));
        return { ok: false, error: rMsg };
      });
    }

    function updateCircuit(newCircuit) {
      if (disposed) return;
      bridge = createBridge(newCircuit);
      if (currentBank && typeof currentBank.setBridge === 'function') {
        currentBank.setBridge(bridge);
      }
      lastSnapshotJson = '';
      if (running) {
        emitSnapshot(true);
      }
    }

    return {
      start: start,
      stop: stop,
      updateCircuit: updateCircuit,
      isRunning: function () {
        return running;
      },
      setButton: function (compId, pressed) {
        var prevRb0 = bridge.readDigitalPin('RB0') ? 1 : 0;
        var ok = bridge.setButton(compId, pressed);
        if (ok && running) {
          var nextRb0 = bridge.readDigitalPin('RB0') ? 1 : 0;
          if (onRb0Edge && prevRb0 !== nextRb0) {
            onRb0Edge(prevRb0, nextRb0, !!pressed);
          }
          emitSnapshot(false);
        }
        return ok;
      },
      setPotentiometer: function (compId, val01) {
        return bridge.setPotentiometer(compId, val01);
      },
      getSnapshot: function () {
        return computeSnapshot();
      },
      snapshot: function () {
        return computeSnapshot();
      },
      getBridge: function () {
        return bridge;
      },
      getMetadata: function () {
        return bridge.getMetadata();
      },
      dispose: function () {
        disposed = true;
        stop();
      }
    };
  }

  /* =========================================================
   * 5) DIŞA AÇILAN API (window.MicroLab.sim)
   * ========================================================= */

  MicroLab.sim = {
    VERSION: VERSION,
    CircuitBridge: createBridge,
    createBridge: createBridge,
    MikroCRuntime: {
      compile: compileMikroC
    },
    compileMikroC: compileMikroC,
    createSession: createSession
  };
})(window);
