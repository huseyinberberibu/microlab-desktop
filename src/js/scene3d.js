/*!
 * MicroLab 3D — Prosedürel Three.js sahnesi (r128)
 * -------------------------------------------------------------
 * Klasik <script>. Dışa açılan API: window.MicroLab.scene3d
 *
 * Sahne yalnızca autoPlacer layout şemasını bilir:
 *   layout.parts[].grid / pins / terminals / props
 *   layout.cables[] (from.hole, to.hole, points, color, kind)
 * Hiçbir deney adı veya özel bileşen kombinasyonu burada sabit değildir.
 */
(function (global) {
  'use strict';

  var MicroLab = global.MicroLab = global.MicroLab || {};

  if (!global.THREE) {
    MicroLab.scene3d = {
      create: function () {
        throw new Error('Three.js yüklenemedi. js/lib/three.min.js dosyasının yerinde olduğundan emin olun.');
      }
    };
    return;
  }

  var THREE = global.THREE;

  /* =========================================================
   * 1) KOORDİNAT SABİTLERİ
   * =========================================================*/

  var PITCH = 0.5;
  var COL_ORIGIN = 32;

  var ROW_ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  var ROW_Z = {
    a: -2.25, b: -1.75, c: -1.25, d: -0.75, e: -0.25,
    f: 0.25, g: 0.75, h: 1.25, i: 1.75, j: 2.25
  };

  var BOARD = {
    width: 32.5,
    depth: 7.8,
    thickness: 0.5,
    columns: 63,
    rows: 10
  };

  var RAIL_X_MIN = -14.5;
  var RAIL_X_MAX = 14.5;
  var RAIL_COUNT = 50;
  var RAIL_STEP = (RAIL_X_MAX - RAIL_X_MIN) / (RAIL_COUNT - 1);
  var RAIL_Z = { TP: -3.0, TN: -3.45, BP: 3.0, BN: 3.45 };
  var BOARD_STACK_GAP = 1.6;

  var BOARD_HOLE_RE = /^([a-j])([1-9]|[1-5][0-9]|6[0-3])$/;
  var RAIL_HOLE_RE = /^(TP|TN|BP|BN)([1-9]|[1-4][0-9]|50)$/;

  var CAMERA_BASE = { x: 19, y: 16.5, z: 24 };
  var CAMERA_TARGET = { x: 0, y: 0.3, z: 0.3 };

  var COLORS = {
    bg: 0x050c14,
    board: 0xe8dcc0,
    boardEdge: 0xcbbd9d,
    boardDark: 0x3a3326,
    hole: 0x1d1a14,
    holeRing: 0xbfb091,
    metal: 0xc9d5dd,
    metalDark: 0x8695a0,
    chip: 0x14181d,
    chipTop: 0x1b2026,
    lcdPcb: 0x0e4a43,
    lcdDark: 0x07131a,
    buttonBase: 0x222c34,
    potBody: 0x2b5b86,
    buzzer: 0x191b1e,
    segment: 0xff3b3b,
    platform: 0x07111a,
    cableDefault: 0x4da3ff
  };

  var MAX_LED_LIGHTS = 4;
  var UP = new THREE.Vector3(0, 1, 0);

  /* =========================================================
   * 2) KÜÇÜK YARDIMCILAR
   * =========================================================*/

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function easeOutCubic(t) {
    var p = 1 - clamp(t, 0, 1);
    return 1 - p * p * p;
  }

  function easeInOutCubic(t) {
    var p = clamp(t, 0, 1);
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  }

  function colX(col) {
    return (Number(col) - COL_ORIGIN) * PITCH;
  }

  function railX(index) {
    return RAIL_X_MIN + (Number(index) - 1) * RAIL_STEP;
  }

  function rowZ(row) {
    return ROW_Z[row] == null ? 0 : ROW_Z[row];
  }

  function rowIndex(row) {
    return ROW_ORDER.indexOf(row);
  }

  function boardOffsetZ(boardIndex) {
    var bi = Number(boardIndex) || 0;
    return bi > 0 ? bi * (BOARD.depth + BOARD_STACK_GAP) : 0;
  }

  function gridToWorld(col, row, boardIndex) {
    return new THREE.Vector3(colX(col), 0, rowZ(row) + boardOffsetZ(boardIndex));
  }

  function railToWorld(rail, index, boardIndex) {
    return new THREE.Vector3(railX(index), 0, (RAIL_Z[rail] == null ? 0 : RAIL_Z[rail]) + boardOffsetZ(boardIndex));
  }

  function resolveHole(hole, boardIndex) {
    if (typeof hole !== 'string') return null;
    var text = hole.trim();
    var bi = Number(boardIndex) || 0;
    var dz = boardOffsetZ(bi);
    var m = BOARD_HOLE_RE.exec(text.toLowerCase());
    if (m) {
      return { x: colX(parseInt(m[2], 10)), z: rowZ(m[1]) + dz, rail: null, board: true, boardIndex: bi };
    }
    m = RAIL_HOLE_RE.exec(text.toUpperCase());
    if (m) {
      return { x: railX(parseInt(m[2], 10)), z: RAIL_Z[m[1]] + dz, rail: m[1], board: false, boardIndex: bi };
    }
    return null;
  }

  function vecFromHole(hole, y, boardIndex) {
    var info = resolveHole(hole, boardIndex);
    if (!info) return null;
    return new THREE.Vector3(info.x, y == null ? 0.02 : y, info.z);
  }

  function worldToNearestHole(vec3) {
    if (!vec3 || !isFinite(vec3.x) || !isFinite(vec3.z)) return null;
    if (Math.abs(vec3.x) > BOARD.width / 2 + 0.45 || Math.abs(vec3.z) > BOARD.depth / 2 + 0.45) {
      return null;
    }

    var bestHole = null;
    var bestDistSq = Infinity;

    var col = clamp(Math.round(vec3.x / PITCH + COL_ORIGIN), 1, BOARD.columns);
    var bx = colX(col);
    for (var r = 0; r < ROW_ORDER.length; r++) {
      var row = ROW_ORDER[r];
      var bz = ROW_Z[row];
      var dSq = (vec3.x - bx) * (vec3.x - bx) + (vec3.z - bz) * (vec3.z - bz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestHole = row + col;
      }
    }

    var rIdx = clamp(Math.round((vec3.x - RAIL_X_MIN) / RAIL_STEP) + 1, 1, RAIL_COUNT);
    var rx = railX(rIdx);
    var railKeys = ['TP', 'TN', 'BP', 'BN'];
    for (var k = 0; k < railKeys.length; k++) {
      var rk = railKeys[k];
      var rz = RAIL_Z[rk];
      var rdSq = (vec3.x - rx) * (vec3.x - rx) + (vec3.z - rz) * (vec3.z - rz);
      if (rdSq < bestDistSq) {
        bestDistSq = rdSq;
        bestHole = rk + rIdx;
      }
    }

    return bestDistSq <= 0.45 ? bestHole : null;
  }

  function shiftHoleLocal(holeStr, deltaCol, deltaRow) {
    if (typeof holeStr !== 'string') return null;
    var text = holeStr.trim();
    var dCol = parseInt(deltaCol, 10) || 0;
    var dRow = parseInt(deltaRow, 10) || 0;
    var m = BOARD_HOLE_RE.exec(text.toLowerCase());
    if (m) {
      var nCol = parseInt(m[2], 10) + dCol;
      var nRowIdx = rowIndex(m[1]) + dRow;
      if (nCol < 1 || nCol > BOARD.columns || nRowIdx < 0 || nRowIdx >= ROW_ORDER.length) return null;
      return ROW_ORDER[nRowIdx] + nCol;
    }
    m = RAIL_HOLE_RE.exec(text.toUpperCase());
    if (m) {
      var nIndex = parseInt(m[2], 10) + dCol;
      if (nIndex < 1 || nIndex > RAIL_COUNT) return null;
      if (dRow === 0) return m[1] + nIndex;
      var railGroup = (m[1] === 'TP' || m[1] === 'TN') ? ['TP', 'TN'] : ['BP', 'BN'];
      var curPos = m[1] === railGroup[0] ? 0 : 1;
      var nextPos = curPos + dRow;
      if (nextPos < 0 || nextPos > 1) return null;
      return railGroup[nextPos] + nIndex;
    }
    return null;
  }

  function makeCanvas(width, height) {
    var canvas = global.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function canvasTexture(canvas, anisotropy) {
    var texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    if ('encoding' in texture) texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = anisotropy || 4;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  function hexOrColor(value, fallback) {
    if (value == null || value === '') return new THREE.Color(fallback);
    if (value instanceof THREE.Color) return value.clone();
    try {
      return new THREE.Color(value);
    } catch (e) {
      return new THREE.Color(fallback);
    }
  }

  function makeStandard(options) {
    return new THREE.MeshStandardMaterial(options || {});
  }

  function meshBox(width, height, depth, material) {
    return new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  }

  function meshCylinder(radiusTop, radiusBottom, height, segments, material) {
    return new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments || 18),
      material
    );
  }

  function addMesh(parent, mesh, x, y, z, castShadow, receiveShadow) {
    mesh.position.set(x || 0, y || 0, z || 0);
    if (castShadow) mesh.castShadow = true;
    if (receiveShadow) mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** İki nokta arasında silindir bacak/ayak üretir. */
  function addLeg(parent, from, to, radius, material, castShadow) {
    var direction = new THREE.Vector3().subVectors(to, from);
    var length = direction.length();
    if (!isFinite(length) || length < 0.0005) return null;
    var geometry = new THREE.CylinderGeometry(radius, radius, length, 6, 1, false);
    var mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
    mesh.castShadow = !!castShadow;
    parent.add(mesh);
    return mesh;
  }

  function disposeMaterial(material) {
    if (!material) return;
    var keys = ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
    for (var i = 0; i < keys.length; i++) {
      var texture = material[keys[i]];
      if (texture && texture.dispose) texture.dispose();
    }
    material.dispose();
  }

  function disposeGroup(group) {
    if (!group) return;
    group.traverse(function (object) {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        if (Array.isArray(object.material)) {
          object.material.forEach(disposeMaterial);
        } else {
          disposeMaterial(object.material);
        }
      }
    });
  }

  /* =========================================================
   * 3) DOKULAR (CanvasTexture)
   * =========================================================*/

  function buildBoardTexture(anisotropy) {
    var canvas = makeCanvas(2048, 512);
    var ctx = canvas.getContext('2d');
    var cw = canvas.width;
    var ch = canvas.height;

    function px(x) { return ((x + BOARD.width / 2) / BOARD.width) * cw; }
    function py(z) { return ((z + BOARD.depth / 2) / BOARD.depth) * ch; }

    ctx.clearRect(0, 0, cw, ch);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    /* Güç ray çizgileri */
    var railLine = { TP: 'rgba(198,72,58,0.30)', TN: 'rgba(80,128,196,0.34)', BP: 'rgba(198,72,58,0.30)', BN: 'rgba(80,128,196,0.34)' };
    ['TP', 'TN', 'BP', 'BN'].forEach(function (key) {
      var y = py(RAIL_Z[key]);
      ctx.strokeStyle = railLine[key];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px(RAIL_X_MIN - 0.25), y);
      ctx.lineTo(px(RAIL_X_MAX + 0.25), y);
      ctx.stroke();
    });

    /* + / − baskıları */
    ctx.font = '700 25px "Cascadia Code", Consolas, monospace';
    var symbols = [
      { key: 'TP', symbol: '+', color: 'rgba(196,72,58,0.78)' },
      { key: 'TN', symbol: '\u2212', color: 'rgba(96,148,214,0.82)' },
      { key: 'BP', symbol: '+', color: 'rgba(196,72,58,0.78)' },
      { key: 'BN', symbol: '\u2212', color: 'rgba(96,148,214,0.82)' }
    ];
    symbols.forEach(function (item) {
      ctx.fillStyle = item.color;
      for (var n = 1; n <= RAIL_COUNT - 1; n += 5) {
        var x = px(railX(n) + RAIL_STEP * 0.5);
        var y = py(RAIL_Z[item.key] + (item.key === 'TP' || item.key === 'BP' ? 0.0 : 0.0));
        ctx.fillText(item.symbol, x, y);
      }
    });

    /* Satır harfleri — sol ve sağ kenar */
    ctx.font = '700 27px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = 'rgba(92,78,56,0.62)';
    for (var r = 0; r < ROW_ORDER.length; r++) {
      var letter = ROW_ORDER[r];
      var z = py(rowZ(letter));
      ctx.fillText(letter, px(colX(1) - 0.52), z);
      ctx.fillText(letter, px(colX(63) + 0.52), z);
    }

    /* Sütun numaraları — üst ve alt */
    ctx.font = '600 18px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = 'rgba(92,78,56,0.55)';
    for (var c = 1; c <= BOARD.columns; c++) {
      var cx = px(colX(c));
      ctx.fillText(String(c), cx, py(-2.72));
      ctx.fillText(String(c), cx, py(2.72));
    }

    /* Marka baskısı */
    ctx.textAlign = 'left';
    ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = 'rgba(92,78,56,0.45)';
    ctx.fillText('MICROLAB  \u00B7  830 TIE-POINT', px(-15.6), py(-3.72));
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(139,92,246,0.35)';
    ctx.fillText('BREADBOARD  \u00B7  MB-102', px(15.6), py(3.72));

    /* Orta kanal gölgesi */
    var gradient = ctx.createLinearGradient(0, py(-0.1), 0, py(0.1));
    gradient.addColorStop(0, 'rgba(58,51,38,0)');
    gradient.addColorStop(0.5, 'rgba(58,51,38,0.42)');
    gradient.addColorStop(1, 'rgba(58,51,38,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(px(-15.9), py(-0.14), px(15.9) - px(-15.9), py(0.14) - py(-0.14));

    return canvasTexture(canvas, anisotropy);
  }

  function labelTexture(text, options) {
    var opts = options || {};
    var width = opts.width || 512;
    var height = opts.height || 128;
    var canvas = makeCanvas(width, height);
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    if (opts.background) {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color || '#d7e2e8';
    ctx.font = opts.font || ('700 ' + Math.round(height * 0.46) + 'px "Segoe UI", Arial, sans-serif');
    ctx.fillText(text, width / 2, opts.sub ? height * 0.42 : height / 2);

    if (opts.sub) {
      ctx.fillStyle = opts.subColor || 'rgba(190,210,220,0.7)';
      ctx.font = opts.subFont || ('600 ' + Math.round(height * 0.2) + 'px "Cascadia Code", Consolas, monospace');
      ctx.fillText(opts.sub, width / 2, height * 0.76);
    }
    return canvasTexture(canvas, opts.anisotropy || 4);
  }

  function lcdScreenTexture(lines, anisotropy, targetTexture) {
    var canvas = (targetTexture && targetTexture.image) ? targetTexture.image : makeCanvas(768, 224);
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#082b32');
    bg.addColorStop(0.5, '#041822');
    bg.addColorStop(1, '#061f28');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(94,234,212,0.045)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 16; i++) {
      var x = (i / 16) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (var j = 0; j < 2; j++) {
      var y = (j / 2) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    var glow = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, w * 0.7);
    glow.addColorStop(0, 'rgba(94,234,212,0.16)');
    glow.addColorStop(1, 'rgba(94,234,212,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    var safe = lines || ['MicroLab 3D', ''];
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '700 42px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = '#8cffe2';
    ctx.shadowColor = 'rgba(94,234,212,0.85)';
    ctx.shadowBlur = 14;
    for (var line = 0; line < 2; line++) {
      var text = String(safe[line] == null ? '' : safe[line]).slice(0, 16);
      ctx.fillText(text, 22, line === 0 ? h * 0.32 : h * 0.7);
    }
    ctx.shadowBlur = 0;

    if (targetTexture) {
      targetTexture.needsUpdate = true;
      return targetTexture;
    }
    return canvasTexture(canvas, anisotropy);
  }

  /* =========================================================
   * 4) BOARD + PLATFORM
   * =========================================================*/

  function buildPlatform(anisotropy) {
    var group = new THREE.Group();
    group.name = 'platform';

    var platformMaterial = makeStandard({
      color: COLORS.platform,
      roughness: 0.72,
      metalness: 0.28
    });
    var platform = meshCylinder(25.5, 26.2, 0.55, 72, platformMaterial);
    platform.position.y = -0.81;
    platform.receiveShadow = true;
    group.add(platform);

    var rim = meshCylinder(26.25, 26.25, 0.09, 72, makeStandard({
      color: 0x10202b,
      roughness: 0.3,
      metalness: 0.8
    }));
    rim.position.y = -0.53;
    rim.receiveShadow = true;
    group.add(rim);

    /* İnce teknik grid */
    var gridCanvas = makeCanvas(512, 512);
    var gctx = gridCanvas.getContext('2d');
    gctx.clearRect(0, 0, 512, 512);
    gctx.strokeStyle = 'rgba(94,234,212,0.10)';
    gctx.lineWidth = 1;
    for (var i = 0; i <= 512; i += 32) {
      gctx.beginPath();
      gctx.moveTo(i, 0);
      gctx.lineTo(i, 512);
      gctx.stroke();
      gctx.beginPath();
      gctx.moveTo(0, i);
      gctx.lineTo(512, i);
      gctx.stroke();
    }
    gctx.strokeStyle = 'rgba(139,92,246,0.09)';
    for (var j = 0; j <= 512; j += 128) {
      gctx.beginPath();
      gctx.moveTo(j, 0);
      gctx.lineTo(j, 512);
      gctx.stroke();
      gctx.beginPath();
      gctx.moveTo(0, j);
      gctx.lineTo(512, j);
      gctx.stroke();
    }

    var gridTexture = canvasTexture(gridCanvas, anisotropy);
    var grid = new THREE.Mesh(
      new THREE.CircleGeometry(25.2, 72),
      new THREE.MeshBasicMaterial({
        map: gridTexture,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -0.528;
    group.add(grid);

    /* Yumuşak temas gölgesi */
    var shadowCanvas = makeCanvas(512, 256);
    var sctx = shadowCanvas.getContext('2d');
    var radial = sctx.createRadialGradient(256, 128, 8, 256, 128, 248);
    radial.addColorStop(0, 'rgba(0,0,0,0.62)');
    radial.addColorStop(0.55, 'rgba(0,0,0,0.35)');
    radial.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = radial;
    sctx.fillRect(0, 0, 512, 256);

    var shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(41, 14),
      new THREE.MeshBasicMaterial({
        map: canvasTexture(shadowCanvas, anisotropy),
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.516;
    group.add(shadow);

    return group;
  }

  function buildBoard(anisotropy) {
    var group = new THREE.Group();
    group.name = 'breadboard';

    var bodyMaterial = makeStandard({
      color: COLORS.board,
      roughness: 0.78,
      metalness: 0.03
    });
    var body = meshBox(BOARD.width, BOARD.thickness, BOARD.depth, bodyMaterial);
    body.position.y = -BOARD.thickness / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    var edgeMaterial = makeStandard({
      color: COLORS.boardEdge,
      roughness: 0.85,
      metalness: 0.02
    });
    var edgeFront = meshBox(BOARD.width, 0.10, 0.07, edgeMaterial);
    edgeFront.position.set(0, -0.20, BOARD.depth / 2 - 0.035);
    group.add(edgeFront);
    var edgeBack = edgeFront.clone();
    edgeBack.position.z = -BOARD.depth / 2 + 0.035;
    group.add(edgeBack);

    /* Orta kanal */
    var channel = meshBox(BOARD.width - 0.7, 0.045, 0.22, makeStandard({
      color: 0x6b604b,
      roughness: 0.95,
      metalness: 0.02
    }));
    channel.position.y = 0.006;
    group.add(channel);

    var channelInner = meshBox(BOARD.width - 0.9, 0.018, 0.10, makeStandard({
      color: 0x2c261c,
      roughness: 1,
      metalness: 0
    }));
    channelInner.position.y = 0.023;
    group.add(channelInner);

    /* 630 ana delik + 200 ray deliği */
    var ringMaterial = makeStandard({
      color: COLORS.holeRing,
      roughness: 0.9,
      metalness: 0.04
    });
    var holeMaterial = makeStandard({
      color: COLORS.hole,
      roughness: 1,
      metalness: 0
    });

    var mainRingGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.008, 12);
    var mainHoleGeo = new THREE.CylinderGeometry(0.050, 0.046, 0.030, 10);
    var railRingGeo = new THREE.CylinderGeometry(0.070, 0.070, 0.008, 12);
    var railHoleGeo = new THREE.CylinderGeometry(0.047, 0.043, 0.030, 10);

    var dummy = new THREE.Object3D();
    var mainCount = BOARD.columns * BOARD.rows;
    var mainRings = new THREE.InstancedMesh(mainRingGeo, ringMaterial, mainCount);
    var mainHoles = new THREE.InstancedMesh(mainHoleGeo, holeMaterial, mainCount);
    var index = 0;

    for (var r = 0; r < ROW_ORDER.length; r++) {
      for (var c = 1; c <= BOARD.columns; c++) {
        var x = colX(c);
        var z = rowZ(ROW_ORDER[r]);
        dummy.position.set(x, 0.005, z);
        dummy.updateMatrix();
        mainRings.setMatrixAt(index, dummy.matrix);
        dummy.position.set(x, 0.010, z);
        dummy.updateMatrix();
        mainHoles.setMatrixAt(index, dummy.matrix);
        index++;
      }
    }
    mainRings.instanceMatrix.needsUpdate = true;
    mainHoles.instanceMatrix.needsUpdate = true;
    mainRings.receiveShadow = false;
    mainHoles.receiveShadow = false;
    group.add(mainRings);
    group.add(mainHoles);

    var railKeys = ['TP', 'TN', 'BP', 'BN'];
    var railCount = railKeys.length * RAIL_COUNT;
    var railRings = new THREE.InstancedMesh(railRingGeo, ringMaterial, railCount);
    var railHoles = new THREE.InstancedMesh(railHoleGeo, holeMaterial, railCount);
    index = 0;
    for (var k = 0; k < railKeys.length; k++) {
      var railZ = RAIL_Z[railKeys[k]];
      for (var n = 1; n <= RAIL_COUNT; n++) {
        var rx = railX(n);
        dummy.position.set(rx, 0.005, railZ);
        dummy.updateMatrix();
        railRings.setMatrixAt(index, dummy.matrix);
        dummy.position.set(rx, 0.010, railZ);
        dummy.updateMatrix();
        railHoles.setMatrixAt(index, dummy.matrix);
        index++;
      }
    }
    railRings.instanceMatrix.needsUpdate = true;
    railHoles.instanceMatrix.needsUpdate = true;
    group.add(railRings);
    group.add(railHoles);

    /* Baskılar */
    var printTexture = buildBoardTexture(anisotropy);
    var print = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD.width - 0.45, BOARD.depth - 0.35),
      new THREE.MeshBasicMaterial({
        map: printTexture,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.015,
        side: THREE.DoubleSide
      })
    );
    print.rotation.x = -Math.PI / 2;
    print.position.y = 0.026;
    group.add(print);

    /* Köşe vidaları */
    var screwMaterial = makeStandard({
      color: 0xaab6bd,
      roughness: 0.32,
      metalness: 0.92
    });
    var screwPositions = [
      [-BOARD.width / 2 + 0.36, -BOARD.depth / 2 + 0.30],
      [BOARD.width / 2 - 0.36, -BOARD.depth / 2 + 0.30],
      [-BOARD.width / 2 + 0.36, BOARD.depth / 2 - 0.30],
      [BOARD.width / 2 - 0.36, BOARD.depth / 2 - 0.30]
    ];
    screwPositions.forEach(function (pos) {
      var screw = meshCylinder(0.095, 0.095, 0.032, 14, screwMaterial);
      screw.position.set(pos[0], 0.016, pos[1]);
      group.add(screw);
      var slot = meshBox(0.12, 0.006, 0.018, makeStandard({
        color: 0x5f6b72,
        roughness: 0.5,
        metalness: 0.7
      }));
      slot.position.set(pos[0], 0.034, pos[1]);
      group.add(slot);
    });

    return group;
  }

  /* =========================================================
   * 5) PARÇA YERLEŞİMİ YARDIMCILARI
   * =========================================================*/

  function partAnchor(part) {
    var grid = part && part.grid;
    if (!grid) return new THREE.Vector3(0, 0, 0);
    var centerCol = Number(grid.col) + (Number(grid.width) - 1) / 2;
    var startRow = Math.max(0, rowIndex(grid.row));
    var centerZ = rowZ(grid.row) + (Number(grid.height || 1) - 1) * PITCH / 2;
    return new THREE.Vector3(colX(centerCol), 0, centerZ);
  }

  function terminalsOf(part) {
    if (Array.isArray(part.terminals) && part.terminals.length) return part.terminals;
    if (Array.isArray(part.pins) && part.pins.length) return part.pins;
    return [];
  }

  function termLocal(term, anchor) {
    var vector = vecFromHole(term && term.hole, 0.015);
    if (!vector) return new THREE.Vector3(0, 0.015, 0);
    return new THREE.Vector3(vector.x - anchor.x, vector.y, vector.z - anchor.z);
  }

  function makePalette() {
    return {
      metal: makeStandard({ color: COLORS.metal, roughness: 0.28, metalness: 0.92 }),
      metalDark: makeStandard({ color: COLORS.metalDark, roughness: 0.4, metalness: 0.7 }),
      black: makeStandard({ color: COLORS.chip, roughness: 0.55, metalness: 0.12 }),
      blackSoft: makeStandard({ color: 0x20242a, roughness: 0.68, metalness: 0.08 }),
      beige: makeStandard({ color: 0xdcc9a4, roughness: 0.62, metalness: 0.02 }),
      pcbTeal: makeStandard({ color: COLORS.lcdPcb, roughness: 0.55, metalness: 0.1 }),
      pcbDark: makeStandard({ color: 0x0a1a20, roughness: 0.72, metalness: 0.08 }),
      blue: makeStandard({ color: 0x2563a8, roughness: 0.45, metalness: 0.15 }),
      usb: makeStandard({ color: 0xb9c2c8, roughness: 0.3, metalness: 0.9 }),
      red: makeStandard({ color: 0xe05a4e, roughness: 0.48, metalness: 0.06 }),
      white: makeStandard({ color: 0xe8eef1, roughness: 0.55, metalness: 0.02 })
    };
  }

  function addLabelPlane(parent, texture, width, height, x, y, z, rotX, rotY) {
    var material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    plane.rotation.x = rotX == null ? -Math.PI / 2 : rotX;
    if (rotY) plane.rotation.y = rotY;
    plane.position.set(x || 0, y || 0, z || 0);
    plane.renderOrder = 2;
    parent.add(plane);
    return plane;
  }

  /* =========================================================
   * 6) PROSEDÜREL PARÇALAR
   * =========================================================*/

  function buildPic(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'pic16f887';

    var terms = terminalsOf(part);
    var xs = terms.map(function (t) { return termLocal(t, anchor).x; });
    var spanX = xs.length ? Math.max.apply(null, xs) - Math.min.apply(null, xs) : 9.5;
    var bodyW = Math.max(1.5, spanX + 0.18);
    var bodyD = 0.92;
    var bodyH = 0.40;
    var bodyY = 0.70;
    var topY = bodyY + bodyH / 2;

    var body = meshBox(bodyW, bodyH, bodyD, P.black);
    addMesh(group, body, 0, bodyY, 0, true, true);

    /* Üst kapak hafif açık ton */
    var topCap = meshBox(bodyW - 0.10, 0.028, bodyD - 0.08, P.blackSoft);
    addMesh(group, topCap, 0, topY + 0.012, 0, false, false);

    /* Çentik (pin 1 tarafı) */
    var notch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16, 1, false, 0, Math.PI),
      makeStandard({ color: 0x0a0d10, roughness: 0.9, metalness: 0.05 })
    );
    notch.rotation.y = Math.PI / 2;
    notch.position.set(-bodyW / 2 + 0.30, topY + 0.028, 0);
    group.add(notch);

    /* Pin 1 işareti */
    var pinOne = new THREE.Mesh(
      new THREE.SphereGeometry(0.046, 10, 8),
      makeStandard({ color: 0xbfc7cc, roughness: 0.4, metalness: 0.3 })
    );
    pinOne.position.set(-bodyW / 2 + 0.34, topY + 0.026, bodyD / 2 - 0.16);
    group.add(pinOne);

    /* Üst yazı */
    var label = labelTexture('PIC16F887', {
      width: 512,
      height: 144,
      color: '#cfd8dd',
      font: '700 58px "Cascadia Code", Consolas, monospace',
      sub: 'PDIP-40  \u00B7  8-BIT MCU',
      subColor: 'rgba(158,176,186,0.72)',
      subFont: '600 22px "Cascadia Code", Consolas, monospace',
      anisotropy: anisotropy
    });
    addLabelPlane(group, label, 4.6, 1.28, 0.12, topY + 0.030, 0.02, -Math.PI / 2);

    /* 40 metal bacak */
    terms.forEach(function (term) {
      var local = termLocal(term, anchor);
      var side = local.z >= 0 ? 1 : -1;
      var start = new THREE.Vector3(local.x, bodyY - bodyH / 2 + 0.02, side * bodyD / 2);
      var end = new THREE.Vector3(local.x, 0.012, local.z);
      addLeg(group, start, end, 0.021, P.metal, false);
      /* Kısa yatay ayak ucu */
      var foot = new THREE.Vector3(local.x, 0.012, local.z + side * 0.055);
      addLeg(group, end, foot, 0.019, P.metal, false);
    });

    return { group: group, leds: [] };
  }

  function buildLcd(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'lcd16x2';

    var terms = terminalsOf(part);
    var xs = terms.map(function (t) { return termLocal(t, anchor).x; });
    var spanX = xs.length ? Math.max.apply(null, xs) - Math.min.apply(null, xs) : 7.5;
    var width = Math.max(7.6, spanX + 1.0);
    var height = 3.0;
    var headerLocalY = height * 0.5 - 0.26;

    /* PCB: e satırındaki pinlerden öne (f-j üzerine) yatay uzanır */
    var pcb = new THREE.Group();
    pcb.position.set(0, 0.42, headerLocalY);
    pcb.rotation.x = -Math.PI / 2;
    group.add(pcb);

    var board = meshBox(width, height, 0.14, P.pcbTeal);
    addMesh(pcb, board, 0, 0, 0, true, true);

    var bezel = meshBox(width - 1.1, 1.88, 0.24, P.pcbDark);
    addMesh(pcb, bezel, 0, -0.14, 0.19, true, true);

    var screenTex = lcdScreenTexture(part.props && part.props.lines, anisotropy);
    var screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 1.55, 1.34),
      new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })
    );
    screen.position.set(0, -0.14, 0.314);
    pcb.add(screen);

    /* Cam parlaması */
    var glass = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 1.50, 1.38),
      new THREE.MeshBasicMaterial({
        color: 0x9ffff0,
        transparent: true,
        opacity: 0.06,
        depthWrite: false
      })
    );
    glass.position.set(0, -0.14, 0.320);
    pcb.add(glass);

    /* PCB etiketi */
    var labelTex = labelTexture('1602A  LCD 16x2', {
      width: 512,
      height: 72,
      color: 'rgba(190,232,225,0.88)',
      font: '700 30px "Cascadia Code", Consolas, monospace',
      anisotropy: anisotropy
    });
    addLabelPlane(pcb, labelTex, width - 2.4, 0.34, 0, -1.28, 0.076, 0);

    /* 4 köşede sarı/pirinç halkalı montaj delikleri */
    var brassMat = makeStandard({ color: 0xd4af37, roughness: 0.32, metalness: 0.85 });
    var mountMat = makeStandard({ color: 0x081014, roughness: 0.95, metalness: 0.05 });
    var mx = width / 2 - 0.26;
    var my = height / 2 - 0.26;
    [[-mx, -my], [mx, -my], [-mx, my], [mx, my]].forEach(function (pos) {
      var ring = meshCylinder(0.14, 0.14, 0.148, 20, brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(pos[0], pos[1], 0);
      pcb.add(ring);

      var mount = meshCylinder(0.072, 0.072, 0.156, 16, mountMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.set(pos[0], pos[1], 0);
      pcb.add(mount);
    });

    /* 16 kısa dik header pini + siyah şerit + PCB üstü lehim pedleri */
    var header = meshBox(Math.max(2, spanX + 0.42), 0.12, 0.18, P.black);
    addMesh(group, header, 0, 0.24, 0, false, false);

    terms.forEach(function (term) {
      var local = termLocal(term, anchor);
      var from = new THREE.Vector3(local.x, 0.012, 0);
      var to = new THREE.Vector3(local.x, 0.36, 0);
      addLeg(group, from, to, 0.022, P.metal, false);

      var pad = meshCylinder(0.085, 0.085, 0.016, 12, brassMat);
      pad.rotation.x = Math.PI / 2;
      pad.position.set(local.x, headerLocalY, 0.075);
      pcb.add(pad);

      var solder = meshCylinder(0.022, 0.058, 0.065, 10, P.metal);
      solder.rotation.x = Math.PI / 2;
      solder.position.set(local.x, headerLocalY, 0.105);
      pcb.add(solder);
    });

    var defaultLines = (part && part.props && Array.isArray(part.props.lines))
      ? [String(part.props.lines[0] || ''), String(part.props.lines[1] || '')]
      : ['MicroLab 3D', ''];

    return {
      group: group,
      leds: [],
      lcd: (part && part.id) ? {
        id: part.id,
        texture: screenTex,
        defaultLines: defaultLines,
        lastKey: 'def:' + defaultLines[0] + '\n' + defaultLines[1]
      } : null
    };
  }

  function buildPickit(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'pickit3';

    var W = 4.4, H = 0.62, D = 2.15, R = 0.32, BV = 0.06;
    var baseY = -BOARD.thickness;
    var topY = baseY + H;
    var pinY = baseY + 0.31;

    /* Yuvarlatılmış yarı saydam kırmızı kabuk */
    var hw = W / 2 - BV, hd = D / 2 - BV;
    var shape = new THREE.Shape();
    shape.moveTo(-hw + R, -hd);
    shape.lineTo(hw - R, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + R);
    shape.lineTo(hw, hd - R);
    shape.quadraticCurveTo(hw, hd, hw - R, hd);
    shape.lineTo(-hw + R, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - R);
    shape.lineTo(-hw, -hd + R);
    shape.quadraticCurveTo(-hw, -hd, -hw + R, -hd);
    var shellGeo = new THREE.ExtrudeGeometry(shape, {
      depth: H - BV * 2, bevelEnabled: true, bevelThickness: BV, bevelSize: BV, bevelSegments: 3, curveSegments: 8
    });
    shellGeo.rotateX(-Math.PI / 2);
    var shell = new THREE.Mesh(shellGeo, makeStandard({
      color: 0xc4121f, transparent: true, opacity: 0.84, roughness: 0.25, metalness: 0.08
    }));
    addMesh(group, shell, 0, baseY + BV, 0, true, true);

    /* Koyu iç PCB */
    var pcb = meshBox(W - 0.5, 0.06, D - 0.45, makeStandard({ color: 0x1a1d1f, roughness: 0.6, metalness: 0.2 }));
    addMesh(group, pcb, 0, baseY + 0.22, 0, false, false);
    addMesh(group, meshBox(0.7, 0.08, 0.7, P.black), 0.4, baseY + 0.29, 0, false, false);

    /* Üst kapak dokusu */
    var TW = W - 0.34, TD = D - 0.3;
    var cw = 1024, ch = Math.round(1024 * TD / TW);
    var canvas = makeCanvas(cw, ch);
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = 'rgba(12,12,14,0.9)';
    for (var s = 0; s < 3; s++) {
      var x0 = 610 + s * 150;
      ctx.beginPath();
      ctx.moveTo(x0, 0); ctx.lineTo(x0 + 70, 0); ctx.lineTo(x0 - 60, ch); ctx.lineTo(x0 - 130, ch);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.translate(cw * 0.6, ch * 0.66);
    ctx.rotate(-0.12);
    ctx.font = 'italic 800 118px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20,0,0,0.85)';
    ctx.strokeText('PICkit\u2122 3', 0, 0);
    ctx.fillStyle = '#fdeced';
    ctx.fillText('PICkit\u2122 3', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(cw - 60, ch * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '800 36px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('MICROCHIP', 0, 12);
    ctx.restore();
    ctx.font = '700 34px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ['POWER', 'ACTIVE', 'STATUS'].forEach(function (txt, i) {
      ctx.fillText(txt, 225, ch * (0.30 + i * 0.17) + 12);
    });
    ctx.beginPath();
    ctx.moveTo(34, ch * 0.78); ctx.lineTo(80, ch * 0.70); ctx.lineTo(80, ch * 0.86);
    ctx.closePath();
    ctx.fill();
    var cover = new THREE.Mesh(new THREE.PlaneGeometry(TW, TD), makeStandard({
      map: canvasTexture(canvas, anisotropy), transparent: true, roughness: 0.3, metalness: 0.05
    }));
    cover.rotation.x = -Math.PI / 2;
    cover.position.set(0, topY + 0.004, 0);
    group.add(cover);

    function cxp(px) { return (px / cw - 0.5) * TW; }
    function czp(py) { return (py / ch - 0.5) * TD; }

    /* Durum LED'leri + buton */
    [[0x4dff7a, 0.30], [0x3b82ff, 0.47], [0xa3e635, 0.64]].forEach(function (cfg) {
      var m = makeStandard({ color: cfg[0], emissive: cfg[0], emissiveIntensity: 1.6, roughness: 0.2 });
      addMesh(group, meshCylinder(0.045, 0.05, 0.05, 12, m), cxp(190), topY + 0.02, czp(ch * cfg[1]), false, false);
    });
    addMesh(group, meshCylinder(0.11, 0.12, 0.07, 18, P.black), cxp(420), topY + 0.03, czp(ch * 0.18), true, false);

    /* 6 pinli dişi ICSP konnektör (sol kenar) */
    var connX = -W / 2 - 0.24;
    var conn = meshBox(0.6, 0.34, 1.5, makeStandard({ color: 0x111215, roughness: 0.55, metalness: 0.1 }));
    addMesh(group, conn, connX, pinY, 0, true, false);
    var holeMat = makeStandard({ color: 0x050505, roughness: 0.9 });
    var pickitPinWorld = {};
    ['MCLR', 'VDD', 'VSS', 'RB7', 'RB6', 'NC'].forEach(function (name, i) {
      var z = (2.5 - i) * 0.22;
      addMesh(group, meshBox(0.02, 0.1, 0.1, holeMat), connX - 0.305, pinY, z, false, false);
      pickitPinWorld[name] = new THREE.Vector3(anchor.x + connX - 0.32, pinY, anchor.z + z);
    });

    /* Mini-USB port (karşı kenar) */
    var usbMat = makeStandard({ color: 0xb8bec4, roughness: 0.3, metalness: 0.9 });
    addMesh(group, meshBox(0.16, 0.14, 0.38, usbMat), W / 2 - 0.02, pinY, 0, false, false);
    addMesh(group, meshBox(0.02, 0.07, 0.28, holeMat), W / 2 + 0.065, pinY, 0, false, false);
    var usbWorldPos = new THREE.Vector3(anchor.x + W / 2 + 0.08, pinY, anchor.z);

    return { group: group, leds: [], pickitPinWorld: pickitPinWorld, usbWorldPos: usbWorldPos };
  }

  var LAPTOP_TOKEN_RE = /(\/\/.*$|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#\w+|\b0x[0-9a-fA-F]+\b|\b0b[01]+\b|\b\d+\b|\b(?:if|else|while|for|do|switch|case|default|break|continue|return)\b|\b(?:void|int|char|unsigned|signed|short|long|float|double|const|sbit|at|bit)\b|\b(?:ANSEL|ANSELH|ADCON0|ADCON1|OPTION_REG|INTCON|TRIS[A-E]|PORT[A-E]|LAT[A-E]|R[A-E][0-7]_bit|TRIS[A-E][0-7]_bit)\b|\b(?:main|Delay_ms|Delay_us|Button|Lcd_Init|Lcd_Cmd|Lcd_Out|Lcd_Out_Cp|Lcd_Chr|ADC_Init|ADC_Read|IntToStr|ByteToStr|WordToStr)\b|[^\s]+|\s+)/g;

  function laptopTokenColor(tok) {
    if (!tok || /^\s+$/.test(tok)) return '#abb2bf';
    var c0 = tok.charAt(0);
    if (tok.indexOf('//') === 0 || tok.indexOf('/*') === 0) return '#7f848e';
    if (c0 === '#') return '#c678dd';
    if (c0 === '"' || c0 === "'") return '#98c379';
    if (/^(?:0x[0-9a-fA-F]+|0b[01]+|\d+)$/.test(tok)) return '#d19a66';
    if (/^(?:if|else|while|for|do|switch|case|default|break|continue|return)$/.test(tok)) return '#e5c07b';
    if (/^(?:void|int|char|unsigned|signed|short|long|float|double|const|sbit|at|bit)$/.test(tok)) return '#c678dd';
    if (/^(?:ANSEL|ANSELH|ADCON0|ADCON1|OPTION_REG|INTCON|TRIS[A-E]|PORT[A-E]|LAT[A-E]|R[A-E][0-7]_bit|TRIS[A-E][0-7]_bit)$/.test(tok)) return '#e06c75';
    if (/^(?:main|Delay_ms|Delay_us|Button|Lcd_Init|Lcd_Cmd|Lcd_Out|Lcd_Out_Cp|Lcd_Chr|ADC_Init|ADC_Read|IntToStr|ByteToStr|WordToStr)$/.test(tok)) return '#61afef';
    return '#abb2bf';
  }

  function drawLaptopScreen(screenRef, code, meta) {
    if (!screenRef || !screenRef.canvas) return;
    var sc = screenRef.canvas;
    var g = sc.getContext('2d');
    var m = meta || {};
    var title = (m.title && String(m.title).trim()) || 'PIC16F887';

    g.fillStyle = '#1e1f22';
    g.fillRect(0, 0, 1280, 800);
    g.fillStyle = '#2b2d31';
    g.fillRect(0, 0, 1280, 46);
    g.fillStyle = '#c9ccd1';
    g.font = '600 22px "Segoe UI", Arial, sans-serif';
    g.fillText(('mikroC PRO for PIC \u2014 ' + title).slice(0, 74), 20, 31);

    ['#e53935', '#43a047', '#fbc02d', '#1e88e5', '#8e24aa'].forEach(function (col, i) {
      g.fillStyle = col;
      g.fillRect(20 + i * 44, 58, 30, 28);
    });

    g.fillStyle = '#25272b';
    g.fillRect(0, 96, 252, 484);
    g.fillStyle = '#9aa0a6';
    g.font = '18px Consolas, monospace';
    ['microlab.mcppi', '  Sources', '    main.c', '  Libraries', '    System', '    GPIO / LCD'].forEach(function (t, i) {
      g.fillText(t, 16, 130 + i * 30);
    });

    var defaultCode = [
      '// PIC16F887 - mikroC PRO for PIC',
      'void main() {',
      '  ANSEL = 0; ANSELH = 0;',
      '  TRISD = 0x00;',
      '  PORTD = 0x00;',
      '  while (1) {',
      '    Delay_ms(250);',
      '  }',
      '}'
    ];
    var rawLines = (typeof code === 'string' && code.trim().length)
      ? code.replace(/\r\n/g, '\n').split('\n')
      : defaultCode;
    var lines = rawLines.slice(0, 14);

    g.save();
    g.beginPath();
    g.rect(254, 96, 1014, 482);
    g.clip();
    g.font = '20px Consolas, monospace';
    for (var i = 0; i < lines.length; i++) {
      var y = 126 + i * 32;
      g.fillStyle = '#5c6370';
      g.fillText(String(i + 1), 268, y);
      var expanded = String(lines[i] || '').replace(/\t/g, '  ');
      var x = 314;
      LAPTOP_TOKEN_RE.lastIndex = 0;
      var match;
      while ((match = LAPTOP_TOKEN_RE.exec(expanded)) !== null) {
        var tok = match[0];
        if (!/^\s+$/.test(tok)) {
          g.fillStyle = laptopTokenColor(tok);
          g.fillText(tok, x, y);
        }
        x += g.measureText(tok).width;
        if (x > 1264) break;
      }
    }
    g.restore();

    g.fillStyle = '#17181b';
    g.fillRect(0, 580, 1280, 220);
    g.fillStyle = '#2b2d31';
    g.fillRect(0, 580, 1280, 36);
    g.fillStyle = '#c9ccd1';
    g.font = '600 20px "Segoe UI", Arial, sans-serif';
    g.fillText('Output \u2014 PICkit 3', 16, 605);

    var rawStatus = m.status != null ? String(m.status).trim() : '';
    var statusLabel = 'Haz\u0131r';
    var statusColor = '#4ade80';
    var subColor = '#60a5fa';
    var subText = 'Ready \u00b7 PIC16F887 \u00b7 PICkit 3 Connected';

    if (/^(?:error|hata)/i.test(rawStatus) || /hata|error/i.test(rawStatus) || m.error) {
      statusLabel = (!rawStatus || rawStatus.toLowerCase() === 'error') ? 'Hata' : rawStatus;
      statusColor = '#f87171';
      subColor = '#fca5a5';
      subText = m.error ? String(m.error).slice(0, 74) : 'Syntax / Runtime Error \u00b7 PIC16F887';
    } else if (/^(?:running|simulating)$/i.test(rawStatus) || /sim|\u00e7al\u0131\u015f|calis/i.test(rawStatus)) {
      statusLabel = (!rawStatus || /^(?:running|simulating)$/i.test(rawStatus))
        ? 'Sim\u00fclasyon \u00c7al\u0131\u015f\u0131yor'
        : rawStatus;
      statusColor = '#38bdf8';
      subColor = '#4ade80';
      subText = 'Simulating... \u00b7 PIC16F887 Live Breadboard I/O';
    } else if (rawStatus && rawStatus.toLowerCase() !== 'ready') {
      statusLabel = rawStatus;
    }

    g.font = '700 30px "Segoe UI", Consolas, monospace';
    g.fillStyle = statusColor;
    g.fillText(statusLabel, 24, 665);
    g.font = '600 22px Consolas, monospace';
    g.fillStyle = subColor;
    g.fillText(subText, 24, 710);
    g.fillStyle = '#9aa0a6';
    g.font = '20px Consolas, monospace';
    g.fillText(m.detail ? String(m.detail).slice(0, 80) : 'Target voltage detected \u00b7 PIC16F887 @ 8 MHz', 24, 752);

    if (screenRef.texture) {
      screenRef.texture.needsUpdate = true;
    }
  }

  function buildDeskLaptop(P, anisotropy, usbTargetWorldPos) {
    var root = new THREE.Group();
    root.name = 'deskLaptop';
    var laptop = new THREE.Group();
    laptop.position.set(-23.5, -BOARD.thickness, 1.5);
    laptop.rotation.y = 28 * Math.PI / 180;
    root.add(laptop);

    var LW = 7.2, LD = 5.0, LH = 0.22, LIDH = 4.7;
    var alu = makeStandard({ color: 0x3a3f46, roughness: 0.32, metalness: 0.78 });
    var dark = makeStandard({ color: 0x0f1114, roughness: 0.7, metalness: 0.2 });
    addMesh(laptop, meshBox(LW, LH, LD, alu), 0, LH / 2, 0, true, true);

    /* Klavye */
    var kc = makeCanvas(1024, 384);
    var k = kc.getContext('2d');
    k.fillStyle = '#0d0f12';
    k.fillRect(0, 0, 1024, 384);
    k.fillStyle = '#2a2e35';
    for (var r = 0; r < 6; r++) {
      var units = r === 5 ? [1, 1, 1.2, 1.2, 5.4, 1.2, 1, 1, 1] : [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
      var sum = units.reduce(function (a, b) { return a + b; }, 0);
      var unitW = (1004 - (units.length - 1) * 8) / sum;
      var kx = 10;
      for (var c = 0; c < units.length; c++) {
        k.fillRect(kx, 8 + r * 62, units[c] * unitW, 52);
        kx += units[c] * unitW + 8;
      }
    }
    addMesh(laptop, meshBox(LW - 0.7, 0.012, 2.55, dark), 0, LH + 0.001, -0.75, false, false);
    var keys = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.9, 2.3), makeStandard({
      map: canvasTexture(kc, anisotropy), roughness: 0.6, metalness: 0.1
    }));
    keys.rotation.x = -Math.PI / 2;
    keys.position.set(0, LH + 0.009, -0.75);
    laptop.add(keys);
    addMesh(laptop, meshBox(2.5, 0.01, 1.5, makeStandard({ color: 0x2c3138, roughness: 0.25, metalness: 0.6 })),
      0, LH + 0.005, 1.55, false, false);

    /* Kapak + MPLAB X ekranı */
    var hinge = new THREE.Group();
    hinge.position.set(0, LH, -LD / 2 + 0.08);
    hinge.rotation.x = -(108 - 90) * Math.PI / 180;
    laptop.add(hinge);
    addMesh(hinge, meshBox(LW, LIDH, 0.14, alu), 0, LIDH / 2, 0, true, false);
    addMesh(hinge, meshBox(LW - 0.16, LIDH - 0.16, 0.01, dark), 0, LIDH / 2, 0.075, false, false);

    var sc = makeCanvas(1280, 800);
    var screenTex = canvasTexture(sc, anisotropy);
    var screenRef = { canvas: sc, texture: screenTex };
    drawLaptopScreen(screenRef, '', { title: 'PIC16F887', status: 'Haz\u0131r' });
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(LW - 0.5, LIDH - 0.55),
      new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, LIDH / 2 + 0.06, 0.082);
    hinge.add(screen);
    root.userData.laptopScreen = screenRef;

    /* Sağ USB portu + fiş */
    var portZ = 0.9;
    addMesh(laptop, meshBox(0.04, 0.1, 0.3, dark), LW / 2 + 0.005, LH / 2, portZ, false, false);
    var plugMat = makeStandard({ color: 0x111317, roughness: 0.6, metalness: 0.1 });
    addMesh(laptop, meshBox(0.6, 0.16, 0.34, plugMat), LW / 2 + 0.3, LH / 2, portZ, true, false);

    /* Kıvrımlı Mini-USB kablo (masa üzerinde) */
    root.updateMatrixWorld(true);
    var t = usbTargetWorldPos;
    var deskY = -0.42;
    var p0 = laptop.localToWorld(new THREE.Vector3(LW / 2 + 0.6, LH / 2, portZ));
    var out = new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, laptop.rotation.y);
    var pts = [
      p0,
      p0.clone().addScaledVector(out, 0.7).setY(deskY + 0.03),
      p0.clone().addScaledVector(out, 1.5).add(new THREE.Vector3(0, 0, 1.2)).setY(deskY),
      new THREE.Vector3(t.x - 6.6, deskY, t.z + 2.6),
      new THREE.Vector3(t.x - 1.2, deskY, t.z + 2.8),
      new THREE.Vector3(t.x + 1.8, deskY, t.z + 1.2),
      new THREE.Vector3(t.x + 1.3, deskY, t.z + 0.3),
      new THREE.Vector3(t.x + 0.55, t.y, t.z)
    ];
    var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    var cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.065, 8, false), plugMat);
    cable.castShadow = true;
    root.add(cable);
    addMesh(root, meshBox(0.5, 0.2, 0.32, plugMat), t.x + 0.32, t.y, t.z, true, false);
    addMesh(root, meshBox(0.12, 0.1, 0.24, makeStandard({ color: 0xb8bec4, roughness: 0.3, metalness: 0.9 })),
      t.x + 0.03, t.y, t.z, false, false);

    return root;
  }

  function buildResistor(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'resistor';
    var terms = terminalsOf(part);
    if (terms.length < 2) return { group: group, leds: [] };

    var a = termLocal(terms[0], anchor);
    var b = termLocal(terms[terms.length - 1], anchor);
    var dx = b.x - a.x;
    var dz = b.z - a.z;
    var dist = Math.hypot(dx, dz);
    var angleY = -Math.atan2(dz, dx);
    var bodyLen = clamp(dist * 0.45, 0.56, 1.35);
    var radius = 0.105;
    var bodyY = 0.175;
    var midX = (a.x + b.x) * 0.5;
    var midZ = (a.z + b.z) * 0.5;

    var bodyGroup = new THREE.Group();
    bodyGroup.position.set(midX, bodyY, midZ);
    bodyGroup.rotation.y = angleY;
    group.add(bodyGroup);

    var body = meshCylinder(radius, radius, bodyLen, 18, P.beige);
    body.rotation.z = Math.PI / 2;
    addMesh(bodyGroup, body, 0, 0, 0, true, true);

    /* Gerçek renk bantları */
    var colors = (part.props && part.props.bandColors) || ['#d32f2f', '#d32f2f', '#6d4c41', '#d4af37'];
    if (!colors.length) colors = ['#d32f2f', '#d32f2f', '#6d4c41', '#d4af37'];
    var fractions = colors.length >= 4
      ? [-0.33, -0.12, 0.10, 0.33]
      : (colors.length === 3 ? [-0.28, 0, 0.28] : [0]);
    for (var i = 0; i < colors.length && i < fractions.length; i++) {
      var band = meshCylinder(radius + 0.008, radius + 0.008, 0.048, 18, makeStandard({
        color: colors[i],
        roughness: 0.5,
        metalness: 0.05
      }));
      band.rotation.z = Math.PI / 2;
      band.position.set(fractions[i] * bodyLen, 0, 0);
      bodyGroup.add(band);
    }

    var ux = dist > 0.0001 ? dx / dist : 1;
    var uz = dist > 0.0001 ? dz / dist : 0;
    var hitMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });

    /* Uç kapakları + esnek bacaklar + görünmez bacak hit-target'ları */
    [-1, 1].forEach(function (side, legIdx) {
      var cap = meshCylinder(radius * 0.92, radius * 0.92, 0.045, 14, P.metalDark);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(side * (bodyLen / 2 - 0.01), 0, 0);
      bodyGroup.add(cap);

      var hole = side < 0 ? a : b;
      var capEnd = new THREE.Vector3(
        midX + side * ux * (bodyLen / 2),
        bodyY,
        midZ + side * uz * (bodyLen / 2)
      );
      if (dist > bodyLen + 0.08) {
        var shoulder = new THREE.Vector3(hole.x, bodyY, hole.z);
        addLeg(group, capEnd, shoulder, 0.019, P.metal, false);
        addLeg(group, shoulder, new THREE.Vector3(hole.x, 0.012, hole.z), 0.019, P.metal, false);
      } else {
        addLeg(group, capEnd, new THREE.Vector3(hole.x, 0.012, hole.z), 0.019, P.metal, false);
      }

      var legHit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), hitMat);
      legHit.position.set(hole.x, 0.08, hole.z);
      legHit.userData = { partId: part.id, resistorLeg: legIdx };
      group.add(legHit);
    });

    return { group: group, leds: [] };
  }

  function buildLed(part, anchor, P, index) {
    var group = new THREE.Group();
    group.name = 'led';
    var terms = terminalsOf(part);
    if (terms.length < 2) return { group: group, leds: [] };

    var hex = (part.props && part.props.hex) || '#ff4d4d';
    var color = hexOrColor(hex, '#ff4d4d');
    var domeMaterial = makeStandard({
      color: color,
      emissive: color,
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.84
    });

    var anodeTerm = terms.find(function (t) { return t && (t.name === 'anode' || t.role === 'anode'); }) || terms[0];
    var cathodeTerm = terms.find(function (t) { return t && (t.name === 'cathode' || t.role === 'cathode'); }) || terms[1];
    var anodePos = termLocal(anodeTerm, anchor);
    var cathodePos = termLocal(cathodeTerm, anchor);
    var anodeDir = anodePos.x <= cathodePos.x ? -1 : 1;
    var bodyX = -anodeDir * 0.06;
    var baseY = 0.25;

    var base = meshCylinder(0.145, 0.155, 0.10, 18, P.beige);
    addMesh(group, base, bodyX, baseY, 0, true, false);

    var flangeMaterial = makeStandard({
      color: color,
      emissive: color,
      emissiveIntensity: 0.5,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9
    });
    var flange = meshCylinder(0.158, 0.158, 0.032, 18, flangeMaterial);
    addMesh(group, flange, bodyX, baseY + 0.062, 0, false, false);

    /* Katot tarafı düz kesik kenar işareti */
    var flatCut = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.042, 0.14),
      makeStandard({ color: 0x241818, roughness: 0.55, metalness: 0.12 })
    );
    addMesh(group, flatCut, bodyX - anodeDir * 0.152, baseY + 0.062, 0, false, false);

    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMaterial
    );
    dome.position.set(bodyX, baseY + 0.078, 0);
    dome.castShadow = true;
    group.add(dome);

    /* İç elektrotlar: ince anot çubuğu (post) ve geniş katot örsü (anvil) */
    var electrodeMat = makeStandard({
      color: 0xe6ecf2,
      emissive: 0xfff3d6,
      emissiveIntensity: 0.28,
      metalness: 0.78,
      roughness: 0.24
    });
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.115, 0.016), electrodeMat);
    addMesh(group, post, bodyX + anodeDir * 0.042, baseY + 0.135, 0, false, false);

    var anvil = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.125, 0.026), electrodeMat);
    addMesh(group, anvil, bodyX - anodeDir * 0.032, baseY + 0.14, 0, false, false);

    /* Anot (+) uzun/dirsekli bacak, Katot (-) kısa/dik bacak */
    var anodeTop = new THREE.Vector3(bodyX + anodeDir * 0.055, baseY - 0.04, 0);
    var anodeKnee = new THREE.Vector3(anodePos.x + anodeDir * 0.04, 0.145, anodePos.z);
    var anodeHole = new THREE.Vector3(anodePos.x, 0.012, anodePos.z);
    addLeg(group, anodeTop, anodeKnee, 0.019, P.metal, false);
    addLeg(group, anodeKnee, anodeHole, 0.019, P.metal, false);

    var cathodeTop = new THREE.Vector3(bodyX - anodeDir * 0.055, baseY - 0.04, 0);
    var cathodeHole = new THREE.Vector3(cathodePos.x, 0.012, cathodePos.z);
    addLeg(group, cathodeTop, cathodeHole, 0.019, P.metal, false);

    return {
      group: group,
      leds: [{
        id: part && part.id,
        material: domeMaterial,
        flangeMaterial: flangeMaterial,
        electrodeMaterial: electrodeMat,
        base: 0.78,
        phase: index * 1.37,
        color: color
      }]
    };
  }

  function buildButton(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'button';
    var terms = terminalsOf(part);
    var grid = part && part.grid;

    var corners = [];
    if (grid && Number(grid.height) >= 2) {
      var topRow = String(grid.row || 'e');
      var rIdx = Math.max(0, rowIndex(topRow));
      var botRow = ROW_ORDER[Math.min(ROW_ORDER.length - 1, rIdx + Number(grid.height) - 1)];
      var colL = Number(grid.col);
      var colR = colL + Math.max(1, Number(grid.width || 3) - 1);
      [topRow + colL, topRow + colR, botRow + colL, botRow + colR].forEach(function (hStr) {
        var v = vecFromHole(hStr, 0.012);
        if (v) corners.push(new THREE.Vector3(v.x - anchor.x, 0.012, v.z - anchor.z));
      });
    }

    var cx = 0;
    var cz = 0;
    if (corners.length === 4) {
      cx = (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4;
      cz = (corners[0].z + corners[1].z + corners[2].z + corners[3].z) / 4;
    }

    var bodyY = 0.18;
    var base = meshBox(0.78, 0.14, 0.78, P.blackSoft);
    addMesh(group, base, cx, bodyY, cz, true, true);

    var metalPlate = meshBox(0.74, 0.022, 0.74, P.metal);
    addMesh(group, metalPlate, cx, bodyY + 0.081, cz, false, false);

    [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].forEach(function (rv) {
      var rivet = meshCylinder(0.042, 0.042, 0.028, 12, P.black);
      addMesh(group, rivet, cx + rv[0], bodyY + 0.098, cz + rv[1], false, false);
    });

    var collar = meshCylinder(0.225, 0.235, 0.032, 24, P.black);
    addMesh(group, collar, cx, bodyY + 0.098, cz, false, false);

    var capColor = (part.props && part.props.color) || '#e05a4e';
    var capMaterial = makeStandard({
      color: hexOrColor(capColor, '#e05a4e'),
      roughness: 0.38,
      metalness: 0.06
    });
    var btnId = part && part.id;
    var restY = bodyY + 0.165;
    var cap = meshCylinder(0.185, 0.195, 0.13, 24, capMaterial);
    addMesh(group, cap, cx, restY, cz, true, false);
    var capBevel = meshCylinder(0.165, 0.185, 0.022, 24, capMaterial);
    addMesh(cap, capBevel, 0, 0.076, 0, false, false);
    if (btnId) {
      cap.userData.interactiveButtonId = btnId;
      cap.userData.restY = restY;
      capBevel.userData.interactiveButtonId = btnId;
      capBevel.userData.restY = 0.076;
    }

    if (corners.length === 4) {
      corners.forEach(function (holeVec) {
        var sx = holeVec.x >= cx ? 1 : -1;
        var sz = holeVec.z >= cz ? 1 : -1;
        var root = new THREE.Vector3(cx + sx * 0.35, bodyY - 0.02, cz + sz * 0.35);
        var knee = new THREE.Vector3(holeVec.x, 0.11, holeVec.z);
        addLeg(group, root, knee, 0.020, P.metal, false);
        addLeg(group, knee, holeVec, 0.020, P.metal, false);
      });
    } else if (terms.length >= 2) {
      var left = termLocal(terms[0], anchor);
      var right = termLocal(terms[1], anchor);
      [[-1, -1, left], [1, -1, right], [-1, 1, left], [1, 1, right]].forEach(function (cfg, idx) {
        var root = new THREE.Vector3(cfg[0] * 0.34, bodyY - 0.02, cfg[1] * 0.28);
        var foot = idx < 2 ? cfg[2] : new THREE.Vector3(cfg[2].x, 0.06, cfg[1] * 0.28);
        addLeg(group, root, foot, 0.020, P.metal, false);
      });
    }

    return {
      group: group,
      leds: [],
      button: btnId ? { id: btnId, cap: cap, restY: restY } : null
    };
  }

  function buildPotentiometer(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'potentiometer';
    var terms = terminalsOf(part);

    var body = meshBox(0.92, 0.30, 0.52, P.potBody);
    addMesh(group, body, 0, 0.19, 0, true, true);

    var shaft = meshCylinder(0.10, 0.10, 0.22, 18, P.metal);
    addMesh(group, shaft, 0, 0.44, 0, false, false);

    var knob = meshCylinder(0.155, 0.155, 0.075, 20, P.blackSoft);
    addMesh(group, knob, 0, 0.57, 0, true, false);

    var marker = meshBox(0.025, 0.018, 0.13, P.white);
    addMesh(group, marker, 0, 0.611, 0.045, false, false);

    terms.forEach(function (term, i) {
      var local = termLocal(term, anchor);
      var targetX = terms.length <= 1 ? 0 : (i / (terms.length - 1) - 0.5) * 0.58;
      addLeg(group, new THREE.Vector3(local.x, 0.012, local.z), new THREE.Vector3(targetX, 0.06, 0), 0.019, P.metal, false);
    });

    return { group: group, leds: [] };
  }

  function buildCapacitor(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'capacitor';
    var terms = terminalsOf(part);

    var body = meshCylinder(0.14, 0.14, 0.30, 20, makeStandard({
      color: 0x2f4d6b,
      roughness: 0.5,
      metalness: 0.08
    }));
    addMesh(group, body, 0, 0.235, 0, true, true);

    var top = meshCylinder(0.145, 0.145, 0.022, 20, P.metalDark);
    addMesh(group, top, 0, 0.395, 0, false, false);

    var stripe = meshCylinder(0.145, 0.145, 0.06, 20, P.white);
    addMesh(group, stripe, 0, 0.335, 0, false, false);

    if (terms.length >= 2) {
      var left = termLocal(terms[0], anchor);
      var right = termLocal(terms[1], anchor);
      addLeg(group, new THREE.Vector3(left.x, 0.012, left.z), new THREE.Vector3(-0.09, 0.085, 0), 0.019, P.metal, false);
      addLeg(group, new THREE.Vector3(right.x, 0.012, right.z), new THREE.Vector3(0.09, 0.085, 0), 0.019, P.metal, false);
    }

    return { group: group, leds: [] };
  }

  function buildCrystal(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'crystal';
    var terms = terminalsOf(part);

    var body = meshBox(0.62, 0.16, 0.30, P.usb);
    addMesh(group, body, 0, 0.155, 0, true, true);

    var inset = meshBox(0.44, 0.012, 0.18, makeStandard({
      color: 0x7c878e,
      roughness: 0.35,
      metalness: 0.8
    }));
    addMesh(group, inset, 0, 0.24, 0, false, false);

    if (terms.length >= 2) {
      var left = termLocal(terms[0], anchor);
      var right = termLocal(terms[1], anchor);
      addLeg(group, new THREE.Vector3(left.x, 0.012, left.z), new THREE.Vector3(-0.18, 0.075, 0), 0.019, P.metal, false);
      addLeg(group, new THREE.Vector3(right.x, 0.012, right.z), new THREE.Vector3(0.18, 0.075, 0), 0.019, P.metal, false);
    }

    return { group: group, leds: [] };
  }

  function buildBuzzer(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'buzzer';
    var terms = terminalsOf(part);

    var body = meshCylinder(0.235, 0.235, 0.20, 24, P.black);
    addMesh(group, body, 0, 0.17, 0, true, true);

    var cap = meshCylinder(0.24, 0.24, 0.03, 24, P.blackSoft);
    addMesh(group, cap, 0, 0.275, 0, false, false);

    var hole = meshCylinder(0.045, 0.045, 0.012, 12, makeStandard({
      color: 0x050607,
      roughness: 1,
      metalness: 0
    }));
    addMesh(group, hole, 0, 0.293, 0, false, false);

    if (terms.length >= 2) {
      var left = termLocal(terms[0], anchor);
      var right = termLocal(terms[1], anchor);
      addLeg(group, new THREE.Vector3(left.x, 0.012, left.z), new THREE.Vector3(-0.12, 0.07, 0), 0.019, P.metal, false);
      addLeg(group, new THREE.Vector3(right.x, 0.012, right.z), new THREE.Vector3(0.12, 0.07, 0), 0.019, P.metal, false);
    }

    return { group: group, leds: [] };
  }

  function buildSevenSeg(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'sevenseg';
    var terms = terminalsOf(part);

    var w = 2.48, h = 0.78, d = 2.86;
    var bodyY = 0.14 + h * 0.5;
    var topY = 0.14 + h;
    var bodyMat = makeStandard({ color: 0xe6e3da, roughness: 0.45, metalness: 0.04 });
    var body = meshBox(w, h, d, bodyMat);
    addMesh(group, body, 0, bodyY, 0, true, true);

    // 4 molded corner standoff feet (y = 0.04..0.14)
    var footW = 0.24, footH = 0.10, footD = 0.24;
    var fx = w * 0.5 - footW * 0.5;
    var fz = d * 0.5 - footD * 0.5;
    [[-fx, -fz], [fx, -fz], [-fx, fz], [fx, fz]].forEach(function (pos) {
      addMesh(group, meshBox(footW, footH, footD, bodyMat), pos[0], 0.09, pos[1], true, true);
    });

    var bezelMat = makeStandard({ color: 0x23282e, roughness: 0.55, metalness: 0.05 });
    addMesh(group, meshBox(w, 0.02, d, bezelMat), 0, topY - 0.008, 0, false, true);

    var canvas = makeCanvas(512, 590);
    var topTex = canvasTexture(canvas, anisotropy);
    var topMat = makeStandard({
      map: topTex,
      roughness: 0.38,
      metalness: 0.04,
      emissive: 0x4a0808,
      emissiveIntensity: 0.42
    });
    drawSevenSegCanvas(canvas, 'all');
    var topPlate = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.01, d - 0.01), topMat);
    topPlate.rotation.x = -Math.PI / 2;
    addMesh(group, topPlate, 0, topY + 0.003, 0, false, false);

    terms.forEach(function (term) {
      var local = termLocal(term, anchor);
      addLeg(group, new THREE.Vector3(local.x, 0.01, local.z), new THREE.Vector3(local.x, 0.16, local.z), 0.022, P.metal, false);
    });

    return {
      group: group,
      leds: [],
      sevenSeg: (part && part.id) ? {
        id: part.id,
        canvas: canvas,
        texture: topTex,
        material: topMat,
        lastKey: '11111111'
      } : null
    };
  }

  var SEG_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];

  function normalizeSevenSegFlags(raw) {
    var out = { a: false, b: false, c: false, d: false, e: false, f: false, g: false, dp: false };
    if (!raw) return out;
    if (raw === 'all') {
      for (var i = 0; i < SEG_KEYS.length; i++) out[SEG_KEYS[i]] = true;
      return out;
    }
    if (typeof raw === 'number') {
      for (var b = 0; b < SEG_KEYS.length; b++) out[SEG_KEYS[b]] = !!((raw >> b) & 1);
      return out;
    }
    var src = (raw && typeof raw.segments === 'object' && raw.segments) ? raw.segments : raw;
    if (typeof src.mask === 'number') {
      for (var m = 0; m < SEG_KEYS.length; m++) out[SEG_KEYS[m]] = !!((src.mask >> m) & 1);
      return out;
    }
    for (var k = 0; k < SEG_KEYS.length; k++) {
      var name = SEG_KEYS[k];
      out[name] = !!src[name];
    }
    return out;
  }

  function drawSevenSegCanvas(canvas, segState) {
    var flags = normalizeSevenSegFlags(segState);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#23282e';
    ctx.fillRect(0, 0, 512, 590);
    ctx.strokeStyle = '#1b1f24';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 584);

    var litCount = 0;

    function drawHexSeg(pts, on) {
      if (on) litCount++;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = on ? '#ff2e2e' : '#32292c';
      ctx.shadowColor = '#ff3838';
      ctx.shadowBlur = on ? 12 : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = on ? '#a81414' : '#262024';
      ctx.lineWidth = on ? 2 : 1.5;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(236, 295);
    ctx.transform(1, 0, -0.14, 1, 0, 0);

    var hw = 104, hh = 184, t = 22, g = 8;
    drawHexSeg([
      [-hw + g, -hh], [hw - g, -hh], [hw - g - t, -hh + 2 * t], [-hw + g + t, -hh + 2 * t]
    ], flags.a);
    drawHexSeg([
      [-hw + g + t * 0.4, -t], [hw - g - t * 0.4, -t], [hw - g + t * 0.5, 0],
      [hw - g - t * 0.4, t], [-hw + g + t * 0.4, t], [-hw + g - t * 0.5, 0]
    ], flags.g);
    drawHexSeg([
      [-hw + g + t, hh - 2 * t], [hw - g - t, hh - 2 * t], [hw - g, hh], [-hw + g, hh]
    ], flags.d);
    drawHexSeg([
      [-hw, -hh + g], [-hw + 2 * t, -hh + g + t], [-hw + 2 * t, -g - t * 0.6],
      [-hw + t * 0.4, -g], [-hw, -g - t * 0.4]
    ], flags.f);
    drawHexSeg([
      [hw, -hh + g], [hw, -g - t * 0.4], [hw - t * 0.4, -g],
      [hw - 2 * t, -g - t * 0.6], [hw - 2 * t, -hh + g + t]
    ], flags.b);
    drawHexSeg([
      [-hw + t * 0.4, g], [-hw + 2 * t, g + t * 0.6], [-hw + 2 * t, hh - g - t],
      [-hw, hh - g], [-hw, g + t * 0.4]
    ], flags.e);
    drawHexSeg([
      [hw - t * 0.4, g], [hw, g + t * 0.4], [hw, hh - g],
      [hw - 2 * t, hh - g - t], [hw - 2 * t, g + t * 0.6]
    ], flags.c);
    ctx.restore();

    if (flags.dp) litCount++;
    ctx.beginPath();
    ctx.arc(392, 456, 21, 0, Math.PI * 2);
    ctx.fillStyle = flags.dp ? '#ff2e2e' : '#32292c';
    ctx.shadowColor = '#ff3838';
    ctx.shadowBlur = flags.dp ? 12 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = flags.dp ? '#a81414' : '#262024';
    ctx.lineWidth = flags.dp ? 2 : 1.5;
    ctx.stroke();

    return litCount;
  }

  function buildL293d(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'l293d';

    var terms = terminalsOf(part);
    var xs = terms.map(function (t) { return termLocal(t, anchor).x; });
    var spanX = xs.length ? Math.max.apply(null, xs) - Math.min.apply(null, xs) : 3.5;
    var bodyW = Math.max(1.5, spanX + 0.38);
    var bodyD = 0.88;
    var bodyH = 0.42;
    var bodyY = 0.68;
    var topY = bodyY + bodyH / 2;

    var body = meshBox(bodyW, bodyH, bodyD, P.black);
    addMesh(group, body, 0, bodyY, 0, true, true);

    var topCap = meshBox(bodyW - 0.10, 0.026, bodyD - 0.08, P.blackSoft);
    addMesh(group, topCap, 0, topY + 0.012, 0, false, false);

    /* Sol tarafta U-çentik */
    var notch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.032, 16, 1, false, 0, Math.PI),
      makeStandard({ color: 0x07090c, roughness: 0.9, metalness: 0.05 })
    );
    notch.position.set(-bodyW / 2 + 0.05, topY + 0.026, 0);
    group.add(notch);

    /* Pin 1 sol altta beyaz nokta */
    var pinOne = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 10),
      makeStandard({ color: 0xf8fafc, roughness: 0.35, metalness: 0.08 })
    );
    pinOne.position.set(-bodyW / 2 + 0.28, topY + 0.026, bodyD / 2 - 0.15);
    group.add(pinOne);

    /* Üst yüzeyde net beyaz L293D yazısı */
    var label = labelTexture('L293D', {
      width: 512,
      height: 160,
      color: '#ffffff',
      font: '700 72px "Cascadia Code", Consolas, monospace',
      sub: 'DIP-16  \u00B7  H-BRIDGE',
      subColor: 'rgba(226,232,240,0.82)',
      subFont: '600 24px "Cascadia Code", Consolas, monospace',
      anisotropy: anisotropy
    });
    addLabelPlane(group, label, Math.min(bodyW - 0.52, 2.9), 0.78, 0.10, topY + 0.030, 0, -Math.PI / 2);

    /* 16 gümüş DIP bacak */
    terms.forEach(function (term) {
      var local = termLocal(term, anchor);
      var side = local.z >= 0 ? 1 : -1;
      var start = new THREE.Vector3(local.x, bodyY - bodyH / 2 + 0.02, side * bodyD / 2);
      var end = new THREE.Vector3(local.x, 0.012, local.z);
      addLeg(group, start, end, 0.021, P.metal, false);
      var foot = new THREE.Vector3(local.x, 0.012, local.z + side * 0.055);
      addLeg(group, end, foot, 0.019, P.metal, false);
    });

    return { group: group, leds: [] };
  }

  function buildDcMotor(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'dcmotor';
    var terms = terminalsOf(part);

    var bodyY = 0.45;
    var bodyZ = 3.1;
    var baseY = -BOARD.thickness;

    /* Masa üstü yatay motor beşiği */
    addMesh(group, meshBox(1.06, 0.10, 1.12, P.blackSoft), 0, baseY + 0.05, bodyZ, true, true);
    addMesh(group, meshBox(0.72, 0.48, 0.88, P.black), 0, baseY + 0.32, bodyZ, true, true);

    /* Yatay silindirik metal gövde + manyetik bilezik */
    var can = meshCylinder(0.45, 0.45, 1.36, 28, P.metal);
    can.rotation.x = Math.PI / 2;
    addMesh(group, can, 0, bodyY, bodyZ, true, true);

    var fluxRing = meshCylinder(0.475, 0.475, 0.72, 28, P.metalDark);
    fluxRing.rotation.x = Math.PI / 2;
    addMesh(group, fluxRing, 0, bodyY, bodyZ + 0.04, true, true);

    /* Sarı/siyah arka kapak (-Z tarafı) */
    var yellowMat = makeStandard({ color: 0xeab308, roughness: 0.42, metalness: 0.08 });
    var backCap = meshCylinder(0.43, 0.44, 0.24, 24, yellowMat);
    backCap.rotation.x = Math.PI / 2;
    addMesh(group, backCap, 0, bodyY, bodyZ - 0.78, true, false);

    var brushCap = meshCylinder(0.28, 0.32, 0.10, 20, P.black);
    brushCap.rotation.x = Math.PI / 2;
    addMesh(group, brushCap, 0, bodyY, bodyZ - 0.94, false, false);

    var brassMat = makeStandard({ color: 0xd4af37, roughness: 0.32, metalness: 0.85 });
    [-1, 1].forEach(function (side) {
      addMesh(group, meshBox(0.08, 0.12, 0.10, brassMat), side * 0.22, bodyY, bodyZ - 0.96, false, false);
    });

    /* Ön yatak + yatay metal mil (+Z tarafı) */
    var frontBoss = meshCylinder(0.16, 0.18, 0.10, 18, P.metalDark);
    frontBoss.rotation.x = Math.PI / 2;
    addMesh(group, frontBoss, 0, bodyY, bodyZ + 0.73, false, false);

    var shaft = meshCylinder(0.052, 0.052, 0.52, 16, P.metal);
    shaft.rotation.x = Math.PI / 2;
    addMesh(group, shaft, 0, bodyY, bodyZ + 0.98, true, false);

    /* 2 kanatlı pervane/rotor grubu (dönüş yönü işaretli) */
    var rotor = new THREE.Group();
    rotor.name = 'dcRotor';
    rotor.position.set(0, bodyY, bodyZ + 1.18);
    group.add(rotor);

    var hub = meshCylinder(0.13, 0.13, 0.12, 18, P.black);
    hub.rotation.x = Math.PI / 2;
    addMesh(rotor, hub, 0, 0, 0, true, false);

    var bladeMat = makeStandard({ color: 0x10b981, roughness: 0.35, metalness: 0.12 });
    var tipMat = makeStandard({ color: 0xfef08a, roughness: 0.4, metalness: 0.05 });
    [-1, 1].forEach(function (side) {
      var bladeWrap = new THREE.Group();
      bladeWrap.position.set(side * 0.40, 0, 0);
      bladeWrap.rotation.x = side * 0.24;
      rotor.add(bladeWrap);
      addMesh(bladeWrap, meshBox(0.64, 0.16, 0.032, bladeMat), 0, 0, 0, true, false);
      addMesh(bladeWrap, meshBox(0.11, 0.164, 0.036, tipMat), side * 0.27, 0, 0, false, false);
    });

    var dirCanvas = makeCanvas(128, 128);
    var dctx = dirCanvas.getContext('2d');
    dctx.clearRect(0, 0, 128, 128);
    dctx.strokeStyle = '#34d399';
    dctx.lineWidth = 10;
    dctx.beginPath();
    dctx.arc(64, 64, 42, -Math.PI * 0.75, Math.PI * 0.35);
    dctx.stroke();
    dctx.fillStyle = '#fef08a';
    dctx.beginPath();
    dctx.moveTo(98, 92);
    dctx.lineTo(114, 66);
    dctx.lineTo(84, 72);
    dctx.closePath();
    dctx.fill();
    addLabelPlane(rotor, canvasTexture(dirCanvas, anisotropy), 0.24, 0.24, 0, 0, 0.066, 0);

    /* Arka kapaktan j satırındaki 2 deliğe kavisli kırmızı ve siyah kablolar */
    var wireColors = [0xef4444, 0x1f2937];
    for (var i = 0; i < 2; i++) {
      var holePos = terms[i]
        ? termLocal(terms[i], anchor)
        : new THREE.Vector3((i === 0 ? -0.5 : 0.5) * PITCH, 0.015, 0);
      var sideSign = i === 0 ? -1 : 1;
      var startPt = new THREE.Vector3(sideSign * 0.22, bodyY, bodyZ - 0.98);
      var mid1 = new THREE.Vector3(sideSign * 0.26, bodyY + 0.14, bodyZ - 1.55);
      var mid2 = new THREE.Vector3(holePos.x, 0.34, 0.48);
      var endPt = new THREE.Vector3(holePos.x, 0.015, holePos.z);
      var curve = new THREE.CatmullRomCurve3([startPt, mid1, mid2, endPt], false, 'centripetal');
      var wMat = makeStandard({ color: wireColors[i], roughness: 0.42, metalness: 0.08 });
      var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.036, 8, false), wMat);
      tube.castShadow = true;
      group.add(tube);
      addMesh(group, meshCylinder(0.052, 0.052, 0.08, 10, wMat), holePos.x, 0.055, holePos.z, false, false);
    }

    return {
      group: group,
      leds: [],
      motor: { id: part && part.id, kind: 'dc', rotor: rotor }
    };
  }

  function buildStepMotor(part, anchor, P, anisotropy) {
    var group = new THREE.Group();
    group.name = 'stepmotor';
    var terms = terminalsOf(part);

    var bodyY = 0.55;
    var bodyZ = 3.3;
    var baseY = -BOARD.thickness;

    /* Masa üstü yatay destek tabanı */
    addMesh(group, meshBox(1.24, 0.10, 1.02, P.blackSoft), 0, baseY + 0.05, bodyZ, true, true);
    addMesh(group, meshBox(0.84, 0.50, 0.78, P.black), 0, baseY + 0.34, bodyZ, true, true);

    /* 28BYJ-48 yuvarlak gümüş silindirik metal gövde */
    var drum = meshCylinder(0.60, 0.60, 0.86, 32, P.metal);
    drum.rotation.x = Math.PI / 2;
    addMesh(group, drum, 0, bodyY, bodyZ, true, true);

    var rearRim = meshCylinder(0.58, 0.58, 0.04, 32, P.metalDark);
    rearRim.rotation.x = Math.PI / 2;
    addMesh(group, rearRim, 0, bodyY, bodyZ - 0.44, false, false);

    /* 28BYJ-48 yan montaj kulakçıkları */
    addMesh(group, meshBox(1.68, 0.24, 0.05, P.metal), 0, bodyY, bodyZ + 0.38, true, false);
    [-1, 1].forEach(function (side) {
      var ear = meshCylinder(0.12, 0.12, 0.05, 16, P.metal);
      ear.rotation.x = Math.PI / 2;
      addMesh(group, ear, side * 0.84, bodyY, bodyZ + 0.38, false, false);
      var screwHole = meshCylinder(0.055, 0.055, 0.058, 12, P.black);
      screwHole.rotation.x = Math.PI / 2;
      addMesh(group, screwHole, side * 0.84, bodyY, bodyZ + 0.38, false, false);
    });

    /* Mavi plastik kablo soketi (-Z / üst-arka taraf) */
    var socketMat = makeStandard({ color: 0x1d6fd8, roughness: 0.42, metalness: 0.10 });
    addMesh(group, meshBox(0.66, 0.40, 0.46, socketMat), 0, bodyY + 0.04, bodyZ - 0.52, true, false);
    addMesh(group, meshBox(0.58, 0.18, 0.08, P.white), 0, bodyY + 0.04, bodyZ - 0.76, false, false);

    /* Eksantrik pirinç dişli kutusu çıkışı + mil */
    var brassMat = makeStandard({ color: 0xd4af37, roughness: 0.30, metalness: 0.86 });
    var boss = meshCylinder(0.17, 0.17, 0.09, 20, brassMat);
    boss.rotation.x = Math.PI / 2;
    addMesh(group, boss, 0, bodyY + 0.14, bodyZ + 0.46, false, false);

    var shaft = meshCylinder(0.072, 0.072, 0.24, 16, P.metal);
    shaft.rotation.x = Math.PI / 2;
    addMesh(group, shaft, 0, bodyY + 0.14, bodyZ + 0.58, true, false);

    /* Belirgin yön oku çizili döner rotor diski */
    var rotor = new THREE.Group();
    rotor.name = 'stepRotor';
    rotor.position.set(0, bodyY + 0.14, bodyZ + 0.68);
    group.add(rotor);

    var diskMat = makeStandard({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.12 });
    var disk = meshCylinder(0.40, 0.40, 0.07, 28, diskMat);
    disk.rotation.x = Math.PI / 2;
    addMesh(rotor, disk, 0, 0, 0, true, false);

    var diskRim = meshCylinder(0.415, 0.415, 0.04, 28, P.blackSoft);
    diskRim.rotation.x = Math.PI / 2;
    addMesh(rotor, diskRim, 0, 0, -0.01, false, false);

    var arrowMat = makeStandard({ color: 0xf59e0b, roughness: 0.35, metalness: 0.10 });
    addMesh(rotor, meshBox(0.065, 0.28, 0.025, arrowMat), 0, 0.12, 0.042, false, false);

    var dialCanvas = makeCanvas(256, 256);
    var rctx = dialCanvas.getContext('2d');
    rctx.clearRect(0, 0, 256, 256);
    rctx.fillStyle = '#f8fafc';
    rctx.beginPath();
    rctx.arc(128, 128, 118, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = '#1e293b';
    rctx.lineWidth = 8;
    rctx.stroke();
    for (var tick = 0; tick < 12; tick++) {
      var ang = (tick / 12) * Math.PI * 2;
      var rIn = tick % 3 === 0 ? 88 : 98;
      rctx.strokeStyle = tick % 3 === 0 ? '#0f172a' : '#64748b';
      rctx.lineWidth = tick % 3 === 0 ? 5 : 3;
      rctx.beginPath();
      rctx.moveTo(128 + Math.cos(ang) * rIn, 128 + Math.sin(ang) * rIn);
      rctx.lineTo(128 + Math.cos(ang) * 112, 128 + Math.sin(ang) * 112);
      rctx.stroke();
    }
    rctx.fillStyle = '#ea580c';
    rctx.beginPath();
    rctx.moveTo(128, 22);
    rctx.lineTo(156, 76);
    rctx.lineTo(138, 76);
    rctx.lineTo(138, 158);
    rctx.lineTo(118, 158);
    rctx.lineTo(118, 76);
    rctx.lineTo(100, 76);
    rctx.closePath();
    rctx.fill();
    rctx.fillStyle = '#0f172a';
    rctx.beginPath();
    rctx.arc(128, 128, 16, 0, Math.PI * 2);
    rctx.fill();
    addLabelPlane(rotor, canvasTexture(dialCanvas, anisotropy), 0.76, 0.76, 0, 0, 0.038, 0);

    /* Mavi soketten j satırındaki A, B, C, D deliklerine 4 renkli kablo */
    var coilOrder = ['A', 'B', 'C', 'D'];
    var coilColors = [0x2563eb, 0xec4899, 0xeab308, 0xf97316];
    for (var c = 0; c < 4; c++) {
      var coilKey = coilOrder[c];
      var term = null;
      for (var ti = 0; ti < terms.length; ti++) {
        if (terms[ti] && String(terms[ti].name || '').toUpperCase() === coilKey) {
          term = terms[ti];
          break;
        }
      }
      if (!term && terms[c]) term = terms[c];
      var holeVec = term
        ? termLocal(term, anchor)
        : new THREE.Vector3((c - 1.5) * PITCH, 0.015, 0);
      var slotX = (c - 1.5) * 0.14;
      var wStart = new THREE.Vector3(slotX, bodyY + 0.04, bodyZ - 0.78);
      var wMid1 = new THREE.Vector3(slotX * 1.35, bodyY + 0.10, bodyZ - 1.55);
      var wMid2 = new THREE.Vector3(holeVec.x, 0.36 + (c % 2) * 0.04, 0.52);
      var wEnd = new THREE.Vector3(holeVec.x, 0.015, holeVec.z);
      var wCurve = new THREE.CatmullRomCurve3([wStart, wMid1, wMid2, wEnd], false, 'centripetal');
      var cMat = makeStandard({ color: coilColors[c], roughness: 0.40, metalness: 0.08 });
      var cTube = new THREE.Mesh(new THREE.TubeGeometry(wCurve, 38, 0.034, 8, false), cMat);
      cTube.castShadow = true;
      group.add(cTube);
      addMesh(group, meshCylinder(0.050, 0.050, 0.08, 10, cMat), holeVec.x, 0.055, holeVec.z, false, false);
    }

    return {
      group: group,
      leds: [],
      motor: { id: part && part.id, kind: 'step', rotor: rotor }
    };
  }

  function buildGeneric(part, anchor, P) {
    var group = new THREE.Group();
    group.name = 'generic';
    var terms = terminalsOf(part);

    var body = meshBox(0.82, 0.09, 0.44, P.pcbTeal);
    addMesh(group, body, 0, 0.11, 0, true, true);

    var chip = meshBox(0.34, 0.08, 0.26, P.black);
    addMesh(group, chip, 0, 0.19, 0, false, false);

    terms.forEach(function (term) {
      var local = termLocal(term, anchor);
      addLeg(group, new THREE.Vector3(local.x, 0.012, local.z), new THREE.Vector3(local.x * 0.6, 0.08, 0), 0.018, P.metal, false);
    });

    return { group: group, leds: [] };
  }

  function buildPart(part, anchor, palette, anisotropy, index) {
    var type = part && part.type;
    if (type === 'pic16f887') return buildPic(part, anchor, palette, anisotropy);
    if (type === 'lcd16x2') return buildLcd(part, anchor, palette, anisotropy);
    if (type === 'pickit3') return buildPickit(part, anchor, palette, anisotropy);
    if (type === 'resistor') return buildResistor(part, anchor, palette);
    if (type === 'led') return buildLed(part, anchor, palette, index);
    if (type === 'button') return buildButton(part, anchor, palette);
    if (type === 'potentiometer') return buildPotentiometer(part, anchor, palette);
    if (type === 'capacitor') return buildCapacitor(part, anchor, palette);
    if (type === 'crystal') return buildCrystal(part, anchor, palette);
    if (type === 'buzzer') return buildBuzzer(part, anchor, palette);
    if (type === 'sevenseg') return buildSevenSeg(part, anchor, palette, anisotropy);
    if (type === 'l293d') return buildL293d(part, anchor, palette, anisotropy);
    if (type === 'dcmotor') return buildDcMotor(part, anchor, palette, anisotropy);
    if (type === 'stepmotor') return buildStepMotor(part, anchor, palette, anisotropy);
    return buildGeneric(part, anchor, palette);
  }

  /* =========================================================
   * 7) SAHNE OLUŞTURMA
   * =========================================================*/

  function create(container, options) {
    if (!container) throw new Error('3D sahne için bir kapsayıcı bulunamadı.');

    var opts = options || {};
    var previousCanvas = container.querySelector('canvas');
    if (previousCanvas && previousCanvas.parentNode === container) {
      container.removeChild(previousCanvas);
    }

    var reducedMotion = false;
    try {
      reducedMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { /* yoksay */ }

    var width = Math.max(1, container.clientWidth || 800);
    var height = Math.max(1, container.clientHeight || 600);

    /* ---------- Renderer ---------- */
    var renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(COLORS.bg, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    var anisotropy = 4;
    try {
      anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
    } catch (e) { anisotropy = 4; }

    /* ---------- Sahne / kamera ---------- */
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.bg);
    scene.fog = new THREE.Fog(COLORS.bg, 52, 135);

    var camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 220);
    camera.position.set(CAMERA_BASE.x, CAMERA_BASE.y, CAMERA_BASE.z);

    var controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.7;
    controls.screenSpacePanning = true;
    controls.minDistance = 4.0;
    controls.maxDistance = 70;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.475;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.55;
    controls.update();

    /* ---------- Işıklar ---------- */
    scene.add(new THREE.HemisphereLight(0xa9e8ff, 0x0a141d, 0.72));

    var keyLight = new THREE.DirectionalLight(0xffffff, 0.92);
    keyLight.position.set(14, 21, 13);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 64;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.62);
    rimLight.position.set(-17, 13, -14);
    scene.add(rimLight);

    var fillLight = new THREE.PointLight(0x22d3ee, 0.42, 70, 2);
    fillLight.position.set(-4, 9, 19);
    scene.add(fillLight);

    /* ---------- Platform + board ---------- */
    scene.add(buildPlatform(anisotropy));
    var boardGroup = buildBoard(anisotropy);
    scene.add(boardGroup);
    var extraBoardGroup = null;

    var boardHitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(BOARD.width + 0.9, BOARD.depth + 0.9),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    boardHitPlane.rotation.x = -Math.PI / 2;
    boardHitPlane.position.set(0, 0.02, 0);
    boardHitPlane.name = 'boardHitPlane';
    scene.add(boardHitPlane);

    var holeHoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.21, 24),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
        side: THREE.DoubleSide
      })
    );
    holeHoverRing.rotation.x = -Math.PI / 2;
    holeHoverRing.position.set(0, 0.032, 0);
    holeHoverRing.renderOrder = 950;
    holeHoverRing.visible = false;
    scene.add(holeHoverRing);

    var holeHoverCanvas = makeCanvas(160, 64);
    var holeHoverTexture = canvasTexture(holeHoverCanvas, 2);
    var holeHoverSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: holeHoverTexture,
        transparent: true,
        depthTest: false
      })
    );
    holeHoverSprite.scale.set(0.62, 0.248, 1);
    holeHoverSprite.renderOrder = 955;
    holeHoverSprite.visible = false;
    scene.add(holeHoverSprite);
    var lastHoverBadgeKey = '';

    var previewGroup = new THREE.Group();
    previewGroup.name = 'editPreview';
    scene.add(previewGroup);

    /* ---------- İçerik grupları ---------- */
    var contentGroup = new THREE.Group();
    contentGroup.name = 'content';
    scene.add(contentGroup);

    var partGroups = {};
    var partData = {};
    var cableData = {};
    var cableObjects = {};
    var currentLayout = null;
    var pickables = [];
    var partAnimations = [];
    var cableAnimations = [];
    var ledPulses = [];
    var ledActors = {};
    var buttonActors = {};
    var sevenSegActors = {};
    var lcdActors = {};
    var simMotors = [];
    var laptopScreen = null;
    var laptopState = { code: '', meta: { title: 'PIC16F887', status: 'Haz\u0131r' } };
    var simActive = false;
    var simIdleStatic = false;
    var activeButtonId = null;
    var buttonHandler = typeof opts.onButtonChange === 'function'
      ? opts.onButtonChange
      : (typeof opts.onButtonInput === 'function' ? opts.onButtonInput : null);
    var editHandler = typeof opts.onLayoutEdit === 'function' ? opts.onLayoutEdit : null;

    var previewCableMesh = null;
    var hiddenEditTargets = [];
    var editState = {
      mode: 'idle',
      partId: null,
      cableId: null,
      endKey: null,
      legIndex: null,
      fromHole: null,
      color: '#38bdf8',
      hoverHole: null,
      valid: false,
      deltaCol: 0,
      deltaRow: 0
    };

    var selectedPartId = null;
    var selectedHelper = null;

    var elapsed = 0;
    var autoRotateEnabled = !reducedMotion;
    var cameraAnimation = null;
    var pointerDown = null;
    var disposed = false;
    var rafId = 0;
    var resizeObserver = null;

    /* ---------- Olay kayıt yardımcısı ---------- */
    var listeners = [];
    function listen(target, type, handler, listenerOptions) {
      target.addEventListener(type, handler, listenerOptions);
      listeners.push({ target: target, type: type, handler: handler, options: listenerOptions });
    }

    /* ---------- Kamera görünümü ---------- */
    function overviewPose() {
      var boardCount = Math.max(1, Number(currentLayout && currentLayout.board && currentLayout.board.count) || 1);
      var stackSpanZ = boardOffsetZ(boardCount - 1);
      var targetZ = boardCount > 1 ? stackSpanZ * 0.5 : CAMERA_TARGET.z;
      var target = new THREE.Vector3(CAMERA_TARGET.x, CAMERA_TARGET.y, targetZ);
      var direction = new THREE.Vector3(CAMERA_BASE.x, CAMERA_BASE.y, CAMERA_BASE.z).normalize();
      var aspect = Math.max(0.35, width / Math.max(1, height));
      var testCamera = new THREE.PerspectiveCamera(camera.fov || 44, aspect, 0.1, 400);

      /* Board + parça yüksekliği için güvenli sınır kutusu */
      var halfWidth = BOARD.width / 2 + (boardCount > 1 ? 1.65 : 1.30);
      var minZ = -(BOARD.depth / 2 + 1.00);
      var maxZ = stackSpanZ + (BOARD.depth / 2 + (boardCount > 1 ? 1.35 : 1.00));
      var corners = [];
      var minY = -0.95;
      var maxY = 4.05;
      for (var sx = -1; sx <= 1; sx += 2) {
        for (var sy = 0; sy <= 1; sy++) {
          for (var sz = 0; sz <= 1; sz++) {
            corners.push(new THREE.Vector3(
              sx * halfWidth,
              sy ? maxY : minY,
              sz ? maxZ : minZ
            ));
          }
        }
      }

      function fits(distance) {
        testCamera.position.copy(direction).multiplyScalar(distance).add(target);
        testCamera.lookAt(target);
        testCamera.updateProjectionMatrix();
        testCamera.updateMatrixWorld(true);
        testCamera.matrixWorldInverse.copy(testCamera.matrixWorld).invert();

        for (var i = 0; i < corners.length; i++) {
          var point = corners[i].clone().project(testCamera);
          if (!isFinite(point.x) || !isFinite(point.y)) return false;
          if (Math.abs(point.x) > 0.89 || Math.abs(point.y) > 0.88) return false;
        }
        return true;
      }

      var low = 14;
      var high = 120;
      if (!fits(high)) {
        return { position: direction.clone().multiplyScalar(high).add(target), target: target };
      }

      for (var step = 0; step < 24; step++) {
        var middle = (low + high) / 2;
        if (fits(middle)) high = middle;
        else low = middle;
      }

      return {
        position: direction.clone().multiplyScalar(high).add(target),
        target: target
      };
    }

    function animateCamera(position, target, duration) {
      if (!position || !target) return;
      var dur = reducedMotion ? 0.01 : (duration == null ? 0.9 : duration);
      cameraAnimation = {
        fromPosition: camera.position.clone(),
        toPosition: position.clone(),
        fromTarget: controls.target.clone(),
        toTarget: target.clone(),
        elapsed: 0,
        duration: Math.max(0.01, dur)
      };
      controls.autoRotate = false;
    }

    function stepCamera(dt) {
      if (!cameraAnimation) return;
      cameraAnimation.elapsed += dt;
      var p = clamp(cameraAnimation.elapsed / cameraAnimation.duration, 0, 1);
      var e = easeInOutCubic(p);
      camera.position.lerpVectors(cameraAnimation.fromPosition, cameraAnimation.toPosition, e);
      controls.target.lerpVectors(cameraAnimation.fromTarget, cameraAnimation.toTarget, e);
      if (p >= 1) {
        cameraAnimation = null;
        controls.autoRotate = autoRotateEnabled && editState.mode === 'idle';
      }
    }

    /* ---------- Seçim ---------- */
    function clearSelection(notify) {
      if (selectedHelper) {
        scene.remove(selectedHelper);
        if (selectedHelper.geometry) selectedHelper.geometry.dispose();
        if (selectedHelper.material) selectedHelper.material.dispose();
        selectedHelper = null;
      }
      selectedPartId = null;
      if (notify) notifyPartSelect(null);
    }

    function notifyPartSelect(partId, extra) {
      var detail = { partId: partId, part: partId ? (partData[partId] || null) : null };
      if (extra) {
        if (extra.resistorLeg != null) detail.resistorLeg = extra.resistorLeg;
        if (extra.screenPos) detail.screenPos = extra.screenPos;
      }
      try {
        if (typeof opts.onPartSelect === 'function') opts.onPartSelect(detail);
      } catch (e) { /* UI hatası sahneyi bozmasın */ }
      try {
        container.dispatchEvent(new CustomEvent('partSelected', {
          bubbles: true,
          detail: detail
        }));
      } catch (e) { /* CustomEvent desteklenmiyorsa yoksay */ }
    }

    function notifyCableSelect(detail) {
      try {
        if (typeof opts.onCableSelect === 'function') opts.onCableSelect(detail);
      } catch (e) { /* UI hatası sahneyi bozmasın */ }
      try {
        container.dispatchEvent(new CustomEvent('cableSelected', {
          bubbles: true,
          detail: detail
        }));
      } catch (e) { /* CustomEvent desteklenmiyorsa yoksay */ }
    }

    function setSelection(partId, notify, extra) {
      if (selectedHelper) {
        scene.remove(selectedHelper);
        if (selectedHelper.geometry) selectedHelper.geometry.dispose();
        if (selectedHelper.material) selectedHelper.material.dispose();
        selectedHelper = null;
      }

      if (!partId || !partGroups[partId]) {
        selectedPartId = null;
        if (notify) notifyPartSelect(null, extra);
        return;
      }

      selectedPartId = partId;
      selectedHelper = new THREE.BoxHelper(partGroups[partId], 0x5eead4);
      selectedHelper.material.transparent = true;
      selectedHelper.material.opacity = 0.92;
      selectedHelper.material.depthTest = false;
      selectedHelper.renderOrder = 900;
      scene.add(selectedHelper);

      if (notify) notifyPartSelect(partId, extra);
    }

    function focusPart(partId) {
      var group = partGroups[partId];
      if (!group) return false;

      setSelection(partId, true);

      var box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return true;
      var center = box.getCenter(new THREE.Vector3());
      var size = box.getSize(new THREE.Vector3());
      var radius = Math.max(0.5, size.length() / 2);

      var direction = camera.position.clone().sub(controls.target);
      if (direction.lengthSq() < 0.001) direction.set(1, 0.85, 1.2);
      direction.normalize();

      var distance = clamp(radius * 3.4, 5.5, 23);
      var position = center.clone().add(direction.multiplyScalar(distance));
      position.y = Math.max(position.y, center.y + radius * 1.15 + 1.3);

      animateCamera(position, center, 0.82);
      return true;
    }

    /* ---------- İçerik temizleme ---------- */
    function clearContent() {
      if (extraBoardGroup) extraBoardGroup.visible = false;
      if (selectedHelper) {
        scene.remove(selectedHelper);
        if (selectedHelper.geometry) selectedHelper.geometry.dispose();
        if (selectedHelper.material) selectedHelper.material.dispose();
        selectedHelper = null;
      }
      selectedPartId = null;

      disposeGroup(contentGroup);
      scene.remove(contentGroup);
      contentGroup = new THREE.Group();
      contentGroup.name = 'content';
      scene.add(contentGroup);

      partGroups = {};
      partData = {};
      cableData = {};
      cableObjects = {};
      pickables = [];
      partAnimations = [];
      cableAnimations = [];
      ledPulses = [];
      ledActors = {};
      buttonActors = {};
      sevenSegActors = {};
      lcdActors = {};
      simMotors = [];
      laptopScreen = null;
      simActive = false;
      simIdleStatic = false;
      if (activeButtonId) {
        activeButtonId = null;
        controls.enabled = true;
      }
    }

    /* ---------- Kablo uçları ---------- */
    function endpointOffset(usage, hole) {
      var index = hole ? (usage[hole] || 0) : 0;
      if (hole) usage[hole] = index + 1;
      if (index <= 0) return new THREE.Vector3(0, 0, 0);
      var angle = index * 2.399963;
      var radius = 0.05 + Math.min(index, 5) * 0.016;
      return new THREE.Vector3(Math.cos(angle) * radius, index * 0.012, Math.sin(angle) * radius);
    }

    function buildCables(layout, startTime, pickitPinWorld, instant) {
      var cables = layout && Array.isArray(layout.cables) ? layout.cables : [];
      if (!cables.length) return;

      var cableGroup = new THREE.Group();
      cableGroup.name = 'cables';
      contentGroup.add(cableGroup);

      var usage = {};

      var obstacles = [];
      var layoutParts = layout && Array.isArray(layout.parts) ? layout.parts : [];
      for (var op = 0; op < layoutParts.length; op++) {
        var obsPart = layoutParts[op];
        if (!obsPart || obsPart.unplugged === true || !Array.isArray(obsPart.terminals) || !obsPart.terminals.length) continue;
        var obsType = String(obsPart.type || '').toLowerCase();
        if (obsType !== 'pic16f887' && obsType !== 'l293d' && obsType !== 'sevenseg' && obsType !== 'lcd16x2') continue;
        var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (var ot = 0; ot < obsPart.terminals.length; ot++) {
          var obsBi = obsPart.terminals[ot].boardIndex != null
            ? obsPart.terminals[ot].boardIndex
            : (obsPart.grid && obsPart.grid.boardIndex);
          var tv = vecFromHole(obsPart.terminals[ot].hole, 0, obsBi);
          if (!tv) continue;
          if (tv.x < minX) minX = tv.x;
          if (tv.x > maxX) maxX = tv.x;
          if (tv.z < minZ) minZ = tv.z;
          if (tv.z > maxZ) maxZ = tv.z;
        }
        if (!isFinite(minX)) continue;
        if (obsType === 'pic16f887' || obsType === 'l293d') {
          var midZ = (minZ + maxZ) * 0.5;
          obstacles.push({ minX: minX - 0.22, maxX: maxX + 0.22, minZ: midZ - 0.56, maxZ: midZ + 0.56, topY: 0.95 });
        } else if (obsType === 'sevenseg') {
          obstacles.push({ minX: minX - 0.22, maxX: maxX + 0.22, minZ: minZ - 0.22, maxZ: maxZ + 0.22, topY: 1.45 });
        } else if (obsType === 'lcd16x2') {
          obstacles.push({ minX: minX - 0.6, maxX: maxX + 0.6, minZ: minZ - 0.2, maxZ: maxZ + 3.1, topY: 0.95 });
        }
      }

      function segmentIntersectsBoxXZ(ax, az, bx, bz, obs, pad) {
        var bMinX = obs.minX - pad;
        var bMaxX = obs.maxX + pad;
        var bMinZ = obs.minZ - pad;
        var bMaxZ = obs.maxZ + pad;
        var dx = bx - ax;
        var dz = bz - az;
        var tMin = 0;
        var tMax = 1;
        if (Math.abs(dx) < 1e-6) {
          if (ax < bMinX || ax > bMaxX) return false;
        } else {
          var tx1 = (bMinX - ax) / dx;
          var tx2 = (bMaxX - ax) / dx;
          if (tx1 > tx2) { var tx = tx1; tx1 = tx2; tx2 = tx; }
          tMin = Math.max(tMin, tx1);
          tMax = Math.min(tMax, tx2);
          if (tMin > tMax) return false;
        }
        if (Math.abs(dz) < 1e-6) {
          if (az < bMinZ || az > bMaxZ) return false;
        } else {
          var tz1 = (bMinZ - az) / dz;
          var tz2 = (bMaxZ - az) / dz;
          if (tz1 > tz2) { var tz = tz1; tz1 = tz2; tz2 = tz; }
          tMin = Math.max(tMin, tz1);
          tMax = Math.min(tMax, tz2);
          if (tMin > tMax) return false;
        }
        return tMax >= tMin;
      }

      function getMaxObstacleTopY(pathPts, pad) {
        var maxTop = 0;
        for (var i = 0; i < pathPts.length - 1; i++) {
          var a = pathPts[i];
          var b = pathPts[i + 1];
          for (var j = 0; j < obstacles.length; j++) {
            var obs = obstacles[j];
            if (obs.topY > maxTop && segmentIntersectsBoxXZ(a.x, a.z, b.x, b.z, obs, pad)) {
              maxTop = obs.topY;
            }
          }
        }
        return maxTop;
      }

      var PK_ORDER = ['MCLR', 'VDD', 'VSS', 'RB7', 'RB6', 'NC'];
      var PK_ALIAS = { VPP: 'MCLR', 'MCLR/VPP': 'MCLR', GND: 'VSS', PGD: 'RB7', ICSPDAT: 'RB7', PGC: 'RB6', ICSPCLK: 'RB6' };
      var PK_COLORS = { MCLR: '#f8fafc', VDD: '#ef4444', VSS: '#1f2937', RB7: '#f97316', RB6: '#38bdf8', NC: '#6b7280' };

      function makePinTagSprite(label, hexStr) {
        var canvas = makeCanvas(160, 64);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(13, 18, 28, 0.88)';
        var rx = 4, ry = 4, rw = 152, rh = 56, rr = 12;
        ctx.beginPath();
        ctx.moveTo(rx + rr, ry);
        ctx.lineTo(rx + rw - rr, ry);
        ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
        ctx.lineTo(rx + rw, ry + rh - rr);
        ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
        ctx.lineTo(rx + rr, ry + rh);
        ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
        ctx.lineTo(rx, ry + rr);
        ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexStr || '#f8fafc';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 28px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 80, 33);
        var tex = canvasTexture(canvas, 2);
        var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        var sp = new THREE.Sprite(mat);
        sp.scale.set(0.46, 0.184, 1);
        sp.renderOrder = 12;
        return sp;
      }

      function pkPinName(ep) {
        if (!ep || ep.partId !== 'PK1' || !pickitPinWorld) return null;
        var raw = String(ep.pin || ep.terminal || ep.name || '').toUpperCase();
        var name = /^[1-6]$/.test(raw) ? PK_ORDER[+raw - 1] : (PK_ALIAS[raw] || raw);
        return pickitPinWorld[name] ? name : null;
      }

      function buildIcspCable(boardEp, pinName, index) {
        var pinPos = pickitPinWorld[pinName].clone();
        var endBi = boardEp.boardIndex || 0;
        var end = vecFromHole(boardEp.hole, 0.02, endBi);
        if (!end) return;
        var eo = endpointOffset(usage, (endBi ? endBi + ':' : '') + boardEp.hole);
        end.add(eo);
        end.y = 0.02 + Math.max(0, eo.y);

        var slot = Math.max(0, PK_ORDER.indexOf(pinName));
        var o = (slot - 2.5) * 0.11;
        var sweepX = Math.min(pinPos.x, end.x, -BOARD.width / 2) - 1.6 + o;
        var pts = [
          pinPos.clone(),
          pinPos.clone().add(new THREE.Vector3(-0.55, 0.02, 0)),
          new THREE.Vector3(pinPos.x - 1.5 + o * 0.5, pinPos.y + 0.2, pinPos.z - 0.35),
          new THREE.Vector3(sweepX, 0.55, (pinPos.z + end.z) * 0.5),
          new THREE.Vector3(sweepX + (end.x - sweepX) * 0.55, 1.05 + slot * 0.035, end.z + 0.25),
          new THREE.Vector3(end.x, 0.62, end.z),
          end.clone()
        ];
        var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        var color = hexOrColor(PK_COLORS[pinName], '#9ca3af');
        var material = makeStandard({
          color: color, emissive: color.clone().multiplyScalar(0.12), emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.08
        });
        var geometry = new THREE.TubeGeometry(curve, 96, 0.048, 8, false);
        var mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        cableGroup.add(mesh);
        var total = geometry.index ? geometry.index.count : 0;
        geometry.setDrawRange(0, 0);

        var bootMat = makeStandard({ color: 0x111215, roughness: 0.55 });
        var startBoot = meshBox(0.26, 0.11, 0.11, bootMat);
        startBoot.position.set(pinPos.x - 0.13, pinPos.y, pinPos.z);
        startBoot.visible = false;
        cableGroup.add(startBoot);

        var endBoot = meshBox(0.11, 0.26, 0.11, bootMat);
        endBoot.position.set(end.x, end.y + 0.15, end.z);
        endBoot.visible = false;
        cableGroup.add(endBoot);

        var tagSprite = makePinTagSprite(pinName, PK_COLORS[pinName]);
        tagSprite.position.set(end.x, end.y + 0.44, end.z);
        tagSprite.visible = false;
        cableGroup.add(tagSprite);

        if (instant) {
          geometry.setDrawRange(0, total);
          startBoot.visible = true;
          endBoot.visible = true;
          tagSprite.visible = true;
        } else {
          cableAnimations.push({
            mesh: mesh,
            boots: [startBoot, endBoot, tagSprite],
            total: total,
            start: startTime + index * 0.026,
            duration: reducedMotion ? 0.01 : 0.6,
            done: false
          });
        }
      }

      var corridorLanes = [];
      var cableEndHitMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });

      cables.forEach(function (cable, index) {
        if (!cable || cable.unplugged === true || !cable.from || !cable.to) return;
        var pkFrom = pkPinName(cable.from);
        var pkTo = pkPinName(cable.to);
        if (pkFrom || pkTo) {
          buildIcspCable(pkFrom ? cable.to : cable.from, pkFrom || pkTo, index);
          return;
        }
        var fromHole = cable.from.hole;
        var toHole = cable.to.hole;
        var fromBi = cable.from.boardIndex || 0;
        var toBi = cable.to.boardIndex || 0;
        var start = vecFromHole(fromHole, 0.02, fromBi);
        var end = vecFromHole(toHole, 0.02, toBi);
        if (!start || !end) return;

        var startOffset = endpointOffset(usage, (fromBi ? fromBi + ':' : '') + fromHole);
        var endOffset = endpointOffset(usage, (toBi ? toBi + ':' : '') + toHole);
        start.add(startOffset);
        end.add(endOffset);
        start.y = 0.02 + Math.max(0, startOffset.y);
        end.y = 0.02 + Math.max(0, endOffset.y);

        var midpoints = [];
        if (Array.isArray(cable.points)) {
          for (var p = 0; p < cable.points.length; p++) {
            var hole = cable.points[p];
            if (hole === fromHole || hole === toHole) continue;
            var point = vecFromHole(hole, 0.02, fromBi);
            if (point) midpoints.push(point);
          }
        }

        var midBase = start.clone().add(end).multiplyScalar(0.5);
        if (midpoints.length) {
          midBase.set(0, 0, 0);
          for (var m = 0; m < midpoints.length; m++) midBase.add(midpoints[m]);
          midBase.multiplyScalar(1 / midpoints.length);
          midBase.y = 0;
        }

        var isThick = cable.kind === 'power' || cable.kind === 'ground';
        var radius = isThick ? 0.058 : (cable.kind === 'icsp' ? 0.05 : 0.044);

        var horizontal = Math.hypot(end.x - start.x, end.z - start.z);
        var lane = 0;
        if (horizontal > 1.8) {
          var minX = Math.min(start.x, end.x);
          var maxX = Math.max(start.x, end.x);
          var avgZ = (start.z + end.z) * 0.5;
          var usedLanes = {};
          for (var cl = 0; cl < corridorLanes.length; cl++) {
            var prev = corridorLanes[cl];
            if (Math.max(minX, prev.minX) < Math.min(maxX, prev.maxX) - 0.15 &&
                Math.abs(avgZ - prev.avgZ) < 1.35) {
              usedLanes[prev.lane] = true;
            }
          }
          while (usedLanes[lane]) lane++;
          corridorLanes.push({ minX: minX, maxX: maxX, avgZ: avgZ, lane: lane });
        }

        var laneY = lane * 0.15;
        var laneZ = horizontal > 1.8 ? ((lane % 3) - 1) * 0.17 : 0;

        var baseArch = clamp(0.32 + horizontal * 0.055 + midpoints.length * 0.08, 0.50, 1.85);
        if (cable.kind === 'power' || cable.kind === 'ground') baseArch += 0.035;
        var arch = clamp(baseArch + laneY, 0.50, 3.2);

        var liftY = clamp(baseArch * 0.45, 0.34, 0.65);
        var shoulderY = arch * 0.78;
        var shiftedMids = midpoints.length
          ? midpoints.map(function (pt) { return new THREE.Vector3(pt.x, pt.y, pt.z + laneZ); })
          : [new THREE.Vector3(midBase.x, 0, midBase.z + laneZ)];
        var pathXZ = [start].concat(shiftedMids, [end]);
        var maxObstacleTopY = obstacles.length ? getMaxObstacleTopY(pathXZ, radius) : 0;
        var clearanceTop = 0;
        if (maxObstacleTopY > 0) {
          clearanceTop = maxObstacleTopY + radius + 0.16;
          arch = clamp(Math.max(baseArch, clearanceTop + 0.18) + laneY, 0.50, 3.2);
          liftY = Math.max(liftY, clearanceTop);
          shoulderY = Math.max(shoulderY, clearanceTop + 0.10 + laneY);
        }

        var firstTarget = midpoints.length ? midpoints[0] : end;
        var lastTarget = midpoints.length ? midpoints[midpoints.length - 1] : start;

        var controls = [start.clone()];
        var startLift = new THREE.Vector3(start.x, liftY, start.z);
        controls.push(startLift);

        var startDist = Math.hypot(firstTarget.x - start.x, firstTarget.z - start.z);
        if (startDist > 0.25) {
          var startStep = Math.min(startDist * 0.12, 0.8) / startDist;
          controls.push(new THREE.Vector3(
            start.x + (firstTarget.x - start.x) * startStep,
            shoulderY,
            start.z + (firstTarget.z - start.z) * startStep + laneZ
          ));
        }

        if (midpoints.length) {
          for (var k = 0; k < midpoints.length; k++) {
            var way = midpoints[k].clone();
            way.y = arch * (0.86 + k * 0.025);
            if (maxObstacleTopY > 0) way.y = Math.max(way.y, clearanceTop + 0.12 + laneY);
            way.z += laneZ;
            controls.push(way);
          }
        } else {
          var top = midBase.clone();
          top.y = arch;
          top.z += laneZ;
          controls.push(top);
        }

        var endDist = Math.hypot(lastTarget.x - end.x, lastTarget.z - end.z);
        if (endDist > 0.25) {
          var endStep = Math.min(endDist * 0.12, 0.8) / endDist;
          controls.push(new THREE.Vector3(
            end.x + (lastTarget.x - end.x) * endStep,
            shoulderY,
            end.z + (lastTarget.z - end.z) * endStep + laneZ
          ));
        }

        var endLift = new THREE.Vector3(end.x, liftY, end.z);
        controls.push(endLift);
        controls.push(end.clone());

        /* Ardışık çok yakın noktaları temizle (TubeGeometry NaN üretmesin) */
        var clean = [];
        for (var c = 0; c < controls.length; c++) {
          var pointItem = controls[c];
          if (!clean.length || pointItem.distanceTo(clean[clean.length - 1]) > 0.012) {
            clean.push(pointItem);
          }
        }
        if (clean.length < 3) {
          var mid = start.clone().add(end).multiplyScalar(0.5);
          mid.y = arch;
          clean = [start.clone(), mid, end.clone()];
        }

        var curve = new THREE.CatmullRomCurve3(clean, false, 'centripetal');
        if (obstacles.length) {
          var sampled = curve.getPoints(20);
          var adjusted = false;
          for (var s = 1; s < sampled.length - 1; s++) {
            var sp = sampled[s];
            for (var ob = 0; ob < obstacles.length; ob++) {
              var box = obstacles[ob];
              if (sp.x >= box.minX - radius && sp.x <= box.maxX + radius &&
                  sp.z >= box.minZ - radius && sp.z <= box.maxZ + radius) {
                var safeY = box.topY + radius + (box.isLcd ? 0.12 : 0.08) + laneY;
                if (sp.y < safeY) {
                  sp.y = safeY;
                  adjusted = true;
                }
              }
            }
          }
          if (adjusted) {
            curve = new THREE.CatmullRomCurve3(sampled, false, 'centripetal');
          }
        }
        var segments = Math.round(clamp(26 + arch * 14 + horizontal * 2, 26, 88));

        var color = hexOrColor(cable.color || ('#' + COLORS.cableDefault.toString(16)), '#4da3ff');
        var emissive = color.clone().multiplyScalar(0.24);
        var material = makeStandard({
          color: color,
          emissive: emissive,
          emissiveIntensity: 0.65,
          roughness: 0.34,
          metalness: 0.12
        });

        var cid = cable.id || ('cable-' + index);
        cableData[cid] = cable;

        var geometry = new THREE.TubeGeometry(curve, segments, radius, 10, false);
        var mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.userData.cableId = cid;
        cableGroup.add(mesh);
        pickables.push(mesh);

        var total = geometry.index ? geometry.index.count : 0;
        if (instant) {
          geometry.setDrawRange(0, total);
        } else {
          geometry.setDrawRange(0, 0);
        }

        var boots = [];
        var endKeys = ['from', 'to'];
        [start, end].forEach(function (point, endIdx) {
          var boot = meshCylinder(radius * 1.45, radius * 1.45, 0.085, 10, material);
          boot.position.copy(point);
          boot.position.y = 0.062;
          boot.visible = !!instant;
          cableGroup.add(boot);
          boots.push(boot);

          var endHit = new THREE.Mesh(new THREE.SphereGeometry(radius * 3.2, 10, 8), cableEndHitMat);
          endHit.position.set(point.x, 0.075, point.z);
          endHit.userData = { cableId: cid, cableEnd: endKeys[endIdx] };
          cableGroup.add(endHit);
          pickables.push(endHit);
        });

        cableObjects[cid] = { mesh: mesh, boots: boots };

        if (!instant) {
          cableAnimations.push({
            mesh: mesh,
            boots: boots,
            total: total,
            start: startTime + index * 0.026,
            duration: reducedMotion ? 0.01 : clamp(0.24 + horizontal * 0.024, 0.24, 0.62),
            done: false
          });
        }
      });
    }

    /* ---------- Layout'tan sahne kurulumu ---------- */
    function buildScene(layout, instant) {
      currentLayout = layout || null;
      clearContent();
      if (!layout) return;
      var boardCount = Math.max(1, Number(layout.board && layout.board.count) || 1);
      var stackSpanZ = boardOffsetZ(boardCount - 1);
      if (boardCount > 1) {
        if (!extraBoardGroup) {
          extraBoardGroup = buildBoard(anisotropy);
          extraBoardGroup.name = 'board-1';
          scene.add(extraBoardGroup);
        }
        extraBoardGroup.position.set(0, 0, boardOffsetZ(1));
        extraBoardGroup.visible = true;
      }
      boardHitPlane.scale.y = (BOARD.depth + stackSpanZ + 0.9) / (BOARD.depth + 0.9);
      boardHitPlane.position.z = stackSpanZ * 0.5;
      controls.target.z = boardCount > 1 ? stackSpanZ * 0.5 : CAMERA_TARGET.z;
      controls.update();
      var parts = Array.isArray(layout.parts) ? layout.parts : [];
      var cables = Array.isArray(layout.cables) ? layout.cables : [];
      if (!parts.length && !cables.length) return;

      var instantMode = !!(instant || reducedMotion);
      var palette = makePalette();
      var sceneStart = elapsed + 0.02;
      var ledgerLightCount = 0;

      var pickitPinWorld = null;
      var pickitUsbWorld = null;

      parts.forEach(function (part, index) {
        if (!part || !part.id || part.unplugged === true) return;
        var isPickit = String(part.type || '').toLowerCase() === 'pickit3';
        var partBoardZ = isPickit ? 0 : boardOffsetZ(part.grid && part.grid.boardIndex);
        var anchor = isPickit ? { x: -13.5, z: 6.8 + boardOffsetZ(boardCount - 1) } : partAnchor(part);
        var built = buildPart(part, anchor, palette, anisotropy, index);
        if (built.pickitPinWorld) {
          pickitPinWorld = built.pickitPinWorld;
          pickitUsbWorld = built.usbWorldPos;
        }
        var group = built.group;
        group.userData.partId = part.id;
        group.position.set(anchor.x, instantMode ? 0 : 2.35, anchor.z + partBoardZ);
        group.scale.setScalar(instantMode ? 1 : 0.16);
        group.visible = instantMode;

        contentGroup.add(group);
        group.traverse(function (object) {
          if (object.isMesh) {
            object.userData.partId = part.id;
            pickables.push(object);
          }
        });

        partGroups[part.id] = group;
        partData[part.id] = part;

        if (!instantMode) {
          partAnimations.push({
            group: group,
            anchorX: anchor.x,
            anchorZ: anchor.z + partBoardZ,
            start: sceneStart + index * 0.06,
            duration: 0.62,
            done: false
          });
        }

        if (built.button) buttonActors[built.button.id] = built.button;
        if (built.sevenSeg) sevenSegActors[built.sevenSeg.id] = built.sevenSeg;
        if (built.lcd) lcdActors[built.lcd.id] = built.lcd;
        if (built.motor && built.motor.rotor) {
          simMotors.push({
            id: built.motor.id,
            kind: built.motor.kind,
            rotor: built.motor.rotor,
            speed: 0,
            targetAngle: 0,
            currentAngle: 0
          });
        }

        built.leds.forEach(function (led) {
          ledPulses.push(led);
          if (led.id) ledActors[led.id] = led;
          if (reducedMotion) return;
          if (ledgerLightCount < MAX_LED_LIGHTS) {
            var light = new THREE.PointLight(led.color.getHex(), 0.5, 3.4, 2);
            light.position.set(0, 0.52, 0);
            group.add(light);
            led.light = light;
            ledgerLightCount++;
          }
        });
      });

      var cableStart = sceneStart + Math.min(0.9, parts.length * 0.06) + 0.18;
      if (pickitUsbWorld) {
        var deskLaptop = buildDeskLaptop(palette, anisotropy, pickitUsbWorld);
        laptopScreen = deskLaptop.userData.laptopScreen || null;
        if (laptopScreen) drawLaptopScreen(laptopScreen, laptopState.code, laptopState.meta);
        contentGroup.add(deskLaptop);
      }
      buildCables(layout, cableStart, pickitPinWorld, instantMode);
    }

    /* ---------- Animasyon güncellemesi ---------- */
    function updateAnimations(time) {
      var i;

      for (i = 0; i < partAnimations.length; i++) {
        var animation = partAnimations[i];
        if (animation.done) continue;
        var p = clamp((time - animation.start) / animation.duration, 0, 1);
        if (time < animation.start) continue;

        animation.group.visible = true;
        var e = easeOutCubic(p);
        animation.group.position.y = 2.35 * (1 - e);
        animation.group.scale.setScalar(0.16 + 0.84 * e);

        if (p >= 1) {
          animation.group.position.set(animation.anchorX, 0, animation.anchorZ);
          animation.group.scale.setScalar(1);
          animation.done = true;
        }
      }

      for (i = 0; i < cableAnimations.length; i++) {
        var cableAnim = cableAnimations[i];
        if (cableAnim.done) continue;
        var cp = clamp((time - cableAnim.start) / cableAnim.duration, 0, 1);
        if (time < cableAnim.start) continue;

        var ce = easeOutCubic(cp);
        var count = Math.floor(cableAnim.total * ce);
        cableAnim.mesh.geometry.setDrawRange(0, count);
        if (cableAnim.boots) {
          for (var b = 0; b < cableAnim.boots.length; b++) {
            if (cableAnim.boots[b]) {
              cableAnim.boots[b].visible = b === 0 ? cp > 0.02 : cp > 0.94;
            }
          }
        }

        if (cp >= 1) {
          cableAnim.mesh.geometry.setDrawRange(0, cableAnim.total);
          if (cableAnim.boots) {
            for (var bDone = 0; bDone < cableAnim.boots.length; bDone++) {
              if (cableAnim.boots[bDone]) cableAnim.boots[bDone].visible = true;
            }
          }
          cableAnim.done = true;
        }
      }

      if (!reducedMotion && !simActive && !simIdleStatic) {
        for (i = 0; i < ledPulses.length; i++) {
          var led = ledPulses[i];
          var breath = 0.82 + 0.18 * Math.sin(time * 2.15 + led.phase);
          if (led.material) led.material.emissiveIntensity = led.base * breath;
          if (led.light) led.light.intensity = 0.34 + 0.26 * breath;
        }
      }
    }

    /* ---------- Render döngüsü ---------- */
    var clock = new THREE.Clock();

    function tick() {
      if (disposed) return;
      rafId = global.requestAnimationFrame(tick);
      var dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      controls.update();
      stepCamera(dt);
      updateAnimations(elapsed);
      for (var mi = 0; mi < simMotors.length; mi++) {
        var m = simMotors[mi];
        if (!m || !m.rotor) continue;
        if (m.kind === 'dc') {
          if (Math.abs(m.speed) > 0.01) {
            m.rotor.rotation.z -= m.speed * dt * 14.0;
          }
        } else if (m.kind === 'step') {
          m.currentAngle += (m.targetAngle - m.currentAngle) * Math.min(1, dt * 14);
          m.rotor.rotation.z = -m.currentAngle;
        }
      }
      if (selectedHelper) selectedHelper.update();
      renderer.render(scene, camera);
    }

    /* ---------- Yeniden boyutlandırma ---------- */
    function resize() {
      if (disposed) return;
      var nextWidth = Math.max(1, container.clientWidth || 1);
      var nextHeight = Math.max(1, container.clientHeight || 1);
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }

    if (global.ResizeObserver) {
      resizeObserver = new global.ResizeObserver(resize);
      resizeObserver.observe(container);
    }
    listen(global, 'resize', resize);
    if (global.document && global.document.addEventListener) {
      listen(global.document, 'visibilitychange', function () {
        if (!global.document.hidden) {
          clock.getDelta();
        }
      });
    }

    /* ---------- Canlı simülasyon durumu ---------- */
    function resolveLedLevel(raw) {
      if (raw == null) return 0;
      if (typeof raw === 'boolean') return raw ? 1 : 0;
      if (typeof raw === 'number') return clamp(raw, 0, 1);
      if (typeof raw === 'object') {
        if (typeof raw.brightness === 'number') return clamp(raw.brightness, 0, 1);
        if (typeof raw.level === 'number') return clamp(raw.level, 0, 1);
        if (typeof raw.value === 'number') return clamp(raw.value, 0, 1);
        if ('on' in raw) return raw.on ? 1 : 0;
      }
      return raw ? 1 : 0;
    }

    function resolveLcdLines(raw) {
      if (!raw) return ['', ''];
      if (Array.isArray(raw)) {
        return [String(raw[0] == null ? '' : raw[0]), String(raw[1] == null ? '' : raw[1])];
      }
      if (typeof raw === 'string') {
        var split = raw.split(/\r?\n/);
        return [String(split[0] || ''), String(split[1] || '')];
      }
      if (typeof raw === 'object') {
        if (Array.isArray(raw.lines)) {
          return [String(raw.lines[0] == null ? '' : raw.lines[0]), String(raw.lines[1] == null ? '' : raw.lines[1])];
        }
        return [String(raw.row1 || raw[0] || ''), String(raw.row2 || raw[1] || '')];
      }
      return ['', ''];
    }

    function applySimState(snapshot) {
      if (disposed) return api;
      var running = !!(snapshot && snapshot.running !== false);
      var id;

      if (!running) {
        simActive = false;
        simIdleStatic = true;

        for (id in ledActors) {
          if (!Object.prototype.hasOwnProperty.call(ledActors, id)) continue;
          var idleLed = ledActors[id];
          if (idleLed.material) {
            idleLed.material.emissiveIntensity = 0.06;
            idleLed.material.opacity = 0.72;
          }
          if (idleLed.flangeMaterial) idleLed.flangeMaterial.emissiveIntensity = 0.03;
          if (idleLed.electrodeMaterial) idleLed.electrodeMaterial.emissiveIntensity = 0.03;
          if (idleLed.light) idleLed.light.intensity = 0;
        }

        for (id in sevenSegActors) {
          if (!Object.prototype.hasOwnProperty.call(sevenSegActors, id)) continue;
          var idleSeg = sevenSegActors[id];
          if (idleSeg.lastKey !== '00000000') {
            drawSevenSegCanvas(idleSeg.canvas, null);
            if (idleSeg.material) idleSeg.material.emissiveIntensity = 0.02;
            if (idleSeg.texture) idleSeg.texture.needsUpdate = true;
            idleSeg.lastKey = '00000000';
          }
        }

        for (id in lcdActors) {
          if (!Object.prototype.hasOwnProperty.call(lcdActors, id)) continue;
          var idleLcd = lcdActors[id];
          var defLines = idleLcd.defaultLines || ['MicroLab 3D', ''];
          var defKey = 'def:' + String(defLines[0] || '') + '\n' + String(defLines[1] || '');
          if (idleLcd.lastKey !== defKey) {
            lcdScreenTexture(defLines, anisotropy, idleLcd.texture);
            idleLcd.lastKey = defKey;
          }
        }

        for (var im = 0; im < simMotors.length; im++) {
          simMotors[im].speed = 0;
        }
        return api;
      }

      simActive = true;
      simIdleStatic = true;

      var ledsMap = snapshot.leds || {};
      for (id in ledActors) {
        if (!Object.prototype.hasOwnProperty.call(ledActors, id)) continue;
        var led = ledActors[id];
        var lv = resolveLedLevel(ledsMap[id]);
        if (led.material) {
          led.material.emissiveIntensity = 0.05 + 1.45 * lv;
          led.material.opacity = 0.70 + 0.26 * lv;
        }
        if (led.flangeMaterial) led.flangeMaterial.emissiveIntensity = 0.03 + 0.72 * lv;
        if (led.electrodeMaterial) led.electrodeMaterial.emissiveIntensity = 0.03 + 0.42 * lv;
        if (led.light) led.light.intensity = 0.92 * lv;
      }

      var segsMap = snapshot.sevenSegs || snapshot.sevenseg || {};
      for (id in sevenSegActors) {
        if (!Object.prototype.hasOwnProperty.call(sevenSegActors, id)) continue;
        var seg = sevenSegActors[id];
        var flags = normalizeSevenSegFlags(segsMap[id]);
        var segKey = (flags.a ? '1' : '0') + (flags.b ? '1' : '0') + (flags.c ? '1' : '0') + (flags.d ? '1' : '0') +
          (flags.e ? '1' : '0') + (flags.f ? '1' : '0') + (flags.g ? '1' : '0') + (flags.dp ? '1' : '0');
        if (seg.lastKey !== segKey) {
          var lit = drawSevenSegCanvas(seg.canvas, flags);
          if (seg.material) seg.material.emissiveIntensity = lit > 0 ? (0.08 + 0.38 * (lit / 8)) : 0.02;
          if (seg.texture) seg.texture.needsUpdate = true;
          seg.lastKey = segKey;
        }
      }

      var lcdsMap = snapshot.lcds || snapshot.lcd || {};
      for (id in lcdActors) {
        if (!Object.prototype.hasOwnProperty.call(lcdActors, id)) continue;
        var lcd = lcdActors[id];
        var lines = resolveLcdLines(lcdsMap[id]);
        var lcdKey = lines[0].slice(0, 16) + '\n' + lines[1].slice(0, 16);
        if (lcd.lastKey !== lcdKey) {
          lcdScreenTexture(lines, anisotropy, lcd.texture);
          lcd.lastKey = lcdKey;
        }
      }

      var motorList = Array.isArray(snapshot.motors)
        ? snapshot.motors
        : (snapshot.motors && typeof snapshot.motors === 'object'
            ? Object.keys(snapshot.motors).map(function (k) { return snapshot.motors[k]; })
            : []);
      for (var smi = 0; smi < motorList.length; smi++) {
        var sm = motorList[smi];
        if (!sm || !sm.id) continue;
        for (var mj = 0; mj < simMotors.length; mj++) {
          var m = simMotors[mj];
          if (m.id !== sm.id) continue;
          if (m.kind === 'dc') {
            m.speed = Number(sm.speed) || 0;
          } else if (m.kind === 'step') {
            m.targetAngle = Number(sm.angle) || 0;
          }
        }
      }

      return api;
    }

    /* ---------- İşaretçi / raycast seçimi ve etkileşimli düzenleme ---------- */
    var raycaster = new THREE.Raycaster();
    var pointer = new THREE.Vector2();

    function updatePointerCoords(event) {
      var rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return true;
    }

    function raycastAt(event) {
      if (!updatePointerCoords(event)) return [];
      return raycaster.intersectObjects(pickables, false);
    }

    function raycastBoardHole(event) {
      if (!updatePointerCoords(event)) return { point: null, hole: null };
      var hits = raycaster.intersectObject(boardHitPlane, false);
      if (!hits.length) return { point: null, hole: null };
      var pt = hits[0].point;
      return { point: pt, hole: worldToNearestHole(pt) };
    }

    function drawHoleHoverBadge(hole, isValid) {
      var key = hole + ':' + (isValid ? '1' : '0');
      if (lastHoverBadgeKey === key) return;
      lastHoverBadgeKey = key;

      var ctx = holeHoverCanvas.getContext('2d');
      var w = holeHoverCanvas.width;
      var h = holeHoverCanvas.height;
      ctx.clearRect(0, 0, w, h);

      var border = isValid ? '#5eead4' : '#f87171';
      ctx.fillStyle = 'rgba(8, 15, 24, 0.92)';
      var rx = 4, ry = 4, rw = w - 8, rh = h - 8, rr = 12;
      ctx.beginPath();
      ctx.moveTo(rx + rr, ry);
      ctx.lineTo(rx + rw - rr, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
      ctx.lineTo(rx + rw, ry + rh - rr);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
      ctx.lineTo(rx + rr, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
      ctx.lineTo(rx, ry + rr);
      ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.fillStyle = border;
      ctx.font = '700 28px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hole, w / 2, h / 2 + 1);
      holeHoverTexture.needsUpdate = true;
    }

    function updateHoleHover(hole, isValid) {
      if (!hole) {
        holeHoverRing.visible = false;
        holeHoverSprite.visible = false;
        return;
      }
      var info = resolveHole(hole);
      if (!info) {
        holeHoverRing.visible = false;
        holeHoverSprite.visible = false;
        return;
      }
      holeHoverRing.position.set(info.x, 0.032, info.z);
      holeHoverRing.material.color.set(isValid ? '#5eead4' : '#f87171');
      holeHoverRing.visible = true;

      drawHoleHoverBadge(hole, isValid);
      holeHoverSprite.position.set(info.x, 0.44, info.z);
      holeHoverSprite.visible = true;
    }

    function clearPreviewObjects() {
      disposeGroup(previewGroup);
      while (previewGroup.children.length) {
        previewGroup.remove(previewGroup.children[0]);
      }
      previewCableMesh = null;
    }

    function hideTargetObject(obj) {
      if (!obj) return;
      hiddenEditTargets.push({ obj: obj, visible: obj.visible });
      obj.visible = false;
    }

    function restoreHiddenTargets() {
      for (var i = 0; i < hiddenEditTargets.length; i++) {
        var item = hiddenEditTargets[i];
        if (item && item.obj) item.obj.visible = item.visible;
      }
      hiddenEditTargets = [];
    }

    function cancelEdit() {
      clearPreviewObjects();
      restoreHiddenTargets();
      holeHoverRing.visible = false;
      holeHoverSprite.visible = false;
      editState.mode = 'idle';
      editState.partId = null;
      editState.cableId = null;
      editState.endKey = null;
      editState.legIndex = null;
      editState.fromHole = null;
      editState.hoverHole = null;
      editState.valid = false;
      editState.deltaCol = 0;
      editState.deltaRow = 0;
      if (renderer && renderer.domElement) {
        renderer.domElement.style.cursor = '';
      }
      controls.autoRotate = autoRotateEnabled && !cameraAnimation;
      return api;
    }

    function emitLayoutEdit(payload) {
      if (typeof editHandler === 'function') {
        try { editHandler(payload); } catch (e) { /* UI hatası sahneyi bozmasın */ }
      }
    }

    function buildPreviewCurveGeometry(startVec, endVec) {
      var s = startVec.clone();
      var e = endVec.clone();
      s.y = 0.02;
      e.y = 0.02;
      var hDist = Math.hypot(e.x - s.x, e.z - s.z);
      if (hDist < 0.03) {
        e.x += 0.03;
        hDist = 0.03;
      }
      var arch = clamp(0.36 + hDist * 0.06, 0.48, 1.95);
      var lift = clamp(arch * 0.45, 0.32, 0.65);
      var mid = new THREE.Vector3((s.x + e.x) * 0.5, arch, (s.z + e.z) * 0.5);
      var pts = [
        s,
        new THREE.Vector3(s.x, lift, s.z),
        mid,
        new THREE.Vector3(e.x, lift, e.z),
        e
      ];
      var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      return new THREE.TubeGeometry(curve, 32, 0.046, 8, false);
    }

    function updatePreviewCable(startVec, endVec, hexStr) {
      if (!startVec || !endVec) return;
      var col = hexOrColor(hexStr, '#5eead4');
      var geo = buildPreviewCurveGeometry(startVec, endVec);
      if (!previewCableMesh) {
        var mat = makeStandard({
          color: col,
          emissive: col.clone().multiplyScalar(0.35),
          emissiveIntensity: 0.75,
          roughness: 0.32,
          metalness: 0.1,
          transparent: true,
          opacity: 0.88
        });
        previewCableMesh = new THREE.Mesh(geo, mat);
        previewGroup.add(previewCableMesh);
      } else {
        if (previewCableMesh.geometry) previewCableMesh.geometry.dispose();
        previewCableMesh.geometry = geo;
        previewCableMesh.material.color.copy(col);
        previewCableMesh.material.emissive.copy(col).multiplyScalar(0.35);
      }
    }

    function renderPartMovePreview(part, targetHole, check) {
      clearPreviewObjects();
      if (!part || !targetHole) return;
      var targetVec = vecFromHole(targetHole, 0.02);
      if (!targetVec) return;

      var colorHex = check.valid ? 0x5eead4 : 0xf87171;
      var boxW = 0.6, boxD = 0.6, centerX = targetVec.x, centerZ = targetVec.z;
      if (check.newGrid) {
        var g = check.newGrid;
        boxW = Math.max(0.45, (Number(g.width) || 1) * PITCH);
        boxD = Math.max(0.45, (Number(g.height) || 1) * PITCH);
        centerX = colX(Number(g.col) + (Number(g.width || 1) - 1) / 2);
        centerZ = rowZ(g.row) + (Number(g.height || 1) - 1) * PITCH / 2;
      } else if (part.grid) {
        boxW = Math.max(0.45, (Number(part.grid.width) || 1) * PITCH);
        boxD = Math.max(0.45, (Number(part.grid.height) || 1) * PITCH);
        centerX = targetVec.x + ((Number(part.grid.width || 1) - 1) * PITCH) / 2;
        centerZ = part.grid.height > 4 ? 0 : targetVec.z + ((Number(part.grid.height || 1) - 1) * PITCH) / 2;
      }

      var ghostMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      var ghostBox = meshBox(boxW, 0.36, boxD, ghostMat);
      ghostBox.position.set(centerX, 0.21, centerZ);
      previewGroup.add(ghostBox);

      var edgeGeo = new THREE.EdgesGeometry(ghostBox.geometry);
      var edgeMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
      var wire = new THREE.LineSegments(edgeGeo, edgeMat);
      wire.position.copy(ghostBox.position);
      previewGroup.add(wire);

      if (Array.isArray(check.newHoles)) {
        var pinMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
        for (var i = 0; i < check.newHoles.length; i++) {
          var pv = vecFromHole(check.newHoles[i], 0.035);
          if (!pv) continue;
          var dot = meshCylinder(0.08, 0.08, 0.04, 10, pinMat);
          dot.position.copy(pv);
          previewGroup.add(dot);
        }
      }
    }

    function renderResistorStretchPreview(fixedVec, targetVec, isValid) {
      clearPreviewObjects();
      if (!fixedVec || !targetVec) return;
      var dx = targetVec.x - fixedVec.x;
      var dz = targetVec.z - fixedVec.z;
      var dist = Math.hypot(dx, dz);
      var angleY = -Math.atan2(dz, dx);
      var bodyLen = clamp(dist * 0.45, 0.56, 1.35);
      var bodyY = 0.175;
      var midX = (fixedVec.x + targetVec.x) * 0.5;
      var midZ = (fixedVec.z + targetVec.z) * 0.5;
      var colHex = isValid ? 0x5eead4 : 0xf87171;

      var bodyMat = makeStandard({
        color: isValid ? 0xdcc9a4 : 0xf87171,
        emissive: new THREE.Color(colHex).multiplyScalar(0.28),
        emissiveIntensity: 0.7,
        roughness: 0.45,
        transparent: true,
        opacity: 0.9
      });
      var leadMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.92 });

      var bGroup = new THREE.Group();
      bGroup.position.set(midX, bodyY, midZ);
      bGroup.rotation.y = angleY;
      var cyl = meshCylinder(0.105, 0.105, bodyLen, 16, bodyMat);
      cyl.rotation.z = Math.PI / 2;
      bGroup.add(cyl);
      previewGroup.add(bGroup);

      var ux = dist > 0.0001 ? dx / dist : 1;
      var uz = dist > 0.0001 ? dz / dist : 0;
      [-1, 1].forEach(function (side) {
        var hole = side < 0 ? fixedVec : targetVec;
        var capEnd = new THREE.Vector3(
          midX + side * ux * (bodyLen / 2),
          bodyY,
          midZ + side * uz * (bodyLen / 2)
        );
        if (dist > bodyLen + 0.08) {
          var shoulder = new THREE.Vector3(hole.x, bodyY, hole.z);
          addLeg(previewGroup, capEnd, shoulder, 0.022, leadMat, false);
          addLeg(previewGroup, shoulder, new THREE.Vector3(hole.x, 0.02, hole.z), 0.022, leadMat, false);
        } else {
          addLeg(previewGroup, capEnd, new THREE.Vector3(hole.x, 0.02, hole.z), 0.022, leadMat, false);
        }
      });
    }

    function findLayoutPart(partId) {
      if (partData[partId]) return partData[partId];
      if (!currentLayout || !Array.isArray(currentLayout.parts)) return null;
      for (var i = 0; i < currentLayout.parts.length; i++) {
        var p = currentLayout.parts[i];
        if (p && p.id === partId) return p;
      }
      return null;
    }

    function findLayoutCable(cableId) {
      if (cableData[cableId]) return cableData[cableId];
      if (!currentLayout || !Array.isArray(currentLayout.cables)) return null;
      for (var i = 0; i < currentLayout.cables.length; i++) {
        var c = currentLayout.cables[i];
        if (c && c.id === cableId) return c;
      }
      return null;
    }

    function computeWholeCableDelta(refHole, targetHole, targetPoint) {
      var refInfo = resolveHole(refHole);
      if (!refInfo) return { deltaCol: 0, deltaRow: 0 };
      if (targetHole) {
        var rm = BOARD_HOLE_RE.exec(refHole.trim().toLowerCase());
        var tm = BOARD_HOLE_RE.exec(targetHole.trim().toLowerCase());
        if (rm && tm) {
          return {
            deltaCol: parseInt(tm[2], 10) - parseInt(rm[2], 10),
            deltaRow: rowIndex(tm[1]) - rowIndex(rm[1])
          };
        }
        var rrm = RAIL_HOLE_RE.exec(refHole.trim().toUpperCase());
        var trm = RAIL_HOLE_RE.exec(targetHole.trim().toUpperCase());
        if (rrm && trm) {
          var sameTop = (rrm[1] === 'TP' || rrm[1] === 'TN') && (trm[1] === 'TP' || trm[1] === 'TN');
          var sameBot = (rrm[1] === 'BP' || rrm[1] === 'BN') && (trm[1] === 'BP' || trm[1] === 'BN');
          if (sameTop || sameBot) {
            var rPos = (rrm[1] === 'TN' || rrm[1] === 'BN') ? 1 : 0;
            var tPos = (trm[1] === 'TN' || trm[1] === 'BN') ? 1 : 0;
            return {
              deltaCol: parseInt(trm[2], 10) - parseInt(rrm[2], 10),
              deltaRow: tPos - rPos
            };
          }
        }
      }
      var pt = (targetHole && vecFromHole(targetHole, 0.02)) || targetPoint;
      if (!pt) return { deltaCol: 0, deltaRow: 0 };
      var stepX = refInfo.board ? PITCH : RAIL_STEP;
      return {
        deltaCol: Math.round((pt.x - refInfo.x) / stepX),
        deltaRow: refInfo.board ? Math.round((pt.z - refInfo.z) / PITCH) : 0
      };
    }

    function startEditCommon(mode) {
      cancelEdit();
      editState.mode = mode;
      controls.autoRotate = false;
      if (renderer && renderer.domElement) {
        renderer.domElement.style.cursor = 'crosshair';
      }
    }

    function startMovePart(partId) {
      var part = findLayoutPart(partId);
      if (!part || String(part.type || '').toLowerCase() === 'pickit3') return api;
      startEditCommon('move-part');
      editState.partId = partId;
      return api;
    }

    function startMoveCableEnd(cableId, endKey) {
      if (endKey !== 'from' && endKey !== 'to') return api;
      var cable = findLayoutCable(cableId);
      if (!cable || !cable.from || !cable.to) return api;
      startEditCommon('move-cable-end');
      editState.cableId = cableId;
      editState.endKey = endKey;
      var cObj = cableObjects[cableId];
      if (cObj) {
        hideTargetObject(cObj.mesh);
        for (var i = 0; i < cObj.boots.length; i++) hideTargetObject(cObj.boots[i]);
      }
      return api;
    }

    function startMoveWholeCable(cableId) {
      var cable = findLayoutCable(cableId);
      if (!cable || !cable.from || !cable.to) return api;
      startEditCommon('move-cable-whole');
      editState.cableId = cableId;
      var cObj = cableObjects[cableId];
      if (cObj) {
        hideTargetObject(cObj.mesh);
        for (var i = 0; i < cObj.boots.length; i++) hideTargetObject(cObj.boots[i]);
      }
      return api;
    }

    function startStretchResistorLeg(partId, legIndex) {
      if (legIndex !== 0 && legIndex !== 1) return api;
      var part = findLayoutPart(partId);
      if (!part || String(part.type || '').toLowerCase() !== 'resistor') return api;
      startEditCommon('stretch-resistor-leg');
      editState.partId = partId;
      editState.legIndex = legIndex;
      if (partGroups[partId]) hideTargetObject(partGroups[partId]);
      return api;
    }

    function startAddCable(color) {
      startEditCommon('add-cable-start');
      editState.color = color || '#38bdf8';
      return api;
    }

    function evaluateEditHover(hit) {
      var solver = MicroLab.breadboardSolver;
      var hole = hit.hole;
      var point = hit.point;
      editState.hoverHole = hole;
      editState.valid = false;

      if (editState.mode === 'move-part') {
        var part = findLayoutPart(editState.partId);
        if (!part || !hole) {
          clearPreviewObjects();
          updateHoleHover(hole, false);
          return;
        }
        var partCheck = (solver && currentLayout && solver.validatePartMove)
          ? solver.validatePartMove(currentLayout, editState.partId, hole)
          : { valid: !!(resolveHole(hole) && resolveHole(hole).board), newHoles: [], newGrid: null };
        editState.valid = !!partCheck.valid;
        updateHoleHover(hole, editState.valid);
        renderPartMovePreview(part, hole, partCheck);
        return;
      }

      if (editState.mode === 'move-cable-end') {
        var cable = findLayoutCable(editState.cableId);
        if (!cable) return;
        var otherKey = editState.endKey === 'from' ? 'to' : 'from';
        var fixedHole = cable[otherKey] && cable[otherKey].hole;
        var fixedVec = vecFromHole(fixedHole, 0.02);
        var targetVec = (hole && vecFromHole(hole, 0.02)) || point;
        var endCheck = hole && ((solver && currentLayout && solver.validateCableEndMove)
          ? solver.validateCableEndMove(currentLayout, editState.cableId, editState.endKey, hole)
          : { valid: !!(resolveHole(hole) && hole !== fixedHole) });
        editState.valid = !!(endCheck && endCheck.valid);
        updateHoleHover(hole, editState.valid);
        if (fixedVec && targetVec) {
          var sVec = editState.endKey === 'from' ? targetVec : fixedVec;
          var eVec = editState.endKey === 'from' ? fixedVec : targetVec;
          updatePreviewCable(sVec, eVec, editState.valid ? (cable.color || '#5eead4') : '#f87171');
        }
        return;
      }

      if (editState.mode === 'move-cable-whole') {
        var wCable = findLayoutCable(editState.cableId);
        if (!wCable || !wCable.from || !wCable.to) return;
        var offBoardLocked = (wCable.from.partId === 'PK1' && !wCable.from._movedToBoard) ||
          (wCable.to.partId === 'PK1' && !wCable.to._movedToBoard);
        var delta = computeWholeCableDelta(wCable.from.hole, hole, point);
        editState.deltaCol = delta.deltaCol;
        editState.deltaRow = delta.deltaRow;
        var nextFrom = offBoardLocked ? null : shiftHoleLocal(wCable.from.hole, delta.deltaCol, delta.deltaRow);
        var nextTo = offBoardLocked ? null : shiftHoleLocal(wCable.to.hole, delta.deltaCol, delta.deltaRow);
        editState.valid = !!(nextFrom && nextTo && nextFrom !== nextTo);
        updateHoleHover(nextFrom || hole, editState.valid);
        var pFrom = nextFrom ? vecFromHole(nextFrom, 0.02) : vecFromHole(wCable.from.hole, 0.02);
        var pTo = nextTo ? vecFromHole(nextTo, 0.02) : vecFromHole(wCable.to.hole, 0.02);
        if (pFrom && pTo) {
          updatePreviewCable(pFrom, pTo, editState.valid ? (wCable.color || '#5eead4') : '#f87171');
        }
        return;
      }

      if (editState.mode === 'stretch-resistor-leg') {
        var rPart = findLayoutPart(editState.partId);
        var rTerms = rPart ? terminalsOf(rPart) : [];
        if (rTerms.length < 2) return;
        var otherIdx = 1 - editState.legIndex;
        var rFixedHole = (rTerms[otherIdx] && rTerms[otherIdx].hole) ||
          (rPart._lastHoles && rPart._lastHoles[otherIdx]);
        var rFixedVec = vecFromHole(rFixedHole, 0.02);
        var rTargetVec = (hole && vecFromHole(hole, 0.02)) || point;
        var legCheck = hole && ((solver && currentLayout && solver.validateResistorLegMove)
          ? solver.validateResistorLegMove(currentLayout, editState.partId, editState.legIndex, hole)
          : { valid: !!(resolveHole(hole) && resolveHole(hole).board && hole !== rFixedHole) });
        editState.valid = !!(legCheck && legCheck.valid);
        updateHoleHover(hole, editState.valid);
        if (rFixedVec && rTargetVec) {
          renderResistorStretchPreview(rFixedVec, rTargetVec, editState.valid);
        }
        return;
      }

      if (editState.mode === 'add-cable-start') {
        editState.valid = !!(hole && resolveHole(hole));
        updateHoleHover(hole, editState.valid);
        return;
      }

      if (editState.mode === 'add-cable-end') {
        var startVec = vecFromHole(editState.fromHole, 0.02);
        var curVec = (hole && vecFromHole(hole, 0.02)) || point;
        editState.valid = !!(hole && resolveHole(hole) && hole !== editState.fromHole);
        updateHoleHover(hole, editState.valid);
        if (startVec && curVec) {
          updatePreviewCable(startVec, curVec, editState.valid ? editState.color : '#f87171');
        }
      }
    }

    function releaseActiveButton() {
      if (!activeButtonId) return false;
      var btnId = activeButtonId;
      activeButtonId = null;
      var btn = buttonActors[btnId];
      if (btn && btn.cap) {
        btn.cap.position.y = btn.restY;
      }
      controls.enabled = true;
      if (buttonHandler) {
        try { buttonHandler(btnId, false); } catch (e) { /* yoksay */ }
      }
      return true;
    }

    function onPointerMove(event) {
      if (activeButtonId) return;
      if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) {
        return;
      }
      var hit = raycastBoardHole(event);
      if (editState.mode === 'idle') {
        updateHoleHover(hit.hole, true);
        return;
      }
      evaluateEditHover(hit);
    }

    function onPointerDown(event) {
      if (event.button === 2 && editState.mode !== 'idle') {
        if (event.preventDefault) event.preventDefault();
        pointerDown = null;
        cancelEdit();
        return;
      }
      if (event.button != null && event.button !== 0) {
        pointerDown = null;
        return;
      }
      if (editState.mode === 'idle') {
        var hits = raycastAt(event);
        if (hits.length && hits[0].object && hits[0].object.userData && hits[0].object.userData.interactiveButtonId) {
          var btnId = hits[0].object.userData.interactiveButtonId;
          var btn = buttonActors[btnId];
          activeButtonId = btnId;
          pointerDown = null;
          controls.enabled = false;
          if (btn && btn.cap) {
            btn.cap.position.y = btn.restY - 0.06;
          }
          try {
            if (renderer.domElement.setPointerCapture && event.pointerId != null) {
              renderer.domElement.setPointerCapture(event.pointerId);
            }
          } catch (e) { /* yoksay */ }
          if (buttonHandler) {
            try { buttonHandler(btnId, true); } catch (e) { /* yoksay */ }
          }
          return;
        }
      }
      pointerDown = { x: event.clientX, y: event.clientY };
    }

    function onPointerUp(event) {
      if (activeButtonId) {
        releaseActiveButton();
        pointerDown = null;
        return;
      }
      if (!pointerDown || (event.button != null && event.button !== 0)) {
        pointerDown = null;
        return;
      }
      var distance = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
      pointerDown = null;
      if (distance > 6) return;

      if (editState.mode !== 'idle') {
        evaluateEditHover(raycastBoardHole(event));
        if (!editState.valid) return;

        if (editState.mode === 'move-part' && editState.hoverHole) {
          var mpPayload = { type: 'move-part', partId: editState.partId, targetHole: editState.hoverHole };
          cancelEdit();
          emitLayoutEdit(mpPayload);
          return;
        }
        if (editState.mode === 'move-cable-end' && editState.hoverHole) {
          var mcePayload = {
            type: 'move-cable-end',
            cableId: editState.cableId,
            endKey: editState.endKey,
            targetHole: editState.hoverHole
          };
          cancelEdit();
          emitLayoutEdit(mcePayload);
          return;
        }
        if (editState.mode === 'move-cable-whole') {
          var mcwPayload = {
            type: 'move-cable-whole',
            cableId: editState.cableId,
            deltaCol: editState.deltaCol,
            deltaRow: editState.deltaRow
          };
          cancelEdit();
          emitLayoutEdit(mcwPayload);
          return;
        }
        if (editState.mode === 'stretch-resistor-leg' && editState.hoverHole) {
          var srlPayload = {
            type: 'stretch-resistor-leg',
            partId: editState.partId,
            legIndex: editState.legIndex,
            targetHole: editState.hoverHole
          };
          cancelEdit();
          emitLayoutEdit(srlPayload);
          return;
        }
        if (editState.mode === 'add-cable-start' && editState.hoverHole) {
          editState.fromHole = editState.hoverHole;
          editState.mode = 'add-cable-end';
          var startPinVec = vecFromHole(editState.fromHole, 0.06);
          if (startPinVec) {
            var pinBoot = meshCylinder(0.09, 0.09, 0.1, 12, makeStandard({
              color: hexOrColor(editState.color, '#38bdf8'),
              roughness: 0.35
            }));
            pinBoot.position.copy(startPinVec);
            previewGroup.add(pinBoot);
          }
          emitLayoutEdit({ type: 'add-cable-start-picked', fromHole: editState.fromHole });
          return;
        }
        if (editState.mode === 'add-cable-end' && editState.hoverHole) {
          var acPayload = {
            type: 'add-cable',
            fromHole: editState.fromHole,
            toHole: editState.hoverHole,
            color: editState.color
          };
          cancelEdit();
          emitLayoutEdit(acPayload);
          return;
        }
        return;
      }

      var hits = raycastAt(event);
      var screenPos = { x: event.clientX, y: event.clientY };
      if (hits.length) {
        var nearLimit = hits[0].distance + 0.35;
        var hitCableEnd = null;
        var hitResLeg = null;
        for (var hi = 0; hi < hits.length; hi++) {
          if (hits[hi].distance > nearLimit) break;
          var ud = hits[hi].object && hits[hi].object.userData;
          if (!ud) continue;
          if (!hitCableEnd && ud.cableId && ud.cableEnd != null) hitCableEnd = ud;
          if (!hitResLeg && ud.partId && ud.resistorLeg != null) hitResLeg = ud;
        }
        if (hitCableEnd) {
          clearSelection(false);
          notifyCableSelect({
            cableId: hitCableEnd.cableId,
            cableEnd: hitCableEnd.cableEnd,
            cable: findLayoutCable(hitCableEnd.cableId),
            screenPos: screenPos
          });
          return;
        }
        if (hitResLeg) {
          setSelection(hitResLeg.partId, true, {
            resistorLeg: hitResLeg.resistorLeg,
            screenPos: screenPos
          });
          return;
        }
        var topUd = hits[0].object.userData || {};
        if (topUd.cableId) {
          clearSelection(false);
          notifyCableSelect({
            cableId: topUd.cableId,
            cableEnd: null,
            cable: findLayoutCable(topUd.cableId),
            screenPos: screenPos
          });
        } else if (topUd.partId) {
          setSelection(topUd.partId, true, { screenPos: screenPos });
        }
      } else {
        clearSelection(true);
      }
    }

    listen(renderer.domElement, 'pointermove', onPointerMove);
    listen(renderer.domElement, 'pointerleave', function () {
      if (editState.mode === 'idle') updateHoleHover(null, false);
    });
    listen(renderer.domElement, 'contextmenu', function (event) {
      if (editState.mode !== 'idle') {
        event.preventDefault();
        cancelEdit();
      }
    });
    listen(global, 'keydown', function (event) {
      if (event && event.key === 'Escape' && editState.mode !== 'idle') {
        cancelEdit();
      }
    });
    listen(renderer.domElement, 'pointerdown', onPointerDown);
    listen(renderer.domElement, 'pointerup', onPointerUp);
    listen(renderer.domElement, 'pointercancel', function () {
      releaseActiveButton();
      pointerDown = null;
    });
    listen(global, 'pointerup', function () {
      if (activeButtonId) releaseActiveButton();
    });

    /* ---------- Dışa açılan API ---------- */
    var api = {
      showCircuit: function (layout, circuit) {
        if (disposed) return;
        cancelEdit();
        if (circuit && typeof circuit === 'object') {
          laptopState = {
            code: typeof circuit.code === 'string' ? circuit.code : laptopState.code,
            meta: {
              title: circuit.title || (laptopState.meta && laptopState.meta.title) || 'PIC16F887',
              status: 'Haz\u0131r'
            }
          };
        }
        buildScene(layout, false);
        var pose = overviewPose();
        animateCamera(pose.position, pose.target, 1.05);
        return api;
      },

      updateLayoutInPlace: function (layout) {
        if (disposed) return api;
        cancelEdit();
        buildScene(layout, true);
        return api;
      },

      startMovePart: startMovePart,
      startMoveCableEnd: startMoveCableEnd,
      startMoveWholeCable: startMoveWholeCable,
      startStretchResistorLeg: startStretchResistorLeg,
      startAddCable: startAddCable,
      cancelEdit: cancelEdit,

      setEditHandler: function (fn) {
        editHandler = typeof fn === 'function' ? fn : null;
        return api;
      },

      setLaptopCode: function (code, meta) {
        if (disposed) return api;
        var nextMeta = meta || {};
        var prevMeta = laptopState.meta || {};
        laptopState = {
          code: code == null ? '' : String(code),
          meta: {
            title: nextMeta.title != null ? nextMeta.title : (prevMeta.title || 'PIC16F887'),
            status: nextMeta.status != null ? nextMeta.status : (prevMeta.status || 'Haz\u0131r'),
            error: nextMeta.error || '',
            detail: nextMeta.detail || ''
          }
        };
        if (laptopScreen) {
          drawLaptopScreen(laptopScreen, laptopState.code, laptopState.meta);
        }
        return api;
      },

      applySimState: function (snapshot) {
        return applySimState(snapshot);
      },

      setButtonHandler: function (fn) {
        buttonHandler = typeof fn === 'function' ? fn : null;
        return api;
      },

      clear: function () {
        if (disposed) return;
        cancelEdit();
        currentLayout = null;
        clearContent();
        autoRotateEnabled = true;
        controls.autoRotateSpeed = 0.55;
        controls.autoRotate = true;
        var pose = overviewPose();
        animateCamera(pose.position, pose.target, 0.8);
        return api;
      },

      focusPart: function (partId) {
        return focusPart(partId);
      },

      resetCamera: function () {
        if (disposed) return;
        var pose = overviewPose();
        animateCamera(pose.position, pose.target, 0.85);
        return api;
      },

      setAutoRotate: function (enabled) {
        autoRotateEnabled = !!enabled;
        controls.autoRotate = autoRotateEnabled && !cameraAnimation && editState.mode === 'idle';
        controls.autoRotateSpeed = autoRotateEnabled ? 0.78 : 0.55;
        return api;
      },

      screenshot: function () {
        if (disposed) return null;
        try {
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL('image/png');
        } catch (e) {
          return null;
        }
      },

      getSelectedPart: function () {
        return selectedPartId;
      },

      dispose: function () {
        if (disposed) return;
        disposed = true;
        if (rafId) global.cancelAnimationFrame(rafId);
        rafId = 0;

        for (var i = 0; i < listeners.length; i++) {
          var item = listeners[i];
          try { item.target.removeEventListener(item.type, item.handler, item.options); } catch (e) { /* yoksay */ }
        }
        listeners = [];

        if (resizeObserver && resizeObserver.disconnect) {
          try { resizeObserver.disconnect(); } catch (e) { /* yoksay */ }
        }
        resizeObserver = null;

        try { controls.dispose(); } catch (e) { /* yoksay */ }

        disposeGroup(scene);
        scene.clear();

        try { renderer.dispose(); } catch (e) { /* yoksay */ }
        try {
          if (renderer.forceContextLoss) renderer.forceContextLoss();
        } catch (e) { /* yoksay */ }

        if (renderer.domElement && renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      }
    };

    resize();
    tick();
    return api;
  }

  /* =========================================================
   * 8) GLOBAL API
   * =========================================================*/

  MicroLab.scene3d = {
    create: create,
    version: '1.0.0',
    ROW_Z: ROW_Z,
    BOARD: BOARD,
    colX: colX,
    railX: railX,
    resolveHole: resolveHole
  };
})(window);
