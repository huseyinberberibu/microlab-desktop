/*!
 * MicroLab 3D — Fiziksel Breadboard Şerit Çözümleyici ve 1-Pin Taşıma Motoru (v1.0.0)
 * -----------------------------------------------------------------------------------
 * Saf (DOM / Three.js bağımsız) Vanilla JS modülü.
 * Klasik <script> (IIFE) olarak yüklenir; ES module KULLANILMAZ.
 * Dışa açılan API: window.MicroLab.breadboardSolver
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};
  var VERSION = '1.0.0';

  var ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  var ROW_INDEX = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7, i: 8, j: 9 };
  var MAX_COL = 63;
  var MAX_RAIL = 50;

  var PIC_NUM_TO_NAME = {
    1: 'MCLR', 2: 'RA0', 3: 'RA1', 4: 'RA2', 5: 'RA3',
    6: 'RA4', 7: 'RA5', 8: 'RE0', 9: 'RE1', 10: 'RE2',
    11: '11', 12: '12', 13: 'RA7', 14: 'RA6', 15: 'RC0',
    16: 'RC1', 17: 'RC2', 18: 'RC3', 19: 'RD0', 20: 'RD1',
    21: 'RD2', 22: 'RD3', 23: 'RC4', 24: 'RC5', 25: 'RC6',
    26: 'RC7', 27: 'RD4', 28: 'RD5', 29: 'RD6', 30: 'RD7',
    31: '31', 32: '32', 33: 'RB0', 34: 'RB1', 35: 'RB2',
    36: 'RB3', 37: 'RB4', 38: 'RB5', 39: 'RB6', 40: 'RB7'
  };

  var PIC_POWER_PINS = {
    '11': '+5V', '32': '+5V', VDD: '+5V',
    '12': 'GND', '31': 'GND', VSS: 'GND'
  };

  var TWO_TERMINAL_TYPES = {
    resistor: true,
    led: true,
    button: true,
    buzzer: true,
    capacitor: true,
    crystal: true,
    dcmotor: true
  };

  var OPEN_BRANCH_LOAD_TYPES = {
    led: true,
    button: true,
    buzzer: true,
    dcmotor: true
  };

  function str(v) {
    if (v == null) return '';
    return String(v).trim();
  }

  function deepClone(val) {
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      var arr = new Array(val.length);
      for (var i = 0; i < val.length; i++) arr[i] = deepClone(val[i]);
      return arr;
    }
    var out = {};
    var keys = Object.keys(val);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      out[key] = deepClone(val[key]);
    }
    return out;
  }

  function cloneLayout(layout) {
    return deepClone(layout);
  }

  /**
   * Breadboard delik kimliğini ayrıştırır ve elektriksel şerit anahtarını üretir.
   */
  function parseHole(holeStr) {
    var s = str(holeStr);
    if (!s) return null;

    var bm = /^([a-jA-J])([1-9]|[1-5][0-9]|6[0-3])$/.exec(s);
    if (bm) {
      var row = bm[1].toLowerCase();
      var col = parseInt(bm[2], 10);
      var rIdx = ROW_INDEX[row];
      if (rIdx == null || col < 1 || col > MAX_COL) return null;
      return {
        kind: 'board',
        hole: row + col,
        row: row,
        col: col,
        rail: null,
        index: null,
        stripKey: (rIdx <= 4 ? 'TOP:' : 'BOT:') + col
      };
    }

    var rm = /^(TP|TN|BP|BN)([1-9]|[1-4][0-9]|50)$/i.exec(s);
    if (rm) {
      var rail = rm[1].toUpperCase();
      var idx = parseInt(rm[2], 10);
      if (idx < 1 || idx > MAX_RAIL) return null;
      return {
        kind: 'rail',
        hole: rail + idx,
        row: null,
        col: null,
        rail: rail,
        index: idx,
        stripKey: (rail === 'TP' || rail === 'BP') ? 'POWER:+5V' : 'POWER:GND'
      };
    }

    return null;
  }

  function isOffBoardPart(part) {
    if (!part) return false;
    var t = str(part.type).toLowerCase();
    if (t === 'pickit3' || t === 'pickit' || t === 'pk3') return true;
    return !!(part.grid && part.grid.offBoard);
  }

  function getPrimaryPinItems(part) {
    if (!part) return [];
    if (Array.isArray(part.pins) && part.pins.length > 0) return part.pins;
    if (Array.isArray(part.terminals) && part.terminals.length > 0) return part.terminals;
    return [];
  }

  function resolveItemHole(part, item, index) {
    if (item && item.hole) return str(item.hole);
    if (part && Array.isArray(part._lastHoles) && part._lastHoles[index]) {
      return str(part._lastHoles[index]);
    }
    return '';
  }

  function expandGridHoles(grid) {
    var holes = [];
    if (!grid || grid.offBoard) return holes;
    var startRow = ROW_INDEX[str(grid.row).toLowerCase()];
    if (startRow == null) return holes;
    var w = Math.max(1, parseInt(grid.width, 10) || 1);
    var h = Math.max(1, parseInt(grid.height, 10) || 1);
    for (var dy = 0; dy < h; dy++) {
      var rIdx = startRow + dy;
      if (rIdx < 0 || rIdx >= ROWS.length) return null;
      for (var dx = 0; dx < w; dx++) {
        var col = grid.col + dx;
        if (col < 1 || col > MAX_COL) return null;
        holes.push(ROWS[rIdx] + col);
      }
    }
    return holes;
  }

  function collectPartOccupiedHoles(part) {
    var map = {};
    if (!part || part.unplugged || isOffBoardPart(part)) return map;
    if (part.grid) {
      var gHoles = expandGridHoles(part.grid);
      if (gHoles) {
        for (var i = 0; i < gHoles.length; i++) map[gHoles[i]] = part.id;
      }
    }
    var items = getPrimaryPinItems(part);
    for (var j = 0; j < items.length; j++) {
      var parsed = parseHole(items[j] && items[j].hole);
      if (parsed && parsed.kind === 'board') {
        map[parsed.hole] = part.id;
      }
    }
    return map;
  }

  /**
   * Parçanın mevcut pin/terminal ofsetlerini koruyarak targetAnchorHole
   * referansına göre 1 pin 1 pin yeni delik listesini hesaplar.
   */
  function computePartHoles(part, targetAnchorHole) {
    if (!part) {
      return {
        valid: false,
        movable: false,
        reason: 'Parça bulunamadı.',
        newHoles: [],
        bodyHoles: [],
        newGrid: null,
        newPins: [],
        newTerminals: []
      };
    }

    if (isOffBoardPart(part)) {
      return {
        valid: false,
        movable: false,
        reason: 'PICkit3 breadboard dışındadır, taşınamaz.',
        newHoles: [],
        bodyHoles: [],
        newGrid: null,
        newPins: [],
        newTerminals: []
      };
    }

    var target = parseHole(targetAnchorHole);
    if (!target || target.kind !== 'board') {
      return {
        valid: false,
        movable: true,
        reason: 'Hedef delik geçerli bir breadboard gövde deliği değil: ' + str(targetAnchorHole),
        newHoles: [],
        bodyHoles: [],
        newGrid: null,
        newPins: [],
        newTerminals: []
      };
    }

    var items = getPrimaryPinItems(part);
    var parsedItems = [];
    var hasUpperPin = false;
    var hasLowerPin = false;
    var minCol = Infinity;

    for (var i = 0; i < items.length; i++) {
      var rawH = resolveItemHole(part, items[i], i);
      var pHole = parseHole(rawH);
      if (!pHole || pHole.kind !== 'board') {
        return {
          valid: false,
          movable: true,
          reason: part.id + ' parçasının mevcut pin deliği geçersiz: ' + rawH,
          newHoles: [],
          bodyHoles: [],
          newGrid: null,
          newPins: [],
          newTerminals: []
        };
      }
      var pRowIdx = ROW_INDEX[pHole.row];
      if (pRowIdx <= 4) hasUpperPin = true;
      else hasLowerPin = true;
      if (pHole.col < minCol) minCol = pHole.col;
      parsedItems.push({ col: pHole.col, rowIdx: pRowIdx, hole: pHole.hole });
    }

    var gridHasBothHalves = false;
    if (part.grid && ROW_INDEX[str(part.grid.row).toLowerCase()] != null) {
      var gStart = ROW_INDEX[str(part.grid.row).toLowerCase()];
      var gEnd = gStart + Math.max(1, parseInt(part.grid.height, 10) || 1) - 1;
      if (gStart <= 4 && gEnd >= 5) gridHasBothHalves = true;
    }

    var spansCenter = (hasUpperPin && hasLowerPin) || gridHasBothHalves;

    var anchorCol;
    var anchorRowIdx;
    if (part.grid && typeof part.grid.col === 'number' && ROW_INDEX[str(part.grid.row).toLowerCase()] != null) {
      anchorCol = part.grid.col;
      anchorRowIdx = ROW_INDEX[str(part.grid.row).toLowerCase()];
    } else if (parsedItems.length > 0) {
      anchorCol = spansCenter ? minCol : parsedItems[0].col;
      anchorRowIdx = parsedItems[0].rowIdx;
    } else {
      return {
        valid: false,
        movable: true,
        reason: part.id + ' parçasında taşınacak pin/grid tanımı yok.',
        newHoles: [],
        bodyHoles: [],
        newGrid: null,
        newPins: [],
        newTerminals: []
      };
    }

    var targetRowIdx = ROW_INDEX[target.row];
    var dCol = target.col - anchorCol;
    var dRow = spansCenter ? 0 : (targetRowIdx - anchorRowIdx);

    var newHoles = [];
    var shiftedUpper = false;
    var shiftedLower = false;

    for (var j = 0; j < parsedItems.length; j++) {
      var nCol = parsedItems[j].col + dCol;
      var nRowIdx = parsedItems[j].rowIdx + dRow;
      if (nCol < 1 || nCol > MAX_COL || nRowIdx < 0 || nRowIdx >= ROWS.length) {
        return {
          valid: false,
          movable: true,
          reason: 'Breadboard sınırları dışına taşıyor (' + part.id + ').',
          newHoles: [],
          bodyHoles: [],
          newGrid: null,
          newPins: [],
          newTerminals: []
        };
      }
      if (nRowIdx <= 4) shiftedUpper = true;
      else shiftedLower = true;
      newHoles.push(ROWS[nRowIdx] + nCol);
    }

    var newGrid = null;
    var bodyHoleMap = {};
    if (part.grid) {
      var ngRowIdx = anchorRowIdx + dRow;
      var ngCol = anchorCol + dCol;
      var ngW = Math.max(1, parseInt(part.grid.width, 10) || 1);
      var ngH = Math.max(1, parseInt(part.grid.height, 10) || 1);

      if (ngCol < 1 || (ngCol + ngW - 1) > MAX_COL || ngRowIdx < 0 || (ngRowIdx + ngH - 1) >= ROWS.length) {
        return {
          valid: false,
          movable: true,
          reason: 'Bileşen gövdesi breadboard sınırları dışına taşıyor (' + part.id + ').',
          newHoles: [],
          bodyHoles: [],
          newGrid: null,
          newPins: [],
          newTerminals: []
        };
      }

      if (ngRowIdx <= 4 && (ngRowIdx + ngH - 1) >= 5) {
        shiftedUpper = true;
        shiftedLower = true;
      } else if (ngRowIdx <= 4) {
        shiftedUpper = true;
      } else {
        shiftedLower = true;
      }

      newGrid = deepClone(part.grid);
      newGrid.col = ngCol;
      newGrid.row = ROWS[ngRowIdx];

      var gCells = expandGridHoles(newGrid);
      if (!gCells) {
        return {
          valid: false,
          movable: true,
          reason: 'Geçersiz bileşen grid alanı (' + part.id + ').',
          newHoles: [],
          bodyHoles: [],
          newGrid: null,
          newPins: [],
          newTerminals: []
        };
      }
      for (var gi = 0; gi < gCells.length; gi++) bodyHoleMap[gCells[gi]] = true;
    }

    if (!spansCenter && shiftedUpper && shiftedLower) {
      return {
        valid: false,
        movable: true,
        reason: 'Tek yarıda duran parça orta kanalı kesemez (' + part.id + ').',
        newHoles: [],
        bodyHoles: [],
        newGrid: null,
        newPins: [],
        newTerminals: []
      };
    }

    for (var hi = 0; hi < newHoles.length; hi++) bodyHoleMap[newHoles[hi]] = true;

    var newPins = Array.isArray(part.pins) ? deepClone(part.pins) : [];
    for (var pi = 0; pi < newPins.length && pi < newHoles.length; pi++) {
      newPins[pi].hole = newHoles[pi];
    }

    var newTerminals = Array.isArray(part.terminals) ? deepClone(part.terminals) : [];
    for (var ti = 0; ti < newTerminals.length && ti < newHoles.length; ti++) {
      newTerminals[ti].hole = newHoles[ti];
    }

    return {
      valid: true,
      movable: true,
      reason: null,
      dCol: dCol,
      dRow: dRow,
      newHoles: newHoles,
      bodyHoles: Object.keys(bodyHoleMap),
      newGrid: newGrid,
      newPins: newPins,
      newTerminals: newTerminals
    };
  }

  function findPartById(layout, partId) {
    if (!layout || !Array.isArray(layout.parts)) return null;
    var targetId = str(partId);
    for (var i = 0; i < layout.parts.length; i++) {
      if (str(layout.parts[i] && layout.parts[i].id) === targetId) return layout.parts[i];
    }
    return null;
  }

  function findCableById(layout, cableId) {
    if (!layout || !Array.isArray(layout.cables)) return null;
    var targetId = str(cableId);
    for (var i = 0; i < layout.cables.length; i++) {
      if (str(layout.cables[i] && layout.cables[i].id) === targetId) return layout.cables[i];
    }
    return null;
  }

  var userCableSeq = 0;

  /**
   * Direncin tek bir bacağını (legIndex: 0 veya 1) hedef board deliğine esnetme/taşıma
   * işleminin fiziksel kurallara uygunluğunu doğrular.
   */
  function validateResistorLegMove(layout, partId, legIndex, targetHole) {
    var part = findPartById(layout, partId);
    if (!part) {
      return { valid: false, reason: 'Parça bulunamadı: ' + str(partId), hole: null, newGrid: null };
    }
    if (str(part.type).toLowerCase() !== 'resistor') {
      return { valid: false, reason: 'Yalnızca direnç bacakları esnetilebilir.', hole: null, newGrid: null };
    }
    if (legIndex !== 0 && legIndex !== 1) {
      return { valid: false, reason: 'Geçersiz bacak indeksi: ' + String(legIndex), hole: null, newGrid: null };
    }

    var parsed = parseHole(targetHole);
    if (!parsed || parsed.kind !== 'board') {
      return { valid: false, reason: 'Direnç bacağı yalnızca geçerli bir board deliğine takılabilir.', hole: null, newGrid: null };
    }

    var items = getPrimaryPinItems(part);
    var otherIdx = 1 - legIndex;
    var otherHoleStr = resolveItemHole(part, items[otherIdx], otherIdx);
    var otherParsed = parseHole(otherHoleStr);
    if (!otherParsed || otherParsed.kind !== 'board') {
      return { valid: false, reason: 'Diğer bacağın konumu geçersiz.', hole: null, newGrid: null };
    }

    if (parsed.hole === otherParsed.hole) {
      return { valid: false, reason: 'İki bacak aynı delikte olamaz.', hole: null, newGrid: null };
    }

    var dCol = Math.abs(parsed.col - otherParsed.col);
    var dRow = Math.abs(ROW_INDEX[parsed.row] - ROW_INDEX[otherParsed.row]);
    var dist = Math.sqrt(dCol * dCol + dRow * dRow);
    if (dist < 1 || dist > 12) {
      return { valid: false, reason: 'Bacaklar arası mesafe 1 ile 12 delik arasında olmalıdır.', hole: null, newGrid: null };
    }

    var parts = Array.isArray(layout.parts) ? layout.parts : [];
    for (var i = 0; i < parts.length; i++) {
      var other = parts[i];
      if (!other || str(other.id) === str(part.id) || other.unplugged || isOffBoardPart(other)) continue;
      var otherMap = collectPartOccupiedHoles(other);
      if (otherMap[parsed.hole]) {
        return {
          valid: false,
          reason: parsed.hole + ' deliği ' + otherMap[parsed.hole] + ' bileşeni ile çakışıyor.',
          hole: null,
          newGrid: null
        };
      }
    }

    var minCol = Math.min(parsed.col, otherParsed.col);
    var maxCol = Math.max(parsed.col, otherParsed.col);
    var minRowIdx = Math.min(ROW_INDEX[parsed.row], ROW_INDEX[otherParsed.row]);
    var maxRowIdx = Math.max(ROW_INDEX[parsed.row], ROW_INDEX[otherParsed.row]);
    var width = maxCol - minCol + 1;
    var height = maxRowIdx - minRowIdx + 1;

    var newGrid = part.grid ? deepClone(part.grid) : {};
    newGrid.col = minCol;
    newGrid.row = ROWS[minRowIdx];
    newGrid.width = width;
    newGrid.height = height;
    newGrid.orientation = height > width ? 'vertical' : 'horizontal';

    return {
      valid: true,
      reason: null,
      hole: parsed.hole,
      newGrid: newGrid
    };
  }

  /**
   * Geçerliyse klonlanan layout içinde direncin belirtilen bacağını hedef deliğe taşır.
   */
  function moveResistorLeg(layout, partId, legIndex, targetHole) {
    var next = cloneLayout(layout);
    var check = validateResistorLegMove(next, partId, legIndex, targetHole);
    if (!check.valid) return next;

    var part = findPartById(next, partId);
    var otherIdx = 1 - legIndex;
    var items = getPrimaryPinItems(part);
    var otherHoleStr = resolveItemHole(part, items[otherIdx], otherIdx);

    if (Array.isArray(part.terminals)) {
      if (part.terminals[legIndex]) part.terminals[legIndex].hole = check.hole;
      if (part.terminals[otherIdx] && !part.terminals[otherIdx].hole && otherHoleStr) {
        part.terminals[otherIdx].hole = otherHoleStr;
      }
    }
    if (Array.isArray(part.pins)) {
      if (part.pins[legIndex]) part.pins[legIndex].hole = check.hole;
      if (part.pins[otherIdx] && !part.pins[otherIdx].hole && otherHoleStr) {
        part.pins[otherIdx].hole = otherHoleStr;
      }
    }

    part.unplugged = false;
    delete part._lastHoles;
    part.grid = check.newGrid;
    return next;
  }

  /**
   * Parçanın hedef deliğe taşınabilirliğini (sınır + gövde/pin çakışması) doğrular.
   */
  function validatePartMove(layout, partId, targetAnchorHole) {
    var part = findPartById(layout, partId);
    if (!part) {
      return { valid: false, reason: 'Parça bulunamadı: ' + str(partId), newHoles: [], newGrid: null };
    }

    var computed = computePartHoles(part, targetAnchorHole);
    if (!computed.valid) {
      return {
        valid: false,
        movable: computed.movable,
        reason: computed.reason,
        newHoles: [],
        newGrid: null
      };
    }

    var occupied = {};
    var parts = Array.isArray(layout.parts) ? layout.parts : [];
    for (var i = 0; i < parts.length; i++) {
      var other = parts[i];
      if (!other || str(other.id) === str(part.id) || other.unplugged || isOffBoardPart(other)) continue;
      var otherMap = collectPartOccupiedHoles(other);
      var hKeys = Object.keys(otherMap);
      for (var k = 0; k < hKeys.length; k++) {
        occupied[hKeys[k]] = other.id;
      }
    }

    for (var b = 0; b < computed.bodyHoles.length; b++) {
      var bh = computed.bodyHoles[b];
      if (occupied[bh]) {
        return {
          valid: false,
          movable: true,
          reason: bh + ' deliği ' + occupied[bh] + ' bileşeni ile çakışıyor.',
          newHoles: [],
          newGrid: null
        };
      }
    }

    return {
      valid: true,
      movable: true,
      reason: null,
      newHoles: computed.newHoles,
      newGrid: computed.newGrid
    };
  }

  /**
   * Geçerliyse yeni layout kopyasında parçayı hedef konuma taşır ve tekrar takar.
   */
  function movePart(layout, partId, targetAnchorHole) {
    var next = cloneLayout(layout);
    var check = validatePartMove(next, partId, targetAnchorHole);
    if (!check.valid) return next;

    var part = findPartById(next, partId);
    var computed = computePartHoles(part, targetAnchorHole);
    if (!computed.valid) return next;

    part.unplugged = false;
    if (computed.newGrid) part.grid = computed.newGrid;
    if (Array.isArray(part.pins) && part.pins.length > 0) {
      part.pins = computed.newPins;
    }
    if (Array.isArray(part.terminals) && part.terminals.length > 0) {
      part.terminals = computed.newTerminals;
    }
    part._lastHoles = computed.newHoles.slice();
    return next;
  }

  /**
   * Parçayı breadboard'dan söker ve son deliklerini _lastHoles içinde saklar.
   */
  function unplugPart(layout, partId) {
    var next = cloneLayout(layout);
    var part = findPartById(next, partId);
    if (!part || isOffBoardPart(part)) return next;

    var items = getPrimaryPinItems(part);
    var last = [];
    for (var i = 0; i < items.length; i++) {
      var h = resolveItemHole(part, items[i], i);
      if (h) last.push(h);
    }
    if (last.length > 0) part._lastHoles = last;
    part.unplugged = true;
    return next;
  }

  /**
   * Kablonun tek ucunun hedef deliğe taşınabilirliğini kontrol eder.
   */
  function validateCableEndMove(layout, cableId, endKey, targetHole) {
    if (endKey !== 'from' && endKey !== 'to') {
      return { valid: false, reason: 'Geçersiz kablo ucu anahtarı: ' + str(endKey) };
    }
    var cable = findCableById(layout, cableId);
    if (!cable) {
      return { valid: false, reason: 'Kablo bulunamadı: ' + str(cableId) };
    }
    var parsed = parseHole(targetHole);
    if (!parsed) {
      return { valid: false, reason: 'Geçersiz hedef delik: ' + str(targetHole) };
    }

    var otherKey = endKey === 'from' ? 'to' : 'from';
    var otherEnd = cable[otherKey];
    if (otherEnd && otherEnd.hole) {
      var otherPart = otherEnd.partId ? findPartById(layout, otherEnd.partId) : null;
      var otherOffBoard = otherPart && isOffBoardPart(otherPart) && !otherEnd._movedToBoard;
      if (!otherOffBoard) {
        var otherParsed = parseHole(otherEnd.hole);
        if (otherParsed && otherParsed.hole === parsed.hole) {
          return { valid: false, reason: 'Kablonun iki ucu aynı deliğe takılamaz: ' + parsed.hole };
        }
      }
    }

    return { valid: true, reason: null, hole: parsed.hole, stripKey: parsed.stripKey };
  }

  /**
   * Kablonun ilgili ucunu günceller, ara noktaları temizler ve takılı hale getirir.
   */
  function moveCableEnd(layout, cableId, endKey, targetHole) {
    var next = cloneLayout(layout);
    var check = validateCableEndMove(next, cableId, endKey, targetHole);
    if (!check.valid) return next;

    var cable = findCableById(next, cableId);
    cable[endKey] = { hole: check.hole, _movedToBoard: true };
    delete cable.points;
    cable.unplugged = false;
    return next;
  }

  function shiftHoleByDelta(holeStr, deltaCol, deltaRow) {
    var parsed = parseHole(holeStr);
    if (!parsed) return null;
    var dCol = parseInt(deltaCol, 10) || 0;
    var dRow = parseInt(deltaRow, 10) || 0;

    if (parsed.kind === 'board') {
      var nCol = parsed.col + dCol;
      var nRowIdx = ROW_INDEX[parsed.row] + dRow;
      if (nCol < 1 || nCol > MAX_COL || nRowIdx < 0 || nRowIdx >= ROWS.length) return null;
      return ROWS[nRowIdx] + nCol;
    }

    var nIndex = parsed.index + dCol;
    if (nIndex < 1 || nIndex > MAX_RAIL) return null;
    if (dRow === 0) return parsed.rail + nIndex;

    var railGroup = (parsed.rail === 'TP' || parsed.rail === 'TN') ? ['TP', 'TN'] : ['BP', 'BN'];
    var curPos = parsed.rail === railGroup[0] ? 0 : 1;
    var nextPos = curPos + dRow;
    if (nextPos < 0 || nextPos > 1) return null;
    return railGroup[nextPos] + nIndex;
  }

  /**
   * Kablonun her iki ucunu birlikte (deltaCol, deltaRow) kadar 1 pin 1 pin kaydırır.
   */
  function moveWholeCable(layout, cableId, deltaCol, deltaRow) {
    var next = cloneLayout(layout);
    var cable = findCableById(next, cableId);
    if (!cable || !cable.from || !cable.to) return next;

    var fromPart = cable.from.partId ? findPartById(next, cable.from.partId) : null;
    var toPart = cable.to.partId ? findPartById(next, cable.to.partId) : null;
    if ((fromPart && isOffBoardPart(fromPart) && !cable.from._movedToBoard) ||
        (toPart && isOffBoardPart(toPart) && !cable.to._movedToBoard)) {
      return next;
    }

    var newFrom = shiftHoleByDelta(cable.from.hole, deltaCol, deltaRow);
    var newTo = shiftHoleByDelta(cable.to.hole, deltaCol, deltaRow);
    if (!newFrom || !newTo || newFrom === newTo) return next;

    cable.from = { hole: newFrom, _movedToBoard: true };
    cable.to = { hole: newTo, _movedToBoard: true };
    delete cable.points;
    cable.unplugged = false;
    return next;
  }

  /**
   * Kabloyu breadboard'dan tamamen söker.
   */
  function unplugCable(layout, cableId) {
    var next = cloneLayout(layout);
    var cable = findCableById(next, cableId);
    if (!cable) return next;

    cable._lastHoles = {
      from: cable.from ? cable.from.hole : null,
      to: cable.to ? cable.to.hole : null
    };
    cable.unplugged = true;
    return next;
  }

  /**
   * İki geçerli ve farklı delik arasına kullanıcı tanımlı yeni bir kablo ekler.
   */
  function addCable(layout, fromHole, toHole, options) {
    var pFrom = parseHole(fromHole);
    var pTo = parseHole(toHole);
    if (!pFrom || !pTo) {
      return { ok: false, layout: cloneLayout(layout), cable: null, reason: 'Geçersiz delik kimliği.' };
    }
    if (pFrom.hole === pTo.hole) {
      return { ok: false, layout: cloneLayout(layout), cable: null, reason: 'Başlangıç ve bitiş deliği aynı olamaz.' };
    }

    var next = cloneLayout(layout) || {};
    if (!Array.isArray(next.cables)) next.cables = [];

    var id;
    do {
      userCableSeq++;
      id = 'w-user-' + userCableSeq;
    } while (findCableById(next, id));

    var cable = {
      id: id,
      net: 'USER',
      color: (options && options.color) || '#38bdf8',
      from: { hole: pFrom.hole, partId: null, pin: null },
      to: { hole: pTo.hole, partId: null, pin: null },
      kind: (options && options.kind) || 'signal',
      userAdded: true
    };

    next.cables.push(cable);
    return { ok: true, layout: next, cable: cable, reason: null };
  }

  /**
   * Belirtilen kabloyu klonlanan layout.cables dizisinden tamamen siler.
   */
  function removeCable(layout, cableId) {
    var next = cloneLayout(layout);
    if (!next || !Array.isArray(next.cables)) return next;

    var targetId = str(cableId);
    var filtered = [];
    for (var i = 0; i < next.cables.length; i++) {
      var c = next.cables[i];
      if (str(c && c.id) !== targetId) filtered.push(c);
    }
    next.cables = filtered;
    return next;
  }

  function resolvePinLabelForPart(part, item, index) {
    var type = str(part.type).toLowerCase();
    var num = item && item.number != null ? String(item.number) : '';
    var name = item && item.name ? str(item.name) : '';

    if (type === 'pic16f887') {
      if (num && PIC_POWER_PINS[num]) return num;
      if (name && !PIC_POWER_PINS[name.toUpperCase()]) return name;
      if (num && PIC_NUM_TO_NAME[num]) return PIC_NUM_TO_NAME[num];
      return name || num || String(index + 1);
    }

    if (type === 'lcd16x2' || type === 'l293d') {
      return num || name || String(index + 1);
    }

    return name || num || String(index + 1);
  }

  function resolveCableEndpointStrip(end, layout) {
    if (!end || !end.hole) return null;
    if (end.partId && !end._movedToBoard) {
      var refPart = findPartById(layout, end.partId);
      if (refPart && isOffBoardPart(refPart)) {
        return 'OFFBOARD:' + refPart.id + ':' + str(end.pin || end.hole);
      }
    }
    var parsed = parseHole(end.hole);
    return parsed ? parsed.stripKey : null;
  }

  /**
   * Fiziksel breadboard şeritleri ve takılı kablolar üzerinden gerçek elektrik
   * devresini (CircuitBridge uyumlu connections + teşhis özeti) çözümler.
   */
  function extractCircuit(baseCircuit, layout) {
    var base = baseCircuit || {};
    var parts = (layout && Array.isArray(layout.parts)) ? layout.parts : [];
    var cables = (layout && Array.isArray(layout.cables)) ? layout.cables : [];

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

    ufFind('POWER:+5V');
    ufFind('POWER:GND');

    var stripTerms = {};
    var partTotalPinCount = {};
    var floatingCables = [];
    var validCableInfos = [];
    var stripCableDegree = {};

    for (var pi = 0; pi < parts.length; pi++) {
      var part = parts[pi];
      if (!part || isOffBoardPart(part)) continue;
      if (part.unplugged) continue;

      var items = getPrimaryPinItems(part);
      partTotalPinCount[part.id] = items.length;

      for (var ti = 0; ti < items.length; ti++) {
        var pParsed = parseHole(items[ti] && items[ti].hole);
        if (!pParsed) continue;
        var sKey = pParsed.stripKey;
        ufFind(sKey);
        if (!stripTerms[sKey]) stripTerms[sKey] = [];
        var pinLabel = resolvePinLabelForPart(part, items[ti], ti);
        var picPower = null;
        if (str(part.type).toLowerCase() === 'pic16f887') {
          var rawNum = items[ti] && items[ti].number != null ? String(items[ti].number) : '';
          var rawName = items[ti] && items[ti].name ? str(items[ti].name).toUpperCase() : '';
          picPower = PIC_POWER_PINS[rawNum] || PIC_POWER_PINS[rawName] || null;
        }
        stripTerms[sKey].push({
          component: part.id,
          pin: pinLabel,
          partType: str(part.type).toLowerCase(),
          picPower: picPower,
          stripKey: sKey
        });
      }
    }

    for (var ci = 0; ci < cables.length; ci++) {
      var cable = cables[ci];
      if (!cable) continue;
      var cid = str(cable.id || ('cable-' + (ci + 1)));

      if (cable.unplugged || !cable.from || !cable.to || !cable.from.hole || !cable.to.hole) {
        floatingCables.push(cid);
        continue;
      }

      var fromStrip = resolveCableEndpointStrip(cable.from, layout);
      var toStrip = resolveCableEndpointStrip(cable.to, layout);
      if (!fromStrip || !toStrip) {
        floatingCables.push(cid);
        continue;
      }

      ufUnion(fromStrip, toStrip);
      stripCableDegree[fromStrip] = (stripCableDegree[fromStrip] || 0) + 1;
      stripCableDegree[toStrip] = (stripCableDegree[toStrip] || 0) + 1;
      validCableInfos.push({
        id: cid,
        fromStrip: fromStrip,
        toStrip: toStrip
      });
    }

    var netMap = {};
    function ensureNet(root) {
      if (!netMap[root]) {
        netMap[root] = {
          has5V: false,
          hasGND: false,
          hasOffBoard: false,
          terms: []
        };
      }
      return netMap[root];
    }

    ensureNet(ufFind('POWER:+5V')).has5V = true;
    ensureNet(ufFind('POWER:GND')).hasGND = true;

    var allNodes = Object.keys(ufParent);
    for (var ni = 0; ni < allNodes.length; ni++) {
      var nodeKey = allNodes[ni];
      if (nodeKey.indexOf('OFFBOARD:') === 0) {
        ensureNet(ufFind(nodeKey)).hasOffBoard = true;
      }
    }

    var stripKeys = Object.keys(stripTerms);
    for (var si = 0; si < stripKeys.length; si++) {
      var sk = stripKeys[si];
      var root = ufFind(sk);
      var bucket = ensureNet(root);
      var list = stripTerms[sk];
      for (var li = 0; li < list.length; li++) {
        bucket.terms.push(list[li]);
      }
    }

    for (var vci = 0; vci < validCableInfos.length; vci++) {
      var vc = validCableInfos[vci];
      var fIsPowerOrOff = vc.fromStrip.indexOf('POWER:') === 0 || vc.fromStrip.indexOf('OFFBOARD:') === 0;
      var tIsPowerOrOff = vc.toStrip.indexOf('POWER:') === 0 || vc.toStrip.indexOf('OFFBOARD:') === 0;
      var fDeadEnd = !fIsPowerOrOff && !stripTerms[vc.fromStrip] && (stripCableDegree[vc.fromStrip] || 0) <= 1;
      var tDeadEnd = !tIsPowerOrOff && !stripTerms[vc.toStrip] && (stripCableDegree[vc.toStrip] || 0) <= 1;

      var netBucket = ensureNet(ufFind(vc.fromStrip));
      var endpointTotal = netBucket.terms.length + (netBucket.has5V ? 1 : 0) + (netBucket.hasGND ? 1 : 0) + (netBucket.hasOffBoard ? 1 : 0);

      if (fDeadEnd || tDeadEnd || endpointTotal < 2) {
        if (floatingCables.indexOf(vc.id) < 0) floatingCables.push(vc.id);
      }
    }

    var connections = [];
    var seenConn = {};
    var connectedPinsByPart = {};
    var activeNetCount = 0;

    function markPartPinConnected(compId, pinName) {
      if (!connectedPinsByPart[compId]) connectedPinsByPart[compId] = {};
      connectedPinsByPart[compId][pinName] = true;
    }

    function addConn(epA, epB) {
      var kA = epA.component + ':' + (epA.pin || '');
      var kB = epB.component + ':' + (epB.pin || '');
      if (kA === kB) return;
      var pairKey = kA < kB ? (kA + '|' + kB) : (kB + '|' + kA);
      if (seenConn[pairKey]) return;
      seenConn[pairKey] = true;

      var fromObj = { component: epA.component };
      if (epA.pin) fromObj.pin = epA.pin;
      var toObj = { component: epB.component };
      if (epB.pin) toObj.pin = epB.pin;

      connections.push({ from: fromObj, to: toObj });
      if (epA.component !== '+5V' && epA.component !== 'GND') markPartPinConnected(epA.component, epA.pin || '');
      if (epB.component !== '+5V' && epB.component !== 'GND') markPartPinConnected(epB.component, epB.pin || '');
    }

    var roots = Object.keys(netMap);
    for (var ri = 0; ri < roots.length; ri++) {
      var net = netMap[roots[ri]];
      var usableTerms = [];
      for (var ut = 0; ut < net.terms.length; ut++) {
        var tm = net.terms[ut];
        if (tm.picPower === '+5V' && !net.has5V) continue;
        if (tm.picPower === 'GND' && !net.hasGND) continue;
        usableTerms.push(tm);
      }

      var beforeLen = connections.length;

      if (net.has5V && net.hasGND) {
        addConn({ component: '+5V' }, { component: 'GND' });
      }

      if (net.has5V || net.hasGND) {
        for (var pt = 0; pt < usableTerms.length; pt++) {
          var tItem = usableTerms[pt];
          if (net.has5V && (!tItem.picPower || tItem.picPower === '+5V')) {
            addConn({ component: tItem.component, pin: tItem.pin }, { component: '+5V' });
          }
          if (net.hasGND && (!tItem.picPower || tItem.picPower === 'GND')) {
            addConn({ component: tItem.component, pin: tItem.pin }, { component: 'GND' });
          }
        }
      } else if (usableTerms.length >= 2) {
        var hubIdx = 0;
        for (var hi = 0; hi < usableTerms.length; hi++) {
          if (usableTerms[hi].partType === 'pic16f887') {
            hubIdx = hi;
            break;
          }
        }
        var hub = usableTerms[hubIdx];
        for (var oi = 0; oi < usableTerms.length; oi++) {
          if (oi === hubIdx) continue;
          addConn(
            { component: hub.component, pin: hub.pin },
            { component: usableTerms[oi].component, pin: usableTerms[oi].pin }
          );
        }
      }

      if (connections.length > beforeLen) activeNetCount++;
    }

    var disconnectedParts = [];
    var openLoadIds = {};
    for (var dpi = 0; dpi < parts.length; dpi++) {
      var dp = parts[dpi];
      if (!dp || isOffBoardPart(dp)) continue;
      if (dp.unplugged) {
        disconnectedParts.push(dp.id);
        continue;
      }
      var connPinMap = connectedPinsByPart[dp.id] || {};
      var connPinCount = Object.keys(connPinMap).length;
      var pType = str(dp.type).toLowerCase();
      if (TWO_TERMINAL_TYPES[pType]) {
        var expected = Math.min(2, partTotalPinCount[dp.id] || 2);
        if (connPinCount < expected) {
          disconnectedParts.push(dp.id);
          if (OPEN_BRANCH_LOAD_TYPES[pType]) openLoadIds[dp.id] = true;
        }
      } else if (connPinCount === 0) {
        disconnectedParts.push(dp.id);
      }
    }

    if (Object.keys(openLoadIds).length > 0) {
      connections = connections.filter(function (c) {
        return !openLoadIds[c.from.component] && !openLoadIds[c.to.component];
      });
    }

    var mergedComponents = Array.isArray(base.components) ? deepClone(base.components) : [];
    var existingCompIds = {};
    for (var mci = 0; mci < mergedComponents.length; mci++) {
      if (mergedComponents[mci] && mergedComponents[mci].id) {
        existingCompIds[str(mergedComponents[mci].id).toLowerCase()] = true;
      }
    }
    for (var lpi = 0; lpi < parts.length; lpi++) {
      var lp = parts[lpi];
      if (!lp || !lp.id || isOffBoardPart(lp)) continue;
      if (!existingCompIds[str(lp.id).toLowerCase()]) {
        mergedComponents.push({
          id: lp.id,
          type: lp.type,
          ref: lp.ref || lp.id,
          label: lp.label || lp.id,
          value: lp.value || '',
          unit: lp.unit || '',
          color: lp.color || '',
          props: lp.props ? deepClone(lp.props) : {}
        });
        existingCompIds[str(lp.id).toLowerCase()] = true;
      }
    }

    var diagnostics = {
      disconnectedParts: disconnectedParts,
      floatingCables: floatingCables,
      netCount: activeNetCount
    };

    var coreCircuit = {
      title: base.title != null ? base.title : (layout && layout.circuitTitle ? layout.circuitTitle : ''),
      summary: base.summary != null ? base.summary : '',
      confidence: base.confidence != null ? base.confidence : 1,
      board: base.board != null ? base.board : '830',
      code: base.code != null ? base.code : '',
      components: mergedComponents,
      connections: connections,
      notes: Array.isArray(base.notes) ? base.notes.slice() : [],
      warnings: Array.isArray(base.warnings) ? base.warnings.slice() : []
    };

    return {
      title: coreCircuit.title,
      summary: coreCircuit.summary,
      confidence: coreCircuit.confidence,
      board: coreCircuit.board,
      code: coreCircuit.code,
      components: coreCircuit.components,
      connections: coreCircuit.connections,
      notes: coreCircuit.notes,
      warnings: coreCircuit.warnings,
      circuit: coreCircuit,
      diagnostics: diagnostics,
      disconnectedParts: disconnectedParts,
      floatingCables: floatingCables,
      netCount: activeNetCount
    };
  }

  MicroLab.breadboardSolver = {
    version: VERSION,
    parseHole: parseHole,
    cloneLayout: cloneLayout,
    computePartHoles: computePartHoles,
    validatePartMove: validatePartMove,
    movePart: movePart,
    unplugPart: unplugPart,
    validateResistorLegMove: validateResistorLegMove,
    moveResistorLeg: moveResistorLeg,
    validateCableEndMove: validateCableEndMove,
    moveCableEnd: moveCableEnd,
    moveWholeCable: moveWholeCable,
    unplugCable: unplugCable,
    addCable: addCable,
    removeCable: removeCable,
    extractCircuit: extractCircuit
  };
})(window);
