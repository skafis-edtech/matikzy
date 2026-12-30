const ANGLE_TYPES = new Set(["acute", "right", "obtuse"]);
const SIDE_TYPES = new Set(["equilateral", "isosceles", "scalene"]);
const VALID_TRI_MODES = new Set(["SSS", "SAS", "ASA", "AAS"]);

// Parse "ABC", "[A]BC", "A(B)C", "[A](B)C", "DEF" etc. into 3 vertex descriptors.
// A point name is a capital letter with an optional single digit: A, A1.
const POINT_NAME_RE = /^[A-Z]\d?$/;

// Reads one point name starting at str[i]; returns it (or null).
function readPointName(str, i) {
  const m = /^[A-Z]\d?/.exec(str.slice(i));
  return m ? m[0] : null;
}

// Splits a concatenated string of point names (e.g. "AB", "A1B2C") into an array.
function splitPointNames(str) {
  const names = [];
  let i = 0;
  while (i < str.length) {
    const name = readPointName(str, i);
    if (name) {
      names.push(name);
      i += name.length;
    } else {
      i++;
    }
  }
  return names;
}

// "OX" with center "O" → "X"; "O1X1" with center "O1" → "X1". Compares whole
// point names, so center "O" does not strip the start of "O1X".
function stripCenter(center, side) {
  const names = splitPointNames(side);
  return names[0] === center ? names.slice(1).join("") : side;
}

// mod: "none" | "mark" ([] = special angle)
function parseLabels(str) {
  if (!str) return null;
  const verts = [];
  let i = 0;
  while (i < str.length) {
    if (str[i] === "[") {
      const close = str.indexOf("]", i + 1);
      if (close === -1) return null;
      verts.push({ label: str.slice(i + 1, close), mod: "mark" });
      i = close + 1;
    } else if (readPointName(str, i)) {
      const name = readPointName(str, i);
      verts.push({ label: name, mod: "none" });
      i += name.length;
    } else {
      i++;
    }
  }
  return verts.length === 3 ? verts : null;
}

function parseQuadLabels(str) {
  if (!str) return null;
  const verts = [];
  let i = 0;
  while (i < str.length) {
    if (str[i] === "[") {
      const close = str.indexOf("]", i + 1);
      if (close === -1) return null;
      verts.push({ label: str.slice(i + 1, close), mod: "mark" });
      i = close + 1;
    } else if (readPointName(str, i)) {
      const name = readPointName(str, i);
      verts.push({ label: name, mod: "none" });
      i += name.length;
    } else {
      i++;
    }
  }
  return verts.length === 4 ? verts : null;
}

function parseTriangle(content) {
  const words = content.trim().split(/\s+/);
  if (words[0] !== "triangle")
    return {
      angle: null,
      side: null,
      unknown: words,
      labelStr: null,
      triMode: null,
      triValues: null,
      triTransforms: [],
    };

  // New numeric format: triangle SSS/SAS/ASA/AAS v1 v2 v3 new <label> [>>transforms...]
  if (words.length >= 2 && VALID_TRI_MODES.has(words[1])) {
    const mode = words[1];
    const unknown = [];

    let transformStart = words.length;
    for (let i = 2; i < words.length; i++) {
      if (words[i].startsWith(">>")) {
        transformStart = i;
        break;
      }
    }

    const mainWords = words.slice(2, transformStart);
    const transformWords = words.slice(transformStart);

    const isNumeric = (w) => /^-?\d*\.?\d+$/.test(w);
    const numericWords = mainWords.filter(isNumeric);

    let triValues = null;
    if (numericWords.length >= 3)
      triValues = numericWords.slice(0, 3).map(Number);
    if (numericWords.length > 3) unknown.push(...numericWords.slice(3));

    const newIdx = mainWords.indexOf("new");
    let labelStr = null;
    if (newIdx === -1) {
      unknown.push("__missing_new__");
    } else if (!mainWords[newIdx + 1]) {
      labelStr = "ABC";
    } else if (!parseLabels(mainWords[newIdx + 1])) {
      unknown.push("__missing_label__");
    } else {
      labelStr = mainWords[newIdx + 1];
    }

    for (let idx = 0; idx < mainWords.length; idx++) {
      const w = mainWords[idx];
      if (newIdx !== -1 && (idx === newIdx || idx === newIdx + 1)) continue;
      if (!isNumeric(w)) unknown.push(w);
    }

    const triTransforms = [];
    for (const tw of transformWords) {
      if (tw === ">>rot") {
        triTransforms.push({ type: "rot", degrees: null });
      } else if (tw === ">>invert") {
        triTransforms.push({ type: "invert" });
      } else if (/^>>rot-?\d+(\.\d+)?$/.test(tw)) {
        triTransforms.push({ type: "rot", degrees: parseFloat(tw.slice(5)) });
      } else {
        unknown.push(tw);
      }
    }

    return {
      angle: null,
      side: null,
      unknown,
      labelStr,
      triMode: mode,
      triValues,
      triTransforms,
    };
  }

  // Original keyword format: triangle [angle] [side] [>>transforms...] new <label>
  let angle = null,
    side = null,
    labelStr = null;
  const unknown = [];

  let transformStart = words.length;
  for (let i = 1; i < words.length; i++) {
    if (words[i].startsWith(">>")) {
      transformStart = i;
      break;
    }
  }
  const mainWords = words.slice(1, transformStart);
  const transformWords = words.slice(transformStart);

  const newIdx = mainWords.indexOf("new");
  if (newIdx === -1) {
    unknown.push("__missing_new__");
  } else if (!mainWords[newIdx + 1]) {
    labelStr = "ABC";
  } else if (!parseLabels(mainWords[newIdx + 1])) {
    unknown.push("__missing_label__");
  } else {
    labelStr = mainWords[newIdx + 1];
  }

  for (let idx = 0; idx < mainWords.length; idx++) {
    const word = mainWords[idx];
    if (newIdx !== -1 && (idx === newIdx || idx === newIdx + 1)) continue;
    if (ANGLE_TYPES.has(word)) {
      angle === null ? (angle = word) : unknown.push(word);
    } else if (SIDE_TYPES.has(word)) {
      side === null ? (side = word) : unknown.push(word);
    } else {
      unknown.push(word);
    }
  }

  const triTransforms = [];
  for (const tw of transformWords) {
    if (tw === ">>rot") {
      triTransforms.push({ type: "rot", degrees: null });
    } else if (tw === ">>invert") {
      triTransforms.push({ type: "invert" });
    } else if (/^>>rot-?\d+(\.\d+)?$/.test(tw)) {
      triTransforms.push({ type: "rot", degrees: parseFloat(tw.slice(5)) });
    } else {
      unknown.push(tw);
    }
  }

  return {
    angle,
    side,
    unknown,
    labelStr,
    triMode: null,
    triValues: null,
    triTransforms,
  };
}

const QUAD_SINGLE_TYPES = new Set([
  "square",
  "rectangle",
  "parallelogram",
  "rhombus",
  "trapezoid",
]);
const VALID_QUAD_MODES = new Set(["SSSSD", "SSSDD", "ASASA", "SASAS"]);

function parseQuadTransforms(words, unknown) {
  const quadTransforms = [];
  for (const tw of words) {
    if (tw === ">>rot") {
      quadTransforms.push({ type: "rot", degrees: null });
    } else if (tw === ">>invert") {
      quadTransforms.push({ type: "invert" });
    } else if (/^>>rot-?\d+(\.\d+)?$/.test(tw)) {
      quadTransforms.push({ type: "rot", degrees: parseFloat(tw.slice(5)) });
    } else {
      unknown.push(tw);
    }
  }
  return quadTransforms;
}

function parseQuadrilateral(content) {
  const words = content.trim().split(/\s+/);
  if (words[0] !== "quadrilateral") return null;

  // Free-form numeric mode: quadrilateral SSSSD/SSSDD/ASASA/SASAS v1..v5 [label] [>>transforms]
  if (words.length >= 2 && VALID_QUAD_MODES.has(words[1])) {
    const quadMode = words[1];
    const unknown = [];

    let transformStart = words.length;
    for (let i = 2; i < words.length; i++) {
      if (words[i].startsWith(">>")) {
        transformStart = i;
        break;
      }
    }
    const mainWords = words.slice(2, transformStart);
    const transformWords = words.slice(transformStart);

    const isNumeric = (w) => /^-?\d*\.?\d+$/.test(w);
    const numericWords = mainWords.filter(isNumeric);

    let quadValues = null;
    if (numericWords.length >= 5)
      quadValues = numericWords.slice(0, 5).map(Number);
    if (numericWords.length > 5) unknown.push(...numericWords.slice(5));

    const newIdx = mainWords.indexOf("new");
    let labelStr = null;
    if (newIdx === -1) {
      unknown.push("__missing_new__");
    } else if (!mainWords[newIdx + 1]) {
      labelStr = "ABCD";
    } else if (!parseQuadLabels(mainWords[newIdx + 1])) {
      unknown.push("__missing_label__");
    } else {
      labelStr = mainWords[newIdx + 1];
    }

    for (let idx = 0; idx < mainWords.length; idx++) {
      const w = mainWords[idx];
      if (newIdx !== -1 && (idx === newIdx || idx === newIdx + 1)) continue;
      if (!isNumeric(w)) unknown.push(w);
    }

    const quadTransforms = parseQuadTransforms(transformWords, unknown);
    return {
      quadType: null,
      quadMode,
      quadValues,
      labelStr,
      quadTransforms,
      unknown,
    };
  }

  // Named type mode: quadrilateral square/rectangle/… [dims…] [new ABCD] [>>transforms]
  let transformStart = words.length;
  for (let i = 1; i < words.length; i++) {
    if (words[i].startsWith(">>")) {
      transformStart = i;
      break;
    }
  }
  const mainWords = words.slice(1, transformStart);
  const transformWords = words.slice(transformStart);

  let quadType = null;
  let labelStr = null;
  const unknown = [];

  const newIdx = mainWords.indexOf("new");
  if (newIdx === -1) {
    unknown.push("__missing_new__");
  } else if (!mainWords[newIdx + 1]) {
    labelStr = "ABCD";
  } else if (!parseQuadLabels(mainWords[newIdx + 1])) {
    unknown.push("__missing_label__");
  } else {
    labelStr = mainWords[newIdx + 1];
  }

  const isNumericWord = (w) => /^-?\d*\.?\d+$/.test(w);
  const typeNumerics = [];

  let i = 0;
  while (i < mainWords.length) {
    if (newIdx !== -1 && (i === newIdx || i === newIdx + 1)) {
      i++;
      continue;
    }
    const w = mainWords[i];
    const wNext = mainWords[i + 1];
    const twoWord =
      (w === "right" || w === "isosceles") && wNext === "trapezoid"
        ? w + " " + wNext
        : null;
    if (twoWord) {
      quadType === null
        ? ((quadType = twoWord), (i += 2))
        : (unknown.push(w), i++);
    } else if (QUAD_SINGLE_TYPES.has(w)) {
      quadType === null ? ((quadType = w), i++) : (unknown.push(w), i++);
    } else if (isNumericWord(w)) {
      typeNumerics.push(Number(w));
      i++;
    } else {
      unknown.push(w);
      i++;
    }
  }

  const quadTransforms = parseQuadTransforms(transformWords, unknown);
  return {
    quadType,
    quadMode: null,
    quadValues: typeNumerics.length > 0 ? typeNumerics : null,
    labelStr,
    quadTransforms,
    unknown,
  };
}

// COORDS[side][angle] = coords for default [A]BC (special angle at position 0, bottom-left).
// COORDS_ALT[side][angle][specialPos] = coords when [] is on position 1 or 2.
// Each entry: { bx, by, cx, bPos } per size.
// Sizes scaled from medium: small ≈ ×0.615, large ≈ ×1.538.
const COORDS = {
  scalene: {
    // medium: (0,0)--(0.943,2.759)--(6.152,0)
    acute: {
      small: { bx: 0.58, by: 1.698, cx: 3.786, bPos: "above" },
      medium: { bx: 0.943, by: 2.759, cx: 6.152, bPos: "above" },
      large: { bx: 1.45, by: 4.245, cx: 9.465, bPos: "above" },
    },
    // medium: (0,0)--(0,3)--(5,0)  [A]BC: right angle at bottom-left
    right: {
      small: { bx: 0, by: 1.846, cx: 3.077, bPos: "above left" },
      medium: { bx: 0, by: 3, cx: 5, bPos: "above left" },
      large: { bx: 0, by: 4.615, cx: 7.692, bPos: "above left" },
    },
    // medium: (0,0)--(-1.5,3)--(5,0)  [A]BC: obtuse angle at bottom-left
    obtuse: {
      small: { bx: -0.923, by: 1.846, cx: 3.077, bPos: "above left" },
      medium: { bx: -1.5, by: 3, cx: 5, bPos: "above left" },
      large: { bx: -2.308, by: 4.615, cx: 7.692, bPos: "above left" },
    },
  },
  isosceles: {
    // medium: (0,0)--(2,5)--(4,0)  default A[B]C: special angle at top
    acute: {
      small: { bx: 1.231, by: 3.077, cx: 2.462, bPos: "above" },
      medium: { bx: 2, by: 5, cx: 4, bPos: "above" },
      large: { bx: 3.077, by: 7.692, cx: 6.154, bPos: "above" },
    },
    // medium: (0,0)--(0,4)--(4,0)  [equal legs]
    right: {
      small: { bx: 0, by: 2.462, cx: 2.462, bPos: "above left" },
      medium: { bx: 0, by: 4, cx: 4, bPos: "above left" },
      large: { bx: 0, by: 6.154, cx: 6.154, bPos: "above left" },
    },
    // medium: (0,0)--(-3,4)--(5,0)  [obtuse angle at A; |AB|=|AC|=5]
    obtuse: {
      small: { bx: -1.846, by: 2.462, cx: 3.077, bPos: "above left" },
      medium: { bx: -3, by: 4, cx: 5, bPos: "above left" },
      large: { bx: -4.615, by: 6.154, cx: 7.692, bPos: "above left" },
    },
  },
  equilateral: {
    // medium: (0,0)--(2.5,4.330)--(5,0)  [side = 5]
    acute: {
      small: { bx: 1.538, by: 2.665, cx: 3.077, bPos: "above" },
      medium: { bx: 2.5, by: 4.33, cx: 5, bPos: "above" },
      large: { bx: 3.846, by: 6.662, cx: 7.692, bPos: "above" },
    },
  },
};

// Alternative coord sets for when [] is on position 1 (top) or 2 (bottom-right).
// Only defined where the user has provided specific coordinates.
const COORDS_ALT = {
  isosceles: {
    acute: {
      // medium: (0,0)--(3.90,3.71)--(5.39,0)  [A]BC: special angle at bottom-left
      0: {
        small: { bx: 2.4, by: 2.284, cx: 3.318, bPos: "above" },
        medium: { bx: 3.9, by: 3.71, cx: 5.39, bPos: "above" },
        large: { bx: 6.0, by: 5.708, cx: 8.292, bPos: "above" },
      },
      // medium: (0,0)--(1.49,3.71)--(5.39,0)  AB[C]: special angle at bottom-right
      2: {
        small: { bx: 0.917, by: 2.284, cx: 3.318, bPos: "above" },
        medium: { bx: 1.49, by: 3.71, cx: 5.39, bPos: "above" },
        large: { bx: 2.292, by: 5.708, cx: 8.292, bPos: "above" },
      },
    },
    right: {
      // medium: (0,0)--(2.83,2.83)--(5.66,0)  A[B]C: right angle at top
      1: {
        small: { bx: 1.742, by: 1.742, cx: 3.483, bPos: "above" },
        medium: { bx: 2.83, by: 2.83, cx: 5.66, bPos: "above" },
        large: { bx: 4.354, by: 4.354, cx: 8.708, bPos: "above" },
      },
      // medium: (0,0)--(4,4)--(4,0)  AB[C]: right angle at bottom-right
      2: {
        small: { bx: 2.462, by: 2.462, cx: 2.462, bPos: "above right" },
        medium: { bx: 4, by: 4, cx: 4, bPos: "above right" },
        large: { bx: 6.154, by: 6.154, cx: 6.154, bPos: "above right" },
      },
    },
    obtuse: {
      // medium: (0,0)--(4.472,2.236)--(8.944,0)  A[B]C: obtuse angle at top
      1: {
        small: { bx: 2.752, by: 1.376, cx: 5.503, bPos: "above" },
        medium: { bx: 4.472, by: 2.236, cx: 8.944, bPos: "above" },
        large: { bx: 6.88, by: 3.439, cx: 13.76, bPos: "above" },
      },
      // medium: (0,0)--(8,4)--(5,0)  AB[C]: obtuse angle at bottom-right
      2: {
        small: { bx: 4.923, by: 2.462, cx: 3.077, bPos: "above right" },
        medium: { bx: 8, by: 4, cx: 5, bPos: "above right" },
        large: { bx: 12.308, by: 6.154, cx: 7.692, bPos: "above right" },
      },
    },
  },
  scalene: {
    // medium: (0,0)--(1.54,2.57)--(5.83,0)  A[B]C: right angle at top
    right: {
      1: {
        small: { bx: 0.948, by: 1.581, cx: 3.588, bPos: "above" },
        medium: { bx: 1.54, by: 2.57, cx: 5.83, bPos: "above" },
        large: { bx: 2.369, by: 3.954, cx: 8.97, bPos: "above" },
      },
      // medium: (0,0)--(5,3)--(5,0)  AB[C]: right angle at bottom-right
      2: {
        small: { bx: 3.077, by: 1.846, cx: 3.077, bPos: "above right" },
        medium: { bx: 5, by: 3, cx: 5, bPos: "above right" },
        large: { bx: 7.692, by: 4.615, cx: 7.692, bPos: "above right" },
      },
    },
    // medium: (0,0)--(2.62,2.09)--(7.16,0)  A[B]C: obtuse angle at top
    obtuse: {
      1: {
        small: { bx: 1.612, by: 1.286, cx: 4.407, bPos: "above" },
        medium: { bx: 2.62, by: 2.09, cx: 7.16, bPos: "above" },
        large: { bx: 4.031, by: 3.215, cx: 11.015, bPos: "above" },
      },
      // medium: (0,0)--(6.5,3)--(5,0)  AB[C]: obtuse angle at bottom-right
      2: {
        small: { bx: 4.0, by: 1.846, cx: 3.077, bPos: "above right" },
        medium: { bx: 6.5, by: 3, cx: 5, bPos: "above right" },
        large: { bx: 10.0, by: 4.615, cx: 7.692, bPos: "above right" },
      },
    },
  },
};

// Per-(side,angle) default for which position is the special-angle vertex.
// Falls back to 0 if not listed.
const DEFAULT_SPECIAL_POS = {
  isosceles: { acute: 1 },
};

function f(n) {
  return Number.isInteger(n) ? String(n) : String(+n.toFixed(3));
}

// Draws a right-angle square at vertex V between adjacent vertices P1 and P2.
function rightAngleMark(vx, vy, p1x, p1y, p2x, p2y, s = 0.25) {
  const d1 = Math.hypot(p1x - vx, p1y - vy);
  const d2 = Math.hypot(p2x - vx, p2y - vy);
  const u1x = (p1x - vx) / d1,
    u1y = (p1y - vy) / d1;
  const u2x = (p2x - vx) / d2,
    u2y = (p2y - vy) / d2;
  const ax = f(vx + s * u1x),
    ay = f(vy + s * u1y);
  const bx = f(vx + s * u1x + s * u2x),
    by = f(vy + s * u1y + s * u2y);
  const cx = f(vx + s * u2x),
    cy = f(vy + s * u2y);
  return `\\draw[line width=1pt] (${ax},${ay}) -- (${bx},${by}) -- (${cx},${cy});`;
}

// Ray from (px,py) in direction (dx,dy) vs segment (ax,ay)→(bx2,by2). Returns {t,s} or null.
function raySegIntersect(px, py, dx, dy, ax, ay, bx2, by2) {
  const ex = bx2 - ax,
    ey = by2 - ay;
  const det = dx * -ey - dy * -ex;
  if (Math.abs(det) < 1e-10) return null;
  const fx = ax - px,
    fy = ay - py;
  const t = (fx * -ey - fy * -ex) / det;
  const s = (dx * fy - dy * fx) / det;
  return { t, s };
}

// Returns [i1, i2] indices into the labels array for the given side spec, or null.
function resolveSide(spec, labels) {
  const names = splitPointNames(spec);
  if (names.length === 2) {
    const i1 = labels.findIndex((v) => v.label === names[0]);
    const i2 = labels.findIndex((v) => v.label === names[1]);
    return i1 !== -1 && i2 !== -1 && i1 !== i2 ? [i1, i2] : null;
  }
  return null;
}

// allPointNames (optional Set) broadens matching beyond triangle vertices.
function isAngleSpec(spec, vertexNames, allPointNames) {
  if (spec.startsWith("angle ")) {
    const name = spec.slice(6);
    return vertexNames.includes(name) || !!allPointNames?.has(name);
  }
  const pts = allPointNames ?? new Set(vertexNames);
  const names = splitPointNames(spec);
  return names.length === 3 && names.every((n) => pts.has(n));
}

// ── Point-label collision avoidance ─────────────────────────────────────────
const LABEL_DIRS = {
  right: [1, 0], "above right": [1, 1], above: [0, 1], "above left": [-1, 1],
  left: [-1, 0], "below left": [-1, -1], below: [0, -1], "below right": [1, -1],
};
const LABEL_DIR_ORDER = ["right", "above right", "above", "above left", "left", "below left", "below", "below right"];

// Straight strokes already emitted as "\draw[...] (x,y) -- (x,y) ...", split into segments.
function drawnSegments(lines) {
  const segs = [];
  for (const l of lines) {
    if (!l.startsWith("\\draw") || l.includes(" arc ")) continue;
    const pts = [...l.matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)].map((m) => [+m[1], +m[2]]);
    for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i], pts[i + 1]]);
  }
  return segs;
}

// Does segment a-b pass through the open box [x0,x1]×[y0,y1]? (Liang–Barsky)
function segHitsBox([ax, ay], [bx, by], x0, y0, x1, y1) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (Math.abs(p) < 1e-12) {
      if (q <= 0) return false;
    } else {
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
  }
  return t1 - t0 > 1e-9;
}

// Keeps defaultPos unless its label box (scale 1.5) would sit on a drawn line;
// then takes the nearest of the 8 directions whose box is free.
function avoidLinesPos(x, y, defaultPos, text, segs) {
  const i0 = LABEL_DIR_ORDER.indexOf(defaultPos);
  if (i0 === -1 || segs.length === 0) return defaultPos;
  const chars = String(text).replace(/\\[a-zA-Z]+|[{}_^$\s]/g, (m) => (m.startsWith("\\") ? "x" : "")).length || 1;
  const w = 0.3 * chars + 0.25, h = 0.6, m = 0.08;
  const free = (pos) => {
    const [ux, uy] = LABEL_DIRS[pos];
    const cx = x + (ux * w) / 2, cy = y + (uy * h) / 2;
    const x0 = cx - w / 2 + m, x1 = cx + w / 2 - m, y0 = cy - h / 2 + m, y1 = cy + h / 2 - m;
    return !segs.some(([a, b]) => segHitsBox(a, b, x0, y0, x1, y1));
  };
  for (const d of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const pos = LABEL_DIR_ORDER[(i0 + d + 8) % 8];
    if (free(pos)) return pos;
  }
  return defaultPos;
}

// "line segment XY -- none" hides that stretch of any straight stroke lying on it
// (a whole side of a base figure, or just part of it). Works on the emitted
// "\draw[...] (x1,y1) -- (x2,y2);" lines, so it covers every figure type.
function hideSegments(lines, hidden) {
  if (hidden.length === 0) return lines;
  const re = /^\\draw\[([^\]]*)\] \((-?[\d.]+),(-?[\d.]+)\) -- \((-?[\d.]+),(-?[\d.]+)\);$/;
  const fmt = (v) => String(parseFloat(v.toFixed(3)));
  const out = [];
  for (const line of lines) {
    const m = re.exec(line);
    if (!m) { out.push(line); continue; }
    const [ax, ay, bx, by] = m.slice(2, 6).map(Number);
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) { out.push(line); continue; }
    const ux = dx / len, uy = dy / len;
    const tol = 2e-3;
    // Parameter interval [0, len] minus each collinear hidden interval.
    let keep = [[0, len]];
    for (const [p, q] of hidden) {
      const off = (pt) => Math.abs((pt.x - ax) * uy - (pt.y - ay) * ux); // distance from stroke's line
      if (off(p) > tol || off(q) > tol) continue;
      let t1 = (p.x - ax) * ux + (p.y - ay) * uy;
      let t2 = (q.x - ax) * ux + (q.y - ay) * uy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      keep = keep.flatMap(([s0, s1]) =>
        [[s0, Math.min(s1, t1)], [Math.max(s0, t2), s1]].filter(([u, v]) => v - u > tol),
      );
    }
    if (keep.length === 1 && keep[0][0] === 0 && keep[0][1] === len) { out.push(line); continue; }
    for (const [s0, s1] of keep)
      out.push(
        `\\draw[${m[1]}] (${fmt(ax + s0 * ux)},${fmt(ay + s0 * uy)}) -- (${fmt(ax + s1 * ux)},${fmt(ay + s1 * uy)});`,
      );
  }
  return out;
}

function dirToAnchor(dx, dy) {
  const ax = Math.abs(dx),
    ay = Math.abs(dy);
  const v = ay > ax * 0.4 ? (dy > 0 ? "south" : "north") : "";
  const h = ax > ay * 0.4 ? (dx > 0 ? "west" : "east") : "";
  return v + (v && h ? " " : "") + h || "center";
}

function normPos(p) {
  return p.replace("top", "above").replace("bottom", "below");
}

// "A1" → "A_1", "B2" → "B_2", "A" → "A"
function defaultLabelText(name) {
  return /^[A-Z]\d$/.test(name) ? `${name[0]}_${name[1]}` : name;
}

function isValidSideSpec(spec, vertexLabels) {
  const names = splitPointNames(spec);
  return (
    names.length === 2 &&
    vertexLabels.includes(names[0]) &&
    vertexLabels.includes(names[1]) &&
    names[0] !== names[1]
  );
}

// --- Numeric triangle construction helpers ---

function computeRawTriVerts(mode, values) {
  // A=(0,0) bottom-left, B=apex top, C=(sCA,0) bottom-right — clockwise A→B→C.
  const deg2rad = (d) => (d * Math.PI) / 180;
  if (mode === "SSS") {
    // values: sCA, sAB, sBC
    const [sCA, sAB, sBC] = values;
    const cosA = Math.max(
      -1,
      Math.min(1, (sAB * sAB + sCA * sCA - sBC * sBC) / (2 * sAB * sCA)),
    );
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    return [
      { x: 0, y: 0 },
      { x: sAB * cosA, y: sAB * sinA },
      { x: sCA, y: 0 },
    ];
  }
  if (mode === "SAS") {
    // values: sCA, angleA, sAB  — angle at A between CA and AB
    const [sCA, angleA, sAB] = values;
    const rA = deg2rad(angleA);
    return [
      { x: 0, y: 0 },
      { x: sAB * Math.cos(rA), y: sAB * Math.sin(rA) },
      { x: sCA, y: 0 },
    ];
  }
  if (mode === "ASA") {
    // values: angleC, sCA, angleA
    const [angleC, sCA, angleA] = values;
    const angleB = 180 - angleA - angleC;
    const rA = deg2rad(angleA),
      rB = deg2rad(angleB),
      rC = deg2rad(angleC);
    const sAB = Math.sin(rB) > 1e-10 ? (sCA * Math.sin(rC)) / Math.sin(rB) : 0;
    return [
      { x: 0, y: 0 },
      { x: sAB * Math.cos(rA), y: sAB * Math.sin(rA) },
      { x: sCA, y: 0 },
    ];
  }
  if (mode === "AAS") {
    // values: angleC, angleA, sAB
    const [angleC, angleA, sAB] = values;
    const angleB = 180 - angleA - angleC;
    const rA = deg2rad(angleA),
      rB = deg2rad(angleB),
      rC = deg2rad(angleC);
    const sCA = Math.sin(rC) > 1e-10 ? (sAB * Math.sin(rB)) / Math.sin(rC) : 0;
    return [
      { x: 0, y: 0 },
      { x: sAB * Math.cos(rA), y: sAB * Math.sin(rA) },
      { x: sCA, y: 0 },
    ];
  }
  return null;
}

const TRI_LONGEST_TARGET = { small: 3.1, medium: 5.0, large: 7.7 };

function scaleTriVerts(pts, size) {
  const sides = [
    Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
    Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y),
    Math.hypot(pts[0].x - pts[2].x, pts[0].y - pts[2].y),
  ];
  const maxSide = Math.max(...sides);
  if (maxSide < 1e-10) return pts;
  const scale = TRI_LONGEST_TARGET[size] / maxSide;
  return pts.map((p) => ({ x: p.x * scale, y: p.y * scale }));
}

// Rotate all points clockwise by angleDeg.
function rotVertsBy(pts, angleDeg) {
  const rad = (-angleDeg * Math.PI) / 180;
  return pts.map((p) => ({
    x: p.x * Math.cos(rad) - p.y * Math.sin(rad),
    y: p.x * Math.sin(rad) + p.y * Math.cos(rad),
  }));
}

// Translate/rotate so pts[i1] is at origin and pts[i2] is on positive x-axis.
// Flips vertically if the third vertex ends up below the x-axis.
function sideToHorizontal(pts, i1, i2) {
  const ox = pts[i1].x,
    oy = pts[i1].y;
  let tpts = pts.map((p) => ({ x: p.x - ox, y: p.y - oy }));
  const angleDeg = (Math.atan2(tpts[i2].y, tpts[i2].x) * 180) / Math.PI;
  tpts = rotVertsBy(tpts, angleDeg);
  const i3 = [0, 1, 2].find((i) => i !== i1 && i !== i2);
  if (tpts[i3].y < 0) tpts = tpts.map((p) => ({ x: p.x, y: -p.y }));
  return tpts;
}

function applyTriTransforms(pts, transforms) {
  let cur = pts.map((p) => ({ ...p }));
  // Cycle: AC base (default) → CB base → BA base → AC base
  const sideVerts = [
    [0, 2],
    [2, 1],
    [1, 0],
  ];
  let baseIdx = 0;

  for (const t of transforms) {
    if (t.type === "invert") {
      cur = cur.map((p) => ({ x: -p.x, y: p.y }));
    } else if (t.type === "rot" && t.degrees === null) {
      baseIdx = (baseIdx + 1) % 3;
      const [i1, i2] = sideVerts[baseIdx];
      cur = sideToHorizontal(cur, i1, i2);
    } else if (t.type === "rot") {
      cur = rotVertsBy(cur, t.degrees);
    }
  }

  const minY = Math.min(...cur.map((p) => p.y));
  const minX = Math.min(...cur.map((p) => p.x));
  return cur.map((p) => ({ x: p.x - minX, y: p.y - minY }));
}

// Medium-size vertices [A,B,C,D] for each quad type. Scaled ×0.75 for small, ×1.375 for large.
// Clockwise from bottom-left: A=bottom-left, B=top-left, C=top-right, D=bottom-right.
const QUAD_VERTS = {
  square: [
    [0, 0],
    [0, 4],
    [4, 4],
    [4, 0],
  ],
  rectangle: [
    [0, 0],
    [0, 3],
    [5.5, 3],
    [5.5, 0],
  ],
  parallelogram: [
    [0, 0],
    [1.5, 2.598],
    [6.5, 2.598],
    [5, 0],
  ],
  rhombus: [
    [0, 0],
    [2, 3.464],
    [6, 3.464],
    [4, 0],
  ],
  trapezoid: [
    [0, 0],
    [2, 3.464],
    [6, 3.464],
    [12, 0],
  ],
  "right trapezoid": [
    [0, 0],
    [0, 3.5],
    [3.938, 3.5],
    [10, 0],
  ],
  "isosceles trapezoid": [
    [0, 0],
    [2, 3.464],
    [6, 3.464],
    [8, 0],
  ],
};
// Vertical squash of a sphere's equator ellipse (circle O-OY).
const SPHERE_EQUATOR_SCALE = 0.3;

const QUAD_SCALE = { small: 0.75, medium: 1.0, large: 1.375 };

function applyQuadTransforms(pts, transforms) {
  let cur = pts.map((p) => ({ ...p }));
  const sideVerts = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
  ];
  let baseIdx = 0;

  for (const t of transforms) {
    if (t.type === "invert") {
      cur = cur.map((p) => ({ x: -p.x, y: p.y }));
    } else if (t.type === "rot" && t.degrees === null) {
      baseIdx = (baseIdx + 1) % 4;
      const [i1, i2] = sideVerts[baseIdx];
      cur = sideToHorizontal(cur, i1, i2);
    } else if (t.type === "rot") {
      cur = rotVertsBy(cur, t.degrees);
    }
  }

  const minY = Math.min(...cur.map((p) => p.y));
  const minX = Math.min(...cur.map((p) => p.x));
  return cur.map((p) => ({ x: p.x - minX, y: p.y - minY }));
}

function quadLabelPos(x, y, cx, cy) {
  const dy = y - cy,
    dx = x - cx;
  const vert = dy >= 0 ? "above" : "below";
  const horiz = dx <= 0 ? " left" : " right";
  return vert + horiz;
}

// Compute raw (medium-scale) vertices for a named quad type with custom dimensions.
// Returns [[x,y], ...] same format as QUAD_VERTS, or null to fall back to defaults.
function computeNamedQuadVerts(quadType, values) {
  const deg = (d) => (d * Math.PI) / 180;
  switch (quadType) {
    case "square": {
      const [s = 4] = values;
      return [[0, 0], [0, s], [s, s], [s, 0]];
    }
    case "rectangle": {
      const [w = 5.5, h = 3] = values;
      return [[0, 0], [0, h], [w, h], [w, 0]];
    }
    case "parallelogram": {
      // sideCA, angleA, sideAB
      const [sCA = 5, angleA = 60, sAB = 3] = values;
      const dx = sAB * Math.cos(deg(angleA));
      const dy = sAB * Math.sin(deg(angleA));
      return [[0, 0], [dx, dy], [dx + sCA, dy], [sCA, 0]];
    }
    case "rhombus": {
      // side, angle (at A)
      const [side = 4, angle = 60] = values;
      const dx = side * Math.cos(deg(angle));
      const dy = side * Math.sin(deg(angle));
      return [[0, 0], [dx, dy], [dx + side, dy], [side, 0]];
    }
    case "trapezoid": {
      // angleD, bottom, angleA, sideAB
      const [angleD = 30, bottom = 12, angleA = 60, sideAB = 4] = values;
      const h = sideAB * Math.sin(deg(angleA));
      const leftOff = sideAB * Math.cos(deg(angleA));
      const rightOff = h / Math.tan(deg(angleD));
      return [[0, 0], [leftOff, h], [bottom - rightOff, h], [bottom, 0]];
    }
    case "right trapezoid": {
      // angleD, bottom, sideAB (vertical left height)
      const [angleD = 30, bottom = 10, sideAB = 3.5] = values;
      const rightOff = sideAB / Math.tan(deg(angleD));
      return [[0, 0], [0, sideAB], [bottom - rightOff, sideAB], [bottom, 0]];
    }
    case "isosceles trapezoid": {
      // angle (at D = at A), bottom, side (leg)
      const [angle = 60, bottom = 8, side = 4] = values;
      const h = side * Math.sin(deg(angle));
      const off = side * Math.cos(deg(angle));
      return [[0, 0], [off, h], [bottom - off, h], [bottom, 0]];
    }
    default:
      return null;
  }
}

function computeQuadPositions(quadType, quadTransforms, size, quadValues) {
  const scale = QUAD_SCALE[size];
  const rawVerts = (quadValues && computeNamedQuadVerts(quadType, quadValues)) ?? null;
  const verts = rawVerts ?? (QUAD_VERTS[quadType] ?? QUAD_VERTS.square);
  const raw = verts.map(([x, y]) => ({ x: x * scale, y: y * scale }));
  const transformed = applyQuadTransforms(raw, quadTransforms);
  const cx = transformed.reduce((acc, p) => acc + p.x, 0) / 4;
  const cy = transformed.reduce((acc, p) => acc + p.y, 0) / 4;
  return transformed.map((p) => ({
    x: p.x,
    y: p.y,
    pos: quadLabelPos(p.x, p.y, cx, cy),
  }));
}

const QUAD_FREEFORM_TARGET = { small: 3.1, medium: 5.0, large: 7.7 };

function computeRawQuadVerts(mode, values) {
  const r = (d) => (d * Math.PI) / 180;
  const clamp = (v) => Math.max(-1, Math.min(1, v));

  if (mode === "SSSSD") {
    // side DA, side AB, side BC, side CD, diagonal DB
    // Listing starts from D going clockwise: D→A→B→C
    const [sDA, sAB, sBC, sCD, sDiag] = values; // sDiag = |DB|
    const A = { x: 0, y: 0 }, D = { x: sDA, y: 0 };
    // Place B from triangle ABD using law of cosines (angle at A)
    const cosBAD = clamp((sDA * sDA + sAB * sAB - sDiag * sDiag) / (2 * sDA * sAB));
    const angBAD = Math.acos(cosBAD);
    const B = { x: sAB * Math.cos(angBAD), y: sAB * Math.sin(angBAD) };
    // Find C from |BC|=sBC and |DC|=sCD using triangle BDC
    const dirBD = Math.atan2(D.y - B.y, D.x - B.x);
    const cosCBD = clamp((sDiag * sDiag + sBC * sBC - sCD * sCD) / (2 * sDiag * sBC));
    const angCBD = Math.acos(cosCBD);
    const C1 = { x: B.x + sBC * Math.cos(dirBD + angCBD), y: B.y + sBC * Math.sin(dirBD + angCBD) };
    const C2 = { x: B.x + sBC * Math.cos(dirBD - angCBD), y: B.y + sBC * Math.sin(dirBD - angCBD) };
    // Pick C on opposite side of diagonal BD from A
    const crossA = (D.x - B.x) * (A.y - B.y) - (D.y - B.y) * (A.x - B.x);
    const cross1 = (D.x - B.x) * (C1.y - B.y) - (D.y - B.y) * (C1.x - B.x);
    const C = crossA * cross1 < 0 ? C1 : C2;
    return [A, B, C, D];
  }

  if (mode === "SSSDD") {
    // side DA, side AB, side BC, diagonal DB, diagonal AC
    const [sDA, sAB, sBC, sDiag_DB, sDiag_AC] = values;
    const A = { x: 0, y: 0 }, D = { x: sDA, y: 0 };
    // Place B from triangle ABD (diagonal DB)
    const cosBAD = clamp((sDA * sDA + sAB * sAB - sDiag_DB * sDiag_DB) / (2 * sDA * sAB));
    const angBAD = Math.acos(cosBAD);
    const B = { x: sAB * Math.cos(angBAD), y: sAB * Math.sin(angBAD) };
    // Find C from circles at A (radius sDiag_AC) and B (radius sBC)
    const dirAB = Math.atan2(B.y - A.y, B.x - A.x);
    const cosCAB = clamp((sAB * sAB + sDiag_AC * sDiag_AC - sBC * sBC) / (2 * sAB * sDiag_AC));
    const angCAB = Math.acos(cosCAB);
    const C1 = { x: sDiag_AC * Math.cos(dirAB + angCAB), y: sDiag_AC * Math.sin(dirAB + angCAB) };
    const C2 = { x: sDiag_AC * Math.cos(dirAB - angCAB), y: sDiag_AC * Math.sin(dirAB - angCAB) };
    // Pick C on opposite side of diagonal BD from A
    const crossA = (D.x - B.x) * (A.y - B.y) - (D.y - B.y) * (A.x - B.x);
    const cross1 = (D.x - B.x) * (C1.y - B.y) - (D.y - B.y) * (C1.x - B.x);
    const C = crossA * cross1 < 0 ? C1 : C2;
    return [A, B, C, D];
  }

  if (mode === "ASASA") {
    // angle D, side DA, angle A, side AB, angle B  (listing starts from D, clockwise)
    // Remaining sides BC and CD are solved by the closure constraint.
    const [angD, sDA, angA, sAB, angB] = values;
    // Build path D→A→B using headings: D→A goes west (h=π), turn at each vertex.
    const h_AB = r(angA);               // heading A→B
    const h_BC = r(angA) + r(angB) - Math.PI; // heading B→C
    const h_CD = -r(angD);             // heading C→D (derived from angle sum)
    const D = { x: 0, y: 0 };
    const A = { x: -sDA, y: 0 };
    const B = { x: A.x + sAB * Math.cos(h_AB), y: A.y + sAB * Math.sin(h_AB) };
    // Solve: B + sBC*(cos h_BC, sin h_BC) + sCD*(cos h_CD, sin h_CD) = D
    const det = Math.cos(h_BC) * Math.sin(h_CD) - Math.cos(h_CD) * Math.sin(h_BC);
    if (Math.abs(det) < 1e-10) return null;
    const sBC = (-B.x * Math.sin(h_CD) + B.y * Math.cos(h_CD)) / det;
    const sCD = (-B.y * Math.cos(h_BC) + B.x * Math.sin(h_BC)) / det;
    if (sBC <= 0 || sCD <= 0) return null;
    const C = { x: B.x + sBC * Math.cos(h_BC), y: B.y + sBC * Math.sin(h_BC) };
    return [A, B, C, D];
  }

  if (mode === "SASAS") {
    // side DA, angle A, side AB, angle B, side BC  (listing starts from D, clockwise)
    // Remaining sides CD and angles at C,D close naturally.
    const [sDA, angA, sAB, angB, sBC] = values;
    const h_AB = r(angA);
    const h_BC = r(angA) + r(angB) - Math.PI;
    const D = { x: 0, y: 0 };
    const A = { x: -sDA, y: 0 };
    const B = { x: A.x + sAB * Math.cos(h_AB), y: A.y + sAB * Math.sin(h_AB) };
    const C = { x: B.x + sBC * Math.cos(h_BC), y: B.y + sBC * Math.sin(h_BC) };
    return [A, B, C, D];
  }

  return null;
}

function scaleQuadVerts(pts, size) {
  const sides = [
    Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
    Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y),
    Math.hypot(pts[3].x - pts[2].x, pts[3].y - pts[2].y),
    Math.hypot(pts[0].x - pts[3].x, pts[0].y - pts[3].y),
  ];
  const maxSide = Math.max(...sides);
  if (maxSide < 1e-10) return pts;
  const scale = QUAD_FREEFORM_TARGET[size] / maxSide;
  return pts.map((p) => ({ x: p.x * scale, y: p.y * scale }));
}

function computeQuadFreeformPositions(
  quadMode,
  quadValues,
  quadTransforms,
  size,
) {
  const raw = computeRawQuadVerts(quadMode, quadValues);
  if (!raw) return null;
  const scaled = scaleQuadVerts(raw, size);
  const transformed = applyQuadTransforms(scaled, quadTransforms);
  const cx = transformed.reduce((acc, p) => acc + p.x, 0) / 4;
  const cy = transformed.reduce((acc, p) => acc + p.y, 0) / 4;
  return transformed.map((p) => ({
    x: p.x,
    y: p.y,
    pos: quadLabelPos(p.x, p.y, cx, cy),
  }));
}

function triLabelPos(x, y, cx, cy) {
  const dy = y - cy,
    dx = x - cx;
  const vert = dy > 0.1 ? "above" : "below";
  const horiz = dx < -0.2 ? " left" : dx > 0.2 ? " right" : "";
  return vert + horiz;
}

const TRI_SIZE_SCALE = { small: 0.55, medium: 1.0, large: 1.375 };

function computeTrianglePositions(triMode, triValues, triTransforms, size) {
  const raw = computeRawTriVerts(triMode, triValues);
  if (!raw) return null;
  const scale = TRI_SIZE_SCALE[size] ?? 1;
  const scaled = raw.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  const transformed = applyTriTransforms(scaled, triTransforms);
  const cx = (transformed[0].x + transformed[1].x + transformed[2].x) / 3;
  const cy = (transformed[0].y + transformed[1].y + transformed[2].y) / 3;
  return transformed.map((p) => ({
    x: p.x,
    y: p.y,
    pos: triLabelPos(p.x, p.y, cx, cy),
  }));
}

// Splits content (any whitespace layout) into command chunks by keyword boundaries.
function parseParallels(content) {
  const words = content.trim().split(/\s+/);
  // words[0] === "parallels"
  const newIdx = words.indexOf("new");
  const unknown = [];
  if (newIdx === -1) {
    unknown.push("__missing_new__");
    return { ptNames: null, w: null, h: null, offset: null, unknown };
  }
  const nameStr = words[newIdx + 1] ?? "AA1BB1";
  const ptNames = splitPointNames(nameStr);
  if (ptNames.length !== 4) {
    unknown.push("__bad_name__");
    return { ptNames: null, w: null, h: null, offset: null, unknown };
  }
  // Optional numeric dims before "new": [w [h [offset]]]
  const dims = [];
  for (let i = 1; i < newIdx; i++) {
    if (/^\d+(?:\.\d+)?$/.test(words[i])) dims.push(parseFloat(words[i]));
  }
  const [w = 4.0, h = 3.0, offset = 1.2] = dims;
  return { ptNames, w, h, offset, unknown };
}

// Regular circles plus the ones from "circle inscribe/circumscribe", so that
// point / tangent / label arc commands can reference those too.
const CIRCLE_STYLES = ["solid", "dotted", "dashed", "thick", "none"];
// Colors usable after "--" (e.g. "-- dashed red", "-- blue", "-- solid light green").
const COLORS = ["blue", "green", "red", "gray"];
const PYRAMID_CENTER = "O"; // implicit base-center point of every pyramid
const PRISM_TOP_CENTER = "O1"; // implicit top-center point of every prism
const AUTO_LABEL_SHAPES = ["cube", "cuboid", "pyramid", "prism"]; // accept "-- label"
const AUTO_LABEL_MARK = "__autolabel__";

// Triangular base of "pyramid tri" / "prism tri": A, B, C positions for the given
// >>rot count (0, 1, 2+). B is the hidden back vertex in rotation 1; BC is the
// hidden back edge otherwise.
function triBaseLayout(L, rotCount) {
  const bY = L * 2.25 / 7;
  if (rotCount === 1) {
    const rotW = L * 6 / 7;
    return {
      A: { x: 0,            y: 0,           pos: "below left"  },
      B: { x: rotW * 11/18, y: L * 2.609/7, pos: "left"        },
      C: { x: rotW,         y: 0,           pos: "below right" },
    };
  }
  if (rotCount >= 2) {
    return {
      A: { x: L * 4/7, y: -L / 14, pos: "below" },
      B: { x: 0,       y: bY,      pos: "left"  },
      C: { x: L * 6/7, y: bY,      pos: "right" },
    };
  }
  return {
    A: { x: L * 2/7, y: 0,  pos: "below" },
    B: { x: 0,       y: bY, pos: "left"  },
    C: { x: L,       y: bY, pos: "right" },
  };
}
const colorOpt = (color) => (color ? `,${color}` : "");
// TikZ options for a circle's "-- style" (null when hidden).
function circleDrawOpts(style, color) {
  if (style === "none") return null;
  if (style === "thick") return "line width=3pt" + colorOpt(color);
  return "line width=1.5pt" + (style === "dotted" ? ",dotted" : style === "dashed" ? ",dashed" : "") + colorOpt(color);
}

// "quadrilateral [type] circumscribe O-OX [a b c d] new ABCD [K L M N]":
// a quadrilateral circumscribed around a circle, given by the 4 tangent-point angles.
const QUAD_CIRCUM_ANGLES = {
  "": [100, 200, 260, 340],
  trapezoid: [90, 160, 270, 40],
  "trapezoid isosceles": [90, 150, 270, 30],
  "trapezoid right": [90, 180, 270, 40],
};
function parseQuadCircumscribe(words) {
  const ci = words.indexOf("circumscribe");
  // type words in any order: "trapezoid isosceles" = "isosceles trapezoid"
  const typeWords = words.slice(1, ci);
  const typeKey = typeWords.includes("trapezoid")
    ? ["trapezoid", ...typeWords.filter((w) => w !== "trapezoid")].join(" ")
    : typeWords.join(" ");
  const res = { circleName: words[ci + 1] ?? "", angles: null, pts: ["A", "B", "C", "D"], touchNames: [], errors: [] };
  if (!(typeKey in QUAD_CIRCUM_ANGLES))
    res.errors.push(`"quadrilateral circumscribe": unknown type "${words.slice(1, ci).join(" ")}" — use none, trapezoid, trapezoid isosceles, or trapezoid right`);
  let i = ci + 2;
  const nums = [];
  while (i < words.length && /^-?\d+(?:\.\d+)?$/.test(words[i])) nums.push(parseFloat(words[i++]));
  if (nums.length && nums.length !== 4)
    res.errors.push(`"quadrilateral circumscribe": expects 4 tangent-point angles, got ${nums.length}`);
  res.angles = nums.length === 4 ? nums : QUAD_CIRCUM_ANGLES[typeKey] ?? QUAD_CIRCUM_ANGLES[""];
  if (i < words.length) {
    if (words[i] !== "new") {
      res.errors.push(`"quadrilateral circumscribe": expected "new" before the name (e.g. "quadrilateral circumscribe O-OX new ABCD")`);
    } else {
      if (words[i + 1]) res.pts = splitPointNames(words[i + 1]);
      res.touchNames = words.slice(i + 2);
    }
  }
  return res;
}

function allCircles(circleCmds, inscribedCircleCmds, circumscribedCircleCmds, cylinderCmds = []) {
  return [
    ...circleCmds,
    ...[...inscribedCircleCmds, ...circumscribedCircleCmds].map((c) => ({
      name: c.circleName, center: c.center, northPt: c.northPt, hScale: 1, fromExisting: true, fitted: true,
    })),
    // Cylinder top ellipse (O1-O1X1): known for points/tangents/arcs, drawn by the cylinder itself.
    ...cylinderCmds.map((c) => ({
      name: c.topCircleName, center: c.topCenter, northPt: c.topRim, hScale: 0.5, fromExisting: true, fitted: true,
    })),
  ];
}

// Expand list/combined label-mark commands into single commands. Items are
// separated by commas (outside {...}); each item keeps its own words:
//   "label A,AB c,angle C \\alpha -- left" → "label A", "label AB c", "label angle C \\alpha -- left"
//   "mark A,AB II,BCA right"              → "mark A", "mark AB II", "mark BCA right"
//   "lm AB c I,A,BAC \\alpha II"           → label + mark per item: I/II/III/right (before "--")
//                                            go to the mark, everything else to the label.
// Returns null when the line needs no expansion.
const MARK_MOD_RE = /^(I+|right)$/;
function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; }
    else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.trim());
}
function expandListCmd(line) {
  // "line segment AB,BC -- dashed,CD" (also ray, arrow, plain "line AB,CD") → one command per item.
  const lm = line.match(/^line\s+(?:(segment|ray|arrow)\s+)?(.*)$/s);
  if (lm) {
    const head = lm[1] ? `line ${lm[1]}` : "line";
    if (!lm[1] && !/^[^\s,]+\s*,/.test(lm[2])) return null; // other "line <kind> ..." commands
    const items = splitTopLevelCommas(lm[2]).filter(Boolean);
    return items.length > 1 ? items.map((it) => `${head} ${it}`) : null;
  }
  const m = line.match(/^(label|mark|lm)\s+(.*)$/s);
  if (!m) return null;
  const [, kw, body] = m;
  if (kw === "label" && /^arc\b/.test(body)) return null;
  const items = splitTopLevelCommas(body);
  if (kw !== "lm" && items.length === 1) return null;
  const out = [];
  for (const item of items) {
    if (!item) continue;
    if (kw !== "lm") { out.push(`${kw} ${item}`); continue; }
    const words = item.split(/\s+/);
    const specLen = words[0] === "angle" && words.length > 1 ? 2 : 1;
    const spec = words.slice(0, specLen);
    let rest = words.slice(specLen);
    const bigger = rest[0] === "bigger" ? (rest = rest.slice(1), ["bigger"]) : [];
    const dash = rest.indexOf("--");
    const pre = dash === -1 ? rest : rest.slice(0, dash);
    const post = dash === -1 ? [] : rest.slice(dash);
    const markMods = pre.filter((w) => MARK_MOD_RE.test(w));
    const labelWords = [...pre.filter((w) => !MARK_MOD_RE.test(w)), ...post];
    out.push(["label", ...spec, ...bigger, ...labelWords].join(" "));
    out.push(["mark", ...spec, ...markMods].join(" "));
  }
  return out;
}

function parseContent(content) {
  const lines = content
    .trim()
    // "cube ... -- label" (also cuboid, pyramid, prism) labels every vertex; turn it into a
    // marker word first so the keyword split below doesn't treat "label" as a new command.
    .replace(
      new RegExp(`\\b(${AUTO_LABEL_SHAPES.join("|")})\\b([^\\n]*?)\\s--\\s+label\\b`, "g"),
      `$1$2 ${AUTO_LABEL_MARK}`,
    )
    // Start a new command at each keyword, except right after "label"
    // (so "label arc O-OX AB ..." stays one command).
    .split(
      /(?<=\s)(?<!\blabel\s+)(?=(?:triangle|quadrilateral|parallels|label|mark|lm|line|point|circle|area|arc|cube|cuboid|pyramid|prism|cone|cylinder|sphere)\b)/,
    )
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  // "label A,B,AB,angle C -- left" / "mark A,AB" / "lm AB,C 5" → one command per element.
  for (let k = lines.length - 1; k >= 0; k--) {
    const exp = expandListCmd(lines[k]);
    if (exp) lines.splice(k, 1, ...exp);
  }
  const autoLabelLines = new Set();
  for (let k = 0; k < lines.length; k++) {
    if (!lines[k].includes(AUTO_LABEL_MARK)) continue;
    lines[k] = lines[k].replace(new RegExp(`\\s*${AUTO_LABEL_MARK}`, "g"), "");
    autoLabelLines.add(lines[k]);
  }
  const hasTriangle = (lines[0] || "").split(/\s+/)[0] === "triangle";
  const hasQuad = (lines[0] || "").split(/\s+/)[0] === "quadrilateral";
  const hasParallels = (lines[0] || "").split(/\s+/)[0] === "parallels";
  const triangleResult = hasTriangle
    ? parseTriangle(lines[0] || "")
    : {
        angle: null,
        side: null,
        unknown: [],
        labelStr: null,
        triMode: null,
        triValues: null,
        triTransforms: [],
      };
  const quadResult = hasQuad
    ? parseQuadrilateral(lines[0] || "")
    : { quadType: null, labelStr: null, quadTransforms: [], unknown: [] };
  const parallelsResult = hasParallels
    ? parseParallels(lines[0] || "")
    : { ptNames: null, w: null, h: null, offset: null, unknown: [] };
  const commandLines = lines.slice(hasTriangle || hasQuad || hasParallels ? 1 : 0);

  const vertexNames = hasTriangle
    ? (
        parseLabels(triangleResult.labelStr) ?? [
          { label: "A" },
          { label: "B" },
          { label: "C" },
        ]
      ).map((v) => v.label)
    : hasQuad
      ? (
          parseQuadLabels(quadResult.labelStr) ?? [
            { label: "A" },
            { label: "B" },
            { label: "C" },
            { label: "D" },
          ]
        ).map((v) => v.label)
      : hasParallels
        ? (parallelsResult.ptNames ?? ["A", "A1", "B", "B1"])
        : [];

  const vertexLabelCmds = [];
  const angleLabelCmds = [];
  const sideLabelCmds = [];
  const arcLabelCmds = [];
  const areaFillCmds = [];
  const markCmds = [];
  const lineCmds = [];
  const pointCmds = [];
  const circlePointCmds = [];
  const intersectPointCmds = [];
  const drawCmds = [];
  const circleCmds = [];
  const inscribedCircleCmds = [];
  const circumscribedCircleCmds = [];
  const tangentLineCmds = [];
  const parallelPerpLineCmds = [];
  const distanceCmds = [];
  const linearPointCmds = [];
  const secondaryPolyFigureCmds = [];
  const arcDrawCmds = [];
  const cubeCmds = [];
  const cuboidCmds = [];
  const pyramidCmds = [];
  const prismCmds = [];
  const coneCmds = [];
  const cylinderCmds = [];
  const sphereCmds = [];
  const quadCircumCmds = [];
  const extraErrors = [];
  if (hasQuad && quadResult.unknown.length > 0) {
    const qu = quadResult.unknown;
    if (qu.includes("__missing_new__"))
      extraErrors.push(
        `Basis shape must include "new" before the name (e.g. "quadrilateral square new ABCD")`,
      );
    if (qu.includes("__missing_label__"))
      extraErrors.push(
        `Basis shape requires a valid name after "new" (e.g. "quadrilateral square new ABCD")`,
      );
    const realQu = qu.filter((w) => !w.startsWith("__"));
    if (realQu.length > 0)
      extraErrors.push(
        `Unknown modifier(s): ${realQu.map((w) => `"${w}"`).join(", ")}`,
      );
  }
  if (hasParallels && parallelsResult.unknown.length > 0) {
    const pu = parallelsResult.unknown;
    if (pu.includes("__missing_new__"))
      extraErrors.push(`"parallels": requires "new" before the name (e.g. "parallels new ABA1B1")`);
    if (pu.includes("__bad_name__"))
      extraErrors.push(`"parallels": name must be 4 points in "ABA1B1" format`);
  }

  // Pre-scan new point names so "label"/"mark" can reference them.
  const lineNewNames = new Set();
  const pointNewNames = new Set();
  const circleNewNames = new Set();
  // Line index where each new name is first defined (commands run in written order).
  const nameDefIdx = new Map();
  const knownSoFar = () => [...lineNewNames, ...pointNewNames, ...circleNewNames];
  for (const [chunkIdx, chunk] of commandLines.entries()) {
    const knownBefore = knownSoFar().length;
    const ws = chunk.trim().split(/\s+/);
    if (ws[0] === "line") {
      const ni = ws.indexOf("new");
      if (ni !== -1) ws.slice(ni + 1).forEach((n) => lineNewNames.add(n));
    } else if (ws[0] === "point") {
      if (ws[2] === "intersect" && ws.length >= 6) {
        pointNewNames.add(ws[5]);
      } else if (ws.length >= 5 && ws[3] === "new") {
        pointNewNames.add(ws[4]);
      } else {
        const ni = ws.indexOf("new");
        if (ni !== -1 && ws[ni + 1]) pointNewNames.add(ws[ni + 1]);
      }
    } else if (ws[0] === "circle") {
      if (ws.includes("--")) ws.length = ws.indexOf("--"); // drop "-- style"
      const isSpec = ws[1] === "inscribe" || ws[1] === "circumscribe";
      const ni = isSpec ? ws.indexOf("new") : -1;
      const isCustomR = !isSpec && /^\d+(?:\.\d+)?$/.test(ws[1] ?? "");
      const _nmRaw = isSpec
        ? (ni !== -1 ? (ws[ni + 1] ?? "") : "")
        : isCustomR
          ? (ws[2] === "new" ? (ws[3] ?? "O-OX") : "")
          : (ws[1] === "new" ? (ws[2] ?? "O-OX") : (ws[1] ?? ""));
      // If the candidate is a transform flag (>>…) rather than a name, default to O-OX.
      const nm = (!_nmRaw || _nmRaw.startsWith(">>")) ? "O-OX" : _nmRaw;
      const d = nm.indexOf("-");
      if (d > 0) {
        const ctr = nm.slice(0, d);
        const rs = nm.slice(d + 1);
        const np = stripCenter(ctr, rs);
        circleNewNames.add(ctr);
        if (np) circleNewNames.add(np);
      }
      if (isSpec && ni !== -1)
        ws.slice(ni + 2).forEach((n) => circleNewNames.add(n));
    } else if (ws[0] === "cube") {
      const ni = ws.indexOf("new");
      if (ni !== -1)
        splitPointNames(ws[ni + 1] ?? "ABCDA1B1C1D1").forEach((n) => circleNewNames.add(n));
    } else if (ws[0] === "cuboid") {
      const ni = ws.indexOf("new");
      if (ni !== -1)
        splitPointNames(ws[ni + 1] ?? "ABCDA1B1C1D1").forEach((n) => circleNewNames.add(n));
    } else if (ws[0] === "pyramid") {
      const ni = ws.indexOf("new");
      if (ni !== -1) {
        const nw = ws[ni + 1] ?? "";
        splitPointNames((nw === "" || nw.startsWith(">>")) ? "SABC" : nw).forEach((n) => circleNewNames.add(n));
      }
      circleNewNames.add(PYRAMID_CENTER);
    } else if (ws[0] === "prism") {
      const ni = ws.indexOf("new");
      const nw = ni === -1 ? "" : (ws[ni + 1] ?? "");
      splitPointNames((nw === "" || nw.startsWith(">>")) ? "ABCA1B1C1" : nw).forEach((n) => circleNewNames.add(n));
      circleNewNames.add(PYRAMID_CENTER);
      circleNewNames.add(PRISM_TOP_CENTER);
    } else if (ws[0] === "cone") {
      const ni = ws.indexOf("new");
      if (ni !== -1) {
        const nw = ws[ni + 1] ?? "SO-OX";
        const dash = nw.indexOf("-");
        if (dash > 0) {
          const preNames = splitPointNames(nw.slice(0, dash));
          const postNames = splitPointNames(nw.slice(dash + 1));
          preNames.forEach((n) => circleNewNames.add(n));
          postNames.forEach((n) => circleNewNames.add(n));
        }
      }
    } else if (ws[0] === "cylinder") {
      const ni = ws.indexOf("new");
      if (ni !== -1) {
        const nw = ws[ni + 1] ?? "O-OX-O1-O1X1";
        // 4 dash-separated parts: bottomCenter, bottomRadiusSide, topCenter, topRadiusSide
        nw.split("-").forEach((part) =>
          splitPointNames(part).forEach((n) => circleNewNames.add(n))
        );
      }
    } else if (ws[0] === "quadrilateral" && ws.includes("circumscribe")) {
      const { pts, touchNames } = parseQuadCircumscribe(ws);
      [...pts, ...touchNames].forEach((n) => pointNewNames.add(n));
    } else if (ws[0] === "sphere") {
      const ni = ws.indexOf("new");
      if (ni !== -1)
        (ws[ni + 1] ?? "O-OXY").split("-").forEach((part) =>
          splitPointNames(part).forEach((n) => circleNewNames.add(n))
        );
      else if (ws[1] === "inscribe" || ws[1] === "circumscribe")
        ["O", "X", "Y"].forEach((n) => circleNewNames.add(n)); // default O-OXY
      else if (ws[1] && ws[1].includes("-")) {
        // sphere O-OXY from existing O, X: only Y may be new
        const d = ws[1].indexOf("-");
        const rim = splitPointNames(stripCenter(ws[1].slice(0, d), ws[1].slice(d + 1)));
        if (rim[1]) circleNewNames.add(rim[1]);
      }
    }
    if (knownSoFar().length !== knownBefore)
      for (const n of knownSoFar()) if (!nameDefIdx.has(n)) nameDefIdx.set(n, chunkIdx);
  }
  vertexNames.forEach((n) => nameDefIdx.set(n, -1));
  const allPointNames = new Set([
    ...vertexNames,
    ...lineNewNames,
    ...pointNewNames,
    ...circleNewNames,
  ]);

  const colorTargets = [drawCmds, arcDrawCmds, circleCmds, inscribedCircleCmds, circumscribedCircleCmds, areaFillCmds, secondaryPolyFigureCmds];
  // "triangle ABC -- dashed" / "quadrilateral ABCD -- dotted" (figures from existing points)
  const polyStyle = (words) => {
    const k = words.indexOf("--");
    return k === -1 ? null : (words[k + 1] ?? "");
  };
  // Every placement command gets its source line index ("src"): compile places
  // points strictly in the order the commands are written.
  const placementArrays = () => [
    pointCmds, circlePointCmds, intersectPointCmds, circleCmds, inscribedCircleCmds,
    circumscribedCircleCmds, tangentLineCmds, parallelPerpLineCmds, distanceCmds,
    linearPointCmds, lineCmds, cubeCmds, cuboidCmds, pyramidCmds, prismCmds, coneCmds,
    cylinderCmds, sphereCmds, quadCircumCmds,
  ];
  for (const [srcIdx, line] of commandLines.entries()) {
    const placementLens = placementArrays().map((a) => a.length);
    let words = line.split(/\s+/);
    // A command can only use points defined on its own line or above.
    {
      const ws = line.split(/\s+/);
      const refWords =
        ws[0] === "label" || ws[0] === "mark" || ws[0] === "area"
          ? ws[1] === "arc" ? ws.slice(2, 4) : ws[1] === "angle" ? ws.slice(2, 3) : ws.slice(1, 2)
          : ws.slice(1, ws.includes("new") ? ws.indexOf("new") : ws.includes("--") ? ws.indexOf("--") : ws.length);
      const late = new Set();
      for (const w of refWords)
        for (const part of w.split("-")) {
          const names = splitPointNames(part);
          if (!names.length || !names.every((n) => allPointNames.has(n))) continue;
          names.forEach((n) => { if ((nameDefIdx.get(n) ?? -1) > srcIdx) late.add(n); });
        }
      for (const n of late)
        extraErrors.push(`"${line}": point "${n}" is used before it is defined (move this line below the one that creates "${n}")`);
    }
    let color = null;
    const solidLens = [cubeCmds, cuboidCmds, pyramidCmds, prismCmds].map((a) => a.length);
    const styleSep = words[0] === "label" ? -1 : words.indexOf("--");
    if (styleSep !== -1) {
      const ci = words.findIndex((w, k) => k > styleSep && COLORS.includes(w));
      if (ci !== -1) {
        color = words[ci];
        words = words.filter((_, k) => k !== ci);
        if (styleSep === words.length - 1) words.push("solid"); // "-- red" = "-- solid red"
      }
    }
    const targetLens = colorTargets.map((a) => a.length);
    if (words[0] === "label") {
      if (words.length < 2) {
        extraErrors.push(
          `"label" requires at least a specification: "${line}"`,
        );
      } else if (words[1] === "arc") {
        const circleName = words[2] ?? "";
        const arcPts = splitPointNames(words[3] ?? "");
        let i = 4;
        const bigger = words[i] === "bigger" ? (i++, true) : false;
        const text = words.slice(i).join(" ") || null;
        arcLabelCmds.push({ circleName, arcPts, bigger, text });
      } else {
        let i = 1;
        let spec;
        if (words[i] === "angle" && i + 1 < words.length) {
          spec = "angle " + words[i + 1];
          i += 2;
        } else {
          spec = words[i];
          i++;
        }
        let bigger = false;
        if (
          isAngleSpec(spec, vertexNames, allPointNames) &&
          words[i] === "bigger"
        ) {
          bigger = true;
          i++;
        }
        const remainingWords = words.slice(i);
        const dashIdx = remainingWords.indexOf("--");
        const textWords =
          dashIdx !== -1 ? remainingWords.slice(0, dashIdx) : remainingWords;
        if (textWords.some((w) => /^I+$/.test(w))) {
          extraErrors.push(
            `"label ${spec}": I, II, III… are reserved for marks (use "mark ${spec} I" or "lm ${spec} I")`,
          );
        }
        const posWords =
          dashIdx !== -1 ? remainingWords.slice(dashIdx + 1) : [];

        if (allPointNames.has(spec)) {
          const labelPos =
            posWords.length > 0 ? normPos(posWords.join(" ")) : null;
          const text = textWords.length > 0 ? textWords.join(" ") : null;
          vertexLabelCmds.push({ spec, text, labelPos });
        } else if (isAngleSpec(spec, vertexNames, allPointNames)) {
          const text = textWords.length > 0 ? textWords.join(" ") : null;
          angleLabelCmds.push({ spec, bigger, text });
        } else {
          const orientWord = posWords.find(
            (w) => w === "horizontal" || w === "aligned",
          );
          const positionWord = posWords.find(
            (w) => w === "end" || w === "center",
          );
          const sideWords = posWords.filter(
            (w) => w !== "horizontal" && w !== "aligned" && w !== "end" && w !== "center",
          );
          const labelSide = sideWords.length > 0 ? sideWords[0] : null;
          const labelOrient = orientWord ?? null;
          const labelEnd = positionWord === "end";
          let labelText = textWords.length > 0 ? textWords.join(" ") : null;
          // No text: a triangle side gets the opposite vertex in lowercase (AB → c).
          if (labelText === null && hasTriangle && vertexNames.length === 3) {
            const segPts = splitPointNames(spec);
            if (segPts.length === 2 && segPts.every((p) => vertexNames.includes(p)) && segPts[0] !== segPts[1]) {
              labelText = vertexNames.find((v) => !segPts.includes(v)).toLowerCase();
            }
          }
          if (labelText === null) {
            extraErrors.push(
              `"label ${spec}": a label text is required (e.g. "label AC b")`,
            );
          } else {
            sideLabelCmds.push({
              sideSpec: spec,
              labelText,
              labelSide,
              labelOrient,
              labelEnd,
            });
          }
        }
      }
    } else if (words[0] === "area") {
      const pts = splitPointNames(words[1] ?? "");
      const rest = words.slice(2);
      const sepIdx = rest.indexOf("--");
      let label = null,
        style = "solid";
      if (sepIdx === -1) {
        label = rest.length > 0 ? rest.join(" ") : null;
      } else {
        label = sepIdx > 0 ? rest.slice(0, sepIdx).join(" ") : null;
        style = rest.slice(sepIdx + 1).join(" ") || "solid";
      }
      areaFillCmds.push({ pts, label, style });
    } else if (words[0] === "mark") {
      if (words.length < 2) {
        extraErrors.push(`"mark" requires at least a specification: "${line}"`);
      } else {
        let i = 1;
        let spec;
        if (words[i] === "angle" && i + 1 < words.length) {
          spec = "angle " + words[i + 1];
          i += 2;
        } else {
          spec = words[i];
          i++;
        }
        if (allPointNames.has(spec)) {
          markCmds.push({ type: "vertex", spec });
        } else if (isAngleSpec(spec, vertexNames, allPointNames)) {
          let arcs = null,
            isRight = false;
          if (i < words.length && words[i] === "right") {
            isRight = true;
            i++;
          } else if (i < words.length && /^I+$/.test(words[i])) {
            arcs = words[i].length;
            i++;
          }
          markCmds.push({ type: "angle", spec, arcs, isRight });
        } else {
          let ticks = null;
          if (i < words.length && /^I+$/.test(words[i])) {
            ticks = words[i].length;
            i++;
          }
          markCmds.push({ type: "side", spec, ticks });
        }
      }
    } else if (words[0] === "point") {
      if (words.length >= 5 && words[2] === "intersect") {
        if (words.length < 6 || words[4] !== "new") {
          extraErrors.push(
            `"point": intersect format requires "point AB intersect CD new K"`,
          );
        } else {
          // spec1/spec2 are arrays of point names, so "A1B1" works too.
          intersectPointCmds.push({
            spec1: splitPointNames(words[1]),
            spec2: splitPointNames(words[3]),
            name: words[5],
          });
        }
      } else if (
        splitPointNames(words[1] ?? "").length === 2 &&
        POINT_NAME_RE.test(words[2] ?? "") &&
        !isNaN(parseFloat(words[3] ?? "")) &&
        words[3] !== undefined
      ) {
        // Linear point: point A1B2 A1 5 [right|left] new C3
        const lineSpec = splitPointNames(words[1]);
        const refPt = words[2];
        const dist = parseFloat(words[3]);
        const newIdx = words.indexOf("new");
        const dirWord = newIdx > 4 ? words[4] : null;
        const left = dirWord === "left";
        const newName = newIdx !== -1 ? (words[newIdx + 1] ?? "") : "";
        if (!newName) {
          extraErrors.push(
            `"point": linear format requires "new <name>" (e.g. "point A1B2 A1 5 right new C3")`,
          );
        } else {
          linearPointCmds.push({ lineSpec, refPt, dist, left, newName });
        }
      } else if (words.length < 5 || words[3] !== "new") {
        extraErrors.push(
          `"point" requires: side ratio new name (e.g. "point KL 1:4 new H"), circle angle new name (e.g. "point O-OX -120 new G"), side intersect side new name (e.g. "point AB intersect CD new K"), or linear point (e.g. "point AB A 5 right new C")`,
        );
      } else {
        const spec = words[1];
        const value = words[2];
        const name = words[4];
        if (spec.includes("-")) {
          circlePointCmds.push({ circleName: spec, angleStr: value, name });
        } else {
          pointCmds.push({ sideSpec: spec, ratioStr: value, name });
        }
      }
    } else if (words[0] === "line") {
      if (words[1] === "segment" || words[1] === "ray") {
        const sepIdx = words.indexOf("--");
        const lineStyle = sepIdx !== -1 ? (words[sepIdx + 1] ?? null) : null;
        drawCmds.push({ drawType: words[1], pts: splitPointNames(words[2] ?? ""), lineStyle });
      } else if (words[1] === "arrow") {
        const sepIdx = words.indexOf("--");
        const lineStyle = sepIdx !== -1 ? (words[sepIdx + 1] ?? null) : null;
        drawCmds.push({ drawType: "arrow", pts: splitPointNames(words[2] ?? ""), lineStyle });
      } else if (words[1] === "distance") {
        const newIdx = words.indexOf("new");
        const fromPt = words[2] ?? "";
        const segPts = splitPointNames(words[3] ?? "");
        const newName = newIdx !== -1 ? (words[newIdx + 1] ?? "") : "";
        if (!fromPt || segPts.length !== 2 || !newName) {
          extraErrors.push(
            `"line distance": format is "line distance <point> <segment> new <name>" (e.g. "line distance C AB new K")`,
          );
        } else {
          distanceCmds.push({ fromPt, segPts, newName });
        }
      } else if (words[1] && splitPointNames(words[1]).length === 2) {
        const sepIdx = words.indexOf("--");
        const lineStyle = sepIdx !== -1 ? (words[sepIdx + 1] ?? null) : null;
        drawCmds.push({ drawType: "line", pts: splitPointNames(words[1]), lineStyle });
      } else if (words[1] === "parallel" || (words[1] === "perpendicular" && words[2] !== "bisector")) {
        const lineKind = words[1]; // "parallel" | "perpendicular"
        const refSegNames = splitPointNames(words[2] ?? "");
        const throughPt = words[3] ?? "";
        const newIdx = words.indexOf("new");
        const newName = newIdx !== -1 ? (words[newIdx + 1] ?? "") : "";
        const sepIdx = words.indexOf("--");
        const lineStyle = sepIdx !== -1 && sepIdx > newIdx ? (words[sepIdx + 1] ?? null) : null;
        if (refSegNames.length !== 2 || !throughPt || !newName) {
          extraErrors.push(
            `"line ${lineKind}": format is "line ${lineKind} AB C new D"`,
          );
        } else {
          parallelPerpLineCmds.push({ lineKind, refSegNames, throughPt, newName, lineStyle });
          drawCmds.push({ drawType: "line", pts: [throughPt, newName], lineStyle });
        }
      } else if (words[1] === "tangent") {
        if (words.length < 6 || words[4] !== "new") {
          extraErrors.push(
            `"line tangent": format is "line tangent <circle> <point> new <name>"`,
          );
        } else {
          tangentLineCmds.push({
            circleName: words[2],
            pointName: words[3],
            newName: words[5],
          });
        }
      } else {
        let i = 1;
        let lineType = null;
        if (words[i] === "perpendicular" && words[i + 1] === "bisector") {
          lineType = "perpendicular bisector";
          i += 2;
        } else if (words[i] === "angle" && words[i + 1] === "bisector") {
          lineType = "angle bisector";
          i += 2;
        } else if (words[i] === "median") {
          lineType = "median";
          i++;
        } else if (words[i] === "altitude") {
          lineType = "altitude";
          i++;
        } else if (words[i] === "midsegment") {
          lineType = "midsegment";
          i++;
        }
        if (!lineType) {
          extraErrors.push(`Unknown line type in: "${line}"`);
        } else {
          const triangleSpec = words[i++] ?? "";
          const specWords = [];
          while (i < words.length && words[i] !== "new")
            specWords.push(words[i++]);
          if (words[i] !== "new") {
            extraErrors.push(`"line ${lineType}": missing "new" keyword`);
          } else {
            lineCmds.push({
              lineType,
              triangleSpec,
              specWords,
              newNames: words.slice(i + 1),
            });
          }
        }
      }
    } else if (words[0] === "circle") {
      // Optional "-- style" at the end: solid | dotted | dashed | thick | none
      let circleStyle = null;
      const styleIdx = words.indexOf("--");
      if (styleIdx !== -1) {
        circleStyle = words.slice(styleIdx + 1).join(" ");
        words = words.slice(0, styleIdx);
      }
      if (words[1] === "inscribe" || words[1] === "circumscribe") {
        const circleType = words[1];
        const ni = words.indexOf("new");
        if (ni === -1 || !words[ni + 1]) {
          extraErrors.push(
            `"circle ${circleType}": missing "new <circleName>"`,
          );
        } else {
          const triSpec = words[2] ?? "";
          const circleName = words[ni + 1];
          const dash = circleName.indexOf("-");
          if (dash <= 0 || dash === circleName.length - 1) {
            extraErrors.push(
              `"circle ${circleType}": invalid circle name "${circleName}" — expected "center-radiusSide"`,
            );
          } else {
            const center = circleName.slice(0, dash);
            const radiusSide = circleName.slice(dash + 1);
            const northPt = stripCenter(center, radiusSide);
            if (circleType === "inscribe") {
              inscribedCircleCmds.push({
                triSpec,
                circleName,
                center,
                northPt,
                touchNames: words.slice(ni + 2),
                style: circleStyle,
              });
            } else {
              circumscribedCircleCmds.push({
                triSpec,
                circleName,
                center,
                northPt,
                style: circleStyle,
              });
            }
          }
        }
      } else {
        const nm = words[1] ?? "";
        const secDash = nm.indexOf("-");
        const isCustomRadius = /^\d+(?:\.\d+)?$/.test(nm);
        if (secDash > 0 && secDash < nm.length - 1) {
          // Secondary circle from existing points: circle D-DN
          const center = nm.slice(0, secDash);
          const radiusSide = nm.slice(secDash + 1);
          const northPt = stripCenter(center, radiusSide);
          circleCmds.push({
            name: nm,
            center,
            radiusSide,
            northPt,
            fromExisting: true,
            style: circleStyle,
          });
        } else if (isCustomRadius) {
          // circle 5 new O-OX  (custom radius)
          const customRadius = parseFloat(nm);
          if (words[2] !== "new") {
            extraErrors.push(
              `"circle ${nm}": requires "new" before the name (e.g. "circle ${nm} new O-OX")`,
            );
          } else {
            const _nameRaw = words[3] ?? "O-OX";
            const name = (!_nameRaw || _nameRaw.startsWith(">>")) ? "O-OX" : _nameRaw;
            const dash = name.indexOf("-");
            if (dash <= 0 || dash === name.length - 1) {
              extraErrors.push(
                `"circle ${nm} new ${name}": invalid format — expected "center-radiusSide" (e.g. "circle ${nm} new O-OX")`,
              );
            } else {
              const center = name.slice(0, dash);
              const radiusSide = name.slice(dash + 1);
              const northPt = stripCenter(center, radiusSide);
              const hWord = words.find((w) => /^>>h\d*\.?\d+$/.test(w));
              const hScale = hWord ? parseFloat(hWord.slice(3)) : 1;
              circleCmds.push({ name, center, radiusSide, northPt, hScale, customRadius, style: circleStyle });
            }
          }
        } else if (words[1] !== "new") {
          extraErrors.push(
            `"circle": requires "new" before the name (e.g. "circle new O-OX") or use existing points (e.g. "circle D-DN")`,
          );
        } else {
          const _nameRaw = words[2] ?? "O-OX";
          const name = (!_nameRaw || _nameRaw.startsWith(">>")) ? "O-OX" : _nameRaw;
          const dash = name.indexOf("-");
          if (dash <= 0 || dash === name.length - 1) {
            extraErrors.push(
              `"circle new ${name}": invalid format — expected "center-radiusSide" (e.g. "circle new O-OX")`,
            );
          } else {
            const center = name.slice(0, dash);
            const radiusSide = name.slice(dash + 1);
            const northPt = stripCenter(center, radiusSide);
            const hWord = words.find((w) => /^>>h\d*\.?\d+$/.test(w));
            const hScale = hWord ? parseFloat(hWord.slice(3)) : 1;
            circleCmds.push({ name, center, radiusSide, northPt, hScale, style: circleStyle });
          }
        }
      }
    } else if (
      words[0] === "triangle" &&
      words[1] &&
      splitPointNames(words[1]).length === 3
    ) {
      secondaryPolyFigureCmds.push({
        type: "triangle",
        pts: splitPointNames(words[1]),
        style: polyStyle(words),
      });
    } else if (words[0] === "quadrilateral" && words.includes("circumscribe")) {
      const { errors: qErrors, ...cmd } = parseQuadCircumscribe(words);
      if (qErrors.length) extraErrors.push(...qErrors);
      else {
        quadCircumCmds.push(cmd);
        secondaryPolyFigureCmds.push({ type: "quadrilateral", pts: cmd.pts });
      }
    } else if (
      words[0] === "quadrilateral" &&
      words[1] &&
      splitPointNames(words[1]).length === 4
    ) {
      secondaryPolyFigureCmds.push({
        type: "quadrilateral",
        pts: splitPointNames(words[1]),
        style: polyStyle(words),
      });
    } else if (words[0] === "arc") {
      const circleName = words[1] ?? "";
      const arcPts = splitPointNames(words[2] ?? "");
      let i = 3;
      const bigger = words[i] === "bigger" ? (i++, true) : false;
      let style = "solid";
      if (words[i] === "--") {
        i++;
        style = words[i] ?? "solid";
      }
      arcDrawCmds.push({ circleName, arcPts, bigger, style });
    } else if (words[0] === "cube") {
      const hasSide = /^\d+(?:\.\d+)?$/.test(words[1] ?? "");
      const sideLen = hasSide ? parseFloat(words[1]) : null;
      const newIdx = hasSide ? 2 : 1;
      if (words[newIdx] !== "new") {
        extraErrors.push(
          `"cube": requires "new" before the name (e.g. "cube new ABCDA1B1C1D1" or "cube 4 new ABCDA1B1C1D1")`,
        );
      } else {
        const pts = splitPointNames(words[newIdx + 1] ?? "ABCDA1B1C1D1");
        if (pts.length !== 8) {
          extraErrors.push(
            `"cube": requires exactly 8 point names (e.g. "cube new ABCDA1B1C1D1")`,
          );
        } else {
          cubeCmds.push({ pts, sideLen });
        }
      }
    } else if (words[0] === "cuboid") {
      // cuboid LxWxH new ABCDA1B1C1D1
      const dimStr = words[1] ?? "";
      const dimMatch = dimStr.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i);
      if (!dimMatch || words[2] !== "new") {
        extraErrors.push(
          `"cuboid": syntax is "cuboid LxWxH new ABCDA1B1C1D1" (e.g. "cuboid 3x4x5 new ABCDA1B1C1D1")`,
        );
      } else {
        const pts = splitPointNames(words[3] ?? "ABCDA1B1C1D1");
        if (pts.length !== 8) {
          extraErrors.push(
            `"cuboid": requires exactly 8 point names (e.g. "cuboid 3x4x5 new ABCDA1B1C1D1")`,
          );
        } else {
          cuboidCmds.push({
            pts,
            L: parseFloat(dimMatch[1]),
            W: parseFloat(dimMatch[2]),
            H: parseFloat(dimMatch[3]),
          });
        }
      }
    } else if (words[0] === "pyramid") {
      // pyramid quad [right] [L H] new SABCD  |  pyramid tri [L H] new SABC
      if (words[1] !== "quad" && words[1] !== "tri") {
        extraErrors.push(
          `"pyramid": base type must be "quad" or "tri" (e.g. "pyramid quad new SABCD" or "pyramid tri new SABC")`,
        );
      } else {
        const triBase = words[1] === "tri";
        let i = 2;
        const isRight = !triBase && words[i] === "right" ? (i++, true) : false;
        let baseLen = null, height = null;
        if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) {
          baseLen = parseFloat(words[i++]);
          if (/^\d+(?:\.\d+)?$/.test(words[i] ?? ""))
            height = parseFloat(words[i++]);
        }
        if (words[i] !== "new") {
          extraErrors.push(
            `"pyramid ${words[1]}": requires "new" before the name (e.g. "pyramid ${words[1]} new ${words[1] === "quad" ? "SABCD" : "SABC"}")`,
          );
        } else {
          const nameWord = words[i + 1] ?? "";
          const hasName = nameWord !== "" && !nameWord.startsWith(">>");
          const defaultName = triBase ? "SABC" : "SABCD";
          const allPts = splitPointNames(hasName ? nameWord : defaultName);
          const expectedLen = triBase ? 4 : 5;
          if (allPts.length !== expectedLen) {
            extraErrors.push(
              `"pyramid ${words[1]}": requires exactly ${expectedLen} point names — apex then ${expectedLen - 1} base vertices (e.g. "pyramid ${words[1]} new ${defaultName}")`,
            );
          } else {
            const internalD = triBase ? null : allPts[4];
            const pts = triBase ? allPts : allPts.slice(0, 4);
            const rotCount = words.slice(i + (hasName ? 2 : 1)).filter(w => w === ">>rot").length;
            pyramidCmds.push({ pts, internalD, baseLen, height, isRight, triBase, rotCount });
          }
        }
      }
    } else if (words[0] === "prism") {
      // prism tri [L H] new ABCA1B1C1 [>>rot [>>rot]]  — triangular pyramid base copied to the top
      if (words[1] !== "tri") {
        extraErrors.push(`"prism": base type must be "tri" (e.g. "prism tri new ABCA1B1C1")`);
      } else {
        let i = 2;
        let baseLen = null, height = null;
        if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) {
          baseLen = parseFloat(words[i++]);
          if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) height = parseFloat(words[i++]);
        }
        if (words[i] !== undefined && words[i] !== "new" && !words[i].startsWith(">>")) {
          extraErrors.push(`"prism tri": expected "new ABCA1B1C1" or nothing after the sizes, got "${words[i]}"`);
        } else {
          if (words[i] !== "new") i--; // no "new": default name, transforms (if any) follow directly
          const nameWord = words[i + 1] ?? "";
          const hasName = nameWord !== "" && !nameWord.startsWith(">>");
          const pts = splitPointNames(hasName ? nameWord : "ABCA1B1C1");
          if (pts.length !== 6) {
            extraErrors.push(`"prism tri": requires exactly 6 point names — base ABC then top A1B1C1 (e.g. "prism tri new ABCA1B1C1")`);
          } else {
            const rotCount = words.slice(i + (hasName ? 2 : 1)).filter((w) => w === ">>rot").length;
            prismCmds.push({ pts, baseLen, height, rotCount });
          }
        }
      }
    } else if (words[0] === "cone") {
      // cone [R [H]] new SO-OX  — apex S, center O, right rim X; Y (left rim) is anonymous
      let i = 1;
      let customRadius = null, customHeight = null;
      if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) {
        customRadius = parseFloat(words[i++]);
        if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) {
          customHeight = parseFloat(words[i++]);
        }
      }
      if (words[i] !== "new") {
        extraErrors.push(`"cone": requires "new" before the name (e.g. "cone new SO-OX")`);
      } else {
        const nameWord = words[i + 1] ?? "SO-OX";
        const dash = nameWord.indexOf("-");
        if (dash <= 0) {
          extraErrors.push(`"cone": name must be in "SO-OX" format (apex+center - center+rim)`);
        } else {
          const preNames = splitPointNames(nameWord.slice(0, dash));
          const postNames = splitPointNames(nameWord.slice(dash + 1));
          if (preNames.length < 2 || postNames.length < 2) {
            extraErrors.push(`"cone": need at least apex+center before "-" and center+rim after (e.g. "cone new SO-OX")`);
          } else {
            const apexName = preNames[0];
            const centerName = preNames[preNames.length - 1];
            const rimName = postNames[postNames.length - 1];
            const idx = coneCmds.length;
            // internalT1/T2: the actual tangent-touch points from S to the ellipse (computed in compile)
            const internalT1 = `__coneT1_${idx}__`;  // right touch point
            const internalT2 = `__coneT2_${idx}__`;  // left touch point
            const circleName = `${centerName}-${centerName}${rimName}`;
            coneCmds.push({ apexName, centerName, rimName, internalT1, internalT2, circleName, customRadius, customHeight });
            // Synthetic circle (ellipse with hScale 0.5)
            circleCmds.push({ name: circleName, center: centerName, radiusSide: `${centerName}${rimName}`, northPt: rimName, hScale: 0.5, customRadius });
            // Arcs between the two tangent-touch points: front (solid bigger) and back (dotted smaller)
            arcDrawCmds.push({ circleName, arcPts: [internalT1, internalT2], bigger: true, style: "solid" });
            arcDrawCmds.push({ circleName, arcPts: [internalT1, internalT2], bigger: false, style: "dotted" });
          }
        }
      }
    } else if (words[0] === "cylinder") {
      // cylinder [R [H]] new O-OX-O1-O1X1
      let i = 1;
      let customRadius = null, customHeight = null;
      if (/^\d+(?:\.\d+)?$/.test(words[i] ?? "")) {
        customRadius = parseFloat(words[i++]);
        if (/^\d+(?:\.\d+)?$/.test(words[i] ?? ""))
          customHeight = parseFloat(words[i++]);
      }
      if (words[i] !== "new") {
        extraErrors.push(`"cylinder": requires "new" before the name (e.g. "cylinder new O-OX-O1-O1X1")`);
      } else {
        const nameWord = words[i + 1] ?? "O-OX-O1-O1X1";
        const parts = nameWord.split("-");
        if (parts.length !== 4) {
          extraErrors.push(`"cylinder": name must be in "O-OX-O1-O1X1" format (4 dash-separated parts)`);
        } else {
          const [p0, p1, p2, p3] = parts;
          const bottomCenter = p0;
          const bottomRim = stripCenter(p0, p1);
          const topCenter = p2;
          const topRim = stripCenter(p2, p3);
          if (!bottomCenter || !bottomRim || !topCenter || !topRim) {
            extraErrors.push(`"cylinder": could not parse point names from "${nameWord}"`);
          } else {
            const idx = cylinderCmds.length;
            const internalBL = `__cylBL_${idx}__`;  // bottom-left rim
            const internalTL = `__cylTL_${idx}__`;  // top-left rim
            const bottomCircleName = `${bottomCenter}-${p1}`;
            const topCircleName = `${topCenter}-${p3}`;
            cylinderCmds.push({
              bottomCenter, bottomRim, topCenter, topRim,
              internalBL, internalTL,
              bottomCircleName, topCircleName,
              customRadius, customHeight,
            });
            // Bottom circle in circleCmds (drives arc rendering)
            circleCmds.push({
              name: bottomCircleName, center: bottomCenter,
              radiusSide: p1, northPt: bottomRim,
              hScale: 0.5, customRadius,
            });
            // Bottom arcs: solid front (bigger) + dotted back (smaller), between rim and left
            arcDrawCmds.push({ circleName: bottomCircleName, arcPts: [bottomRim, internalBL], bigger: true,  style: "solid" });
            arcDrawCmds.push({ circleName: bottomCircleName, arcPts: [bottomRim, internalBL], bigger: false, style: "dotted" });
          }
        }
      }
    } else if (words[0] === "sphere") {
      // sphere [R] new O-OXY  →  new points: circle O-OX + equator ellipse O-OY
      //   (Y starts at the same spot as X; back half dashed, front half solid)
      // sphere O-OXY          →  from existing O and X (radius |OX|); Y is used
      //   if it exists, otherwise created at the right end of the equator
      // sphere inscribe ABCDA1B1C1D1 [new O-OXY]  →  sphere inscribed in a cube:
      //   O = cube center, X = center of face DCC1D1 (touch point), Y as above
      // sphere circumscribe ABCDA1B1C1D1 [new O-OXY]  →  sphere around a cube:
      //   O = cube center, radius |OC1|, X and Y both at 0° (right end of the equator)
      let i = 1;
      let inscribe = null;
      let fit = null;
      if (words[1] === "inscribe" || words[1] === "circumscribe") {
        fit = words[1];
        inscribe = splitPointNames(words[2] ?? "");
        i = 3;
      }
      let customRadius = null;
      if (!inscribe && /^\d+(?:\.\d+)?$/.test(words[i] ?? "")) customRadius = parseFloat(words[i++]);
      const fromExisting =
        !!inscribe ||
        (customRadius === null && words[i] !== "new" && (words[i] ?? "").includes("-"));
      if (inscribe && inscribe.length !== 8) {
        extraErrors.push(`"sphere ${fit}": expects the 8 points of a cube (e.g. "sphere ${fit} ABCDA1B1C1D1")`);
      } else if (inscribe && words[i] !== undefined && words[i] !== "new") {
        extraErrors.push(`"sphere ${fit}": expected "new" before the sphere name (e.g. "sphere ${fit} ABCDA1B1C1D1 new O-OXY")`);
      } else if (!fromExisting && words[i] !== "new") {
        extraErrors.push(`"sphere": requires "new" before the name (e.g. "sphere new O-OXY"), or existing points (e.g. "sphere O-OXY")`);
      } else {
        const nameWord = inscribe
          ? (words[i + 1] ?? "O-OXY")
          : fromExisting ? words[i] : (words[i + 1] ?? "O-OXY");
        const dash = nameWord.indexOf("-");
        const center = dash > 0 ? nameWord.slice(0, dash) : "";
        const rimPart = dash > 0 ? nameWord.slice(dash + 1) : "";
        const rimNames = splitPointNames(
          stripCenter(center, rimPart),
        );
        if (!center || rimNames.length !== 2 || splitPointNames(center).length !== 1) {
          extraErrors.push(`"sphere": name must be in "O-OXY" format (center, then two rim points), got "${nameWord}"`);
        } else {
          const [xName, yName] = rimNames;
          const idx = sphereCmds.length;
          // Hidden left/right ends of the equator split it into back and front.
          const internalL = `__sphL_${idx}__`;
          const internalR = `__sphR_${idx}__`;
          const outlineName = `${center}-${center}${xName}`;
          const equatorName = `${center}-${center}${yName}`;
          sphereCmds.push({ center, xName, yName, internalL, internalR, customRadius, fromExisting, inscribe, fit });
          circleCmds.push({
            name: outlineName, center, radiusSide: `${center}${xName}`,
            northPt: xName, hScale: 1, customRadius, fromExisting, sphere: true,
          });
          // radiusPt: the equator always has the sphere's radius |OX|
          circleCmds.push({
            name: equatorName, center, radiusSide: `${center}${yName}`,
            northPt: yName, radiusPt: xName, hScale: SPHERE_EQUATOR_SCALE,
            customRadius, fromExisting, sphere: true,
          });
          arcDrawCmds.push({ circleName: equatorName, arcPts: [internalR, internalL], bigger: true, style: "solid" });
          arcDrawCmds.push({ circleName: equatorName, arcPts: [internalR, internalL], bigger: false, style: "dashed" });
        }
      }
    } else {
      extraErrors.push(`Unknown command: "${line}"`);
    }
    placementArrays().forEach((a, k) => a.slice(placementLens[k]).forEach((c) => (c.src = srcIdx)));
    if (autoLabelLines.has(line)) {
      const solids = [cubeCmds, cuboidCmds, pyramidCmds, prismCmds].flatMap((a, k) => a.slice(solidLens[k]));
      for (const c of solids)
        for (const spec of [...c.pts, ...(c.internalD ? [c.internalD] : [])])
          vertexLabelCmds.push({ spec, text: null, labelPos: null, auto: true });
    }
    if (color) {
      const created = colorTargets.flatMap((a, k) => a.slice(targetLens[k]));
      if (created.length) created.forEach((c) => (c.color = color));
      else if (!extraErrors.length) extraErrors.push(`"${line}": color is not supported for this command`);
    }
  }

  // An explicit "label A ..." replaces the automatic "-- label" one for that vertex.
  const explicitLabels = new Set(vertexLabelCmds.filter((c) => !c.auto).map((c) => c.spec));
  for (let k = vertexLabelCmds.length - 1; k >= 0; k--)
    if (vertexLabelCmds[k].auto && explicitLabels.has(vertexLabelCmds[k].spec)) vertexLabelCmds.splice(k, 1);

  return {
    ...triangleResult,
    vertexLabelCmds,
    angleLabelCmds,
    sideLabelCmds,
    arcLabelCmds,
    areaFillCmds,
    markCmds,
    lineCmds,
    pointCmds,
    circlePointCmds,
    intersectPointCmds,
    drawCmds,
    circleCmds,
    inscribedCircleCmds,
    circumscribedCircleCmds,
    tangentLineCmds,
    parallelPerpLineCmds,
    distanceCmds,
    linearPointCmds,
    secondaryPolyFigureCmds,
    arcDrawCmds,
    cubeCmds,
    cuboidCmds,
    pyramidCmds,
    prismCmds,
    coneCmds,
    cylinderCmds,
    sphereCmds,
    quadCircumCmds,
    hasTriangle,
    hasQuad,
    quadResult,
    hasParallels,
    parallelsResult,
    extraErrors,
  };
}

function syntaxCheck(content) {
  const errors = [];
  const {
    angle,
    side,
    unknown,
    labelStr,
    triMode,
    triValues,
    angleLabelCmds,
    sideLabelCmds,
    arcLabelCmds,
    areaFillCmds,
    lineCmds,
    pointCmds,
    circlePointCmds,
    intersectPointCmds,
    drawCmds,
    circleCmds,
    inscribedCircleCmds,
    circumscribedCircleCmds,
    tangentLineCmds,
    parallelPerpLineCmds,
    distanceCmds,
    linearPointCmds,
    secondaryPolyFigureCmds,
    arcDrawCmds,
    cubeCmds,
    cuboidCmds,
    pyramidCmds,
    prismCmds,
    coneCmds,
    cylinderCmds,
    sphereCmds,
    quadCircumCmds,
    hasTriangle,
    hasQuad,
    quadResult,
    hasParallels,
    parallelsResult,
    extraErrors,
  } = parseContent(content);

  const firstCmd = content.trim().split(/\s+/)[0] || "";
  if (
    firstCmd !== "triangle" &&
    firstCmd !== "circle" &&
    firstCmd !== "quadrilateral" &&
    firstCmd !== "parallels" &&
    firstCmd !== "cube" &&
    firstCmd !== "cuboid" &&
    firstCmd !== "pyramid" &&
    firstCmd !== "prism" &&
    firstCmd !== "cone" &&
    firstCmd !== "cylinder" &&
    firstCmd !== "sphere"
  ) {
    return {
      valid: false,
      errors: [
        `Unknown shape. Only "triangle", "quadrilateral", "circle", "cube", "cuboid", "pyramid", "prism", "cone", "cylinder", and "sphere" are supported.`,
      ],
    };
  }

  const realUnknown = unknown.filter((w) => !w.startsWith("__"));
  if (unknown.includes("__missing_new__")) {
    errors.push(
      `Basis shape must include "new" before the name (e.g. "triangle right isosceles new A[B]C")`,
    );
  }
  if (unknown.includes("__missing_label__")) {
    errors.push(
      `Basis shape requires a valid name after "new" (e.g. "circle new O-OX", "triangle new ABC")`,
    );
  }
  if (realUnknown.length > 0) {
    errors.push(
      `Unknown modifier(s): ${realUnknown.map((w) => `"${w}"`).join(", ")}`,
    );
  }

  if (hasTriangle && triMode === null) {
    const w1 = content.trim().split(/\s+/)[1] ?? "";
    if (w1.length >= 2 && /^[SA]+$/.test(w1)) {
      errors.push(
        `"triangle ${w1}": invalid combination — use SSS, SAS, ASA, or AAS`,
      );
    }
  }

  if (triMode !== null) {
    if (
      !triValues ||
      triValues.length < 3 ||
      triValues.some((v) => isNaN(v) || v <= 0)
    ) {
      errors.push(`"triangle ${triMode}": expected 3 positive numbers`);
    } else {
      if (triMode === "SSS") {
        const [a, b, c] = triValues;
        if (a + b <= c || a + c <= b || b + c <= a)
          errors.push(`"triangle SSS": triangle inequality violated`);
      } else if (triMode === "SAS") {
        const ang = triValues[1];
        if (ang <= 0 || ang >= 180)
          errors.push(
            `"triangle SAS": angle must be between 0 and 180 degrees (exclusive)`,
          );
      } else if (triMode === "ASA") {
        const [a1, , a2] = triValues;
        if (a1 <= 0 || a2 <= 0 || a1 + a2 >= 180)
          errors.push(
            `"triangle ASA": angles must be positive and sum to less than 180`,
          );
      } else if (triMode === "AAS") {
        const [a1, a2] = triValues;
        if (a1 <= 0 || a2 <= 0 || a1 + a2 >= 180)
          errors.push(
            `"triangle AAS": angles must be positive and sum to less than 180`,
          );
      }
    }
  }

  if (!triMode && side === "equilateral" && angle === "right")
    errors.push("Equilateral triangles cannot be right-angled.");
  if (!triMode && side === "equilateral" && angle === "obtuse")
    errors.push("Equilateral triangles cannot be obtuse.");

  if (hasTriangle && labelStr !== null) {
    const parsed = parseLabels(labelStr);
    if (!parsed) {
      errors.push(`Invalid label specification: "${labelStr}"`);
    } else if (parsed.filter((v) => v.mod === "mark").length > 1) {
      errors.push("Only one vertex can be marked with [].");
    }
  }

  if (hasQuad) {
    if (!quadResult.quadType && !quadResult.quadMode) {
      errors.push(
        `"quadrilateral": shape type required (e.g., "square", "rectangle", "SSSSD", "SSSDD", "ASASA", "SASAS")`,
      );
    }
    if (quadResult.quadMode) {
      if (
        !quadResult.quadValues ||
        quadResult.quadValues.length < 5 ||
        quadResult.quadValues.some((v) => isNaN(v) || v <= 0)
      ) {
        errors.push(
          `"quadrilateral ${quadResult.quadMode}": expected 5 positive numbers`,
        );
      } else {
        const [v1, v2, v3, v4, v5] = quadResult.quadValues;
        if (quadResult.quadMode === "ASASA" && v1 + v3 + v5 >= 360)
          errors.push(
            `"quadrilateral ASASA": angles must sum to less than 360°`,
          );
        if (quadResult.quadMode === "SASAS" && v2 + v4 >= 360)
          errors.push(
            `"quadrilateral SASAS": angles must sum to less than 360°`,
          );
        if (quadResult.quadMode === "ASASA" && (v1 <= 0 || v3 <= 0 || v5 <= 0))
          errors.push(
            `"quadrilateral ASASA": angles must be positive`,
          );
        if (quadResult.quadMode === "SASAS" && (v2 <= 0 || v4 <= 0))
          errors.push(
            `"quadrilateral SASAS": angles must be positive`,
          );
      }
    }
    if (quadResult.labelStr !== null) {
      const parsed = parseQuadLabels(quadResult.labelStr);
      if (!parsed)
        errors.push(`Invalid label specification: "${quadResult.labelStr}"`);
    }
  }

  errors.push(...extraErrors);

  const vertexNames = hasQuad
    ? (
        parseQuadLabels(quadResult.labelStr) ?? [
          { label: "A" },
          { label: "B" },
          { label: "C" },
          { label: "D" },
        ]
      ).map((v) => v.label)
    : hasParallels
      ? (parallelsResult.ptNames ?? ["A", "B", "A1", "B1"])
      : hasTriangle
        ? (
            parseLabels(labelStr) ?? [
              { label: "A" },
              { label: "B" },
              { label: "C" },
            ]
          ).map((v) => v.label)
        : []; // cone, cylinder, cube, circle, ...: no implicit A, B, C

  const circles = allCircles(circleCmds, inscribedCircleCmds, circumscribedCircleCmds, cylinderCmds);
  for (const c of [...circleCmds, ...inscribedCircleCmds, ...circumscribedCircleCmds]) {
    if (c.style != null && !CIRCLE_STYLES.includes(c.style))
      errors.push(`"circle": unknown style "${c.style}" — use solid, dotted, dashed, thick, or none, optionally with a color (${COLORS.join(", ")})`);
  }
  const circleKnownNames = [];
  for (const { center, northPt, sphere } of circleCmds) {
    if (sphere) continue; // sphere names are added below
    circleKnownNames.push(center);
    if (northPt) circleKnownNames.push(northPt);
  }
  for (const { center, northPt, touchNames } of inscribedCircleCmds) {
    circleKnownNames.push(center);
    if (northPt) circleKnownNames.push(northPt);
    touchNames.forEach((n) => circleKnownNames.push(n));
  }
  for (const { center, northPt } of circumscribedCircleCmds) {
    circleKnownNames.push(center);
    if (northPt) circleKnownNames.push(northPt);
  }
  for (const { circleName, angles, pts, touchNames } of quadCircumCmds) {
    const q = `"quadrilateral circumscribe ${circleName}"`;
    if (!circles.some((c) => c.name === circleName))
      errors.push(`${q}: unknown circle "${circleName}" (e.g. "circle new O-OX")`);
    if (pts.length !== 4) errors.push(`${q}: expects 4 point names after "new" (e.g. "new ABCD")`);
    if (touchNames.length !== 0 && touchNames.length !== 4)
      errors.push(`${q}: expects 0 or 4 tangent point names after the name, got ${touchNames.length}`);
    const sorted = angles.map((a) => ((a % 360) + 360) % 360).sort((a, b) => a - b);
    const gaps = sorted.map((a, k) => (k === 3 ? sorted[0] + 360 : sorted[k + 1]) - a);
    if (gaps.some((g) => g >= 180 - 1e-9))
      errors.push(`${q}: neighbouring tangent points must be less than 180° apart (got ${angles.join(" ")})`);
    circleKnownNames.push(...pts, ...touchNames);
  }
  const allKnownNames = new Set([
    ...vertexNames,
    ...pointCmds.map((c) => c.name),
    ...circlePointCmds.map((c) => c.name),
    ...intersectPointCmds.map((c) => c.name),
    ...linearPointCmds.map((c) => c.newName),
    ...distanceCmds.map((c) => c.newName),
    ...circleKnownNames,
    ...lineCmds.flatMap((c) => c.newNames ?? []),
    ...tangentLineCmds.map((c) => c.newName),
    ...parallelPerpLineCmds.map((c) => c.newName),
    ...cubeCmds.flatMap((c) => c.pts),
    ...cuboidCmds.flatMap((c) => c.pts),
    ...pyramidCmds.flatMap((c) => [...c.pts, ...(c.internalD ? [c.internalD] : [])]),
    ...(pyramidCmds.length > 0 ? [PYRAMID_CENTER] : []),
    ...prismCmds.flatMap((c) => c.pts),
    ...(prismCmds.length > 0 ? [PYRAMID_CENTER, PRISM_TOP_CENTER] : []),
    ...coneCmds.flatMap((c) => [c.apexName, c.centerName, c.rimName, c.internalT1, c.internalT2]),
    ...cylinderCmds.flatMap((c) => [c.bottomCenter, c.bottomRim, c.topCenter, c.topRim, c.internalBL, c.internalTL]),
    ...sphereCmds.flatMap((c) =>
      c.fromExisting && !c.inscribe
        ? [c.yName, c.internalL, c.internalR]
        : [c.center, c.xName, c.yName, c.internalL, c.internalR],
    ),
  ]);

  for (const { spec } of angleLabelCmds) {
    if (!isAngleSpec(spec, vertexNames, allKnownNames)) {
      errors.push(`Invalid angle specification: "${spec}"`);
    }
  }

  for (const { sideSpec } of sideLabelCmds) {
    const validTriangle = isValidSideSpec(sideSpec, vertexNames);
    const sideNames = splitPointNames(sideSpec);
    const validSegment =
      sideNames.length === 2 &&
      allKnownNames.has(sideNames[0]) &&
      allKnownNames.has(sideNames[1]) &&
      sideNames[0] !== sideNames[1];
    if (!validTriangle && !validSegment) {
      errors.push(`Invalid side specification: "${sideSpec}"`);
    }
  }
  for (const { circleName, arcPts } of arcLabelCmds) {
    const knownCircle = circles.some((c) => c.name === circleName);
    if (!knownCircle)
      errors.push(`"label arc": unknown circle "${circleName}"`);
    if (
      arcPts.length !== 2 ||
      !allKnownNames.has(arcPts[0]) ||
      !allKnownNames.has(arcPts[1])
    )
      errors.push(`"label arc": invalid points "${arcPts}"`);
  }
  for (const { style } of areaFillCmds) {
    if (!["none", "solid", "solid light"].includes(style))
      errors.push(`"area": unknown style "${style}" — use none, solid, or solid light, optionally with a color (${COLORS.join(", ")})`);
  }
  for (const { drawType, pts, lineStyle } of drawCmds) {
    if (lineStyle != null && !CIRCLE_STYLES.includes(lineStyle))
      errors.push(`"line${drawType === "line" ? "" : " " + drawType}": unknown style "${lineStyle}" — use solid, dotted, dashed, thick, or none, optionally with a color (${COLORS.join(", ")})`);
    if (!pts || pts.length < 2) {
      errors.push(`"line ${drawType}": expects two point names (e.g. "KL")`);
    } else if (pts[0] === pts[1]) {
      errors.push(`"line ${drawType}": both points must be different`);
    } else if (!allKnownNames.has(pts[0]) || !allKnownNames.has(pts[1])) {
      errors.push(`"line ${drawType}": unknown point(s) in "${pts.join("")}"`);
    }
  }

  for (const { sideSpec, ratioStr, name } of pointCmds) {
    const sideNames = splitPointNames(sideSpec);
    const validPointSeg =
      sideNames.length === 2 &&
      allKnownNames.has(sideNames[0]) &&
      allKnownNames.has(sideNames[1]) &&
      sideNames[0] !== sideNames[1];
    if (!isValidSideSpec(sideSpec, vertexNames) && !validPointSeg) {
      errors.push(`"point": invalid side "${sideSpec}"`);
    }
    const parts = ratioStr.split(":");
    if (parts.length !== 2 || parts.some((p) => isNaN(+p) || +p <= 0)) {
      errors.push(
        `"point": invalid ratio "${ratioStr}" (expected positive numbers, e.g. "1:4")`,
      );
    }
    if (!name || !/^\S+$/.test(name)) {
      errors.push(`"point": invalid name "${name}"`);
    }
  }

  for (const { circleName, angleStr, name } of circlePointCmds) {
    if (!circles.some((c) => c.name === circleName)) {
      errors.push(`"point": unknown circle "${circleName}"`);
    }
    if (isNaN(parseFloat(angleStr))) {
      errors.push(
        `"point": invalid angle "${angleStr}" — expected a number (e.g. -120)`,
      );
    }
    if (!name || !/^\S+$/.test(name)) {
      errors.push(`"point": invalid name "${name}"`);
    }
  }

  for (const { spec1, spec2, name } of intersectPointCmds) {
    for (const seg of [spec1, spec2]) {
      if (
        seg.length !== 2 ||
        !allKnownNames.has(seg[0]) ||
        !allKnownNames.has(seg[1]) ||
        seg[0] === seg[1]
      ) {
        errors.push(
          `"point intersect": invalid segment "${seg.join("")}" — expected two known point names`,
        );
      }
    }
    if (!name || !/^\S+$/.test(name)) {
      errors.push(`"point intersect": invalid name "${name}"`);
    }
  }

  for (const { circleName, pointName, newName } of tangentLineCmds) {
    if (!circles.some((c) => c.name === circleName)) {
      errors.push(`"line tangent": unknown circle "${circleName}"`);
    }
    if (!allKnownNames.has(pointName)) {
      errors.push(`"line tangent": unknown point "${pointName}"`);
    }
    if (!newName || !/^\S+$/.test(newName)) {
      errors.push(`"line tangent": invalid name "${newName}"`);
    }
  }

  for (const { lineKind, refSegNames, throughPt } of parallelPerpLineCmds) {
    if (!allKnownNames.has(refSegNames[0]) || !allKnownNames.has(refSegNames[1]))
      errors.push(
        `"line ${lineKind}": unknown reference segment points "${refSegNames.join("")}"`,
      );
    if (!allKnownNames.has(throughPt))
      errors.push(`"line ${lineKind}": unknown through-point "${throughPt}"`);
  }

  for (const { triSpec, circleName, touchNames } of inscribedCircleCmds) {
    const tvChars = splitPointNames(triSpec ?? "");
    if (tvChars.length !== 3 || !tvChars.every((c) => vertexNames.includes(c)))
      errors.push(`"circle inscribe": invalid triangle spec "${triSpec}"`);
    if (touchNames.length !== 0 && touchNames.length !== 3)
      errors.push(
        `"circle inscribe": expects 0 or 3 touch point names after circle name, got ${touchNames.length}`,
      );
    touchNames.forEach((n) => {
      if (!n || !/^\S+$/.test(n))
        errors.push(`"circle inscribe": invalid touch point name "${n}"`);
    });
  }

  for (const { triSpec } of circumscribedCircleCmds) {
    const tvChars = splitPointNames(triSpec ?? "");
    if (tvChars.length !== 3 || !tvChars.every((c) => vertexNames.includes(c)))
      errors.push(`"circle circumscribe": invalid triangle spec "${triSpec}"`);
  }

  for (const { lineType, triangleSpec, specWords, newNames } of lineCmds) {
    const tvChars = splitPointNames(triangleSpec ?? "");
    if (
      tvChars.length !== 3 ||
      !tvChars.every((c) => allKnownNames.has(c)) ||
      new Set(tvChars).size !== 3
    ) {
      errors.push(
        `"line ${lineType}": invalid triangle spec "${triangleSpec}"`,
      );
      continue;
    }
    const isVertexCh = (c) => tvChars.includes(c);
    const isSideCh = (s) => {
      const pts = splitPointNames(s);
      return pts.length === 2 && isVertexCh(pts[0]) && isVertexCh(pts[1]);
    };
    if (lineType === "perpendicular bisector") {
      if (specWords.length !== 1 || !isSideCh(specWords[0]))
        errors.push(
          `"line perpendicular bisector": expects a side (e.g., "KL") before "new"`,
        );
      if (newNames.length !== 2)
        errors.push(`"line perpendicular bisector": expects 2 new point names`);
    } else if (lineType === "angle bisector") {
      if (specWords.length !== 1 || !isVertexCh(specWords[0]))
        errors.push(`"line angle bisector": expects a vertex before "new"`);
      if (newNames.length !== 1)
        errors.push(`"line angle bisector": expects 1 new point name`);
    } else if (lineType === "median" || lineType === "altitude") {
      if (specWords.length !== 1 || !isVertexCh(specWords[0]))
        errors.push(`"line ${lineType}": expects a vertex before "new"`);
      if (newNames.length !== 1)
        errors.push(`"line ${lineType}": expects 1 new point name`);
    } else if (lineType === "midsegment") {
      if (
        specWords.length !== 2 ||
        !isSideCh(specWords[0]) ||
        !isSideCh(specWords[1])
      )
        errors.push(`"line midsegment": expects two sides before "new"`);
      if (newNames.length !== 2)
        errors.push(`"line midsegment": expects 2 new point names`);
    }
  }

  for (const { type, pts, style } of secondaryPolyFigureCmds) {
    if (style != null && !CIRCLE_STYLES.includes(style))
      errors.push(`"${type} ${pts.join("")}": unknown style "${style}" — use solid, dotted, dashed, thick, or none, optionally with a color (${COLORS.join(", ")})`);
    for (const p of pts) {
      if (!allKnownNames.has(p))
        errors.push(`"${type} ${pts.join("")}": unknown point "${p}"`);
    }
    if (new Set(pts).size !== pts.length)
      errors.push(`"${type} ${pts.join("")}": points must be distinct`);
  }

  for (const { fromPt, segPts, newName } of distanceCmds) {
    if (!allKnownNames.has(fromPt))
      errors.push(`"line distance": unknown point "${fromPt}"`);
    for (const p of segPts) {
      if (!allKnownNames.has(p))
        errors.push(`"line distance": unknown segment point "${p}"`);
    }
    if (!newName) errors.push(`"line distance": missing new point name`);
  }

  for (const { lineSpec, refPt, dist, newName } of linearPointCmds) {
    if (!allKnownNames.has(lineSpec[0]) || !allKnownNames.has(lineSpec[1]))
      errors.push(`"point ${lineSpec}": unknown line point(s)`);
    if (!allKnownNames.has(refPt))
      errors.push(
        `"point ${lineSpec} ${refPt}": unknown reference point "${refPt}"`,
      );
    if (isNaN(dist) || dist <= 0)
      errors.push(
        `"point ${lineSpec} ${refPt}": distance must be a positive number`,
      );
    if (!newName)
      errors.push(`"point ${lineSpec} ${refPt}": missing new point name`);
  }

  for (const { circleName, arcPts, style } of arcDrawCmds) {
    if (!circles.some((c) => c.name === circleName))
      errors.push(`"arc": unknown circle "${circleName}"`);
    if (
      arcPts.length !== 2 ||
      !allKnownNames.has(arcPts[0]) ||
      !allKnownNames.has(arcPts[1])
    )
      errors.push(`"arc": invalid points "${arcPts}"`);
    if (!["none", "dotted", "dashed", "solid", "thick"].includes(style))
      errors.push(
        `"arc": unknown style "${style}" — use solid, dotted, dashed, thick, or none, optionally with a color (${COLORS.join(", ")})`,
      );
  }

  for (const { pts } of cubeCmds) {
    if (new Set(pts).size !== 8)
      errors.push(`"cube": all 8 point names must be distinct`);
  }

  for (const { pts } of cuboidCmds) {
    if (new Set(pts).size !== 8)
      errors.push(`"cuboid": all 8 point names must be distinct`);
  }

  for (const { pts, internalD, triBase } of pyramidCmds) {
    const allPts = internalD ? [...pts, internalD] : pts;
    const expectedLen = triBase ? 4 : 5;
    if (new Set(allPts).size !== expectedLen)
      errors.push(`"pyramid ${triBase ? "tri" : "quad"}": all ${expectedLen} point names must be distinct`);
  }

  for (const { pts } of prismCmds) {
    if (new Set(pts).size !== 6) errors.push(`"prism tri": all 6 point names must be distinct`);
  }

  for (const { apexName, centerName, rimName } of coneCmds) {
    if (new Set([apexName, centerName, rimName]).size !== 3)
      errors.push(`"cone": apex, center, and rim point names must all be distinct`);
  }

  for (const { bottomCenter, bottomRim, topCenter, topRim } of cylinderCmds) {
    if (new Set([bottomCenter, bottomRim, topCenter, topRim]).size !== 4)
      errors.push(`"cylinder": all 4 point names (bottomCenter, bottomRim, topCenter, topRim) must be distinct`);
  }

  for (const { center, xName, yName, fromExisting, inscribe, fit } of sphereCmds) {
    if (new Set([center, xName, yName]).size !== 3)
      errors.push(`"sphere": center and the two rim point names must all be distinct (e.g. "sphere new O-OXY")`);
    else if (inscribe) {
      if (!cubeCmds.some((c) => c.pts.join(",") === inscribe.join(",")))
        errors.push(`"sphere ${fit} ${inscribe.join("")}": no cube with these points (e.g. "cube new ABCDA1B1C1D1")`);
    } else if (fromExisting) {
      const unknownPts = [center, xName].filter((n) => !allKnownNames.has(n));
      if (unknownPts.length)
        errors.push(`"sphere ${center}-${center}${xName}${yName}": unknown point(s) ${unknownPts.join(", ")} (use "sphere new ..." to create them)`);
    }
  }

  return { valid: errors.length === 0, errors };
}

function compile(content, size) {
  const {
    angle: rawAngle,
    side: rawSide,
    labelStr,
    triMode,
    triValues,
    triTransforms,
    vertexLabelCmds,
    angleLabelCmds,
    sideLabelCmds,
    arcLabelCmds,
    areaFillCmds,
    markCmds,
    lineCmds,
    pointCmds,
    circlePointCmds,
    intersectPointCmds,
    drawCmds,
    circleCmds,
    inscribedCircleCmds,
    circumscribedCircleCmds,
    tangentLineCmds,
    parallelPerpLineCmds,
    distanceCmds,
    linearPointCmds,
    secondaryPolyFigureCmds,
    arcDrawCmds,
    cubeCmds,
    cuboidCmds,
    pyramidCmds,
    prismCmds,
    coneCmds,
    cylinderCmds,
    sphereCmds,
    quadCircumCmds,
    hasTriangle,
    hasQuad,
    quadResult,
    hasParallels,
    parallelsResult,
  } = parseContent(content);
  const circles = allCircles(circleCmds, inscribedCircleCmds, circumscribedCircleCmds, cylinderCmds);

  // Labels map directly by position order. No mark = use DEFAULT_SPECIAL_POS.
  const labels = hasTriangle
    ? (parseLabels(labelStr) ?? [
        { label: "A", mod: "none" },
        { label: "B", mod: "none" },
        { label: "C", mod: "none" },
      ])
    : hasQuad
      ? (parseQuadLabels(quadResult.labelStr) ?? [
          { label: "A", mod: "none" },
          { label: "B", mod: "none" },
          { label: "C", mod: "none" },
          { label: "D", mod: "none" },
        ])
      : [];

  let positions;
  if (triMode) {
    const computed = computeTrianglePositions(
      triMode,
      triValues,
      triTransforms,
      size,
    );
    positions = computed ?? [
      { x: 0, y: 0, pos: "below left" },
      { x: 2.5, y: 4, pos: "above" },
      { x: 5, y: 0, pos: "below right" },
    ];
  } else if (hasTriangle) {
    const angle = rawAngle ?? "acute";
    const side = rawSide ?? "scalene";
    const markedIdx = labels.findIndex((v) => v.mod === "mark");
    const specialPos =
      markedIdx !== -1 ? markedIdx : (DEFAULT_SPECIAL_POS[side]?.[angle] ?? 0);
    const altSizeMap = COORDS_ALT[side]?.[angle]?.[specialPos];
    const { bx, by, cx, bPos } = (altSizeMap ?? COORDS[side][angle])[size];
    const rawPts = [
      { x: 0, y: 0, pos: "below left" },
      { x: bx, y: by, pos: bPos },
      { x: cx, y: 0, pos: "below right" },
    ];
    if (triTransforms.length > 0) {
      const transformed = applyTriTransforms(rawPts, triTransforms);
      const centX =
        (transformed[0].x + transformed[1].x + transformed[2].x) / 3;
      const centY =
        (transformed[0].y + transformed[1].y + transformed[2].y) / 3;
      positions = transformed.map((p) => ({
        x: p.x,
        y: p.y,
        pos: triLabelPos(p.x, p.y, centX, centY),
      }));
    } else {
      positions = rawPts;
    }
  } else if (hasQuad) {
    positions = quadResult.quadMode
      ? (computeQuadFreeformPositions(
          quadResult.quadMode,
          quadResult.quadValues,
          quadResult.quadTransforms,
          size,
        ) ?? [
          { x: 0, y: 0, pos: "below left" },
          { x: 0, y: 4, pos: "above left" },
          { x: 4, y: 4, pos: "above right" },
          { x: 4, y: 0, pos: "below right" },
        ])
      : computeQuadPositions(
          quadResult.quadType,
          quadResult.quadTransforms,
          size,
          quadResult.quadValues,
        );
  } else {
    positions = [];
  }

  // Effective TikZ scale factor for the shape — used to scale user-specified distances
  // (e.g. "point AB A 3 new X") so they stay in proportion at small/medium/large.
  let geoScale = 1.0;
  if (triMode) {
    // Congruence-rule triangle: scale = TRI_LONGEST_TARGET / longest raw side.
    const rawVerts = computeRawTriVerts(triMode, triValues);
    if (rawVerts) {
      const sides = [
        Math.hypot(rawVerts[1].x - rawVerts[0].x, rawVerts[1].y - rawVerts[0].y),
        Math.hypot(rawVerts[2].x - rawVerts[1].x, rawVerts[2].y - rawVerts[1].y),
        Math.hypot(rawVerts[0].x - rawVerts[2].x, rawVerts[0].y - rawVerts[2].y),
      ];
      const maxSide = Math.max(...sides);
      if (maxSide > 1e-10) geoScale = TRI_LONGEST_TARGET[size] / maxSide;
    }
  } else if (hasTriangle) {
    // Typed triangle (scalene/isosceles/equilateral): consistent per-size ratio.
    // Derived from COORDS table: small≈8/13, medium=1, large≈20/13.
    geoScale = { small: 8 / 13, medium: 1.0, large: 20 / 13 }[size];
  } else if (hasQuad) {
    if (quadResult.quadMode) {
      // Freeform quad: scale = QUAD_FREEFORM_TARGET / longest raw side.
      const rawVerts = computeRawQuadVerts(quadResult.quadMode, quadResult.quadValues);
      if (rawVerts) {
        const sides = [
          Math.hypot(rawVerts[1].x - rawVerts[0].x, rawVerts[1].y - rawVerts[0].y),
          Math.hypot(rawVerts[2].x - rawVerts[1].x, rawVerts[2].y - rawVerts[1].y),
          Math.hypot(rawVerts[3].x - rawVerts[2].x, rawVerts[3].y - rawVerts[2].y),
          Math.hypot(rawVerts[0].x - rawVerts[3].x, rawVerts[0].y - rawVerts[3].y),
        ];
        const maxSide = Math.max(...sides);
        if (maxSide > 1e-10) geoScale = QUAD_FREEFORM_TARGET[size] / maxSide;
      }
    } else {
      // Named quad type: flat scale factor.
      geoScale = QUAD_SCALE[size];
    }
  }

  // Shared size-scaled mark/arc constants (used by both angle labels and mark rendering).
  const arcBase = 0.35;
  const arcGap = 0.15;

  // Pre-resolve mark auto-counts so angle labels can look up the final arc count.
  let _segCtr = 0,
    _arcCtr = 0;
  const resolvedMarks = markCmds.map((cmd) => {
    if (cmd.type === "side" && cmd.ticks === null)
      return { ...cmd, ticks: ++_segCtr };
    if (cmd.type === "angle" && !cmd.isRight && cmd.arcs === null)
      return { ...cmd, arcs: ++_arcCtr };
    return cmd;
  });

  // Shape centroid + label offset for new points (shared by vertex labels & line rendering).
  const centX =
    positions.length > 0
      ? positions.reduce((s, p) => s + p.x, 0) / positions.length
      : 0;
  const centY =
    positions.length > 0
      ? positions.reduce((s, p) => s + p.y, 0) / positions.length
      : 0;
  const ptLblOff = { small: 0.18, medium: 0.25, large: 0.38 }[size];
  const ptCmdLblOff = { small: 0.27, medium: 0.37, large: 0.57 }[size];
  const pointCmdByName = Object.fromEntries(pointCmds.map((c) => [c.name, c]));
  const lookupPt = (name) => {
    const idx = labels.findIndex((v) => v.label === name);
    return idx !== -1 ? positions[idx] : (newPtsMap[name] ?? null);
  };
  const resolveAngleCoords = (spec) => {
    let vertLabel, adj1Label, adj2Label;
    if (spec.startsWith("angle ")) {
      vertLabel = spec.slice(6);
      const vertIdx = labels.findIndex((v) => v.label === vertLabel);
      if (vertIdx !== -1) {
        const others = labels.filter((v) => v.label !== vertLabel);
        if (others.length < 2) return null;
        [adj1Label, adj2Label] = [others[0].label, others[1].label];
      } else {
        // Non-triangle vertex: find two explicit draw segments through it.
        const segs = drawCmds.filter(
          (d) => d.pts[0] === vertLabel || d.pts[1] === vertLabel,
        );
        if (segs.length < 2) return null;
        adj1Label =
          segs[0].pts[0] === vertLabel ? segs[0].pts[1] : segs[0].pts[0];
        adj2Label =
          segs[1].pts[0] === vertLabel ? segs[1].pts[1] : segs[1].pts[0];
      }
    } else {
      [adj1Label, vertLabel, adj2Label] = splitPointNames(spec);
    }
    const vpt = lookupPt(vertLabel);
    const a1pt = lookupPt(adj1Label);
    const a2pt = lookupPt(adj2Label);
    if (!vpt || !a1pt || !a2pt) return null;
    return {
      vx: vpt.x,
      vy: vpt.y,
      a1x: a1pt.x,
      a1y: a1pt.y,
      a2x: a2pt.x,
      a2y: a2pt.y,
    };
  };

  // Pre-compute geometry for all line commands (positions of new points + segment endpoints).
  const newPtsMap = {};

  // Parallels: two horizontal parallel lines (AA1 bottom, BB1 top).
  // Points are centred symmetrically so each label appears roughly 1/4–1/3 from its line's edge,
  // not hard against the left boundary.  Formula: centre the whole figure at x=0:
  //   hw = half the named-segment width,  ho = half the parallelogram offset
  //   A  = (−hw − ho, 0)   A1 = (+hw − ho, 0)
  //   B  = (−hw + ho, h)   B1 = (+hw + ho, h)
  // The top segment is shifted right by `offset` relative to the bottom segment.
  if (hasParallels && parallelsResult.ptNames) {
    const s = QUAD_SCALE[size];
    const { ptNames, w, h, offset } = parallelsResult;
    const [pA, pA1, pB, pB1] = ptNames;
    const hw = (w * s) / 2;
    const ho = (offset * s) / 2;
    newPtsMap[pA]  = { x: -hw + ho, y: 0,       pos: "below left"  };
    newPtsMap[pA1] = { x:  hw + ho, y: 0,       pos: "below right" };
    newPtsMap[pB]  = { x: -hw - ho, y: h * s,   pos: "above left"  };
    newPtsMap[pB1] = { x:  hw - ho, y: h * s,   pos: "above right" };
  }

  // Triangle line constructions on any 3 known points (basis, solids, new points).
  // Re-computed once solids and later points are placed.
  const lineGeomOf = ({ lineType, triangleSpec, specWords, newNames }) => {
      const vp = {};
      const triPts = splitPointNames(triangleSpec);
      for (const ch of triPts) {
        const p = lookupPt(ch);
        if (p) vp[ch] = p;
      }
      if (triPts.some((ch) => !vp[ch])) return { p1: null, p2: null };
      let p1 = null,
        p2 = null;
      const pts = {};
      if (lineType === "perpendicular bisector") {
        const side = splitPointNames(specWords[0]);
        const A = vp[side[0]],
          B = vp[side[1]];
        const C =
          vp[
            splitPointNames(triangleSpec).find((c) => c !== side[0] && c !== side[1])
          ];
        const G = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        let dx = -(B.y - A.y),
          dy = B.x - A.x;
        if (dx * (C.x - G.x) + dy * (C.y - G.y) < 0) {
          dx = -dx;
          dy = -dy;
        }
        let H = null;
        for (const [Sa, Sb] of [
          [A, C],
          [B, C],
        ]) {
          const r = raySegIntersect(G.x, G.y, dx, dy, Sa.x, Sa.y, Sb.x, Sb.y);
          if (r && r.t > 1e-6 && r.s >= -1e-6 && r.s <= 1 + 1e-6) {
            H = { x: G.x + r.t * dx, y: G.y + r.t * dy };
            break;
          }
        }
        p1 = G;
        p2 = H;
        if (newNames[0]) pts[newNames[0]] = G;
        if (newNames[1] && H) pts[newNames[1]] = H;
      } else if (lineType === "angle bisector") {
        const V = vp[specWords[0]];
        const [oCh1, oCh2] = splitPointNames(triangleSpec)
          .filter((c) => c !== specWords[0]);
        const L = vp[oCh1],
          M = vp[oCh2];
        const dVL = Math.hypot(L.x - V.x, L.y - V.y),
          dVM = Math.hypot(M.x - V.x, M.y - V.y);
        const G = {
          x: L.x + (dVL / (dVL + dVM)) * (M.x - L.x),
          y: L.y + (dVL / (dVL + dVM)) * (M.y - L.y),
        };
        p1 = V;
        p2 = G;
        if (newNames[0]) pts[newNames[0]] = G;
      } else if (lineType === "median") {
        const V = vp[specWords[0]];
        const [oCh1, oCh2] = splitPointNames(triangleSpec)
          .filter((c) => c !== specWords[0]);
        const L = vp[oCh1],
          M = vp[oCh2];
        const G = { x: (L.x + M.x) / 2, y: (L.y + M.y) / 2 };
        p1 = V;
        p2 = G;
        if (newNames[0]) pts[newNames[0]] = G;
      } else if (lineType === "altitude") {
        const V = vp[specWords[0]];
        const [oCh1, oCh2] = splitPointNames(triangleSpec)
          .filter((c) => c !== specWords[0]);
        const L = vp[oCh1],
          M = vp[oCh2];
        const ex = M.x - L.x,
          ey = M.y - L.y;
        const t = ((V.x - L.x) * ex + (V.y - L.y) * ey) / (ex * ex + ey * ey);
        const G = { x: L.x + t * ex, y: L.y + t * ey };
        p1 = V;
        p2 = G;
        if (newNames[0]) pts[newNames[0]] = G;
      } else if (lineType === "midsegment") {
        const s1 = splitPointNames(specWords[0] ?? ""),
          s2 = splitPointNames(specWords[1] ?? "");
        const G = {
          x: (vp[s1[0]].x + vp[s1[1]].x) / 2,
          y: (vp[s1[0]].y + vp[s1[1]].y) / 2,
        };
        const H = {
          x: (vp[s2[0]].x + vp[s2[1]].x) / 2,
          y: (vp[s2[0]].y + vp[s2[1]].y) / 2,
        };
        p1 = G;
        p2 = H;
        if (newNames[0]) pts[newNames[0]] = G;
        if (newNames[1]) pts[newNames[1]] = H;
      }
      Object.assign(newPtsMap, pts);
      return { p1, p2 };
  };
  const lineGeoms = lineCmds.map(() => ({ p1: null, p2: null }));

  // ── Point placement ─────────────────────────────────────────────────────────
  // Every command that creates points is one step; steps run strictly in the
  // order the commands are written (basis shape first), so a command can use
  // any point defined above it. Within one command, steps keep the phase order
  // below (e.g. a cone's base circle before its apex).
  const circleR = { small: 1.5, medium: 2.0, large: 3.8 }[size];
  const cubeScale = { small: 2.46, medium: 4, large: 6.15 }[size];
  const sizeScale = cubeScale / 4; // 1.0 at medium; explicit solid dims are in medium units

  const getCircleR = (circleCmd) => {
    if (!circleCmd.fromExisting) return circleCmd.customRadius ?? circleR;
    const rPt = circleCmd.radiusPt ?? circleCmd.northPt;
    const cp = lookupPt(circleCmd.center),
      np = rPt ? lookupPt(rPt) : null;
    return cp && np ? Math.hypot(cp.x - np.x, cp.y - np.y) : circleR;
  };

  const placeCube = ({ pts, sideLen }) => {
    const cubeS  = sideLen ?? cubeScale;
    const cubeDX = cubeS * 0.5;
    const cubeDY = cubeS * 0.325;
    const [pA, pB, pC, pD, pA1, pB1, pC1, pD1] = pts;
    newPtsMap[pA]  = { x: 0,                 y: 0,                pos: "below left"  };
    newPtsMap[pB]  = { x: cubeDX,            y: cubeDY,           pos: "below"       };
    newPtsMap[pC]  = { x: cubeS + cubeDX,    y: cubeDY,           pos: "below right" };
    newPtsMap[pD]  = { x: cubeS,             y: 0,                pos: "below right" };
    newPtsMap[pA1] = { x: 0,                 y: cubeS,            pos: "above left"  };
    newPtsMap[pB1] = { x: cubeDX,            y: cubeS + cubeDY,   pos: "above left"  };
    newPtsMap[pC1] = { x: cubeS + cubeDX,    y: cubeS + cubeDY,   pos: "above right" };
    newPtsMap[pD1] = { x: cubeS,             y: cubeS,            pos: "above"       };
  };

  const placePyramid = ({ pts, internalD, baseLen, height, isRight, triBase, rotCount }) => {
    const [pS, pA, pB, pC] = pts;
    if (triBase) {
      const L = baseLen != null ? baseLen * sizeScale : cubeScale * 1.75;
      const H = height  != null ? height  * sizeScale : cubeScale * 1.5;
      const { A, B, C } = triBaseLayout(L, rotCount);
      newPtsMap[pA] = A;
      newPtsMap[pB] = B;
      newPtsMap[pC] = C;
      newPtsMap[pS] = { x: (A.x + B.x + C.x) / 3, y: H, pos: "above" }; // above base centroid
    } else {
      const L = baseLen != null ? baseLen * sizeScale : cubeScale;
      const H = height  != null ? height  * sizeScale : cubeScale;
      const dX = L * 0.5;
      const dY = L * 0.325;
      // Clockwise base (y-up): A(front-left) → B(back-left) → C(back-right) → D(front-right)
      newPtsMap[pA]        = { x: 0,      y: 0,   pos: "below left"  };
      newPtsMap[pB]        = { x: dX,     y: dY,  pos: "left"        };
      newPtsMap[pC]        = { x: L + dX, y: dY,  pos: "right"       };
      newPtsMap[internalD] = { x: L,      y: 0,   pos: "below right" };
      newPtsMap[pS]        = isRight
        ? { x: dX,              y: dY + H,     pos: "above left" }
        : { x: (L + dX) / 2,   y: dY / 2 + H, pos: "above"      };
    }
    // Implicit base center O (centroid of the base; foot of the height for regular pyramids),
    // unless the pyramid itself uses the name O. Later "new O" commands override it.
    const base = triBase ? [pA, pB, pC] : [pA, pB, pC, internalD];
    if (!base.includes(PYRAMID_CENTER) && pS !== PYRAMID_CENTER) {
      const bp = base.map((n) => newPtsMap[n]);
      newPtsMap[PYRAMID_CENTER] = {
        x: bp.reduce((t, p) => t + p.x, 0) / bp.length,
        y: bp.reduce((t, p) => t + p.y, 0) / bp.length,
        pos: "below",
      };
    }
  };

  // Triangular prism: pyramid-tri base ABC copied up by H to A1B1C1; implicit centers
  // O (base centroid) and O1 (top centroid) unless the prism itself uses those names.
  const prismHeight = ({ height }) => (height != null ? height * sizeScale : cubeScale * 1.5);
  const placePrism = (cmd) => {
    const { pts, baseLen, rotCount } = cmd;
    const L = baseLen != null ? baseLen * sizeScale : cubeScale * 1.75;
    const H = prismHeight(cmd);
    const [pA, pB, pC, pA1, pB1, pC1] = pts;
    const base = triBaseLayout(L, rotCount);
    const topPos = rotCount === 1
      ? { A: "above left", B: "above", C: "above right" }
      : { A: "below right", B: "above left", C: "above right" };
    newPtsMap[pA] = base.A;
    newPtsMap[pB] = base.B;
    newPtsMap[pC] = base.C;
    newPtsMap[pA1] = { x: base.A.x, y: base.A.y + H, pos: topPos.A };
    newPtsMap[pB1] = { x: base.B.x, y: base.B.y + H, pos: topPos.B };
    newPtsMap[pC1] = { x: base.C.x, y: base.C.y + H, pos: topPos.C };
    const cx = (base.A.x + base.B.x + base.C.x) / 3;
    const cy = (base.A.y + base.B.y + base.C.y) / 3;
    if (!pts.includes(PYRAMID_CENTER)) newPtsMap[PYRAMID_CENTER] = { x: cx, y: cy, pos: "below" };
    if (!pts.includes(PRISM_TOP_CENTER)) newPtsMap[PRISM_TOP_CENTER] = { x: cx, y: cy + H, pos: "above" };
  };

  const placeCuboid = ({ pts, L, W, H }) => {
    const [pA, pB, pC, pD, pA1, pB1, pC1, pD1] = pts;
    const dX = W / 2;
    const dY = 1.3 * W / 4;
    newPtsMap[pA]  = { x: 0,       y: 0,        pos: "below left"  };
    newPtsMap[pB]  = { x: dX,      y: dY,       pos: "below"       };
    newPtsMap[pC]  = { x: L + dX,  y: dY,       pos: "below right" };
    newPtsMap[pD]  = { x: L,       y: 0,        pos: "below right" };
    newPtsMap[pA1] = { x: 0,       y: H,        pos: "above left"  };
    newPtsMap[pB1] = { x: dX,      y: H + dY,   pos: "above left"  };
    newPtsMap[pC1] = { x: L + dX,  y: H + dY,   pos: "above right" };
    newPtsMap[pD1] = { x: L,       y: H,        pos: "above"       };
  };

  // Point dividing a segment in a ratio ("point AB 1:2 new K").
  const placeRatioPoint = ({ sideSpec, ratioStr, name }) => {
    const [r1, r2] = ratioStr.split(":").map(Number);
    const t = r1 / (r1 + r2);
    const [sp0, sp1] = splitPointNames(sideSpec);
    const p1 = lookupPt(sp0);
    const p2 = lookupPt(sp1);
    if (p1 && p2) {
      newPtsMap[name] = {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y),
      };
    }
  };

  const placeCircle = ({ center, northPt, fromExisting, customRadius }) => {
    if (fromExisting) {
      // Points already exist; tag northPt with originX/originY for arc detection.
      const cp = lookupPt(center);
      const np = northPt ? lookupPt(northPt) : null;
      if (cp && np && !newPtsMap[northPt])
        newPtsMap[northPt] = { ...np, originX: cp.x, originY: cp.y };
      else if (cp && np)
        newPtsMap[northPt] = {
          ...newPtsMap[northPt],
          originX: cp.x,
          originY: cp.y,
        };
    } else {
      const R = customRadius ?? circleR;
      newPtsMap[center] = { x: 0, y: 0, pos: "below" };
      if (northPt)
        newPtsMap[northPt] = {
          x: R,
          y: 0,
          originX: 0,
          originY: 0,
          pos: "right",
        };
    }
  };

  // Cone: apex (S) and tangent-touch points (T1 right, T2 left).
  const placeCone = ({ apexName, internalT1, internalT2, circleName, customRadius: coneR, customHeight: coneH }) => {
    const circleCmd = circleCmds.find((c) => c.name === circleName);
    if (!circleCmd) return;
    const cx = 0, cy = 0; // cone center is always at origin (standalone shape)
    const R = coneR ?? circleR;
    const hScale = 0.5;
    const Ry = R * hScale;
    // S = apex above center
    const apexY = coneH != null ? cy + coneH : cy + Ry + R * 1.5;
    newPtsMap[apexName] = { x: cx, y: apexY, pos: "above" };
    const h = apexY - cy; // apex height above center
    // Tangent-touch points from S=(cx, apexY) to the ellipse (x/R)²+(y/Ry)²=1:
    //   y_t = Ry² / h,  x_t = R · √(1 − (Ry/h)²)
    // Falls back to exact rim points when h ≤ Ry (degenerate — apex inside ellipse height).
    let xt, yt;
    if (h > Ry + 1e-10) {
      yt = cy + (Ry * Ry) / h;
      xt = R * Math.sqrt(1 - (Ry / h) * (Ry / h));
    } else {
      yt = cy;
      xt = R;
    }
    newPtsMap[internalT1] = { x: cx + xt, y: yt, originX: cx, originY: cy };
    newPtsMap[internalT2] = { x: cx - xt, y: yt, originX: cx, originY: cy };
  };

  // Cylinder: all 6 points (bottom center/rim/left, top center/rim/left).
  const placeCylinder = ({ bottomCenter, bottomRim, topCenter, topRim, internalBL, internalTL, customRadius: cylR, customHeight: cylH }) => {
    const R = cylR ?? circleR;
    const H = cylH ?? R * 2;
    newPtsMap[bottomCenter] = { x: 0, y: 0,  pos: "below" };
    newPtsMap[bottomRim]    = { x: R, y: 0,  originX: 0, originY: 0, pos: "right" };
    newPtsMap[internalBL]   = { x: -R, y: 0, originX: 0, originY: 0 };
    newPtsMap[topCenter] = { x: 0,  y: H, pos: "above" };
    newPtsMap[topRim]    = { x: R,  y: H, originX: 0, originY: H, pos: "right" };
    newPtsMap[internalTL] = { x: -R, y: H, originX: 0, originY: H };
  };

  // Sphere: X and Y share the rightmost point (labels split above/below);
  // hidden left/right points split the equator into back (dashed) and front.
  const placeSphere = ({ center, xName, yName, internalL, internalR, customRadius: sphR, fromExisting, inscribe, fit }) => {
    if (!fromExisting) {
      const R = sphR ?? circleR;
      newPtsMap[center] = { x: 0, y: 0, pos: "below" };
      newPtsMap[xName] = { x: R, y: 0, originX: 0, originY: 0, hScale: 1, pos: "above right" };
      newPtsMap[yName] = { x: R, y: 0, originX: 0, originY: 0, hScale: SPHERE_EQUATOR_SCALE, pos: "below right" };
      newPtsMap[internalL] = { x: -R, y: 0, originX: 0, originY: 0 };
      newPtsMap[internalR] = { x: R, y: 0, originX: 0, originY: 0 };
      return;
    }
    if (inscribe) {
      // Cube ABCDA1B1C1D1: center = mid A–C1; inscribe touches face DCC1D1 at its center.
      const A = lookupPt(inscribe[0]),
        D = lookupPt(inscribe[3]),
        C1 = lookupPt(inscribe[6]);
      if (!A || !D || !C1) return;
      const O = { x: (A.x + C1.x) / 2, y: (A.y + C1.y) / 2 };
      newPtsMap[center] = { ...O, pos: "above right" };
      if (fit === "circumscribe") {
        // Through all 8 vertices: radius |OC1|, X at 0° (Y gets created there too).
        const R = Math.hypot(C1.x - O.x, C1.y - O.y);
        newPtsMap[xName] = { x: O.x + R, y: O.y, originX: O.x, originY: O.y, hScale: 1, pos: "below right" };
      } else {
        newPtsMap[xName] = { x: (D.x + C1.x) / 2, y: (D.y + C1.y) / 2, pos: "above right" };
      }
    }
    const cp = lookupPt(center),
      xp = lookupPt(xName);
    if (!cp || !xp) return;
    const R = Math.hypot(xp.x - cp.x, xp.y - cp.y);
    const o = { originX: cp.x, originY: cp.y };
    newPtsMap[internalL] = { x: cp.x - R, y: cp.y, ...o };
    newPtsMap[internalR] = { x: cp.x + R, y: cp.y, ...o };
    // Y: keep an existing point; otherwise create it at the right end.
    if (!lookupPt(yName))
      newPtsMap[yName] = { x: cp.x + R, y: cp.y, ...o, hScale: SPHERE_EQUATOR_SCALE, pos: "below right" };
  };

  // Inscribed and circumscribed circles: geometry from the triangle's positions.
  const computedCircleGeoms = [];
  const triPts = (triSpec) => {
    const ps = splitPointNames(triSpec).map(lookupPt);
    return ps.length === 3 && ps.every(Boolean) ? ps : null;
  };
  const placeInscribed = ({ triSpec, center, northPt, touchNames, style, color, circleName }) => {
    const tp = triPts(triSpec);
    if (!tp) return;
    const [A, B, C] = tp;
    const a = Math.hypot(C.x - B.x, C.y - B.y);
    const b = Math.hypot(A.x - C.x, A.y - C.y);
    const c2 = Math.hypot(B.x - A.x, B.y - A.y);
    const s = (a + b + c2) / 2;
    const area =
      Math.abs((B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y)) / 2;
    const r = area / s;
    const cx = (a * A.x + b * B.x + c2 * C.x) / (a + b + c2);
    const cy = (a * A.y + b * B.y + c2 * C.y) / (a + b + c2);
    const tcx = (A.x + B.x + C.x) / 3,
      tcy = (A.y + B.y + C.y) / 3;
    newPtsMap[center] = { x: cx, y: cy, pos: triLabelPos(cx, cy, tcx, tcy) };
    if (northPt)
      newPtsMap[northPt] = { x: cx + r, y: cy, originX: cx, originY: cy, pos: "right" };
    if (touchNames.length >= 3) {
      // touch on BC (side a): from B, distance s-b
      const tBC = (s - b) / a;
      newPtsMap[touchNames[0]] = {
        x: B.x + tBC * (C.x - B.x), y: B.y + tBC * (C.y - B.y), originX: cx, originY: cy,
      };
      // touch on CA (side b): from C, distance s-c2
      const tCA = (s - c2) / b;
      newPtsMap[touchNames[1]] = {
        x: C.x + tCA * (A.x - C.x), y: C.y + tCA * (A.y - C.y), originX: cx, originY: cy,
      };
      // touch on AB (side c): from A, distance s-a
      const tAB = (s - a) / c2;
      newPtsMap[touchNames[2]] = {
        x: A.x + tAB * (B.x - A.x), y: A.y + tAB * (B.y - A.y), originX: cx, originY: cy,
      };
    }
    computedCircleGeoms.push({ cx, cy, r, style, color, circleName });
  };
  const placeCircumscribed = ({ triSpec, center, northPt, style, color, circleName }) => {
    const tp = triPts(triSpec);
    if (!tp) return;
    const [A, B, C] = tp;
    const ax = B.x - A.x,
      ay = B.y - A.y;
    const bx = C.x - A.x,
      by = C.y - A.y;
    const D = 2 * (ax * by - ay * bx);
    if (Math.abs(D) < 1e-10) return;
    const ux = (by * (ax * ax + ay * ay) - ay * (bx * bx + by * by)) / D;
    const uy = (ax * (bx * bx + by * by) - bx * (ax * ax + ay * ay)) / D;
    const cx = A.x + ux,
      cy = A.y + uy;
    const r = Math.hypot(A.x - cx, A.y - cy);
    const tcx = (A.x + B.x + C.x) / 3,
      tcy = (A.y + B.y + C.y) / 3;
    newPtsMap[center] = { x: cx, y: cy, pos: triLabelPos(cx, cy, tcx, tcy) };
    if (northPt)
      newPtsMap[northPt] = { x: cx + r, y: cy, originX: cx, originY: cy, pos: "right" };
    computedCircleGeoms.push({ cx, cy, r, style, color, circleName });
  };

  // Point on a circle at an angle ("point O-OX 40 new K").
  const placeCirclePoint = ({ circleName, angleStr, name }) => {
    const circleCmd = circles.find((c) => c.name === circleName);
    if (!circleCmd) return;
    const center = lookupPt(circleCmd.center);
    if (!center) return;
    const R = getCircleR(circleCmd);
    const hScale = circleCmd.hScale ?? 1;
    const rad = (parseFloat(angleStr) * Math.PI) / 180;
    newPtsMap[name] = {
      x: center.x + R * Math.cos(rad),
      y: center.y + R * hScale * Math.sin(rad),
      originX: center.x,
      originY: center.y,
      hScale,
    };
  };

  // Quadrilateral circumscribed around a circle: vertices = intersections of
  // neighbouring tangents; A = bottom-left vertex, then clockwise (like the basis quad).
  const placeQuadCircum = ({ circleName, angles, pts, touchNames }) => {
    const circleCmd = circles.find((c) => c.name === circleName);
    if (!circleCmd) return;
    const c = lookupPt(circleCmd.center);
    if (!c) return;
    const R = getCircleR(circleCmd);
    const t = angles.map((a) => ((a % 360) + 360) % 360).sort((a, b) => a - b);
    // vertex k lies between tangents t[k] and t[k+1]
    const verts = t.map((a, k) => {
      const b = k === 3 ? t[0] + 360 : t[k + 1];
      const mid = (a + b) / 2, d = R / Math.cos(((b - a) / 2) * Math.PI / 180);
      return { ang: mid % 360, x: c.x + d * Math.cos(mid * Math.PI / 180), y: c.y + d * Math.sin(mid * Math.PI / 180), k };
    });
    const angDist = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    const start = verts.reduce((best, v) => (angDist(v.ang, 225) < angDist(best.ang, 225) ? v : best)).k;
    const ordered = [0, 1, 2, 3].map((j) => verts[(start - j + 4) % 4]); // clockwise
    ordered.forEach((v, j) => {
      newPtsMap[pts[j]] = { x: v.x, y: v.y, pos: triLabelPos(v.x, v.y, c.x, c.y) };
      // side from this vertex to the next one (clockwise) touches the circle at tangent t[v.k]
      if (touchNames[j]) {
        const a = (t[v.k] * Math.PI) / 180;
        const x = c.x + R * Math.cos(a), y = c.y + R * Math.sin(a);
        newPtsMap[touchNames[j]] = { x, y, originX: c.x, originY: c.y, pos: triLabelPos(x, y, c.x, c.y) };
      }
    });
  };

  // Foot of the perpendicular ("line distance C AB new K").
  const placeDistanceFoot = ({ fromPt, segPts, newName }) => {
    const C = lookupPt(fromPt);
    const L = lookupPt(segPts[0]);
    const M = lookupPt(segPts[1]);
    if (!C || !L || !M) return;
    const ex = M.x - L.x, ey = M.y - L.y;
    const len2 = ex * ex + ey * ey;
    if (len2 < 1e-12) return;
    const t = ((C.x - L.x) * ex + (C.y - L.y) * ey) / len2;
    newPtsMap[newName] = { x: L.x + t * ex, y: L.y + t * ey };
  };

  // Point on a line at a given distance from a reference point.
  // dist is specified in medium-scale units; multiply by geoScale to match rendered size.
  const placeLinearPoint = ({ lineSpec, refPt, dist, left, newName }) => {
    const A = lookupPt(lineSpec[0]);
    const B = lookupPt(lineSpec[1]);
    const R = lookupPt(refPt);
    if (!A || !B || !R) return;
    const ex = B.x - A.x, ey = B.y - A.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-10) return;
    const ux = ex / len, uy = ey / len;
    const sign = left ? -1 : 1;
    const scaledDist = dist * geoScale;
    newPtsMap[newName] = {
      x: R.x + sign * scaledDist * ux,
      y: R.y + sign * scaledDist * uy,
    };
  };

  // Parallel / perpendicular lines: place the second point D on the derived line through C.
  const placeParPerp = ({ lineKind, refSegNames, throughPt, newName }) => {
    const pA = lookupPt(refSegNames[0]);
    const pB = lookupPt(refSegNames[1]);
    const pC = lookupPt(throughPt);
    if (!pA || !pB || !pC) return;
    const dx = pB.x - pA.x, dy = pB.y - pA.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-10) return;
    const ux = dx / len, uy = dy / len;
    // Direction of the new line: same as AB for parallel, perpendicular for perpendicular.
    const dirX = lineKind === "parallel" ? ux : -uy;
    const dirY = lineKind === "parallel" ? uy :  ux;
    newPtsMap[newName] = {
      x: pC.x + dirX * circleR,
      y: pC.y + dirY * circleR,
    };
  };

  // Tangent line: place new point B along the tangent at the given circle/ellipse point.
  const placeTangent = ({ circleName, pointName, newName }) => {
    const circleCmd = circles.find((c) => c.name === circleName);
    if (!circleCmd) return;
    const center = lookupPt(circleCmd.center);
    const pt = lookupPt(pointName);
    if (!center || !pt) return;
    const hScale = circleCmd.hScale ?? 1;
    const rdx = pt.x - center.x,
      rdy = pt.y - center.y;
    // Ellipse tangent at (rdx, rdy) with semi-axes (R, R·hScale):
    // parametric derivative = (-a·sinθ, b·cosθ) = (-rdy/hScale, rdx·hScale)
    const tx_raw = -rdy / hScale,
      ty_raw = rdx * hScale;
    const tlen = Math.hypot(tx_raw, ty_raw);
    if (tlen < 1e-10) return;
    const tx = tx_raw / tlen,
      ty = ty_raw / tlen;
    const bOff = circleR * 0.7;
    newPtsMap[newName] = {
      x: pt.x + bOff * tx,
      y: pt.y + bOff * ty,
      originX: center.x,
      originY: center.y,
    };
  };

  // Line-line intersection ("point AB intersect CD new K").
  const placeIntersection = ({ spec1, spec2, name }) => {
    const p1 = lookupPt(spec1[0]),
      p2 = lookupPt(spec1[1]);
    const p3 = lookupPt(spec2[0]),
      p4 = lookupPt(spec2[1]);
    if (!p1 || !p2 || !p3 || !p4) return;
    const ex = p2.x - p1.x,
      ey = p2.y - p1.y;
    const fx = p4.x - p3.x,
      fy = p4.y - p3.y;
    const det = ey * fx - ex * fy;
    if (Math.abs(det) < 1e-10) return; // parallel
    const gx = p3.x - p1.x,
      gy = p3.y - p1.y;
    const t = (gy * fx - gx * fy) / det;
    newPtsMap[name] = { x: p1.x + t * ex, y: p1.y + t * ey };
  };

  // Phase order inside one command (several arrays can hold entries of the same line).
  const placementSteps = [
    [lineCmds, (c, i) => (lineGeoms[i] = lineGeomOf(c))],
    [cubeCmds, placeCube],
    [pyramidCmds, placePyramid],
    [prismCmds, placePrism],
    [cuboidCmds, placeCuboid],
    [pointCmds, placeRatioPoint],
    [circleCmds, placeCircle],
    [coneCmds, placeCone],
    [cylinderCmds, placeCylinder],
    [sphereCmds, placeSphere],
    [inscribedCircleCmds, placeInscribed],
    [circumscribedCircleCmds, placeCircumscribed],
    [circlePointCmds, placeCirclePoint],
    [quadCircumCmds, placeQuadCircum],
    [distanceCmds, placeDistanceFoot],
    [linearPointCmds, placeLinearPoint],
    [parallelPerpLineCmds, placeParPerp],
    [tangentLineCmds, placeTangent],
    [intersectPointCmds, placeIntersection],
  ].flatMap(([cmds, place], phase) =>
    cmds.map((c, i) => ({ src: c.src ?? -1, phase, run: () => place(c, i) })),
  );
  placementSteps.sort((a, b) => a.src - b.src || a.phase - b.phase);
  for (const step of placementSteps) step.run();

  // Solids → edge draw commands (after placement; order kept for stable output).
  for (const { apexName, internalT1, internalT2 } of coneCmds) {
    drawCmds.push({ drawType: "segment", pts: [apexName, internalT1], lineStyle: null });
    drawCmds.push({ drawType: "segment", pts: [apexName, internalT2], lineStyle: null });
  }
  for (const { bottomRim, topRim, internalBL, internalTL } of cylinderCmds) {
    drawCmds.push({ drawType: "segment", pts: [bottomRim, topRim],   lineStyle: null });
    drawCmds.push({ drawType: "segment", pts: [internalBL, internalTL], lineStyle: null });
  }
  for (const { pts, internalD, triBase, rotCount } of pyramidCmds) {
    const [pS, pA, pB, pC] = pts;
    const seg = (a, b, dashed = false) =>
      drawCmds.push({ drawType: "segment", pts: [a, b], lineStyle: dashed ? "dashed" : null });
    if (triBase) {
      if (rotCount === 1) {
        seg(pA, pB, true);  seg(pB, pC, true);  seg(pC, pA);
        seg(pC, pS);        seg(pA, pS);         seg(pB, pS, true);
      } else {
        // default and >>rot >>rot
        seg(pC, pA);        seg(pA, pB);         seg(pB, pC, true);
        seg(pC, pS);        seg(pA, pS);         seg(pB, pS);
      }
    } else {
      const pD = internalD;
      // Clockwise base ABCD (y-up): A(front-left), B(back-left), C(back-right), D(front-right)
      seg(pA, pS);        seg(pD, pS);        seg(pC, pS);        // solid laterals A,D,C
      seg(pA, pD);        seg(pD, pC);                            // solid front and right base
      seg(pB, pS, true);  seg(pA, pB, true);  seg(pB, pC, true); // dashed: B lateral + B base edges
    }
  }
  for (const { pts, rotCount } of prismCmds) {
    const [pA, pB, pC, pA1, pB1, pC1] = pts;
    const seg = (a, b, dashed = false) =>
      drawCmds.push({ drawType: "segment", pts: [a, b], lineStyle: dashed ? "dashed" : null });
    seg(pA1, pB1); seg(pB1, pC1); seg(pC1, pA1); // top face: always visible
    seg(pA, pA1);  seg(pC, pC1);  seg(pC, pA);
    if (rotCount === 1) {
      // B is the back vertex: its base edges and vertical edge are hidden
      seg(pA, pB, true); seg(pB, pC, true); seg(pB, pB1, true);
    } else {
      // BC is the hidden back edge of the base
      seg(pA, pB); seg(pB, pB1); seg(pB, pC, true);
    }
  }


  // Bounding box of all content, used to clip full-line draw commands.
  const bbMargin = { small: 0.5, medium: 0.8, large: 1.2 }[size];
  const bbPts = [
    ...(hasTriangle || hasQuad ? positions : []),
    ...Object.values(newPtsMap),
  ];
  for (const circleCmd of circleCmds) {
    const cp = lookupPt(circleCmd.center);
    if (cp) {
      const R = getCircleR(circleCmd);
      bbPts.push({ x: cp.x - R, y: cp.y });
      bbPts.push({ x: cp.x + R, y: cp.y });
      bbPts.push({ x: cp.x, y: cp.y - R });
      bbPts.push({ x: cp.x, y: cp.y + R });
    }
  }
  for (const { cx, cy, r } of computedCircleGeoms) {
    bbPts.push({ x: cx - r, y: cy });
    bbPts.push({ x: cx + r, y: cy });
    bbPts.push({ x: cx, y: cy - r });
    bbPts.push({ x: cx, y: cy + r });
  }
  let bbMinX = Infinity,
    bbMaxX = -Infinity,
    bbMinY = Infinity,
    bbMaxY = -Infinity;
  for (const { x, y } of bbPts) {
    if (x < bbMinX) bbMinX = x;
    if (x > bbMaxX) bbMaxX = x;
    if (y < bbMinY) bbMinY = y;
    if (y > bbMaxY) bbMaxY = y;
  }
  const bbX0 = bbMinX - bbMargin,
    bbX1 = bbMaxX + bbMargin;
  const bbY0 = bbMinY - bbMargin,
    bbY1 = bbMaxY + bbMargin;

  // Returns per-edge arc direction: "cw", "ccw", or null (=shorter arc) for non-arc edges.
  const resolveAreaArcDirs = (pts) => {
    const n = pts.length;
    const isArcEdge = (i) => {
      const na = pts[i],
        nb = pts[(i + 1) % n];
      const curr = lookupPt(na),
        next = lookupPt(nb);
      if (!curr || !next) return false;
      const hasExplicit =
        drawCmds.some(
          (d) =>
            (d.drawType === "segment" ||
              d.drawType === "line" ||
              d.drawType === "ray") &&
            ((d.pts[0] === na && d.pts[1] === nb) ||
              (d.pts[0] === nb && d.pts[1] === na)),
        ) || isPolygonSide(na, nb);
      return (
        !hasExplicit &&
        curr.originX !== undefined &&
        next.originX !== undefined &&
        Math.abs(curr.originX - next.originX) < 1e-6 &&
        Math.abs(curr.originY - next.originY) < 1e-6
      );
    };
    const arcEdge = Array.from({ length: n }, (_, i) => isArcEdge(i));
    const dirs = new Array(n).fill(null);
    const visited = new Array(n).fill(false);
    for (let start = 0; start < n; start++) {
      if (!arcEdge[start] || visited[start]) continue;
      let len = 0;
      while (
        arcEdge[(start + len) % n] &&
        !visited[(start + len) % n] &&
        len < n
      )
        len++;
      if (len < 2) {
        visited[start] = true;
        continue;
      }
      // Points in run: pts[start..start+len]
      const runPts = Array.from({ length: len + 1 }, (_, k) =>
        lookupPt(pts[(start + k) % n]),
      );
      const p0 = runPts[0];
      const ox = p0.originX,
        oy = p0.originY;
      const a0 = (Math.atan2(p0.y - oy, p0.x - ox) * 180) / Math.PI;
      const relCCW = runPts.map(
        (p) =>
          ((((Math.atan2(p.y - oy, p.x - ox) * 180) / Math.PI - a0) % 360) +
            360) %
          360,
      );
      const relCW = runPts.map(
        (p) =>
          (((a0 - (Math.atan2(p.y - oy, p.x - ox) * 180) / Math.PI) % 360) +
            360) %
          360,
      );
      const isCCW = relCCW.every((v, i) => i === 0 || v >= relCCW[i - 1]);
      const isCW = relCW.every((v, i) => i === 0 || v >= relCW[i - 1]);
      const dir = isCCW ? "ccw" : isCW ? "cw" : null;
      for (let k = 0; k < len; k++) {
        dirs[(start + k) % n] = dir;
        visited[(start + k) % n] = true;
      }
    }
    return dirs;
  };

  // Vertical squash (hScale) of the circle/ellipse a point lies on: cone, cylinder and
  // sphere-equator bases are ellipses (hScale 0.5 / equator scale), plain circles are 1.
  const originHScale = (pt) => {
    if (pt.hScale != null) return pt.hScale; // set where the point is created on a known curve
    for (const c of circles) {
      const h = c.hScale ?? 1;
      if (h === 1) continue;
      const cp = lookupPt(c.center);
      if (!cp || Math.abs(cp.x - pt.originX) > 1e-6 || Math.abs(cp.y - pt.originY) > 1e-6) continue;
      const R = getCircleR(c);
      const dx = (pt.x - cp.x) / R, dy = (pt.y - cp.y) / (R * h);
      if (Math.abs(dx * dx + dy * dy - 1) < 1e-3) return h;
    }
    return 1;
  };

  // Arc from curr to next around their common origin. Angles are parametric
  // (x = cx + R cos t, y = cy + Ry sin t), matching TikZ's elliptical "arc".
  const arcAngles = (curr, next, dir) => {
    const cx = curr.originX,
      cy = curr.originY;
    const h = originHScale(curr);
    const R = Math.hypot(curr.x - cx, (curr.y - cy) / h);
    const Ry = R * h;
    let angA = (Math.atan2((curr.y - cy) / h, curr.x - cx) * 180) / Math.PI;
    let angB = (Math.atan2((next.y - cy) / h, next.x - cx) * 180) / Math.PI;
    if (curr === next) {
      // Same point twice ("area XX"): the whole circle/ellipse.
      angB = angA + 360;
    } else if (dir === "ccw") {
      while (angB <= angA) angB += 360;
    } else if (dir === "cw") {
      while (angB >= angA) angB -= 360;
    } else {
      while (angB < angA) angB += 360;
      if (angB - angA > 180) angB -= 360;
    }
    return { angA, angB, cx, cy, R, Ry };
  };

  // True when na-nb is a side of a drawn triangle/quadrilateral (main or from existing points),
  // so an area follows the straight side instead of a circle arc between the two points.
  const polygonPtLists = [
    ...(hasTriangle || hasQuad ? [labels.map((v) => v.label)] : []),
    ...secondaryPolyFigureCmds.map((c) => c.pts),
  ];
  const isPolygonSide = (na, nb) =>
    polygonPtLists.some((ps) =>
      ps.some((p, k) => {
        const q = ps[(k + 1) % ps.length];
        return (p === na && q === nb) || (p === nb && q === na);
      }),
    );

  // "area XX" / "area XYY": repeated neighbours are one point (a lone point = whole circle).
  const dedupeAreaPts = (pts) => {
    const out = pts.filter((p, k) => p !== pts[(k + 1) % pts.length]);
    return out.length ? out : pts.slice(0, 1);
  };

  const buildAreaPath = (rawPts) => {
    const pts = dedupeAreaPts(rawPts);
    const first = lookupPt(pts[0]);
    if (!first) return null;
    const n = pts.length;
    const dirs = resolveAreaArcDirs(pts);
    let path = `(${f(first.x)},${f(first.y)})`;
    for (let i = 0; i < n; i++) {
      const curr = lookupPt(pts[i]);
      const next = lookupPt(pts[(i + 1) % n]);
      if (!curr || !next) continue;
      const na = pts[i],
        nb = pts[(i + 1) % n];
      const hasExplicit =
        drawCmds.some(
          (d) =>
            (d.drawType === "segment" ||
              d.drawType === "line" ||
              d.drawType === "ray") &&
            ((d.pts[0] === na && d.pts[1] === nb) ||
              (d.pts[0] === nb && d.pts[1] === na)),
        ) || isPolygonSide(na, nb);
      const isArcEdge =
        !hasExplicit &&
        curr.originX !== undefined &&
        next.originX !== undefined &&
        Math.abs(curr.originX - next.originX) < 1e-6 &&
        Math.abs(curr.originY - next.originY) < 1e-6;
      if (isArcEdge) {
        const { angA, angB, R, Ry } = arcAngles(curr, next, dirs[i]);
        path +=
          Math.abs(Ry - R) < 1e-9
            ? ` arc (${f(angA)}:${f(angB)}:${f(R)})`
            : ` arc (${f(angA)}:${f(angB)}:${f(R)} and ${f(Ry)})`;
      } else if (i === n - 1) {
        path += ` -- cycle`;
      } else {
        path += ` -- (${f(next.x)},${f(next.y)})`;
      }
    }
    if (!path.endsWith("cycle")) path += ` -- cycle`;
    return path;
  };

  const buildFillLines = () => {
    const out = [];
    for (const { pts, style, color } of areaFillCmds) {
      if (pts.length < 2 || style === "none") continue;
      const path = buildAreaPath(pts);
      if (!path) continue;
      out.push(`\\fill[${color ?? "gray"}!${style === "solid light" ? 25 : 55}] ${path};`);
    }
    return out;
  };

  const consumedDrawCmds = new Set();

  // Returns the lineStyle of a drawCmd that overrides this side, or null.
  // Marks that cmd as consumed so it isn't redrawn in the drawCmds loop.
  const consumeSideStyle = (la, lb) => {
    const cmd = drawCmds.find(
      (d) =>
        (d.drawType === "segment" || d.drawType === "line") &&
        d.lineStyle &&
        ((d.pts[0] === la && d.pts[1] === lb) ||
          (d.pts[0] === lb && d.pts[1] === la)),
    );
    if (cmd) {
      consumedDrawCmds.add(cmd);
      return cmd;
    }
    return null;
  };

  const lines = [...buildFillLines()];
  if (hasTriangle) {
    const [p0, p1, p2] = positions;
    const [la, lb, lc] = labels.map((v) => v.label);
    for (const [pt1, pt2, a, b] of [
      [p0, p1, la, lb],
      [p1, p2, lb, lc],
      [p2, p0, lc, la],
    ]) {
      const sideCmd = consumeSideStyle(a, b);
      const style = sideCmd?.lineStyle;
      if (style === "none") continue;
      const sa =
        (style === "dashed" ? ",dashed" : style === "dotted" ? ",dotted" : style === "thick" ? ",line width=3pt" : "") +
        colorOpt(sideCmd?.color);
      lines.push(
        `\\draw[line width=1.5pt${sa}] (${f(pt1.x)},${f(pt1.y)}) -- (${f(pt2.x)},${f(pt2.y)});`,
      );
    }
  } else if (hasQuad) {
    const [p0, p1, p2, p3] = positions;
    const [la, lb, lc, ld] = labels.map((v) => v.label);
    for (const [pt1, pt2, a, b] of [
      [p0, p1, la, lb],
      [p1, p2, lb, lc],
      [p2, p3, lc, ld],
      [p3, p0, ld, la],
    ]) {
      const sideCmd = consumeSideStyle(a, b);
      const style = sideCmd?.lineStyle;
      if (style === "none") continue;
      const sa =
        (style === "dashed" ? ",dashed" : style === "dotted" ? ",dotted" : style === "thick" ? ",line width=3pt" : "") +
        colorOpt(sideCmd?.color);
      lines.push(
        `\\draw[line width=1.5pt${sa}] (${f(pt1.x)},${f(pt1.y)}) -- (${f(pt2.x)},${f(pt2.y)});`,
      );
    }
  } else if (hasParallels && parallelsResult.ptNames) {
    // Two parallel lines: A→A1 (bottom) and B→B1 (top), clipped to bounding box.
    const [pA, pA1, pB, pB1] = parallelsResult.ptNames;
    for (const [a, b] of [[pA, pA1], [pB, pB1]]) {
      const sideCmd = consumeSideStyle(a, b);
      const style = sideCmd?.lineStyle;
      if (style === "none") continue;
      const sa =
        (style === "dashed" ? ",dashed" : style === "dotted" ? ",dotted" : style === "thick" ? ",line width=3pt" : "") +
        colorOpt(sideCmd?.color);
      const pt1 = lookupPt(a), pt2 = lookupPt(b);
      if (!pt1 || !pt2) continue;
      const dx = pt2.x - pt1.x, dy = pt2.y - pt1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-10) continue;
      const ux = dx / len, uy = dy / len;
      let tMin = -Infinity, tMax = Infinity;
      if (Math.abs(ux) > 1e-10) {
        const ta = (bbX0 - pt1.x) / ux, tb = (bbX1 - pt1.x) / ux;
        tMin = Math.max(tMin, Math.min(ta, tb));
        tMax = Math.min(tMax, Math.max(ta, tb));
      }
      if (Math.abs(uy) > 1e-10) {
        const ta = (bbY0 - pt1.y) / uy, tb = (bbY1 - pt1.y) / uy;
        tMin = Math.max(tMin, Math.min(ta, tb));
        tMax = Math.min(tMax, Math.max(ta, tb));
      }
      if (tMin >= tMax) continue;
      lines.push(
        `\\draw[line width=1.5pt${sa}] (${f(pt1.x + tMin * ux)},${f(pt1.y + tMin * uy)}) -- (${f(pt1.x + tMax * ux)},${f(pt1.y + tMax * uy)});`,
      );
    }
  }

  // Secondary triangle/quadrilateral outlines from existing points.
  if (secondaryPolyFigureCmds.length > 0) {
    lines.push("");
    for (const { pts, style: polyStyle, color: polyColor } of secondaryPolyFigureCmds) {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const p1 = lookupPt(pts[i]),
          p2 = lookupPt(pts[(i + 1) % n]);
        if (!p1 || !p2) continue;
        // A styled "line segment" on this side overrides the figure's own style.
        const sideCmd = consumeSideStyle(pts[i], pts[(i + 1) % n]);
        const style = sideCmd?.lineStyle ?? polyStyle;
        if (style === "none") continue;
        const sa =
          (style === "dashed" ? ",dashed" : style === "dotted" ? ",dotted" : style === "thick" ? ",line width=3pt" : "") +
          colorOpt(sideCmd ? sideCmd.color : polyColor);
        lines.push(
          `\\draw[line width=1.5pt${sa}] (${f(p1.x)},${f(p1.y)}) -- (${f(p2.x)},${f(p2.y)});`,
        );
      }
    }
  }

  // A segment suppresses any line/ray/tangent whose infinite line it lies on (geometric check).
  const segmentEndpoints = drawCmds
    .filter((d) => d.drawType === "segment")
    .map((d) => ({ sp1: lookupPt(d.pts[0]), sp2: lookupPt(d.pts[1]) }))
    .filter(({ sp1, sp2 }) => sp1 && sp2);
  const segmentCoversLine = (lp1, lp2) => {
    const dx = lp2.x - lp1.x,
      dy = lp2.y - lp1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-10) return false;
    return segmentEndpoints.some(
      ({ sp1, sp2 }) =>
        Math.abs(dx * (sp1.y - lp1.y) - dy * (sp1.x - lp1.x)) / len < 1e-6 &&
        Math.abs(dx * (sp2.y - lp1.y) - dy * (sp2.x - lp1.x)) / len < 1e-6,
    );
  };

  // Direct line / segment / ray draw commands.
  const arrowHeads = [];
  if (drawCmds.length > 0) {
    const extAmt = { small: 0.5, medium: 0.8, large: 1.2 }[size];
    lines.push("");
    for (const cmd of drawCmds) {
      if (consumedDrawCmds.has(cmd)) continue;
      const { drawType, pts, lineStyle, color } = cmd;
      if (lineStyle === "none") continue;
      const idx1 = labels.findIndex((v) => v.label === pts[0]);
      const idx2 = labels.findIndex((v) => v.label === pts[1]);
      const p1 = idx1 !== -1 ? positions[idx1] : (newPtsMap[pts[0]] ?? null);
      const p2 = idx2 !== -1 ? positions[idx2] : (newPtsMap[pts[1]] ?? null);
      if (!p1 || !p2) continue;
      if (
        drawType !== "segment" &&
        drawType !== "arrow" &&
        segmentCoversLine(p1, p2)
      )
        continue;
      const dx = p2.x - p1.x,
        dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-10) continue;
      const ux = dx / len,
        uy = dy / len;
      const isThick = lineStyle === "thick";
      const lineW = isThick ? "2.5pt" : "1pt";
      const styleAttr =
        lineStyle === "dashed"
          ? ",dashed"
          : lineStyle === "dotted"
            ? ",dotted"
            : "";
      const colorAttr = colorOpt(color);
      if (drawType === "arrow") {
        const aLen = 0.3,
          aWid = 0.13;
        const bx = p2.x - aLen * ux,
          by = p2.y - aLen * uy;
        const lx = bx - aWid * uy,
          ly = by + aWid * ux;
        const rx = bx + aWid * uy,
          ry = by - aWid * ux;
        lines.push(
          `\\draw[line width=${lineW}${styleAttr}${colorAttr}] (${f(p1.x)},${f(p1.y)}) -- (${f(bx)},${f(by)});`,
        );
        arrowHeads.push(
          `\\fill${color ? `[${color}]` : ""} (${f(p2.x)},${f(p2.y)}) -- (${f(lx)},${f(ly)}) -- (${f(rx)},${f(ry)}) -- cycle;`,
        );
      } else if (drawType === "segment") {
        lines.push(
          `\\draw[line width=${lineW}${styleAttr}${colorAttr}] (${f(p1.x)},${f(p1.y)}) -- (${f(p2.x)},${f(p2.y)});`,
        );
      } else if (drawType === "ray") {
        // Ray continues 1.4·extAmt past p2.
        const ex = p2.x + 1.4 * extAmt * ux,
          ey = p2.y + 1.4 * extAmt * uy;
        lines.push(
          `\\draw[line width=${lineW}${styleAttr}${colorAttr}] (${f(p1.x)},${f(p1.y)}) -- (${f(ex)},${f(ey)});`,
        );
      } else {
        // Clip the infinite line to the padded image bounding box (slab method).
        let tMin = -Infinity,
          tMax = Infinity;
        if (Math.abs(ux) > 1e-10) {
          const ta = (bbX0 - p1.x) / ux,
            tb = (bbX1 - p1.x) / ux;
          tMin = Math.max(tMin, Math.min(ta, tb));
          tMax = Math.min(tMax, Math.max(ta, tb));
        }
        if (Math.abs(uy) > 1e-10) {
          const ta = (bbY0 - p1.y) / uy,
            tb = (bbY1 - p1.y) / uy;
          tMin = Math.max(tMin, Math.min(ta, tb));
          tMax = Math.min(tMax, Math.max(ta, tb));
        }
        if (tMin >= tMax) continue;
        lines.push(
          `\\draw[line width=${lineW}${styleAttr}${colorAttr}] (${f(p1.x + tMin * ux)},${f(p1.y + tMin * uy)}) -- (${f(p1.x + tMax * ux)},${f(p1.y + tMax * uy)});`,
        );
      }
    }
  }

  // Draws the "arc" commands of a circle; returns false if it has none
  // (then the whole circle is drawn instead).
  const drawCircleArcs = (name, ccx, ccy, R, hScale, circleStyle, circleColor) => {
    let circleArcCmds = arcDrawCmds.filter((a) => a.circleName === name);
    if (circleArcCmds.length === 0) return false;
    // A single hidden arc ("arc O-OX AB bigger -- none") keeps the rest of the
    // circle: the other arc between the same points, in the circle's own style.
    if (circleArcCmds.length === 1 && circleArcCmds[0].style === "none") {
      const [a] = circleArcCmds;
      circleArcCmds = [a, { arcPts: a.arcPts, bigger: !a.bigger, style: circleStyle ?? "solid", color: circleColor }];
    }
    const Ry = R * hScale;
    const normDeg = (a) => ((a % 360) + 360) % 360;
    for (const { arcPts, bigger, style, color: arcColor } of circleArcCmds) {
      if (style === "none") continue;
      const pA = lookupPt(arcPts[0]);
      const pB = lookupPt(arcPts[1]);
      if (!pA || !pB) continue;
      // Recover parametric angles by un-scaling Y
      const θA = normDeg((Math.atan2((pA.y - ccy) / hScale, pA.x - ccx) * 180) / Math.PI);
      const θB = normDeg((Math.atan2((pB.y - ccy) / hScale, pB.x - ccx) * 180) / Math.PI);
      const sweep = (θB - θA + 360) % 360;
      let startDeg, endDeg;
      if (!bigger) {
        if (sweep <= 180) { startDeg = θA; endDeg = θA + sweep; }
        else { startDeg = θB; endDeg = θB + (360 - sweep); }
      } else {
        if (sweep <= 180) { startDeg = θB; endDeg = θB + (360 - sweep); }
        else { startDeg = θA; endDeg = θA + sweep; }
      }
      const arcLineW = style === "thick" ? "3pt" : "1.5pt";
      const styleStr =
        (style === "dotted" ? ",dotted" : style === "dashed" ? ",dashed" : "") + colorOpt(arcColor);
      const sx = f(ccx + R * Math.cos((startDeg * Math.PI) / 180));
      const sy = f(ccy + Ry * Math.sin((startDeg * Math.PI) / 180));
      lines.push(
        `\\draw[line width=${arcLineW}${styleStr}] (${sx},${sy}) arc [start angle=${f(startDeg)}, end angle=${f(endDeg)}, x radius=${f(R)}, y radius=${f(Ry)}];`,
      );
    }
    return true;
  };

  // Circles: draw the circle (or visible arc if hidden); register center + north point as named points.
  if (circleCmds.length > 0) {
    lines.push("");
    for (const circleCmd of circleCmds) {
      const { center, northPt, fromExisting, name } = circleCmd;
      const hScale = circleCmd.hScale ?? 1;
      let ccx, ccy, R;
      if (fromExisting) {
        const cp = lookupPt(center);
        if (!cp) continue;
        ccx = cp.x;
        ccy = cp.y;
        R = getCircleR(circleCmd);
      } else {
        ccx = 0;
        ccy = 0;
        R = circleCmd.customRadius ?? circleR;
        // center and northPt already registered in early-init; don't re-overwrite
        // so that circlePointCmds overrides (e.g. "point O-OX 180 new X") are preserved.
      }
      if (!drawCircleArcs(name, ccx, ccy, R, hScale, circleCmd.style, circleCmd.color)) {
        const Ry = R * hScale;
        const opts = circleDrawOpts(circleCmd.style, circleCmd.color);
        if (!opts) {
          // -- none: hidden, but its points stay usable
        } else if (hScale !== 1) {
          lines.push(`\\draw[${opts}] (${f(ccx)},${f(ccy)}) ellipse (${f(R)} and ${f(Ry)});`);
        } else {
          lines.push(`\\draw[${opts}] (${f(ccx)},${f(ccy)}) circle (${f(R)});`);
        }
      }
    }
  }
  // Cylinder top ellipse: drawn as a full solid ellipse at height H.
  if (cylinderCmds.length > 0) {
    lines.push("");
    for (const { customRadius: cylR, customHeight: cylH } of cylinderCmds) {
      const R = cylR ?? circleR;
      const H = cylH ?? R * 2;
      const Ry = R * 0.5;
      lines.push(
        `\\draw[line width=1.5pt] (${f(0)},${f(H)}) ellipse (${f(R)} and ${f(Ry)});`,
      );
    }
  }

  // Inscribed / circumscribed circles.
  if (computedCircleGeoms.length > 0) {
    lines.push("");
    for (const { cx, cy, r, style, color, circleName } of computedCircleGeoms) {
      if (drawCircleArcs(circleName, cx, cy, r, 1, style, color)) continue;
      const opts = circleDrawOpts(style, color);
      if (opts) lines.push(`\\draw[${opts}] (${f(cx)},${f(cy)}) circle (${f(r)});`);
    }
  }
  // Cube: draw all 12 edges with hidden-line dashing.
  if (cubeCmds.length > 0) {
    lines.push("");
    for (const { pts } of cubeCmds) {
      const [pA, pB, pC, pD, pA1, pB1, pC1, pD1] = pts;
      const w = "line width=1.5pt";
      const wd = "line width=1.5pt, dashed";
      const e = (s, a, b) => `\\draw[${s}] (${f(newPtsMap[a].x)},${f(newPtsMap[a].y)}) -- (${f(newPtsMap[b].x)},${f(newPtsMap[b].y)});`;
      // Front face A-A1-D1-D (all solid)
      lines.push(e(w,  pA,  pA1));
      lines.push(e(w,  pA1, pD1));
      lines.push(e(w,  pD1, pD));
      lines.push(e(w,  pD,  pA));
      lines.push("");
      // Back face B-B1-C1-C: B-B1 and C-B hidden, rest solid
      lines.push(e(wd, pB,  pB1));
      lines.push(e(w,  pB1, pC1));
      lines.push(e(w,  pC1, pC));
      lines.push(e(wd, pC,  pB));
      lines.push("");
      // Depth edges: A-B hidden; A1-B1, D1-C1, D-C solid
      lines.push(e(wd, pA,  pB));
      lines.push(e(w,  pA1, pB1));
      lines.push(e(w,  pD1, pC1));
      lines.push(e(w,  pD,  pC));
    }
  }

  // Cuboid: same hidden-line convention as cube.
  if (cuboidCmds.length > 0) {
    lines.push("");
    for (const { pts } of cuboidCmds) {
      const [pA, pB, pC, pD, pA1, pB1, pC1, pD1] = pts;
      const w = "line width=1.5pt";
      const wd = "line width=1.5pt, dashed";
      const e = (s, a, b) => `\\draw[${s}] (${f(newPtsMap[a].x)},${f(newPtsMap[a].y)}) -- (${f(newPtsMap[b].x)},${f(newPtsMap[b].y)});`;
      // Front face A-A1-D1-D (all solid)
      lines.push(e(w,  pA,  pA1));
      lines.push(e(w,  pA1, pD1));
      lines.push(e(w,  pD1, pD));
      lines.push(e(w,  pD,  pA));
      lines.push("");
      // Back face B-B1-C1-C: B-B1 and C-B hidden, rest solid
      lines.push(e(wd, pB,  pB1));
      lines.push(e(w,  pB1, pC1));
      lines.push(e(w,  pC1, pC));
      lines.push(e(wd, pC,  pB));
      lines.push("");
      // Depth edges: A-B hidden; A1-B1, D1-C1, D-C solid
      lines.push(e(wd, pA,  pB));
      lines.push(e(w,  pA1, pB1));
      lines.push(e(w,  pD1, pC1));
      lines.push(e(w,  pD,  pC));
    }
  }

  // Tangent lines: drawn as full lines clipped to the padded bounding box.
  if (tangentLineCmds.length > 0) {
    lines.push("");
    for (const { circleName, pointName, newName } of tangentLineCmds) {
      const lp1 = lookupPt(pointName),
        lp2 = lookupPt(newName);
      if (lp1 && lp2 && segmentCoversLine(lp1, lp2)) continue;
      const circleCmd = circles.find((c) => c.name === circleName);
      if (!circleCmd) continue;
      const center = lookupPt(circleCmd.center);
      const pt = lookupPt(pointName);
      if (!center || !pt) continue;
      const hScale = circleCmd.hScale ?? 1;
      const rdx = pt.x - center.x,
        rdy = pt.y - center.y;
      // Ellipse tangent: parametric derivative = (-rdy/hScale, rdx·hScale)
      const tx_raw = -rdy / hScale,
        ty_raw = rdx * hScale;
      const tlen = Math.hypot(tx_raw, ty_raw);
      if (tlen < 1e-10) continue;
      const tx = tx_raw / tlen,
        ty = ty_raw / tlen;
      let tMin = -Infinity,
        tMax = Infinity;
      if (Math.abs(tx) > 1e-10) {
        const ta = (bbX0 - pt.x) / tx,
          tb = (bbX1 - pt.x) / tx;
        tMin = Math.max(tMin, Math.min(ta, tb));
        tMax = Math.min(tMax, Math.max(ta, tb));
      }
      if (Math.abs(ty) > 1e-10) {
        const ta = (bbY0 - pt.y) / ty,
          tb = (bbY1 - pt.y) / ty;
        tMin = Math.max(tMin, Math.min(ta, tb));
        tMax = Math.min(tMax, Math.max(ta, tb));
      }
      if (tMin >= tMax) continue;
      lines.push(
        `\\draw[line width=1pt] (${f(pt.x + tMin * tx)},${f(pt.y + tMin * ty)}) -- (${f(pt.x + tMax * tx)},${f(pt.y + tMax * ty)});`,
      );
    }
  }

  // Arrowheads: drawn after all strokes so they paint over everything.
  if (arrowHeads.length > 0) {
    lines.push("");
    for (const h of arrowHeads) lines.push(h);
  }

  lines.push("");

  const labelSegs = drawnSegments(lines);
  const fitPos = (x, y, pos, text) => avoidLinesPos(x, y, pos, text, labelSegs);
  for (const { spec, text, labelPos } of vertexLabelCmds) {
    const idx = labels.findIndex((v) => v.label === spec);
    if (idx !== -1) {
      const { x, y, pos } = positions[idx];
      lines.push(
        `\\node[${labelPos ?? fitPos(x, y, pos, text ?? spec)}, scale=1.5] at (${f(x)},${f(y)}) {$${text ?? defaultLabelText(spec)}$};`,
      );
    } else if (newPtsMap[spec]) {
      const pt = newPtsMap[spec];
      if (labelPos) {
        lines.push(
          `\\node[${labelPos}, scale=1.5] at (${f(pt.x)},${f(pt.y)}) {$${text ?? defaultLabelText(spec)}$};`,
        );
        continue;
      }
      if (pt.pos) {
        lines.push(
          `\\node[${fitPos(pt.x, pt.y, pt.pos, text ?? spec)}, scale=1.5] at (${f(pt.x)},${f(pt.y)}) {$${text ?? defaultLabelText(spec)}$};`,
        );
        continue;
      }
      let outDx, outDy;
      const ptCmd = pointCmdByName[spec];
      if (ptCmd) {
        const [sn0, sn1] = splitPointNames(ptCmd.sideSpec);
        const sp1 = lookupPt(sn0);
        const sp2 = lookupPt(sn1);
        const sdx = sp2.x - sp1.x,
          sdy = sp2.y - sp1.y;
        const slen = Math.hypot(sdx, sdy);
        const px = -sdy / slen,
          py = sdx / slen;
        const sign = px * (pt.x - centX) + py * (pt.y - centY) >= 0 ? 1 : -1;
        outDx = sign * px;
        outDy = sign * py;
      } else {
        const ox = pt.originX ?? centX,
          oy = pt.originY ?? centY;
        const dx = pt.x - ox,
          dy = pt.y - oy;
        const len = Math.hypot(dx, dy);
        outDx = len > 0 ? dx / len : 0;
        outDy = len > 0 ? dy / len : 1;
      }
      const posStr =
        normPos(
          (Math.abs(outDy) > Math.abs(outDx) * 0.4
            ? outDy > 0
              ? "top"
              : "bottom"
            : "") +
            (Math.abs(outDy) > Math.abs(outDx) * 0.4 &&
            Math.abs(outDx) > Math.abs(outDy) * 0.4
              ? " "
              : "") +
            (Math.abs(outDx) > Math.abs(outDy) * 0.4
              ? outDx > 0
                ? "right"
                : "left"
              : ""),
        ) || "above";
      lines.push(
        `\\node[${fitPos(pt.x, pt.y, posStr, text ?? spec)}, scale=1.5] at (${f(pt.x)},${f(pt.y)}) {$${text ?? defaultLabelText(spec)}$};`,
      );
    }
  }

  // Angle labels: placed just past the arc radius (same adaptive radius as the arc mark).
  const arcPaddingShort = 0.34;
  const arcPaddingLong = 0.28;
  let angleDefaultCounter = 0;
  for (const { spec, bigger, text } of angleLabelCmds) {
    const resolved = resolveAngleCoords(spec);
    if (!resolved) continue;
    const { vx, vy, a1x, a1y, a2x, a2y } = resolved;
    const d1 = Math.hypot(a1x - vx, a1y - vy);
    const d2 = Math.hypot(a2x - vx, a2y - vy);
    const u1x = (a1x - vx) / d1,
      u1y = (a1y - vy) / d1;
    const u2x = (a2x - vx) / d2,
      u2y = (a2y - vy) / d2;
    let bisX = u1x + u2x,
      bisY = u1y + u2y;
    const bisLen = Math.hypot(bisX, bisY);
    if (bisLen === 0) continue;
    bisX /= bisLen;
    bisY /= bisLen;
    if (bigger) {
      bisX = -bisX;
      bisY = -bisY;
    }

    const displayText = text ?? String(++angleDefaultCounter);
    const textLen = displayText.length;

    const sinHalf = Math.max(
      Math.sin(Math.acos(Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y))) / 2),
      0.05,
    );
    // Arc radius mirrors the mark: adapts to angle sharpness just like the drawn arc.
    const SIN_45_HALF = Math.sin((22.5 * Math.PI) / 180);
    const adaptedArcBase = arcBase * Math.max(1, SIN_45_HALF / sinHalf);

    const vertLabel = spec.startsWith("angle ") ? spec.slice(6) : splitPointNames(spec)[1];
    const matchMark = resolvedMarks.find(
      (m) =>
        m.type === "angle" &&
        !m.isRight &&
        (m.spec.startsWith("angle ") ? m.spec.slice(6) : splitPointNames(m.spec)[1]) ===
          vertLabel,
    );
    // Outer edge of the arc (real mark if present, else treat as 1-arc baseline).
    const na = matchMark ? matchMark.arcs : 1;
    const outerR =
      na === 1
        ? adaptedArcBase * 1.3
        : na <= 3
          ? adaptedArcBase * 0.9 + (na - 1) * arcGap * 0.7
          : adaptedArcBase * 1.1 + (na - 1) * arcGap;
    const arcPaddingBase = textLen <= 2 ? arcPaddingShort : arcPaddingLong;
    const arcPadding = arcPaddingBase * Math.max(1.5, adaptedArcBase / arcBase);
    const cosAngle = u1x * u2x + u1y * u2y;
    const angleDeg =
      (Math.acos(Math.max(-1, Math.min(1, cosAngle))) * 180) / Math.PI;
    const bigAngleFactor = angleDeg > 80 ? 0.82 : 1.0;
    const offset = (outerR + arcPadding) * bigAngleFactor;

    const fontScale = Math.max(1.2, 1.5 - (textLen - 1) * 0.07);
    const lx = vx + offset * bisX;
    const ly = vy + offset * bisY;
    lines.push(
      `\\node[scale=${f(fontScale)}] at (${f(lx)},${f(ly)}) {$${displayText}$};`,
    );
  }

  // Side labels: placed at midpoint offset outward from centroid.
  if (sideLabelCmds.length > 0) {
    const offsetBySize = { small: 0.28, medium: 0.35, large: 0.54 };
    const offset = offsetBySize[size];
    lines.push("");
    for (const {
      sideSpec,
      labelText,
      labelSide,
      labelOrient,
      labelEnd,
    } of sideLabelCmds) {
      let p1, p2, defaultLabel, refPt;
      const sideNames = splitPointNames(sideSpec);
      if (sideNames.length === 2) {
        p1 = lookupPt(sideNames[0]);
        p2 = lookupPt(sideNames[1]);
        if (!p1 || !p2) continue;
        const i1 = labels.findIndex((v) => v.label === sideNames[0]);
        const i2 = labels.findIndex((v) => v.label === sideNames[1]);
        if (i1 !== -1 && i2 !== -1) {
          const i3 = [0, 1, 2].find((i) => i !== i1 && i !== i2);
          refPt = positions[i3];
        }
      } else {
        continue;
      }
      const text = labelText ?? defaultLabel;
      if (!text) continue;
      // "end" positions the label at the p2 end.
      // If an extended "line" draw command exists for these two points, use the
      // bounding-box clip endpoint (image boundary) instead of the raw p2 coordinate.
      let mx, my;
      if (labelEnd) {
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const llen = Math.hypot(dx, dy);
        const sameLine = (a, b) =>
          (a === sideNames[0] && b === sideNames[1]) || (a === sideNames[1] && b === sideNames[0]);
        const parallelsPts = hasParallels ? parallelsResult.ptNames : null;
        const isLineDraw =
          llen > 1e-10 &&
          (drawCmds.some((d) => d.drawType === "line" && sameLine(d.pts[0], d.pts[1])) ||
            // the two lines of "parallels" are full lines too
            (!!parallelsPts &&
              (sameLine(parallelsPts[0], parallelsPts[1]) || sameLine(parallelsPts[2], parallelsPts[3]))));
        if (isLineDraw) {
          // Clip the infinite line to the bounding box; take the p2-direction end.
          const ux = dx / llen, uy = dy / llen;
          let tMin = -Infinity, tMax = Infinity;
          if (Math.abs(ux) > 1e-10) {
            const ta = (bbX0 - p1.x) / ux, tb = (bbX1 - p1.x) / ux;
            tMin = Math.max(tMin, Math.min(ta, tb));
            tMax = Math.min(tMax, Math.max(ta, tb));
          }
          if (Math.abs(uy) > 1e-10) {
            const ta = (bbY0 - p1.y) / uy, tb = (bbY1 - p1.y) / uy;
            tMin = Math.max(tMin, Math.min(ta, tb));
            tMax = Math.min(tMax, Math.max(ta, tb));
          }
          mx = p1.x + tMax * ux;
          my = p1.y + tMax * uy;
        } else {
          mx = p2.x;
          my = p2.y;
        }
      } else {
        mx = (p1.x + p2.x) / 2;
        my = (p1.y + p2.y) / 2;
      }
      // Perpendicular to the side; offset away from refPt if available, else always left.
      const sdx = p2.x - p1.x;
      const sdy = p2.y - p1.y;
      const slen = Math.hypot(sdx, sdy);
      const px = -sdy / slen,
        py = sdx / slen;
      const sign = labelSide
        ? labelSide === "right"
          ? -1
          : 1
        : refPt
          ? px * (mx - refPt.x) + py * (my - refPt.y) >= 0
            ? 1
            : -1
          : 1;
      const textLen = text.length;
      let rotateDeg = 0;
      const useAligned = labelOrient ? labelOrient === "aligned" : textLen > 3;
      if (useAligned) {
        rotateDeg = (Math.atan2(sdy, sdx) * 180) / Math.PI;
        if (rotateDeg > 90) rotateDeg -= 180;
        else if (rotateDeg < -90) rotateDeg += 180;
      }
      // Short horizontal labels: center-aligned close to the line.
      // Long horizontal labels: anchor-based so text extends away from the segment.
      let effectiveOffset,
        anchorAttr = "";
      if (rotateDeg !== 0) {
        effectiveOffset = offset;
      } else if (textLen <= 2) {
        effectiveOffset = offset * 0.75;
      } else {
        effectiveOffset = offset * 0.15;
        const adx = sign * px,
          ady = sign * py;
        const ax = Math.abs(adx),
          ay = Math.abs(ady);
        const v = ay > ax * 0.4 ? (ady > 0 ? "south" : "north") : "";
        const h = ax > ay * 0.4 ? (adx > 0 ? "west" : "east") : "";
        const anchor = v + (v && h ? " " : "") + h || "center";
        anchorAttr = `, anchor=${anchor}`;
      }
      const lx = mx + effectiveOffset * sign * px;
      const ly = my + effectiveOffset * sign * py;
      const rotateAttr = rotateDeg !== 0 ? `, rotate=${f(rotateDeg)}` : "";
      lines.push(
        `\\node[scale=1.5${rotateAttr}${anchorAttr}] at (${f(lx)},${f(ly)}) {$${text}$};`,
      );
    }
  }

  // Arc labels: placed outside the circle at the arc midpoint.
  if (arcLabelCmds.length > 0) {
    lines.push("");
    for (const { circleName, arcPts, bigger, text } of arcLabelCmds) {
      const circleCmd = circles.find((c) => c.name === circleName);
      if (!circleCmd) continue;
      const ctr = lookupPt(circleCmd.center);
      if (!ctr) continue;
      const npPt = circleCmd.northPt ? lookupPt(circleCmd.northPt) : null;
      const R = npPt ? Math.hypot(npPt.x - ctr.x, npPt.y - ctr.y) : circleR;
      const pA = lookupPt(arcPts[0]);
      const pB = lookupPt(arcPts[1]);
      if (!pA || !pB) continue;
      const angA = Math.atan2(pA.y - ctr.y, pA.x - ctr.x);
      let angB = Math.atan2(pB.y - ctr.y, pB.x - ctr.x);
      // Normalise angB to [angA, angA+2π)
      while (angB < angA) angB += 2 * Math.PI;
      const sweep = angB - angA; // CCW sweep from A to B (0..2π)
      // smaller arc midpoint = angA + sweep/2; bigger = opposite side
      let midAng = angA + sweep / 2;
      if (bigger) midAng += Math.PI;
      const labelR = R + ptLblOff * 0.5;
      const lx = ctr.x + labelR * Math.cos(midAng);
      const ly = ctr.y + labelR * Math.sin(midAng);
      const anchor = dirToAnchor(Math.cos(midAng), Math.sin(midAng));
      const displayText = text ?? "";
      lines.push(
        `\\node[scale=1.5, anchor=${anchor}] at (${f(lx)},${f(ly)}) {$${displayText}$};`,
      );
    }
  }

  // Mark commands.
  if (resolvedMarks.length > 0) {
    const dotR = 0.09;
    const tickHalf = 0.15;
    const tickGap = 0.12;
    // arcBase / arcGap defined above.
    // Assign radial offsets to angle marks sharing the same vertex+arcCount.
    const _arcVertCount = new Map();
    for (const cmd of resolvedMarks) {
      if (cmd.type !== "angle" || cmd.isRight) continue;
      const vl = cmd.spec.startsWith("angle ")
        ? cmd.spec.slice(6)
        : splitPointNames(cmd.spec)[1];
      const key = `${vl}:${cmd.arcs ?? 0}`;
      const idx = _arcVertCount.get(key) ?? 0;
      cmd._radialOff = idx * 0.14;
      _arcVertCount.set(key, idx + 1);
    }
    lines.push("");
    for (const cmd of resolvedMarks) {
      if (cmd.type === "vertex") {
        const idx = labels.findIndex((v) => v.label === cmd.spec);
        const ptCoord =
          idx !== -1 ? positions[idx] : (newPtsMap[cmd.spec] ?? null);
        if (!ptCoord) continue;
        const { x, y } = ptCoord;
        lines.push(`\\fill (${f(x)},${f(y)}) circle (${dotR});`);
      } else if (cmd.type === "side") {
        let p1, p2;
        const specPts = splitPointNames(cmd.spec);
        if (specPts.length === 2) {
          p1 = lookupPt(specPts[0]);
          p2 = lookupPt(specPts[1]);
        } else {
          continue;
        }
        if (!p1 || !p2) continue;
        const n = cmd.ticks;
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const sdx = p2.x - p1.x;
        const sdy = p2.y - p1.y;
        const slen = Math.hypot(sdx, sdy);
        const tx = sdx / slen,
          ty = sdy / slen;
        const px = -ty,
          py = tx;
        for (let t = 0; t < n; t++) {
          const off = (t - (n - 1) / 2) * tickGap;
          const tcx = mx + off * tx,
            tcy = my + off * ty;
          lines.push(
            `\\draw[line width=1pt] (${f(tcx - tickHalf * px)},${f(tcy - tickHalf * py)}) -- (${f(tcx + tickHalf * px)},${f(tcy + tickHalf * py)});`,
          );
        }
      } else if (cmd.type === "angle") {
        const resolved = resolveAngleCoords(cmd.spec);
        if (!resolved) continue;
        const { vx, vy, a1x, a1y, a2x, a2y } = resolved;
        if (cmd.isRight) {
          lines.push(rightAngleMark(vx, vy, a1x, a1y, a2x, a2y));
        } else {
          const n = cmd.arcs;
          const d1m = Math.hypot(a1x - vx, a1y - vy),
            d2m = Math.hypot(a2x - vx, a2y - vy);
          const dot45 =
            ((a1x - vx) / d1m) * ((a2x - vx) / d2m) +
            ((a1y - vy) / d1m) * ((a2y - vy) / d2m);
          const sinHalfM = Math.max(
            Math.sin(Math.acos(Math.max(-1, Math.min(1, dot45))) / 2),
            0.05,
          );
          const SIN_45_HALF = Math.sin((22.5 * Math.PI) / 180);
          const adaptedArcBase = arcBase * Math.max(1, SIN_45_HALF / sinHalfM);
          let sa = (Math.atan2(a1y - vy, a1x - vx) * 180) / Math.PI;
          let ea = (Math.atan2(a2y - vy, a2x - vx) * 180) / Math.PI;
          const cross = (a1x - vx) * (a2y - vy) - (a1y - vy) * (a2x - vx);
          if (cross < 0) {
            [sa, ea] = [ea, sa];
          }
          while (ea <= sa) ea += 360;
          for (let arc = 0; arc < n; arc++) {
            const r =
              (n === 1
                ? adaptedArcBase * 1.3
                : n <= 3
                  ? adaptedArcBase * 0.9 + arc * arcGap * 0.7
                  : adaptedArcBase * 1.1 + arc * arcGap) + cmd._radialOff;
            const saRad = (sa * Math.PI) / 180;
            lines.push(
              `\\draw[line width=1pt] (${f(vx + r * Math.cos(saRad))},${f(vy + r * Math.sin(saRad))}) arc (${f(sa)}:${f(ea)}:${f(r)});`,
            );
          }
        }
      }
    }
  }

  // Line constructions: bisectors, medians, altitudes, midsegments.
  if (lineCmds.length > 0) {
    lines.push("");
    // An explicit "line segment" on the same endpoints (e.g. "-- dashed") wins.
    const near = (a, b) => a && b && Math.hypot(a.x - b.x, a.y - b.y) < 1e-3;
    const explicitSegs = drawCmds
      .filter((d) => d.drawType === "segment" && d.pts.length === 2)
      .map((d) => d.pts.map(lookupPt));
    for (const { p1, p2 } of lineGeoms) {
      if (explicitSegs.some(([a, b]) => (near(a, p1) && near(b, p2)) || (near(a, p2) && near(b, p1)))) continue;
      if (p1 && p2) {
        lines.push(
          `\\draw[line width=1pt] (${f(p1.x)},${f(p1.y)}) -- (${f(p2.x)},${f(p2.y)});`,
        );
      }
    }
  }

  // Distance (perpendicular foot) segments.
  if (distanceCmds.length > 0) {
    lines.push("");
    for (const { fromPt, newName } of distanceCmds) {
      const C = lookupPt(fromPt);
      const K = lookupPt(newName);
      if (C && K) {
        lines.push(
          `\\draw[line width=1pt] (${f(C.x)},${f(C.y)}) -- (${f(K.x)},${f(K.y)});`,
        );
      }
    }
  }

  // Area labels: rendered last so they sit on top of fills and strokes.
  for (const { pts: rawAreaPts, label } of areaFillCmds) {
    if (!label) continue;
    const pts = dedupeAreaPts(rawAreaPts);
    const n = pts.length;
    const dirs = resolveAreaArcDirs(pts);
    // Build a sampled polygon: arcs are subdivided so the centroid formula accounts for the curved boundary.
    const poly = [];
    for (let i = 0; i < n; i++) {
      const curr = lookupPt(pts[i]);
      const next = lookupPt(pts[(i + 1) % n]);
      if (!curr) continue;
      poly.push(curr);
      if (!next) continue;
      const na = pts[i],
        nb = pts[(i + 1) % n];
      const hasExplicit =
        drawCmds.some(
          (d) =>
            (d.drawType === "segment" ||
              d.drawType === "line" ||
              d.drawType === "ray") &&
            ((d.pts[0] === na && d.pts[1] === nb) ||
              (d.pts[0] === nb && d.pts[1] === na)),
        ) || isPolygonSide(na, nb);
      const isArcEdge =
        !hasExplicit &&
        curr.originX !== undefined &&
        next.originX !== undefined &&
        Math.abs(curr.originX - next.originX) < 1e-6 &&
        Math.abs(curr.originY - next.originY) < 1e-6;
      if (isArcEdge) {
        const {
          angA,
          angB,
          cx: ocx,
          cy: ocy,
          R,
          Ry,
        } = arcAngles(curr, next, dirs[i]);
        const angAR = (angA * Math.PI) / 180,
          angBR = (angB * Math.PI) / 180;
        for (let s = 1; s <= 7; s++) {
          const ang = angAR + (s / 8) * (angBR - angAR);
          poly.push({ x: ocx + R * Math.cos(ang), y: ocy + Ry * Math.sin(ang) });
        }
      }
    }
    if (poly.length < 3) continue;
    // Polygon centroid formula (signed area weighted).
    let area = 0,
      cx = 0,
      cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const cross = poly[i].x * poly[j].y - poly[j].x * poly[i].y;
      area += cross;
      cx += (poly[i].x + poly[j].x) * cross;
      cy += (poly[i].y + poly[j].y) * cross;
    }
    area /= 2;
    if (Math.abs(area) < 1e-10) continue;
    cx /= 6 * area;
    cy /= 6 * area;
    lines.push(`\\node[scale=1.5] at (${f(cx)},${f(cy)}) {$${label}$};`);
  }

  const hidden = drawCmds
    .filter((d) => d.drawType === "segment" && d.lineStyle === "none")
    .map((d) => [lookupPt(d.pts[0]), lookupPt(d.pts[1])])
    .filter(([p, q]) => p && q);
  const outLines = hideSegments(lines, hidden);
  return `\\begin{document}\n\n\\begin{tikzpicture}\n\n${outLines.join("\n")}\n\n\\end{tikzpicture}\n\n\\end{document}`;
}

function makeCompile(size) {
  return (content) => compile(content, size);
}

export default [
  { prefix: "geometry:", syntaxCheck, compile: makeCompile("medium") }, // default
  { prefix: "geometry[small]:", syntaxCheck, compile: makeCompile("small") },
  { prefix: "geometry[medium]:", syntaxCheck, compile: makeCompile("medium") },
  { prefix: "geometry[large]:", syntaxCheck, compile: makeCompile("large") },
];
