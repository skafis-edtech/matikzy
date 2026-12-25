function parseTicks(tickStr, min, max) {
  if (tickStr === undefined) return [];
  if (tickStr.trim() === "all") {
    const ticks = [];
    for (let i = Math.ceil(min); i <= Math.floor(max); i++)
      ticks.push({ value: String(i), label: String(i) });
    return ticks;
  }
  return tickStr
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const eq = s.indexOf("=");
      if (eq !== -1)
        return { value: s.slice(0, eq).trim(), label: s.slice(eq + 1).trim() };
      return { value: s, label: s };
    });
}
function parseAxesSeg(seg, defaultExtent) {
  function balancedBrace(s, pos) {
    let depth = 0,
      i = pos;
    while (i < s.length) {
      if (s[i] === "{") depth++;
      else if (s[i] === "}") {
        if (--depth === 0) return s.slice(pos + 1, i);
      }
      i++;
    }
    return null;
  }

  function parseOne(s, i) {
    let min = -defaultExtent,
      max = defaultExtent,
      tickStr = undefined,
      scale = 1,
      label = null;

    if (s[i] === "=") {
      i++;
      const start = i;
      while (i < s.length && !/[\s\[{]/.test(s[i])) i++;
      label = s.slice(start, i);
    }

    while (i < s.length && /\s/.test(s[i])) i++;

    if (s[i] === "[") {
      const end = s.indexOf("]", i);
      if (end !== -1) {
        const [lo, hi] = s.slice(i + 1, end).split(";");
        if (lo?.trim()) min = parseFloat(lo);
        if (hi?.trim()) max = parseFloat(hi);
        i = end + 1;
      }
    }

    while (i < s.length && /\s/.test(s[i])) i++;

    if (s[i] === "{") {
      tickStr = balancedBrace(s, i);
      i += tickStr.length + 2;
    }

    while (i < s.length && /\s/.test(s[i])) i++;

    const scaleMatch = s.slice(i).match(/^x([+-]?\d+(?:\.\d+)?)/);
    if (scaleMatch) {
      scale = parseFloat(scaleMatch[1]);
    }

    return { min, max, tickStr, scale, label };
  }

  const xIdx = seg.search(/\bOx\b/);
  const yIdx = seg.search(/\bOy\b/);

  const def = {
    min: -defaultExtent,
    max: defaultExtent,
    tickStr: undefined,
    scale: 1,
  };

  return {
    x: xIdx !== -1 ? parseOne(seg, xIdx + 2) : def,
    y: yIdx !== -1 ? parseOne(seg, yIdx + 2) : def,
  };
}

function parsePointLine(line) {
  const m = line.match(/^point\s+\(([^;]+);([^)]+)\)(.*)/);
  if (!m) return null;
  const x = parseFloat(m[1].trim());
  const y = parseFloat(m[2].trim());
  let rest = m[3].trim();

  let label = null;
  let pointStyle = null;

  const filledMatch = rest.match(/^\[([^\]]*)\](.*)/);
  if (filledMatch) {
    label = filledMatch[1].trim() || null;
    pointStyle = "filled";
    rest = filledMatch[2].trim();
  } else {
    const hollowMatch = rest.match(/^\(([^;)]*)\)(.*)/);
    if (hollowMatch) {
      label = hollowMatch[1].trim() || null;
      pointStyle = "hollow";
      rest = hollowMatch[2].trim();
    } else {
      const words = rest.split(/\s+/);
      if (words[0] && words[0] !== "x-line" && words[0] !== "y-line") {
        label = words[0];
        rest = words.slice(1).join(" ");
      }
    }
  }

  const POSITIONS = [
    ["top left", "above left"],
    ["top right", "above right"],
    ["bottom left", "below left"],
    ["bottom right", "below right"],
    ["top", "above"],
    ["bottom", "below"],
    ["left", "left"],
    ["right", "right"],
  ];
  let labelPos = null;
  for (const [key, tikz] of POSITIONS) {
    if (rest.includes(key)) {
      labelPos = tikz;
      rest = rest.replace(key, "").trim();
      break;
    }
  }

  return {
    x,
    y,
    label,
    labelPos,
    pointStyle,
    xLine: rest.includes("x-line"),
    yLine: rest.includes("y-line"),
  };
}

function evalNum(s) {
  if (!s || s === "+") return 1;
  if (s === "-") return -1;
  const sign = s[0] === "-" ? -1 : 1;
  const abs = s.replace(/^[+-]/, "");
  const slash = abs.indexOf("/");
  return slash !== -1
    ? (sign * parseFloat(abs.slice(0, slash))) /
        parseFloat(abs.slice(slash + 1))
    : parseFloat(s);
}

function parseLinearExpr(expr) {
  const s = expr.replace(/\s+/g, "");
  const N = `\\d+(?:/\\d+|\\.\\d*)?`;
  const mxMatch = s.match(new RegExp(`^([+-]?(?:${N})?)x([+-](?:${N}))?$`));
  if (mxMatch) {
    return {
      m: evalNum(mxMatch[1] || "1"),
      b: mxMatch[2] ? evalNum(mxMatch[2]) : 0,
    };
  }
  const cMatch = s.match(new RegExp(`^([+-]?${N})$`));
  if (cMatch) return { m: 0, b: evalNum(cMatch[1]) };
  return null;
}

const RANGES_RE = /(?:\s+x\[([^;]*);([^\]]*)\])?(?:\s+y\[([^;]*);([^\]]*)\])?$/;

function parseRanges(m, offset) {
  const p = (s) => (s != null && s !== "" ? parseFloat(s) : null);
  return {
    xFrom: p(m[offset]),
    xTo: p(m[offset + 1]),
    yFrom: p(m[offset + 2]),
    yTo: p(m[offset + 3]),
  };
}

function parseOneTransform(s) {
  s = s.trim();
  const num = `(?:\\d+(?:/\\d+|\\.\\d*)?|\\.\\d+)`;
  const snum = `[+-]?${num}`;
  const ssnum = `[+-]${num}`;
  let m;
  if (s === "|f(x)|") return { type: "abs" };
  if (s === "-f(x)") return { type: "neg" };
  if (s === "f(-x)") return { type: "hflip" };
  m = s.match(new RegExp(`^(${snum})\\*?f\\(x\\)$`));
  if (m) return { type: "vscale", value: evalNum(m[1]) };
  m = s.match(new RegExp(`^f\\(x\\)(${ssnum})$`));
  if (m) return { type: "vshift", value: evalNum(m[1]) };
  m = s.match(new RegExp(`^f\\(x(${ssnum})\\)$`));
  if (m) return { type: "hshift", value: evalNum(m[1]) };
  m = s.match(new RegExp(`^f\\((${snum})\\*?x\\)$`));
  if (m) return { type: "hscale", value: evalNum(m[1]) };
  return null;
}

// Colors usable after "--" (same as geometry): "-- dashed red", "-- blue"
const COLORS = ["blue", "green", "red", "gray"];

function extractStyle(seg) {
  const m = seg.match(/\s+--\s+(dotted|dashed|solid)?\s*(blue|green|red|gray)?\s*$/);
  if (!m || (!m[1] && !m[2])) return { seg, dotted: false, dashed: false, color: null };
  return {
    seg: seg.slice(0, seg.length - m[0].length),
    dotted: m[1] === "dotted",
    dashed: m[1] === "dashed",
    color: m[2] ?? null,
  };
}

function extractTransforms(line) {
  const parts = line.split(">>");
  const clean = parts[0].trim();
  if (parts.length === 1) return { clean, transforms: [], postRanges: {} };
  // Peel trailing x[...] y[...] ranges from the last transform part (post-transform = screen coords)
  const last = parts[parts.length - 1];
  const rangesM = last.match(RANGES_RE);
  const postRanges = rangesM ? parseRanges(rangesM, 1) : {};
  const cleanLast = last.slice(
    0,
    last.length - (rangesM ? rangesM[0].length : 0),
  );
  const trParts = [...parts.slice(1, -1), cleanLast];
  return {
    clean,
    transforms: trParts.map(parseOneTransform).filter(Boolean),
    postRanges,
  };
}

function parseGraphLine(line) {
  // Form 1: y=mx+b
  const eqMatch = line.match(
    new RegExp(`^graph\\s+line\\s+y=([^\\s]+)${RANGES_RE.source}`),
  );
  if (eqMatch) {
    const expr = parseLinearExpr(eqMatch[1]);
    if (expr) return { m: expr.m, b: expr.b, ...parseRanges(eqMatch, 2) };
  }

  // Form 2: two points (x1;y1) (x2;y2)
  const ptMatch = line.match(
    new RegExp(
      `^graph\\s+line\\s+\\(([^;]+);([^)]+)\\)\\s+\\(([^;]+);([^)]+)\\)${RANGES_RE.source}`,
    ),
  );
  if (ptMatch) {
    const x1 = parseFloat(ptMatch[1]),
      y1 = parseFloat(ptMatch[2]);
    const x2 = parseFloat(ptMatch[3]),
      y2 = parseFloat(ptMatch[4]);
    if (x1 === x2) return null;
    const slope = (y2 - y1) / (x2 - x1);
    return { m: slope, b: y1 - slope * x1, ...parseRanges(ptMatch, 5) };
  }

  // Form 3: x=c (vertical line, c may be a fraction)
  const vMatch = line.match(
    new RegExp(`^graph\\s+line\\s+x=([^\\s]+)${RANGES_RE.source}`),
  );
  if (vMatch) {
    const x = evalNum(vMatch[1]);
    if (!isNaN(x)) return { vertical: true, x, ...parseRanges(vMatch, 2) };
  }

  return null;
}

function gaussianElim(mat) {
  const n = mat.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (Math.abs(mat[row][col]) > Math.abs(mat[pivot][col])) pivot = row;
    [mat[col], mat[pivot]] = [mat[pivot], mat[col]];
    if (Math.abs(mat[col][col]) < 1e-12) return null;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const f = mat[row][col] / mat[col][col];
      for (let k = col; k <= n; k++) mat[row][k] -= f * mat[col][k];
    }
  }
  return mat.map((row, i) => row[n] / row[i]);
}

function parsePoints(body, count) {
  const re = /\(([^;]+);([^)]+)\)/g;
  const pts = [];
  let m;
  while ((m = re.exec(body)) !== null) {
    const x = evalNum(m[1].trim()),
      y = evalNum(m[2].trim());
    if (isNaN(x) || isNaN(y)) return null;
    pts.push([x, y]);
  }
  return pts.length === count ? pts : null;
}

function parseParabolaLine(line) {
  const baseMatch = line.match(
    new RegExp(`^graph\\s+parabola(?:\\s+(.*?))?${RANGES_RE.source}$`),
  );
  if (!baseMatch) return null;

  const body = (baseMatch[1] ?? "").trim();
  const ranges = parseRanges(baseMatch, 2);

  if (!body) return { parabola: true, a: 1, b: 0, c: 0, ...ranges };

  const N = `\\d+(?:/\\d+|\\.\\d*)?|\\.\\d+`;
  const C = `[+-]?(?:${N})?`; // optional leading coefficient (empty → 1)
  const S = `[+-](?:${N})?`; // explicitly-signed term

  // 3-point form: (x1;y1) (x2;y2) (x3;y3)
  if (/^\(/.test(body)) {
    const pts = parsePoints(body, 3);
    if (!pts) return null;
    const mat = pts.map(([x, y]) => [x * x, x, 1, y]);
    const coeffs = gaussianElim(mat);
    if (!coeffs) return null;
    return {
      parabola: true,
      a: coeffs[0],
      b: coeffs[1],
      c: coeffs[2],
      ...ranges,
    };
  }

  if (!body.startsWith("y=")) return null;
  const expr = body.slice(2);
  let m;

  // Vertex form: y=a(x±off)^2±n
  const vRe = new RegExp(`^(${C})\\(x(${S})\\)\\^2(${S})?$`);
  if ((m = expr.match(vRe))) {
    const a = evalNum(m[1]),
      h = -evalNum(m[2]),
      n = m[3] ? evalNum(m[3]) : 0;
    if (isNaN(a) || a === 0 || isNaN(h) || isNaN(n)) return null;
    return { parabola: true, a, b: -2 * a * h, c: a * h * h + n, ...ranges };
  }

  // Factored form: y=a(x±r1)(x±r2)
  const fRe = new RegExp(`^(${C})\\(x(${S})\\)\\(x(${S})\\)$`);
  if ((m = expr.match(fRe))) {
    const a = evalNum(m[1]),
      r1 = -evalNum(m[2]),
      r2 = -evalNum(m[3]);
    if (isNaN(a) || a === 0 || isNaN(r1) || isNaN(r2)) return null;
    return { parabola: true, a, b: -a * (r1 + r2), c: a * r1 * r2, ...ranges };
  }

  // Standard form: y=ax^2±bx±c
  const stdRe = new RegExp(`^(${C})x\\^2(?:(${S})x)?(${S})?$`);
  if ((m = expr.match(stdRe))) {
    const a = evalNum(m[1]),
      b = m[2] ? evalNum(m[2]) : 0,
      c = m[3] ? evalNum(m[3]) : 0;
    if (isNaN(a) || a === 0 || isNaN(b) || isNaN(c)) return null;
    return { parabola: true, a, b, c, ...ranges };
  }

  return null;
}

function parseCubicLine(line) {
  const baseMatch = line.match(
    new RegExp(`^graph\\s+cubic(?:\\s+(.*?))?${RANGES_RE.source}$`),
  );
  if (!baseMatch) return null;

  const body = (baseMatch[1] ?? "").trim();
  const ranges = parseRanges(baseMatch, 2);

  const N = `\\d+(?:/\\d+|\\.\\d*)?|\\.\\d+`;
  const C = `[+-]?(?:${N})?`;
  const S = `[+-](?:${N})?`;

  // 4-point form: (x1;y1) (x2;y2) (x3;y3) (x4;y4)
  if (/^\(/.test(body)) {
    const pts = parsePoints(body, 4);
    if (!pts) return null;
    const mat = pts.map(([x, y]) => [x * x * x, x * x, x, 1, y]);
    const coeffs = gaussianElim(mat);
    if (!coeffs) return null;
    return {
      cubic: true,
      a: coeffs[0],
      b: coeffs[1],
      c: coeffs[2],
      d: coeffs[3],
      ...ranges,
    };
  }

  // Standard form: y=ax^3±bx^2±cx±d
  if (body.startsWith("y=")) {
    const expr = body.slice(2);
    const stdRe = new RegExp(
      `^(${C})x\\^3(?:(${S})x\\^2)?(?:(${S})x)?(${S})?$`,
    );
    const m = expr.match(stdRe);
    if (!m) return null;
    const a = evalNum(m[1]),
      b = m[2] ? evalNum(m[2]) : 0;
    const c = m[3] ? evalNum(m[3]) : 0,
      d = m[4] ? evalNum(m[4]) : 0;
    if (isNaN(a) || a === 0 || isNaN(b) || isNaN(c) || isNaN(d)) return null;
    return { cubic: true, a, b, c, d, ...ranges };
  }

  // bare "graph cubic" → x^3
  if (!body) return { cubic: true, a: 1, b: 0, c: 0, d: 0, ...ranges };

  return null;
}

function parseSqrtLine(line) {
  const m = line.match(new RegExp(`^graph\\s+sqrt${RANGES_RE.source}$`));
  if (!m) return null;
  return { sqrt: true, ...parseRanges(m, 1) };
}

function parseCbrtLine(line) {
  const m = line.match(new RegExp(`^graph\\s+cbrt${RANGES_RE.source}$`));
  if (!m) return null;
  return { cbrt: true, ...parseRanges(m, 1) };
}

function parseLogLine(line) {
  const m = line.match(
    new RegExp(`^graph\\s+log(?:\\s+a=([^\\s]+))?${RANGES_RE.source}$`),
  );
  if (!m) return null;
  const a = m[1] ? evalNum(m[1]) : 2;
  if (isNaN(a) || a <= 0 || a === 1) return null;
  return { log: true, a, ...parseRanges(m, 2) };
}

function parseExpLine(line) {
  const m = line.match(
    new RegExp(`^graph\\s+exp(?:\\s+a=([^\\s]+))?${RANGES_RE.source}$`),
  );
  if (!m) return null;
  const a = m[1] ? evalNum(m[1]) : 2;
  if (isNaN(a) || a <= 0 || a === 1) return null;
  return { exp: true, a, ...parseRanges(m, 2) };
}

function parseTrigLine(line) {
  const m = line.match(
    new RegExp(`^graph\\s+(sin|cos|tan|tg|cot|ctg)${RANGES_RE.source}$`),
  );
  if (!m) return null;
  const raw = m[1];
  const fn = raw === "tg" ? "tan" : raw === "ctg" ? "cot" : raw;
  return { trig: fn, ...parseRanges(m, 2) };
}

// Compile a generic-graph expression (pgfmath syntax) into a JS function
// x => y, matching how TikZ draws it: ^ binds tighter than unary minus
// (-x^2 = -(x^2)), trig functions use degrees. Returns null if the
// expression can't be parsed.
const PGF_FUNCS = {
  sin: (a) => Math.sin((a * Math.PI) / 180),
  cos: (a) => Math.cos((a * Math.PI) / 180),
  tan: (a) => Math.tan((a * Math.PI) / 180),
  cot: (a) => 1 / Math.tan((a * Math.PI) / 180),
  asin: (a) => (Math.asin(a) * 180) / Math.PI,
  acos: (a) => (Math.acos(a) * 180) / Math.PI,
  atan: (a) => (Math.atan(a) * 180) / Math.PI,
  sqrt: Math.sqrt,
  exp: Math.exp,
  ln: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  deg: (a) => (a * 180) / Math.PI,
  rad: (a) => (a * Math.PI) / 180,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  mod: (a, b) => a % b,
};
const PGF_CONSTS = { pi: Math.PI, e: Math.E };

function compileExpr(src) {
  const toks = src.match(/\d*\.\d+|\d+|[A-Za-z_]\w*|\*\*|[-+*/^(),]|\S/g) || [];
  let i = 0;
  const peek = () => toks[i];
  const take = (t) => {
    if (toks[i] !== t) throw new Error(`Expected ${t}`);
    i++;
  };
  // expr := term (('+'|'-') term)*
  const expr = () => {
    let f = term();
    while (peek() === "+" || peek() === "-") {
      const op = toks[i++],
        a = f,
        b = term();
      f = op === "+" ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
    }
    return f;
  };
  // term := unary (('*'|'/') unary)*
  const term = () => {
    let f = unary();
    while (peek() === "*" || peek() === "/") {
      const op = toks[i++],
        a = f,
        b = unary();
      f = op === "*" ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
    }
    return f;
  };
  // unary := ('-'|'+') unary | power
  const unary = () => {
    if (peek() === "-") {
      i++;
      const a = unary();
      return (x) => -a(x);
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return power();
  };
  // power := atom ('^' unary)?   (right-associative)
  const power = () => {
    const a = atom();
    if (peek() === "^" || peek() === "**") {
      i++;
      const b = unary();
      return (x) => Math.pow(a(x), b(x));
    }
    return a;
  };
  const atom = () => {
    const t = toks[i++];
    if (t === undefined) throw new Error("Unexpected end");
    if (t === "(") {
      const f = expr();
      take(")");
      return f;
    }
    if (/^(\d|\.)/.test(t)) {
      const v = parseFloat(t);
      return () => v;
    }
    if (t === "x") return (x) => x;
    if (t in PGF_CONSTS) {
      const v = PGF_CONSTS[t];
      return () => v;
    }
    if (t in PGF_FUNCS && peek() === "(") {
      i++;
      const args = [expr()];
      while (peek() === ",") {
        i++;
        args.push(expr());
      }
      take(")");
      const fn = PGF_FUNCS[t];
      return (x) => fn(...args.map((a) => a(x)));
    }
    throw new Error(`Unknown token ${t}`);
  };
  try {
    const f = expr();
    if (i !== toks.length) return null;
    return (x) => {
      const y = f(x);
      return isFinite(y) ? y : null;
    };
  } catch {
    return null;
  }
}

function parseGenericLine(line) {
  const baseMatch = line.match(
    new RegExp(
      `^graph\\s+generic(?:\\s+(smooth))?\\s+(.*?)${RANGES_RE.source}$`,
    ),
  );
  if (!baseMatch) return null;

  const smooth = !!baseMatch[1];
  const body = baseMatch[2].trim();
  const ranges = parseRanges(baseMatch, 2);

  // --- NEW: function mode ---
  if (body.startsWith("y=")) {
    const expr = body.slice(2).trim();
    if (!expr) return null;
    return { generic: true, smooth, expr, ...ranges };
  }

  // --- OLD: points mode ---
  const points = [];
  const re = /([v^])?\(([^;]+);([^)]+)\)/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    const x = evalNum(m[2].trim()),
      y = evalNum(m[3].trim());
    if (isNaN(x) || isNaN(y)) return null;
    points.push({
      x,
      y,
      vertex: m[1] === "v" || m[1] === "^",
      vtype: m[1] ?? null,
    });
  }

  if (points.length < 1) return null;

  return { generic: true, smooth, points, ...ranges };
}

function parseAngleLine(line) {
  const m = line.match(
    /^angle(\s+right)?\s+\(([^;]+);([^)]+)\)\s+\(([^;]+);([^)]+)\)\s+\(([^;]+);([^)]+)\)(.*)/,
  );
  if (!m) return null;
  const right = !!m[1];
  const x1 = parseFloat(m[2]),
    y1 = parseFloat(m[3]);
  const x2 = parseFloat(m[4]),
    y2 = parseFloat(m[5]);
  const x3 = parseFloat(m[6]),
    y3 = parseFloat(m[7]);
  const label = m[8].trim() || null;
  if ([x1, y1, x2, y2, x3, y3].some(isNaN)) return null;
  return { x1, y1, x2, y2, x3, y3, right, label };
}

function parseAreaLine(line) {
  const m = line.match(/^area\s+\(([^;]+);([^)]+)\)\s*(.*?)\s*$/);
  if (!m) return null;
  const x = parseFloat(m[1]),
    y = parseFloat(m[2]);
  if (isNaN(x) || isNaN(y)) return null;
  // Optional fill style after "--", same as geometry: none | solid | solid light
  const rest = m[3].trim();
  const sep = rest.match(/(?:^|\s)--(?:\s|$)/);
  let label = rest,
    style = "solid",
    color = null;
  if (sep) {
    label = rest.slice(0, sep.index).trim();
    const words = rest.slice(sep.index + sep[0].length).trim().split(/\s+/).filter(Boolean);
    color = words.find((w) => COLORS.includes(w)) ?? null;
    style = words.filter((w) => w !== color).join(" ") || "solid";
  }
  return { area: true, x, y, label, style, color };
}

const AREA_STYLES = ["none", "solid", "solid light"];

function parseCircleLine(line) {
  if (!/^graph\s+circle\b/.test(line)) return null;
  const cm = line.match(/(?<![a-zA-Z])\(([^;]+);([^)]+)\)/);
  const rm = line.match(/\br=([^\s]+)/);
  const cx = cm ? evalNum(cm[1]) : 0;
  const cy = cm ? evalNum(cm[2]) : 0;
  const r = rm ? evalNum(rm[1]) : 2;
  if (isNaN(cx) || isNaN(cy) || isNaN(r) || r <= 0) return null;
  return { circle: true, cx, cy, r };
}

function parseHyperbolaLine(line) {
  const baseMatch = line.match(
    new RegExp(`^graph\\s+hyperbola\\s+(.*?)${RANGES_RE.source}$`),
  );
  if (!baseMatch) return null;

  const body = baseMatch[1].trim();
  const ranges = parseRanges(baseMatch, 2);

  const kMatch = body.match(/\bk=([^\s]+)/);
  if (!kMatch) return null;
  const k = evalNum(kMatch[1]);
  if (isNaN(k) || k === 0) return null;

  return { hyperbola: true, k, ...ranges };
}

function parseContent(content, defaultExtent = 3) {
  const segments = content
    .split(/\s+(?=axes\b|graph\b|point\b|area\b|angle\b)/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const axesSeg = segments.find((s) => s.startsWith("axes"));

  const { x: xParsed, y: yParsed } = parseAxesSeg(
    axesSeg ?? "axes",
    defaultExtent,
  );

  return {
    xMin: xParsed.min,
    xMax: xParsed.max,
    yMin: yParsed.min,
    yMax: yParsed.max,

    xScale: xParsed.scale ?? 1,
    yScale: yParsed.scale ?? 1,

    xLabel: xParsed.label ?? null,
    yLabel: yParsed.label ?? null,

    xTicks: parseTicks(xParsed.tickStr, xParsed.min, xParsed.max),
    yTicks: parseTicks(yParsed.tickStr, yParsed.min, yParsed.max),

    points: segments.map(parsePointLine).filter(Boolean),
    areas: segments.map(parseAreaLine).filter(Boolean),
    angles: segments.map(parseAngleLine).filter(Boolean),
    graphs: [
      parseGraphLine,
      parseParabolaLine,
      parseHyperbolaLine,
      parseCubicLine,
      parseSqrtLine,
      parseCbrtLine,
      parseLogLine,
      parseExpLine,
      parseTrigLine,
      parseCircleLine,
      parseGenericLine,
    ].flatMap((fn) =>
      segments
        .map((seg) => {
          const { seg: cleanSeg, dotted, dashed, color } = extractStyle(seg);
          const { clean, transforms, postRanges } = extractTransforms(cleanSeg);
          const g = fn(clean);
          return g ? { ...g, transforms, postRanges, dotted, dashed, color } : null;
        })
        .filter(Boolean),
    ),
  };
}

function syntaxCheck(content, defaultExtent = 3) {
  if (/\baxis\b/.test(content))
    return { valid: false, errors: ['Use "axes" not "axis"'] };
  if (/\bgraph\s+circle\b.*[a-zA-Z]\(/.test(content))
    return {
      valid: false,
      errors: [
        'Circle center must be "(x;y)" with no letter before the parenthesis',
      ],
    };
  const p = parseContent(content.trim(), defaultExtent);
  if (isNaN(p.xMin) || isNaN(p.xMax))
    return { valid: false, errors: ["Invalid x range"] };
  if (isNaN(p.yMin) || isNaN(p.yMax))
    return { valid: false, errors: ["Invalid y range"] };
  if (p.xMin >= p.xMax)
    return { valid: false, errors: ["x min must be less than x max"] };
  if (p.yMin >= p.yMax)
    return { valid: false, errors: ["y min must be less than y max"] };
  const badArea = p.areas.find((a) => !AREA_STYLES.includes(a.style));
  if (badArea)
    return {
      valid: false,
      errors: [
        `Unknown area style "${badArea.style}" (use ${AREA_STYLES.join(", ")}, optionally with a color: ${COLORS.join(", ")})`,
      ],
    };
  return { valid: true };
}

const UNIT_CM = 1.2;
const EXT = 0.5;

function compile(content, grid = false, defaultExtent = 3, tikzScale = 1) {
  const styleScale = 0.7 + 0.3 * tikzScale;
  const tickLabelScale = 1.5 * Math.pow(styleScale, 2);
  const {
    xMin,
    xMax,
    yMin,
    yMax,
    xTicks,
    yTicks,
    points,
    graphs,
    areas,
    xScale,
    yScale,
    xLabel,
    yLabel,
    angles,
  } = parseContent(content.trim(), defaultExtent);

  const xSc = xScale ?? 1;
  const ySc = yScale ?? 1;

  const ext = EXT;
  const arrowLen = (0.2 * styleScale) / tikzScale;
  const arrowWid = (0.1 * styleScale) / tikzScale;
  const tickH = 0.12 * styleScale;

  const xStart = xMin - ext;
  const xEnd = xMax + ext;
  const yStart = yMin - ext;
  const yEnd = yMax + ext;

  const showXAxis = yMin <= 0 && 0 <= yMax;
  const showYAxis = xMin <= 0 && 0 <= xMax;

  const lines = [];

  const fn = (v) => parseFloat(v.toFixed(6)).toString();
  const applyXTr = (x, tr) => {
    for (const t of tr) {
      if (t.type === "hshift") x += t.value;
      else if (t.type === "hscale") x *= t.value;
      else if (t.type === "hflip") x = -x;
    }
    return x;
  };
  const invXTr = (x, tr) => {
    for (let i = tr.length - 1; i >= 0; i--) {
      const t = tr[i];
      if (t.type === "hshift") x -= t.value;
      else if (t.type === "hscale" && t.value !== 0) x /= t.value;
      else if (t.type === "hflip") x = -x;
    }
    return x;
  };
  const applyYTr = (y, tr) => {
    for (const t of tr) {
      if (t.type === "vshift") y += t.value;
      else if (t.type === "vscale") y *= t.value;
      else if (t.type === "neg") y = -y;
      else if (t.type === "abs") y = Math.abs(y);
    }
    return y;
  };
  const trExpr = (expr, tr) => {
    if (!tr || !tr.length) return expr;
    let xSub = "\\x";
    for (const t of tr) {
      if (t.type === "hshift") xSub = `(${xSub}+(${fn(t.value)}))`;
      else if (t.type === "hscale") xSub = `((${fn(t.value)})*(${xSub}))`;
      else if (t.type === "hflip") xSub = `(-(${xSub}))`;
    }
    let y = xSub === "\\x" ? expr : expr.split("\\x").join(xSub);
    for (const t of tr) {
      if (t.type === "vshift") y = `(${y}+(${fn(t.value)}))`;
      else if (t.type === "vscale") y = `((${fn(t.value)})*(${y}))`;
      else if (t.type === "neg") y = `(-(${y}))`;
      else if (t.type === "abs") y = `abs(${y})`;
    }
    return y;
  };

  if (grid) {
    lines.push(`% Grid`);
    for (let i = Math.ceil(xMin); i <= Math.floor(xMax); i++)
      lines.push(
        `\\draw[gray, line width=${(0.5 * styleScale).toFixed(3)}pt] (${i},${fn(yStart)}) -- (${i},${fn(yEnd)});`,
      );
    for (let i = Math.ceil(yMin); i <= Math.floor(yMax); i++)
      lines.push(
        `\\draw[gray, line width=${(0.5 * styleScale).toFixed(3)}pt] (${fn(xStart)},${i}) -- (${fn(xEnd)},${i});`,
      );
  }

  if (graphs.length > 0 || areas.length > 0) {
    lines.push(`% Graphs`);
    lines.push(`\\begin{scope}`);
    lines.push(
      `\\clip (${fn(xStart)},${fn(yStart)}) rectangle (${fn(xEnd)},${fn(yEnd)});`,
    );

    // Area fills: raster flood-fill, rendered before curves so curves sit on top
    if (areas.length > 0) {
      const GW = 300,
        GH = 300;
      // Grid bounded by the drawn axes extent (same as the clip rectangle)
      const xToC = (x) => {
        if (!isFinite(x)) return 0;
        return Math.max(
          0,
          Math.min(
            GW - 1,
            Math.round(((x - xStart) / (xEnd - xStart)) * (GW - 1)),
          ),
        );
      };

      const yToR = (y) => {
        if (!isFinite(y)) return 0;
        return Math.max(
          0,
          Math.min(
            GH - 1,
            Math.round(((y - yStart) / (yEnd - yStart)) * (GH - 1)),
          ),
        );
      };

      const cToX = (c) => xStart + (c / (GW - 1)) * (xEnd - xStart);

      const rToY = (r) => yStart + (r / (GH - 1)) * (yEnd - yStart);
      const cW = (xEnd - xStart) / GW,
        cH = (yEnd - yStart) / GH;
      const fA = (v) => parseFloat(v.toFixed(3)).toString();

      const wallGrid = new Uint8Array(GW * GH);
      const mark = (c, r) => {
        if (c >= 0 && c < GW && r >= 0 && r < GH) wallGrid[r * GW + c] = 1;
      };
      const bres = (c0, r0, c1, r1) => {
        const dc = Math.abs(c1 - c0),
          dr = Math.abs(r1 - r0),
          sc = c0 < c1 ? 1 : -1,
          sr = r0 < r1 ? 1 : -1;
        let e = dc - dr,
          c = c0,
          r = r0;
        for (;;) {
          mark(c, r);
          if (c === c1 && r === r1) break;
          const e2 = 2 * e;
          if (e2 > -dr) {
            e -= dr;
            c += sc;
          }
          if (e2 < dc) {
            e += dc;
            r += sr;
          }
        }
      };

      // Boundary walls set 3 pixels inward from the axes edge
      const BM = 3;
      for (let c = 0; c < GW; c++)
        for (let m = 0; m < BM; m++) {
          mark(c, m);
          mark(c, GH - 1 - m);
        }
      for (let r = 0; r < GH; r++)
        for (let m = 0; m < BM; m++) {
          mark(m, r);
          mark(GW - 1 - m, r);
        }

      // Axes are visible lines — treat them as walls too
      if (showXAxis) {
        const r = yToR(0);
        for (let c = 0; c < GW; c++) mark(c, r);
      }
      if (showYAxis) {
        const c = xToC(0);
        for (let r = 0; r < GH; r++) mark(c, r);
      }

      // Rasterize all drawn graphs, only where they are actually drawn:
      // x[..] limits the domain for every graph type; y[..] is applied for
      // the types whose drawing honours it (line, vertical line, parabola,
      // cubic) - same rules as the drawing code below.
      const SAMP = GW * 3;
      for (const g of graphs) {
        const tr = g.transforms || [];
        const inv = (x) => invXTr(x, tr);
        const apY = (y) => applyYTr(y, tr);
        const apX = (x) => applyXTr(x, tr);
        const pRg = g.postRanges || {};

        const isLine = g.m !== undefined && !g.vertical;
        const useYRange =
          g.vertical || g.cubic || isLine || (g.parabola && !tr.length);
        const yRLo = useYRange ? (pRg.yFrom ?? g.yFrom ?? null) : null;
        const yRHi = useYRange ? (pRg.yTo ?? g.yTo ?? null) : null;

        if (g.vertical) {
          const sc = xToC(apX(g.x));
          const yA = apY(g.yFrom ?? yStart),
            yB = apY(g.yTo ?? yEnd);
          const r0 = yToR(Math.min(yA, yB)),
            r1 = yToR(Math.max(yA, yB));
          for (let r = r0; r <= r1; r++) mark(sc, r);
          continue;
        }
        if (g.circle) {
          let pc = null,
            pr = null;
          for (let i = 0; i <= SAMP; i++) {
            const th = (2 * Math.PI * i) / SAMP,
              c = xToC(g.cx + g.r * Math.cos(th)),
              r = yToR(g.cy + g.r * Math.sin(th));
            if (pc !== null) bres(pc, pr, c, r);
            else mark(c, r);
            pc = c;
            pr = r;
          }
          continue;
        }

        let evalY = null;
        if (g.parabola)
          evalY = (sx) => {
            const u = apX(sx);
            return apY(g.a * u * u + g.b * u + g.c);
          };
        else if (g.cubic)
          evalY = (sx) => {
            const u = apX(sx);
            return apY(((g.a * u + g.b) * u + g.c) * u + g.d);
          };
        else if (g.trig === "sin")
          evalY = (sx) => apY(Math.sin((apX(sx) * Math.PI) / 2));
        else if (g.trig === "cos")
          evalY = (sx) => apY(Math.cos((apX(sx) * Math.PI) / 2));
        else if (g.trig === "tan")
          evalY = (sx) => {
            const v = Math.tan((apX(sx) * Math.PI) / 2);
            return Math.abs(v) > 50 ? null : apY(v);
          };
        else if (g.trig === "cot")
          evalY = (sx) => {
            const s = Math.sin((apX(sx) * Math.PI) / 2);
            return Math.abs(s) < 0.01
              ? null
              : apY(Math.cos((apX(sx) * Math.PI) / 2) / s);
          };
        else if (g.sqrt)
          evalY = (sx) => {
            const u = apX(sx);
            return u < 0 ? null : apY(Math.sqrt(u));
          };
        else if (g.cbrt) evalY = (sx) => apY(Math.cbrt(apX(sx)));
        else if (g.log)
          evalY = (sx) => {
            const u = apX(sx);
            return u <= 0 ? null : apY(Math.log(u) / Math.log(g.a));
          };
        else if (g.exp) evalY = (sx) => apY(Math.pow(g.a, apX(sx)));
        else if (g.hyperbola)
          evalY = (sx) => {
            const u = apX(sx);
            return Math.abs(u) < 0.01 ? null : apY(g.k / u);
          };
        else if (g.generic) {
          if (g.expr) {
            const fx = compileExpr(g.expr);
            if (fx)
              evalY = (sx) => {
                const y = fx(apX(sx));
                return y == null ? null : apY(y);
              };
          } else {
            const pts = [...g.points]
              .sort((a, b) => a.x - b.x)
              .map((p) => ({ x: apX(p.x), y: apY(p.y), vertex: p.vertex }));
            const np = pts.length;

            if (g.smooth && np >= 2) {
              const slopes = pts.map((pt, i) => {
                if (pt.vertex) return 0;
                if (i === 0)
                  return (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x || 1e-9);
                if (i === np - 1)
                  return (
                    (pts[np - 1].y - pts[np - 2].y) /
                    (pts[np - 1].x - pts[np - 2].x || 1e-9)
                  );
                return (
                  (pts[i + 1].y - pts[i - 1].y) /
                  (pts[i + 1].x - pts[i - 1].x || 1e-9)
                );
              });
              evalY = (sx) => {
                if (sx < pts[0].x || sx > pts[np - 1].x) return null;
                for (let i = 0; i < np - 1; i++) {
                  if (sx >= pts[i].x && sx <= pts[i + 1].x) {
                    const x0 = pts[i].x,
                      y0 = pts[i].y,
                      m0 = slopes[i];
                    const x1 = pts[i + 1].x,
                      y1 = pts[i + 1].y,
                      m1 = slopes[i + 1];
                    const dx = x1 - x0;
                    if (dx < 1e-9) return (y0 + y1) / 2;
                    const cp1x = x0 + dx / 3,
                      cp1y = y0 + (dx * m0) / 3;
                    const cp2x = x1 - dx / 3,
                      cp2y = y1 - (dx * m1) / 3;
                    let lo = 0,
                      hi = 1;
                    for (let iter = 0; iter < 32; iter++) {
                      const tm = (lo + hi) / 2;
                      const mt = 1 - tm;
                      const bx =
                        mt * mt * mt * x0 +
                        3 * mt * mt * tm * cp1x +
                        3 * mt * tm * tm * cp2x +
                        tm * tm * tm * x1;
                      if (bx < sx) lo = tm;
                      else hi = tm;
                    }
                    const t = (lo + hi) / 2,
                      mt = 1 - t;
                    return (
                      mt * mt * mt * y0 +
                      3 * mt * mt * t * cp1y +
                      3 * mt * t * t * cp2y +
                      t * t * t * y1
                    );
                  }
                }
                return null;
              };
            } else {
              evalY = (sx) => {
                if (np < 2 || sx < pts[0].x || sx > pts[np - 1].x) return null;
                for (let i = 0; i < np - 1; i++)
                  if (sx >= pts[i].x && sx <= pts[i + 1].x) {
                    const t = (sx - pts[i].x) / (pts[i + 1].x - pts[i].x);
                    return pts[i].y + t * (pts[i + 1].y - pts[i].y);
                  }
                return null;
              };
            }
          }
        } else {
          evalY = (sx) => apY(g.m * apX(sx) + g.b);
        }
        if (!evalY) continue;

        // Domain from x[..] (pre- or post-transform), clipped to the axes.
        const xRLo = pRg.xFrom ?? (g.xFrom != null ? inv(g.xFrom) : null);
        const xRHi = pRg.xTo ?? (g.xTo != null ? inv(g.xTo) : null);
        let dLo = xRLo != null && isFinite(xRLo) ? xRLo : xStart,
          dHi = xRHi != null && isFinite(xRHi) ? xRHi : xEnd;
        if (dLo > dHi) [dLo, dHi] = [dHi, dLo];
        dLo = Math.max(dLo, xStart);
        dHi = Math.min(dHi, xEnd);
        if (dLo > dHi) continue;
        // Sample the exact domain endpoints too, so curves that meet at a
        // range boundary leave no gap for the fill to leak through.
        const xs = [dLo];
        for (let i = 0; i <= SAMP; i++) {
          const sx = xStart + ((xEnd - xStart) * i) / SAMP;
          if (sx > dLo && sx < dHi) xs.push(sx);
        }
        xs.push(dHi);
        const yTol = 1e-9 * (yEnd - yStart);

        let pc = null,
          pr = null;
        for (const sx of xs) {
          const sy = evalY(sx);
          if (
            sy == null ||
            !isFinite(sy) ||
            (yRLo != null && sy < yRLo - yTol) ||
            (yRHi != null && sy > yRHi + yTol)
          ) {
            pc = null;
            pr = null;
            continue;
          }
          const c = xToC(sx),
            r = yToR(sy);
          if (pc !== null) bres(pc, pr, c, r);
          else mark(c, r);
          pc = c;
          pr = r;
        }
      }

      // Per area: BFS then output a single polygon (no opacity, no color mixing)
      for (const ag of areas) {
        const grid = wallGrid.slice();
        const sc = xToC(ag.x),
          sr = yToR(ag.y);
        const at = `area (${fA(ag.x)};${fA(ag.y)})`;
        if (ag.x <= xStart || ag.x >= xEnd || ag.y <= yStart || ag.y >= yEnd)
          throw new Error(`${at}: point is outside the visible axes`);
        // A seed on a graph or axis sits between two regions; refuse rather
        // than silently drawing nothing or guessing a side.
        if (grid[sr * GW + sc] === 1)
          throw new Error(
            `${at}: point lies on a graph or axis - move it inside the region to fill`,
          );
        const q = new Int32Array(GW * GH);
        let qH = 0,
          qT = 0;
        q[qT++] = sr * GW + sc;
        grid[sr * GW + sc] = 2;
        while (qH < qT) {
          const idx = q[qH++],
            c = idx % GW,
            r = (idx / GW) | 0;
          if (c > 0 && grid[r * GW + c - 1] === 0) {
            grid[r * GW + c - 1] = 2;
            q[qT++] = r * GW + c - 1;
          }
          if (c < GW - 1 && grid[r * GW + c + 1] === 0) {
            grid[r * GW + c + 1] = 2;
            q[qT++] = r * GW + c + 1;
          }
          if (r > 0 && grid[(r - 1) * GW + c] === 0) {
            grid[(r - 1) * GW + c] = 2;
            q[qT++] = (r - 1) * GW + c;
          }
          if (r < GH - 1 && grid[(r + 1) * GW + c] === 0) {
            grid[(r + 1) * GW + c] = 2;
            q[qT++] = (r + 1) * GW + c;
          }
        }
        // Collect per-row left/right boundaries and centroid
        const lB = new Int32Array(GH).fill(-1),
          rB = new Int32Array(GH).fill(-1);
        let sumC = 0,
          sumR = 0,
          cnt = 0,
          mnR = GH,
          mxR = -1;
        for (let r = 0; r < GH; r++) {
          for (let c = 0; c < GW; c++)
            if (grid[r * GW + c] === 2) {
              if (lB[r] === -1) lB[r] = c;
              rB[r] = c;
            }
          if (lB[r] !== -1) {
            const span = rB[r] - lB[r] + 1;
            sumC += ((lB[r] + rB[r]) / 2) * span;
            sumR += r * span;
            cnt += span;
            if (r < mnR) mnR = r;
            if (r > mxR) mxR = r;
          }
        }
        if (mxR < mnR) continue;
        // Build polygon with one vertex per sampled row on each side (diagonal
        // joins instead of a staircase), then simplify.
        const step = Math.max(1, Math.round((mxR - mnR) / 40));
        const rows = [];
        for (let r = mnR; r <= mxR; r += step) rows.push(r);
        if (rows[rows.length - 1] !== mxR) rows.push(mxR);

        const rX = (r) => cToX(rB[r]) + cW / 2;
        const lX = (r) => cToX(lB[r]) - cW / 2;
        const yBot = rToY(mnR) - cH / 2,
          yTop = rToY(mxR) + cH / 2;
        const raw = [[rX(mnR), yBot]];
        for (const r of rows) if (rB[r] !== -1) raw.push([rX(r), rToY(r)]);
        raw.push([rX(mxR), yTop], [lX(mxR), yTop]);
        for (let i = rows.length - 1; i >= 0; i--)
          if (lB[rows[i]] !== -1) raw.push([lX(rows[i]), rToY(rows[i])]);
        raw.push([lX(mnR), yBot]);

        // Simplify with Ramer–Douglas–Peucker (half-pixel tolerance), measured
        // against the original outline so error can't accumulate.
        const tol = 0.5 * Math.min(cW, cH);
        const rdp = (p) => {
          if (p.length < 3) return p;
          const [ax, ay] = p[0],
            [bx, by] = p[p.length - 1];
          const len = Math.hypot(bx - ax, by - ay);
          let maxD = -1,
            idx = 0;
          for (let i = 1; i < p.length - 1; i++) {
            const d =
              len < 1e-9
                ? Math.hypot(p[i][0] - ax, p[i][1] - ay)
                : Math.abs((bx - ax) * (p[i][1] - ay) - (by - ay) * (p[i][0] - ax)) /
                  len;
            if (d > maxD) {
              maxD = d;
              idx = i;
            }
          }
          if (maxD <= tol) return [p[0], p[p.length - 1]];
          return [...rdp(p.slice(0, idx + 1)).slice(0, -1), ...rdp(p.slice(idx))];
        };
        const poly = rdp(raw);
        const pts = poly.map((p) => `(${fA(p[0])},${fA(p[1])})`);
        // Same shades as geometry areas
        if (ag.style !== "none") {
          const shade = `${ag.color ?? "gray"}!${ag.style === "solid light" ? 25 : 55}`;
          lines.push(`\\fill[${shade}] ${pts.join(" -- ")} -- cycle;`);
        }
        if (ag.label && cnt > 0)
          lines.push(
            `\\node[scale=1.2] at (${fA(cToX(Math.round(sumC / cnt)))},${fA(rToY(Math.round(sumR / cnt)))}) {$${ag.label}$};`,
          );
      }
    }

    for (const g of graphs) {
      const tr = g.transforms || [];
      const pr = g.postRanges || {};
      const f = (n) => parseFloat(n.toFixed(6));
      const drawOpts = (g.dotted ? "thick, dotted" : g.dashed ? "thick, dashed" : "thick") + (g.color ? `, ${g.color}` : "");
      // x[a;b] before >> = pre-transform domain → convert to screen coords via invXTr
      // x[a;b] after  >> = post-transform screen coords → use directly
      const xLoEff = pr.xFrom ?? (g.xFrom != null ? invXTr(g.xFrom, tr) : null);
      const xHiEff = pr.xTo ?? (g.xTo != null ? invXTr(g.xTo, tr) : null);
      const yLoEff = pr.yFrom ?? g.yFrom ?? null;
      const yHiEff = pr.yTo ?? g.yTo ?? null;
      const domX = () => {
        let lo = xLoEff ?? xStart;
        let hi = xHiEff ?? xEnd;

        if (!isFinite(lo)) lo = xStart;
        if (!isFinite(hi)) hi = xEnd;

        if (lo > hi) [lo, hi] = [hi, lo];

        return [lo, hi];
      };

      if (g.vertical) {
        const x = applyXTr(g.x, tr);
        const yA = applyYTr(g.yFrom ?? yStart, tr);
        const yB = applyYTr(g.yTo ?? yEnd, tr);
        lines.push(
          `\\draw[${drawOpts}] (${f(x)},${f(Math.min(yA, yB))}) -- (${f(x)},${f(Math.max(yA, yB))});`,
        );
        continue;
      }

      if (g.parabola) {
        let [xLo, xHi] = domX();
        if (!tr.length) {
          const yLo = g.yFrom ?? yStart,
            yHi = g.yTo ?? yEnd;
          const solveY = (yB) => {
            const d = g.b * g.b - 4 * g.a * (g.c - yB);
            if (d < 0) return null;
            const sq = Math.sqrt(d);
            return [(-g.b - sq) / (2 * g.a), (-g.b + sq) / (2 * g.a)].sort(
              (u, v) => u - v,
            );
          };
          const cr = g.a > 0 ? solveY(yHi) : solveY(yLo);
          if (cr) {
            xLo = Math.max(xLo, cr[0]);
            xHi = Math.min(xHi, cr[1]);
          }
        }
        if (xLo >= xHi) continue;
        const base = `(${f(g.a)}*\\x + ${f(g.b)})*\\x + ${f(g.c)}`;
        lines.push(
          `\\draw[${drawOpts}] plot[domain=${f(xLo)}:${f(xHi)}, samples=60, smooth] (\\x, {${trExpr(base, tr)}});`,
        );
        continue;
      }

      if (g.cubic) {
        let [xLo, xHi] = domX();
        xLo = Math.max(xLo, xStart);
        xHi = Math.min(xHi, xEnd);
        if (xLo >= xHi) continue;

        const coeffs = [
          { c: g.d, j: 0 },
          { c: g.c, j: 1 },
          { c: g.b, j: 2 },
          { c: g.a, j: 3 },
        ].filter((t) => Math.abs(t.c) > 1e-9);
        const base =
          coeffs.length === 0
            ? "0"
            : coeffs
                .map(({ c, j }, i) => {
                  const cs = f(c);
                  const term =
                    j === 0
                      ? `${cs}`
                      : j === 1
                        ? `${cs}*\\x`
                        : `${cs}*\\x^${j}`;
                  return i === 0 ? term : (c >= 0 ? "+" : "") + term;
                })
                .join("");

        const yLo = yLoEff ?? yStart;
        const yHi = yHiEff ?? yEnd;
        const hasYClip = yLoEff !== null || yHiEff !== null;
        if (hasYClip) {
          lines.push(`\\begin{scope}`);
          lines.push(
            `\\clip (${f(xLo)},${f(yLo)}) rectangle (${f(xHi)},${f(yHi)});`,
          );
        }
        lines.push(
          `\\draw[${drawOpts}] plot[domain=${f(xLo)}:${f(xHi)}, samples=60, smooth] (\\x, {${trExpr(base, tr)}});`,
        );
        if (hasYClip) lines.push(`\\end{scope}`);
        continue;
      }

      if (g.hyperbola) {
        const eps = 0.01;
        const [xLo, xHi] = domX();
        const singScreen = invXTr(0, tr); // where the asymptote is in screen coords
        const base = `${f(g.k)}/\\x`;
        const drawHBranch = (lo, hi) => {
          if (lo < hi)
            lines.push(
              `\\draw[${drawOpts}] plot[domain=${f(lo)}:${f(hi)}, samples=80, smooth] (\\x, {${trExpr(base, tr)}});`,
            );
        };
        if (singScreen > xLo && singScreen < xHi) {
          drawHBranch(xLo, singScreen - eps);
          drawHBranch(singScreen + eps, xHi);
        } else {
          drawHBranch(xLo, xHi);
        }
        continue;
      }

      if (g.trig) {
        const [xLo, xHi] = domX();
        const drawBranches = (baseExpr, isAsymptote) => {
          const expr = trExpr(baseExpr, tr);
          const eps = 0.04;
          const fLo = applyXTr(xLo, tr),
            fHi = applyXTr(xHi, tr);
          const fMin = Math.min(fLo, fHi),
            fMax = Math.max(fLo, fHi);
          const asyms = [];
          for (let n = Math.floor(fMin) - 2; n <= Math.ceil(fMax) + 2; n++)
            if (isAsymptote(n)) {
              const sx = invXTr(n, tr);
              if (sx > xLo && sx < xHi) asyms.push(sx);
            }
          asyms.sort((a, b) => a - b);
          let prev = xLo;
          for (const a of asyms) {
            if (a - eps <= prev) {
              prev = Math.max(prev, a + eps);
              continue;
            }
            const hi = Math.min(a - eps, xHi);
            if (prev < hi)
              lines.push(
                `\\draw[${drawOpts}] plot[domain=${f(prev)}:${f(hi)}, samples=60, smooth] (\\x, {${expr}});`,
              );
            prev = a + eps;
          }
          if (prev < xHi)
            lines.push(
              `\\draw[${drawOpts}] plot[domain=${f(prev)}:${f(xHi)}, samples=60, smooth] (\\x, {${expr}});`,
            );
        };
        const sinExpr = trExpr("sin(\\x * 90)", tr);
        const cosExpr = trExpr("cos(\\x * 90)", tr);
        if (g.trig === "sin")
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(xLo)}:${f(xHi)}, samples=100, smooth] (\\x, {${sinExpr}});`,
          );
        else if (g.trig === "cos")
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(xLo)}:${f(xHi)}, samples=100, smooth] (\\x, {${cosExpr}});`,
          );
        else if (g.trig === "tan")
          drawBranches("tan(\\x * 90)", (n) => n % 2 !== 0);
        else if (g.trig === "cot")
          drawBranches("cos(\\x * 90) / sin(\\x * 90)", (n) => n % 2 === 0);
        continue;
      }

      if (g.generic) {
        // --- NEW: function expression mode ---
        if (g.expr) {
          const [xLo, xHi] = domX();
          // Wrap x in parentheses: pgfmath substitutes \x textually, so
          // \x^2 at x=-2 would become -2^2 = -4.
          const expr = trExpr(g.expr.replace(/\bx\b/g, "(\\x)"), tr);
          const N = 300;
          const step = (xHi - xLo) / N;
          const fx = compileExpr(g.expr) ?? (() => 0);
          const evalY = (screenX) => {
            const y = fx(applyXTr(screenX, tr));
            return y == null ? NaN : applyYTr(y, tr);
          };
          const jumpThreshold = Math.abs((yHiEff ?? yEnd) - (yLoEff ?? yStart)) * 4;
          const breaks = [];
          let prevY = evalY(xLo);
          for (let i = 1; i <= N; i++) {
            const sx = xLo + i * step;
            const y = evalY(sx);
            if (isFinite(prevY) !== isFinite(y) || (isFinite(prevY) && isFinite(y) && Math.abs(y - prevY) > jumpThreshold))
              breaks.push(xLo + (i - 0.5) * step);
            prevY = y;
          }
          const eps = step * 0.6;
          let seg = xLo;
          for (const br of breaks) {
            if (seg < br - eps)
              lines.push(`\\draw[${drawOpts}] plot[domain=${f(seg)}:${f(br - eps)}, samples=80, smooth] (\\x, {${expr}});`);
            seg = br + eps;
          }
          if (seg < xHi)
            lines.push(`\\draw[${drawOpts}] plot[domain=${f(seg)}:${f(xHi)}, samples=80, smooth] (\\x, {${expr}});`);
          continue;
        }

        // --- EXISTING: points mode ---
        const pts = g.points.map((p) => ({
          ...p,
          x: applyXTr(p.x, tr),
          y: applyYTr(p.y, tr),
        }));

        const np = pts.length;
        if (np < 2) continue;

        const fv = (v) => parseFloat(v.toFixed(4));

        if (!g.smooth) {
          lines.push(
            `\\draw[${drawOpts}] ${pts
              .map((p) => `(${fv(p.x)},${fv(p.y)})`)
              .join(" -- ")};`,
          );
        } else {
          const slopes = pts.map((pt, i) => {
            if (pt.vertex) return 0;
            if (i === 0)
              return (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x || 1e-9);
            if (i === np - 1)
              return (
                (pts[np - 1].y - pts[np - 2].y) /
                (pts[np - 1].x - pts[np - 2].x || 1e-9)
              );
            return (
              (pts[i + 1].y - pts[i - 1].y) /
              (pts[i + 1].x - pts[i - 1].x || 1e-9)
            );
          });

          let path = `(${fv(pts[0].x)},${fv(pts[0].y)})`;

          for (let i = 0; i < np - 1; i++) {
            const x0 = pts[i].x,
              y0 = pts[i].y,
              m0 = slopes[i];
            const x1 = pts[i + 1].x,
              y1 = pts[i + 1].y,
              m1 = slopes[i + 1];

            const dx = x1 - x0;

            path += ` .. controls (${fv(x0 + dx / 3)},${fv(
              y0 + (dx * m0) / 3,
            )}) and (${fv(x1 - dx / 3)},${fv(y1 - (dx * m1) / 3)}) .. (${fv(
              x1,
            )},${fv(y1)})`;
          }

          lines.push(`\\draw[${drawOpts}] ${path};`);
        }

        continue;
      }

      if (g.circle) {
        lines.push(`\\draw[${drawOpts}] (${f(g.cx)},${f(g.cy)}) circle (${f(g.r)});`);
        continue;
      }

      if (g.sqrt) {
        const [rawSqrtLo, rawSqrtHi] = domX();
        let lo = rawSqrtLo,
          hi = rawSqrtHi;
        // The sqrt argument in screen coords is a*\x + b; valid when a*\x + b >= 0
        let a = 1,
          b = 0;
        for (const t of tr) {
          if (t.type === "hshift") {
            b += t.value;
          } else if (t.type === "hscale") {
            a *= t.value;
            b *= t.value;
          } else if (t.type === "hflip") {
            a = -a;
            b = -b;
          }
        }
        if (Math.abs(a) < 1e-9) {
          if (b < 0) continue;
        } else {
          const threshold = -b / a;
          if (a > 0) lo = Math.max(lo, threshold);
          else hi = Math.min(hi, threshold);
        }
        if (lo < hi)
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(lo)}:${f(hi)}, samples=60, smooth] (\\x, {${trExpr("sqrt(\\x)", tr)}});`,
          );
        continue;
      }

      if (g.cbrt) {
        const [xLo, xHi] = domX();
        // Track the linear argument of cbrt: T(x) = a*x + b, zero at x = -b/a
        let a = 1, b = 0;
        for (const t of tr) {
          if (t.type === "hshift") b += t.value;
          else if (t.type === "hscale") { a *= t.value; b *= t.value; }
          else if (t.type === "hflip") { a = -a; b = -b; }
        }
        // nLo..nHi: domain where T(x)<0 (use negative-safe formula)
        // pLo..pHi: domain where T(x)>0
        let [nLo, nHi, pLo, pHi] = [xLo, xHi, xLo, xHi];
        if (Math.abs(a) < 1e-9) {
          if (b > 0) nLo = nHi;       // constant positive: no negative branch
          else if (b < 0) pHi = pLo;  // constant negative: no positive branch
          else { nLo = nHi; pHi = pLo; } // constant zero
        } else {
          const split = -b / a;
          if (a > 0) { nHi = Math.min(nHi, split); pLo = Math.max(pLo, split); }
          else       { nLo = Math.max(nLo, split);  pHi = Math.min(pHi, split); }
        }
        if (nLo < nHi)
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(nLo)}:${f(nHi)}, samples=60, smooth] (\\x, {${trExpr("-((-\\x)^(1/3))", tr)}});`,
          );
        if (pLo < pHi)
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(pLo)}:${f(pHi)}, samples=60, smooth] (\\x, {${trExpr("\\x^(1/3)", tr)}});`,
          );
        continue;
      }

      if (g.log) {
        const [rawLogLo, rawLogHi] = domX();
        let lo = rawLogLo,
          hi = rawLogHi;
        const logEps = 0.01;
        // The log argument in screen coords is a*\x + b; valid when a*\x + b > 0
        let a = 1,
          b = 0;
        for (const t of tr) {
          if (t.type === "hshift") {
            b += t.value;
          } else if (t.type === "hscale") {
            a *= t.value;
            b *= t.value;
          } else if (t.type === "hflip") {
            a = -a;
            b = -b;
          }
        }
        if (Math.abs(a) < 1e-9) {
          if (b <= 0) continue;
        } else {
          const threshold = -b / a;
          if (a > 0) lo = Math.max(lo, threshold + logEps);
          else hi = Math.min(hi, threshold - logEps);
        }
        if (lo < hi)
          lines.push(
            `\\draw[${drawOpts}] plot[domain=${f(lo)}:${f(hi)}, samples=60, smooth] (\\x, {${trExpr(`ln(\\x)/ln(${f(g.a)})`, tr)}});`,
          );
        continue;
      }

      if (g.exp) {
        const [lo, hi] = domX();
        lines.push(
          `\\draw[${drawOpts}] plot[domain=${f(lo)}:${f(hi)}, samples=60, smooth] (\\x, {${trExpr(`exp(\\x*ln(${f(g.a)}))`, tr)}});`,
        );
        continue;
      }

      // linear line fallthrough
      {
        let [xLo, xHi] = domX();
        const yLo = g.yFrom ?? yStart,
          yHi = g.yTo ?? yEnd;
        if (g.m !== 0) {
          const xAtYLo = (yLo - g.b) / g.m,
            xAtYHi = (yHi - g.b) / g.m;
          xLo = Math.max(xLo, Math.min(xAtYLo, xAtYHi));
          xHi = Math.min(xHi, Math.max(xAtYLo, xAtYHi));
        } else {
          if (g.b < yLo || g.b > yHi) continue;
        }
        if (xLo >= xHi) continue;
        const base = `${f(g.m)}*\\x+(${f(g.b)})`;
        const expr = trExpr(base, tr);
        lines.push(
          `\\draw[${drawOpts}] plot[domain=${f(xLo)}:${f(xHi)}, samples=2] (\\x, {${expr}});`,
        );
      }
    }
    lines.push(`\\end{scope}`);
  }

  if (showXAxis) {
    lines.push(`% X Axis`);
    lines.push(
      `\\draw[line width=${(1 * styleScale).toFixed(3)}pt] (${fn(xStart)},0) -- (${fn(xEnd)},0);`,
    );
    lines.push(
      `\\fill (${fn(xEnd)},0) -- (${fn(xEnd - arrowLen / xSc)},${fn(arrowWid / ySc)}) -- (${fn(xEnd - arrowLen / xSc)},${fn(-arrowWid / ySc)}) -- cycle;`,
    );
    if (xLabel !== "")
      lines.push(
        `\\node[below, scale=${(1.5 * styleScale).toFixed(3)}] at (${fn(xEnd - arrowWid / xSc)},0) {$${xLabel ?? "x"}$};`,
      );
  }

  if (showYAxis) {
    lines.push(`% Y Axis`);
    lines.push(
      `\\draw[line width=${(1 * styleScale).toFixed(3)}pt] (0,${fn(yStart)}) -- (0,${fn(yEnd)});`,
    );
    lines.push(
      `\\fill (0,${fn(yEnd)}) -- (${fn(-arrowWid / xSc)},${fn(yEnd - arrowLen / ySc)}) -- (${fn(arrowWid / xSc)},${fn(yEnd - arrowLen / ySc)}) -- cycle;`,
    );
    if (yLabel !== "")
      lines.push(
        `\\node[left, scale=${(1.5 * styleScale).toFixed(3)}] at (0,${fn(yEnd - arrowWid / ySc)}) {$${yLabel ?? "y"}$};`,
      );
  }

  const zeroXTick = xTicks.find((t) => t.value === "0");
  const zeroYTick = yTicks.find((t) => t.value === "0");
  const zeroTick = zeroXTick ?? zeroYTick;

  if (showXAxis) {
    lines.push(`% X Ticks`);
    for (const t of xTicks) {
      lines.push(
        `\\draw[line width=${(1 * styleScale).toFixed(3)}pt] (${t.value},${fn(-tickH / ySc)}) -- (${t.value},${fn(tickH / ySc)});`,
      );
      if (t.value !== "0")
        lines.push(
          `\\node[below, scale=${tickLabelScale.toFixed(3)}] at (${t.value},0) {$${t.label}$};`,
        );
    }
  }

  if (showYAxis) {
    lines.push(`% Y Ticks`);
    for (const t of yTicks) {
      lines.push(
        `\\draw[line width=${(1 * styleScale).toFixed(3)}pt] (${fn(-tickH / xSc)},${t.value}) -- (${fn(tickH / xSc)},${t.value});`,
      );
      if (t.value !== "0")
        lines.push(
          `\\node[left, scale=${tickLabelScale.toFixed(3)}] at (0,${t.value}) {$${t.label}$};`,
        );
    }
  }

  if (zeroTick && showXAxis && showYAxis)
    lines.push(
      `\\node[below left, scale=${tickLabelScale.toFixed(3)}] at (0,0) {$${zeroTick.label}$};`,
    );

  if (points.length > 0) {
    lines.push(`% Points`);
    for (const p of points) {
      // Skip points outside the visible area
      if (p.x < xStart || p.x > xEnd || p.y < yStart || p.y > yEnd) {
        continue;
      }

      if (p.xLine)
        lines.push(
          `\\draw[dotted, line width=${(1.5 * styleScale).toFixed(3)}pt] (${p.x},${p.y}) -- (${p.x},0);`,
        );
      if (p.yLine)
        lines.push(
          `\\draw[dotted, line width=${(1.5 * styleScale).toFixed(3)}pt] (${p.x},${p.y}) -- (0,${p.y});`,
        );
      if (p.pointStyle === "filled")
        lines.push(
          `\\fill (${p.x},${p.y}) circle (${(3.2 * styleScale).toFixed(3)}pt);`,
        );
      else if (p.pointStyle === "hollow")
        lines.push(
          `\\draw[line width=${(1 * styleScale).toFixed(3)}pt, fill=white] (${p.x},${p.y}) circle (${(3.2 * styleScale).toFixed(3)}pt);`,
        );
      if (p.label) {
        const pos =
          p.labelPos ??
          (p.x === 0 && p.y === 0
            ? "below left"
            : `${p.y < 0 ? "below" : "above"} ${p.x < 0 ? "left" : "right"}`);
        lines.push(
          `\\node[${pos}, scale=${(1.5 * styleScale).toFixed(3)}] at (${p.x},${p.y}) {$${p.label}$};`,
        );
      }
    }
  }

  if (angles.length > 0) {
    lines.push(`% Angles`);
    const R = 0.6;
    const rx = R / xSc,
      ry = R / ySc;
    for (const ang of angles) {
      const { x1, y1, x2, y2, x3, y3, right, label } = ang;
      // Physical-space direction vectors from vertex
      const d1x = (x1 - x2) * xSc,
        d1y = (y1 - y2) * ySc;
      const d3x = (x3 - x2) * xSc,
        d3y = (y3 - y2) * ySc;
      const mag1 = Math.sqrt(d1x * d1x + d1y * d1y);
      const mag3 = Math.sqrt(d3x * d3x + d3y * d3y);
      if (mag1 < 1e-9 || mag3 < 1e-9) continue;
      const u1x = d1x / mag1,
        u1y = d1y / mag1;
      const u3x = d3x / mag3,
        u3y = d3y / mag3;
      const lw = `line width=${(1 * styleScale).toFixed(3)}pt`;

      if (right) {
        // Right-angle square mark: open L-shape path
        // Each corner is at physical distance R from vertex along respective ray
        const p1x = x2 + u1x * rx,
          p1y = y2 + u1y * ry;
        const p3x = x2 + u3x * rx,
          p3y = y2 + u3y * ry;
        const px = x2 + (u1x + u3x) * rx,
          py = y2 + (u1y + u3y) * ry;
        lines.push(
          `\\draw[${lw}] (${fn(p1x)},${fn(p1y)}) -- (${fn(px)},${fn(py)}) -- (${fn(p3x)},${fn(p3y)});`,
        );
      } else {
        // Arc: parametric ellipse in physical-angle space
        const a1 = (Math.atan2(d1y, d1x) * 180) / Math.PI;
        const a3raw = (Math.atan2(d3y, d3x) * 180) / Math.PI;
        let sweep = a3raw - a1;
        while (sweep > 180) sweep -= 360;
        while (sweep <= -180) sweep += 360;
        const a3 = a1 + sweep;
        lines.push(
          `\\draw[${lw}] plot[domain=${fn(a1)}:${fn(a3)},samples=30,smooth] ({${fn(x2)}+(${fn(rx)})*cos(\\x)},{${fn(y2)}+(${fn(ry)})*sin(\\x)});`,
        );
      }

      if (label) {
        const bisX = u1x + u3x,
          bisY = u1y + u3y;
        const bisMag = Math.sqrt(bisX * bisX + bisY * bisY);
        if (bisMag < 1e-9) continue;
        const buX = bisX / bisMag,
          buY = bisY / bisMag;
        const labelR = right ? R * Math.SQRT2 * 1.5 : R * 1.9;
        const lx = x2 + (buX * labelR) / xSc;
        const ly = y2 + (buY * labelR) / ySc;
        lines.push(
          `\\node[scale=${(1.5 * styleScale).toFixed(3)}] at (${fn(lx)},${fn(ly)}) {$${label}$};`,
        );
      }
    }
  }

  return `\\begin{document}\n\n\\begin{tikzpicture}[x=${fn(UNIT_CM * tikzScale * xSc)}cm,y=${fn(UNIT_CM * tikzScale * ySc)}cm]\n\n${lines.join("\n")}\n\n\\end{tikzpicture}\n\n\\end{document}`;
}
export default [
  // DEFAULT = medium now
  {
    prefix: "function:",
    syntaxCheck,
    compile: (c) => compile(c, false, 3, 2 / 3),
  },
  {
    prefix: "function[grid]:",
    syntaxCheck,
    compile: (c) => compile(c, true, 3, 2 / 3),
  },

  // MEDIUM (explicit, same as default)
  {
    prefix: "function[medium]:",
    syntaxCheck,
    compile: (c) => compile(c, false, 3, 2 / 3),
  },
  {
    prefix: "function[medium][grid]:",
    syntaxCheck,
    compile: (c) => compile(c, true, 3, 2 / 3),
  },

  // LARGE = previous default (scale 1)
  {
    prefix: "function[large]:",
    syntaxCheck,
    compile: (c) => compile(c, false, 3, 1),
  },
  {
    prefix: "function[large][grid]:",
    syntaxCheck,
    compile: (c) => compile(c, true, 3, 1),
  },

  // SMALL
  {
    prefix: "function[small]:",
    syntaxCheck,
    compile: (c) => compile(c, false, 3, 5 / 12),
  },
  {
    prefix: "function[small][grid]:",
    syntaxCheck,
    compile: (c) => compile(c, true, 3, 5 / 12),
  },
];
