/* ============================================================
   ProPDF — PDF → Excel engine v18 ("faithful layout")
   Copies whatever is on the page into Excel: any table, ledger,
   list, statement or plain text. Columns come from the page's own
   ruling lines, header labels and alignment — not from a guess about
   the document type. Formatting (bold, size, borders, shading,
   alignment, number & date formats) is carried across.
   Scanned pages are read with OCR at ~300 dpi plus a digits-only
   re-read of every number. 100% in the browser — no uploads.
   ============================================================ */
(function (root) {
  "use strict";
  var XT = {};

  /* ======================= 0. value recognition ======================= */
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
                 january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  var NUM_CORE = /^(?:(\d{1,2}(?:,\d{2})+,\d{3})|(\d{1,3}(?:,\d{3})+)|(\d+))(?:\.(\d+))?$/;

  /* "1,23,456.78" "(1,234.00)" "-12.5" "12.50%" "1,234.00 Dr" "₹ 500" → {v, fmt, dec, group} or null */
  function parseNum(raw) {
    if (raw == null) return null;
    var s = String(raw).replace(/\u00a0/g, " ").trim();
    if (!s || s.length > 32) return null;
    var suffix = null, pct = false, neg = null, cur = "";
    var m = /\s*(Dr|Cr|DR|CR|dr|cr)\.?$/.exec(s);
    if (m && /\d/.test(s.slice(0, m.index))) { suffix = m[1].charAt(0).toUpperCase() + m[1].charAt(1).toLowerCase(); s = s.slice(0, m.index).trim(); }
    m = /^(₹|Rs\.?|INR|\$|€|£)\s*/i.exec(s);
    if (m) { cur = m[0]; s = s.slice(m[0].length); }
    if (/^\(.*\)$/.test(s)) { neg = "paren"; s = s.slice(1, -1).trim(); }
    if (/^[-−–]\s/.test(s)) return null;                 // "- 1993" is a reference, not a negative
    if (/^[-−–]/.test(s)) { if (neg) return null; neg = "minus"; s = s.slice(1); }
    else if (/^\+/.test(s)) s = s.slice(1);
    if (/[-−]$/.test(s) && !neg) { neg = "trail"; s = s.slice(0, -1).trim(); }
    if (/%$/.test(s)) { pct = true; s = s.slice(0, -1).trim(); }
    if (!cur) { m = /^(₹|Rs\.?|INR|\$|€|£)\s*/i.exec(s); if (m) { cur = m[0]; s = s.slice(m[0].length); } }
    var n = NUM_CORE.exec(s);
    if (!n) {
      if (/^\.\d+$/.test(s)) n = [s, null, null, "0", s.slice(1)];
      else return null;
    }
    var intPart = n[1] || n[2] || n[3], dec = n[4] || "";
    // codes, not quantities: leading zeros ("002367"), very long digit runs (account numbers)
    if (n[3] && !dec && n[3].length > 1 && n[3].charAt(0) === "0") return null;
    if (intPart.replace(/,/g, "").length > 15) return null;
    var v = parseFloat(intPart.replace(/,/g, "") + (dec ? "." + dec : ""));
    if (!isFinite(v)) return null;
    if (neg) v = -v;
    var group = n[1] ? "in" : (n[2] ? "intl" : "none");
    return { v: pct ? v / 100 : v, dec: dec.length, group: group, neg: neg, suffix: suffix, pct: pct, cur: cur,
             fmt: numFmt(group, dec.length, neg, suffix, pct, cur) };
  }
  function numFmt(group, dec, neg, suffix, pct, cur) {
    var d = dec ? "." + new Array(dec + 1).join("0") : "";
    if (pct) return "0" + d + "%";
    var base = group === "none" ? "0" + d : "#,##0" + d;
    if (group === "in") base = "[>=10000000]##\\,##\\,##\\,##0" + d + ";[>=100000]##\\,##\\,##0" + d + ";##,##0" + d;
    var pre = cur ? '"' + cur.replace(/"/g, "") + '"' : "";
    var suf = suffix ? ' "' + suffix + '"' : "";
    if (group === "in") return base.split(";").map(function (p) { return p.replace(/(\[[^\]]+\])?(.*)/, "$1" + pre + "$2" + suf); }).join(";");
    var pos = pre + base + suf;
    if (neg === "paren") return pos + ";(" + pre + base + suf + ")";
    if (neg === "trail") return pos + ";" + pre + base + suf + "-";
    return pos === "0" ? "General" : pos;
  }

  /* dates — dd/mm vs mm/dd is decided per document (XT.dateOrder) */
  var DATE_PATTERNS = [
    { re: /^(\d{1,2})([\/\-.])(\d{1,2})\2(\d{4})$/, kind: "dmy4" },
    { re: /^(\d{1,2})([\/\-.])(\d{1,2})\2(\d{2})$/, kind: "dmy2" },
    { re: /^(\d{4})([\/\-.])(\d{1,2})\2(\d{1,2})$/, kind: "ymd" },
    { re: /^(\d{1,2})([\-\s\/.]?)([A-Za-z]{3,9})\.?\2(\d{2}|\d{4})$/, kind: "dMy" },
    { re: /^([A-Za-z]{3,9})\.?\s(\d{1,2}),?\s(\d{4})$/, kind: "Mdy" }
  ];
  function parseDate(raw, order) {
    var s = String(raw || "").trim();
    if (s.length < 6 || s.length > 20) return null;
    for (var i = 0; i < DATE_PATTERNS.length; i++) {
      var p = DATE_PATTERNS[i], m = p.re.exec(s);
      if (!m) continue;
      var d, mo, y, fmt, sep = m[2];
      if (p.kind === "dmy4" || p.kind === "dmy2") {
        var a = +m[1], b = +m[3];
        if (order === "mdy") { mo = a; d = b; } else { d = a; mo = b; }
        y = +m[4]; if (p.kind === "dmy2") y += y < 70 ? 2000 : 1900;
        var f1 = order === "mdy" ? (m[1].length === 2 ? "mm" : "m") : (m[1].length === 2 ? "dd" : "d");
        var f2 = order === "mdy" ? (m[3].length === 2 ? "dd" : "d") : (m[3].length === 2 ? "mm" : "m");
        var esc = sep === "-" ? "-" : "\\" + sep;
        fmt = f1 + esc + f2 + esc + (p.kind === "dmy4" ? "yyyy" : "yy");
      } else if (p.kind === "ymd") {
        y = +m[1]; mo = +m[3]; d = +m[4];
        var esc2 = sep === "-" ? "-" : "\\" + sep;
        fmt = "yyyy" + esc2 + "mm" + esc2 + "dd";
      } else if (p.kind === "dMy") {
        mo = MONTHS[m[3].toLowerCase()]; if (!mo) return null;
        d = +m[1]; y = +m[4]; if (m[4].length === 2) y += y < 70 ? 2000 : 1900;
        // Excel shows months as "Apr"; only convert when the PDF writes them the same way
        if (!/^[A-Z][a-z]{2}$/.test(m[3])) return { text: true, y: y, m: mo, d: d };
        var sp = sep === "" ? "" : (sep === "-" || sep === " " ? sep : "\\" + sep);
        fmt = (m[1].length === 2 ? "dd" : "d") + sp + "mmm" + sp + (m[4].length === 4 ? "yyyy" : "yy");
      } else {
        mo = MONTHS[m[1].toLowerCase()]; if (!mo) return null;
        d = +m[2]; y = +m[3];
        if (!/^[A-Z][a-z]{2}$/.test(m[1])) return { text: true, y: y, m: mo, d: d };
        fmt = 'mmm d, yyyy';
      }
      if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
      var serial = (Date.UTC(y, mo - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
      if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d) return null;
      return { serial: serial, fmt: fmt, y: y, m: mo, d: d };
    }
    return null;
  }
  /* look at every date-like token once: if any first part > 12 → dd/mm; if any second part > 12 → mm/dd */
  function dateOrder(texts) {
    var dmy = 0, mdy = 0;
    texts.forEach(function (t) {
      var m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/.exec(String(t).trim());
      if (!m) return;
      if (+m[1] > 12 && +m[2] <= 12) dmy++;
      if (+m[2] > 12 && +m[1] <= 12) mdy++;
    });
    return mdy > dmy ? "mdy" : "dmy";
  }
  function isDataToken(t) { return parseNum(t) != null || parseDate(t, "dmy") != null; }
  XT.parseNum = parseNum; XT.parseDate = parseDate; XT.dateOrder = dateOrder;

  /* ======================= 1. page readers ======================= */
  function mulM(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
            A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
            A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  function apM(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function hexOf(a) {   /* pdf.js 3.x hands fill/stroke colours over as [r,g,b] bytes (or "#rrggbb") */
    if (!a) return null;
    if (typeof a === "string") return a.replace(/^#/, "").toUpperCase();
    if (typeof a[0] === "string") return a[0].replace(/^#/, "").toUpperCase();
    if (a.length >= 3) return [a[0], a[1], a[2]].map(function (v) { v = Math.round(+v || 0); return ("0" + Math.max(0, Math.min(255, v)).toString(16)).slice(-2); }).join("").toUpperCase();
    return null;
  }
  function lum(hex) { if (!hex) return 1; var n = parseInt(hex, 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; }

  function mergeRules(list, key, lo, hi) {
    list.sort(function (a, b) { return a[key] - b[key] || a[lo] - b[lo]; });
    var out = [];
    list.forEach(function (s) {
      var last = out[out.length - 1];
      if (last && Math.abs(last[key] - s[key]) <= 1.2 && s[lo] <= last[hi] + 2) {
        last[hi] = Math.max(last[hi], s[hi]); last.w = Math.max(last.w || 0, s.w || 0);
      } else { var c = {}; for (var k in s) c[k] = s[k]; c.w = s.w || 0.5; out.push(c); }
    });
    return out;
  }

  /* ruling lines, shaded rectangles and image coverage, all in viewport (top-down) space */
  function vectorGraphics(page, vp, OPS) {
    return page.getOperatorList().then(function (ol) {
      var ctm = vp.transform.slice(), stack = [], pend = [], H = [], V = [], fills = [], images = [];
      var fillC = "000000", strokeC = "000000", lw = 1, cstack = [];
      var fns = ol.fnArray, args = ol.argsArray, PW = vp.width, PH = vp.height;
      var STROKE = {}, FILL = {}, FILLSTROKE = {};
      [OPS.stroke, OPS.closeStroke].forEach(function (k) { if (k != null) STROKE[k] = 1; });
      [OPS.fill, OPS.eoFill].forEach(function (k) { if (k != null) FILL[k] = 1; });
      [OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].forEach(function (k) { if (k != null) FILLSTROKE[k] = 1; });
      var scale = Math.hypot(vp.transform[0], vp.transform[1]) || 1;
      function addH(y, x0, x1, w) { if (x1 - x0 >= 5) H.push({ y: y, x0: x0, x1: x1, w: w }); }
      function addV(x, y0, y1, w) { if (y1 - y0 >= 5) V.push({ x: x, y0: y0, y1: y1, w: w }); }
      function lwDev() { return Math.max(0.3, lw * Math.hypot(ctm[0], ctm[1]) / scale); }
      function commit(mode) {          // mode: "s" stroke, "f" fill, "fs" both
        pend.forEach(function (p) {
          if (p.t === "seg") {
            if (mode === "f") return;
            var a = p.a, b = p.b;
            if (lum(strokeC) > 0.93) return;
            if (Math.abs(a[1] - b[1]) <= 1.2) addH((a[1] + b[1]) / 2, Math.min(a[0], b[0]), Math.max(a[0], b[0]), lwDev());
            else if (Math.abs(a[0] - b[0]) <= 1.2) addV((a[0] + b[0]) / 2, Math.min(a[1], b[1]), Math.max(a[1], b[1]), lwDev());
            return;
          }
          var x0 = p.x0, x1 = p.x1, y0 = p.y0, y1 = p.y1, bw = x1 - x0, bh = y1 - y0;
          if (mode !== "f" && lum(strokeC) <= 0.93) {
            var w = lwDev();
            if (bw >= 5) { addH(y0, x0, x1, w); addH(y1, x0, x1, w); }
            if (bh >= 5) { addV(x0, y0, y1, w); addV(x1, y0, y1, w); }
          }
          if (mode !== "s") {
            var L = lum(fillC);
            if (bh <= 2.6 && bw >= 5 && L < 0.8) addH((y0 + y1) / 2, x0, x1, Math.max(0.5, bh));
            else if (bw <= 2.6 && bh >= 5 && L < 0.8) addV((x0 + x1) / 2, y0, y1, Math.max(0.5, bw));
            else if (bw > 2.6 && bh > 2.6 && L < 0.985 && !(bw > 0.9 * PW && bh > 0.9 * PH))
              fills.push({ x0: x0, y0: y0, x1: x1, y1: y1, color: fillC });
          }
        });
        pend = [];
      }
      for (var i = 0; i < fns.length; i++) {
        var fn = fns[i], a = args[i];
        if (fn === OPS.save) { stack.push(ctm.slice()); cstack.push([fillC, strokeC, lw]); }
        else if (fn === OPS.restore) { if (stack.length) ctm = stack.pop(); if (cstack.length) { var cs = cstack.pop(); fillC = cs[0]; strokeC = cs[1]; lw = cs[2]; } }
        else if (fn === OPS.transform) ctm = mulM(ctm, a);
        else if (fn === OPS.setLineWidth) lw = a[0];
        else if (fn === OPS.setFillRGBColor) fillC = hexOf(a) || fillC;
        else if (fn === OPS.setStrokeRGBColor) strokeC = hexOf(a) || strokeC;
        else if (fn === OPS.setFillGray) fillC = hexOf([a[0] * 255, a[0] * 255, a[0] * 255]) || fillC;
        else if (fn === OPS.setStrokeGray) strokeC = hexOf([a[0] * 255, a[0] * 255, a[0] * 255]) || strokeC;
        else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = mulM(ctm, a[0]); }
        else if (fn === OPS.paintFormXObjectEnd) { if (stack.length) ctm = stack.pop(); }
        else if (fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject || fn === OPS.paintInlineImageXObject ||
                 fn === OPS.paintImageMaskXObject) {
          var c1 = apM(ctm, 0, 0), c2 = apM(ctm, 1, 1);
          var bx = { x0: Math.min(c1[0], c2[0]), x1: Math.max(c1[0], c2[0]), y0: Math.min(c1[1], c2[1]), y1: Math.max(c1[1], c2[1]) };
          var pw = (a && a[1]) || (a && a[0] && a[0].width) || 0;
          bx.ppi = pw && bx.x1 > bx.x0 ? pw / ((bx.x1 - bx.x0) / 72) : 0;
          images.push(bx);
        }
        else if (fn === OPS.constructPath) {
          var ops = a[0], co = a[1], k = 0, cur = null, start = null, sub = [];
          var flushSub = function () {
            if (sub.length >= 4) {
              var xs = sub.map(function (p) { return p[0]; }), ys = sub.map(function (p) { return p[1]; }), axis = true;
              for (var q = 1; q < sub.length; q++)
                if (Math.abs(sub[q][0] - sub[q - 1][0]) > 1.2 && Math.abs(sub[q][1] - sub[q - 1][1]) > 1.2) axis = false;
              if (axis) pend.push({ t: "box", x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys), poly: true });
            }
            sub = [];
          };
          for (var oi = 0; oi < ops.length; oi++) {
            var op = ops[oi];
            if (op === OPS.moveTo) { flushSub(); cur = apM(ctm, co[k], co[k + 1]); start = cur; sub = [cur]; k += 2; }
            else if (op === OPS.lineTo) { var nx = apM(ctm, co[k], co[k + 1]); if (cur) pend.push({ t: "seg", a: cur, b: nx }); cur = nx; sub.push(nx); k += 2; }
            else if (op === OPS.curveTo) { cur = apM(ctm, co[k + 4], co[k + 5]); sub = []; k += 6; }
            else if (op === OPS.curveTo2 || op === OPS.curveTo3) { cur = apM(ctm, co[k + 2], co[k + 3]); sub = []; k += 4; }
            else if (op === OPS.closePath) { if (cur && start) pend.push({ t: "seg", a: cur, b: start }); cur = start; }
            else if (op === OPS.rectangle) {
              var p1 = apM(ctm, co[k], co[k + 1]), p2 = apM(ctm, co[k] + co[k + 2], co[k + 1] + co[k + 3]);
              pend.push({ t: "box", x0: Math.min(p1[0], p2[0]), x1: Math.max(p1[0], p2[0]), y0: Math.min(p1[1], p2[1]), y1: Math.max(p1[1], p2[1]) });
              k += 4;
            }
          }
          flushSub();
        }
        else if (STROKE[fn]) { pend = pend.filter(function (p) { return !p.poly; }); commit("s"); }
        else if (FILL[fn]) { pend = pend.filter(function (p) { return p.t === "box"; }); commit("f"); }
        else if (FILLSTROKE[fn]) { commit("fs"); }
        else if (fn === OPS.endPath) pend = [];
      }
      var area = 0;
      images.forEach(function (b) { area += Math.max(0, Math.min(b.x1, PW) - Math.max(b.x0, 0)) * Math.max(0, Math.min(b.y1, PH) - Math.max(b.y0, 0)); });
      return { hr: mergeRules(H, "y", "x0", "x1"), vr: mergeRules(V, "x", "y0", "y1"), fills: fills,
               imageCover: area / (PW * PH), imagePpi: images.reduce(function (m, b) { return Math.max(m, b.ppi || 0); }, 0) };
    }).catch(function () { return { hr: [], vr: [], fills: [], imageCover: 0, imagePpi: 0 }; });
  }

  /* text layer → words (with bold/italic/size) in viewport space */
  var measureCtx = null;
  function measure(text, size, family, bold) {
    try {
      if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
      measureCtx.font = (bold ? "bold " : "") + Math.max(1, size) + "px " + (family || "sans-serif");
      return measureCtx.measureText(text).width;
    } catch (e) { return text.length * size * 0.5; }
  }
  function fontInfo(page, name, styles) {
    var info = { bold: false, italic: false, family: (styles && styles[name] && styles[name].fontFamily) || "sans-serif" };
    try {
      if (page.commonObjs && page.commonObjs.has(name)) {
        var f = page.commonObjs.get(name), n = (f && (f.name || f.loadedName)) || "";
        info.bold = !!(f && (f.bold || f.black)) || /bold|black|heavy|semibold|demibold|[-,]bd\b|w[6-9]00/i.test(n);
        info.italic = !!(f && f.italic) || /italic|oblique/i.test(n);
      }
    } catch (e) { /* font not resolved — keep defaults */ }
    if (/bold/i.test(name)) info.bold = true;
    return info;
  }
  function textPage(page, OPS, Util) {
    var vp = page.getViewport({ scale: 1 });
    return vectorGraphics(page, vp, OPS).then(function (vec) {
      return page.getTextContent().then(function (tc) {
        var words = [], fcache = {};
        tc.items.forEach(function (it) {
          if (!it.str || !it.str.trim()) return;
          var tx = Util.transform(vp.transform, it.transform);
          var dirx = tx[0], diry = tx[1];
          if (Math.abs(Math.atan2(diry, dirx)) > 0.25) return;       // vertical / rotated labels are not table text
          var size = Math.hypot(tx[2], tx[3]) || it.height || 8;
          var x = tx[4], base = tx[5];
          var width = (it.width || 0) * Math.hypot(vp.transform[0], vp.transform[1]);
          var f = fcache[it.fontName] || (fcache[it.fontName] = fontInfo(page, it.fontName, tc.styles));
          var str = it.str.replace(/\s+$/, "");
          if (!width) width = measure(str, size, f.family, f.bold);
          var full = measure(it.str, size, f.family, f.bold) || 1, k = width / full;
          var re = /\S+/g, m;
          while ((m = re.exec(str))) {
            var pre = measure(str.slice(0, m.index), size, f.family, f.bold) * k;
            var ww = measure(m[0], size, f.family, f.bold) * k;
            words.push({ x0: x + pre, x1: x + pre + ww, top: base - size * 0.8, bottom: base + size * 0.2,
                         text: m[0], bold: f.bold, italic: f.italic, size: size });
          }
        });
        return { w: vp.width, h: vp.height, words: words, hr: vec.hr, vr: vec.vr, fills: vec.fills,
                 imageCover: vec.imageCover, imagePpi: vec.imagePpi, ocr: false };
      });
    });
  }
  XT.vectorGraphics = vectorGraphics; XT.textPage = textPage;

  /* ---------- scanned pages: render ~300 dpi → clean → find & erase rules → OCR → digits re-read ---------- */
  function otsu(gray) {
    var hist = new Array(256).fill(0), n = gray.length, i;
    for (i = 0; i < n; i++) hist[gray[i]]++;
    var sum = 0; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sumB = 0, wB = 0, best = 0, th = 128;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue;
      var wF = n - wB; if (!wF) break;
      sumB += i * hist[i];
      var mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; th = i; }
    }
    return th;
  }
  function toGray(img) {
    var d = img.data, n = img.width * img.height, g = new Uint8Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return g;
  }
  function blur3(g, W, H) {   // 3x3 box blur — tames JPEG noise before thresholding
    var o = new Uint8Array(g.length);
    for (var y = 0; y < H; y++) {
      var y0 = y > 0 ? y - 1 : y, y1 = y < H - 1 ? y + 1 : y;
      for (var x = 0; x < W; x++) {
        var x0 = x > 0 ? x - 1 : x, x1 = x < W - 1 ? x + 1 : x;
        o[y * W + x] = (g[y0 * W + x0] + g[y0 * W + x] + g[y0 * W + x1] + g[y * W + x0] + g[y * W + x] + g[y * W + x1] +
                        g[y1 * W + x0] + g[y1 * W + x] + g[y1 * W + x1]) / 9;
      }
    }
    return o;
  }
  /* long thin dark runs = ruling lines. returns rules in pixel space and a mask of their pixels */
  function findRules(bin, W, H) {
    var minH = Math.max(50, Math.round(W * 0.035)), minV = Math.max(50, Math.round(H * 0.025));
    var maxT = Math.max(7, Math.round(Math.min(W, H) * 0.004));
    var hr = [], vr = [], open = [], x, y, i;
    for (y = 0; y < H; y++) {
      var runs = [], row = y * W, sx = -1;
      for (x = 0; x <= W; x++) {
        var dark = x < W && bin[row + x] === 0;
        if (dark && sx < 0) sx = x;
        else if (!dark && sx >= 0) { if (x - sx >= minH) runs.push([sx, x]); sx = -1; }
      }
      var next = [];
      runs.forEach(function (r) {
        var hit = null;
        for (i = 0; i < open.length; i++) {
          var o = open[i];
          if (o.y1 === y - 1 && r[0] < o.x1 && r[1] > o.x0) { hit = o; break; }
        }
        if (hit) { hit.y1 = y; hit.x0 = Math.min(hit.x0, r[0]); hit.x1 = Math.max(hit.x1, r[1]); next.push(hit); open.splice(open.indexOf(hit), 1); }
        else next.push({ x0: r[0], x1: r[1], y0: y, y1: y });
      });
      open.forEach(function (o) { if (o.y1 - o.y0 + 1 <= maxT) hr.push(o); });
      open = next;
    }
    open.forEach(function (o) { if (o.y1 - o.y0 + 1 <= maxT) hr.push(o); });
    open = [];
    for (x = 0; x < W; x++) {
      var vruns = [], sy = -1;
      for (y = 0; y <= H; y++) {
        var d2 = y < H && bin[y * W + x] === 0;
        if (d2 && sy < 0) sy = y;
        else if (!d2 && sy >= 0) { if (y - sy >= minV) vruns.push([sy, y]); sy = -1; }
      }
      var nxt = [];
      vruns.forEach(function (r) {
        var hit = null;
        for (i = 0; i < open.length; i++) {
          var o = open[i];
          if (o.x1 === x - 1 && r[0] < o.y1 && r[1] > o.y0) { hit = o; break; }
        }
        if (hit) { hit.x1 = x; hit.y0 = Math.min(hit.y0, r[0]); hit.y1 = Math.max(hit.y1, r[1]); nxt.push(hit); open.splice(open.indexOf(hit), 1); }
        else nxt.push({ y0: r[0], y1: r[1], x0: x, x1: x });
      });
      open.forEach(function (o) { if (o.x1 - o.x0 + 1 <= maxT) vr.push(o); });
      open = nxt;
    }
    open.forEach(function (o) { if (o.x1 - o.x0 + 1 <= maxT) vr.push(o); });
    return { hr: hr, vr: vr };
  }
  function eraseRules(bin, W, rules) {
    var out = new Uint8Array(bin);
    rules.hr.forEach(function (r) { for (var y = Math.max(0, r.y0 - 1); y <= r.y1 + 1; y++) for (var x = r.x0; x < r.x1; x++) out[y * W + x] = 255; });
    rules.vr.forEach(function (r) { for (var y = r.y0; y < r.y1; y++) for (var x = Math.max(0, r.x0 - 1); x <= r.x1 + 1; x++) out[y * W + x] = 255; });
    return out;
  }
  function grayCanvas(g, W, H) {
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var ctx = c.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
    for (var i = 0, j = 0; i < g.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = g[i]; d[j + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  /* typical stroke thickness inside a word box (median dark run, rows and columns) — bold text has thicker strokes */
  function strokeWidth(bin, W, b) {
    var runs = [], h = b.y1 - b.y0, w = b.x1 - b.x0, x, y, n;
    for (y = b.y0; y < b.y1; y++) {
      n = 0;
      for (x = b.x0; x <= b.x1; x++) {
        if (x < b.x1 && bin[y * W + x] === 0) n++;
        else { if (n && n < 0.45 * h) runs.push(n); n = 0; }
      }
    }
    for (x = b.x0; x < b.x1; x++) {
      n = 0;
      for (y = b.y0; y <= b.y1; y++) {
        if (y < b.y1 && bin[y * W + x] === 0) n++;
        else { if (n && n < 0.3 * h) runs.push(n); n = 0; }
      }
    }
    if (runs.length < 4) return 0;
    runs.sort(function (a2, b2) { return a2 - b2; });
    return runs[Math.floor(runs.length / 2)] + 0.5 * runs[Math.floor(runs.length * 0.75)];
  }
  function parseTsv(tsv) {
    var out = [];
    (tsv || "").split(/\r?\n/).forEach(function (ln) {
      var c = ln.split("\t");
      if (c.length < 12 || c[0] !== "5") return;
      var t = (c[11] || "").trim(); if (!t) return;
      out.push({ x0: +c[6], y0: +c[7], x1: +c[6] + +c[8], y1: +c[7] + +c[9], conf: parseFloat(c[10]), text: t,
                 block: +c[2], par: +c[3], line: +c[4] });
    });
    return out;
  }
  /* OCR sometimes splits one token with a sliver of a gap ("30/1 1/2025", "HDFC 1208529981") */
  function glueSplitTokens(raw) {
    raw.sort(function (a, b) { return a.block - b.block || a.par - b.par || a.line - b.line || a.x0 - b.x0; });
    var out = [];
    raw.forEach(function (w) {
      var p = out[out.length - 1];
      var h = Math.min(w.y1 - w.y0, p ? p.y1 - p.y0 : 1e9);
      if (p && p.block === w.block && p.par === w.par && p.line === w.line && w.x0 - p.x1 >= -1 && w.x0 - p.x1 < 0.16 * h &&
          /[0-9\/\-.,]$/.test(p.text) && /^[0-9\/\-.,]/.test(w.text) || (p && p.block === w.block && p.line === w.line && w.x0 - p.x1 < 0.12 * h && w.x0 - p.x1 >= -1 && /[A-Z]$/.test(p.text) && /^\d{4,}$/.test(w.text))) {
        p.text += w.text; p.x1 = w.x1; p.y0 = Math.min(p.y0, w.y0); p.y1 = Math.max(p.y1, w.y1); p.conf = Math.min(p.conf, w.conf);
      } else out.push(w);
    });
    return out;
  }
  function fixOcrToken(t) {
    if (/^-?\(?\d{1,3}(?:[.,]\d{2,3})+(?:\.\d{1,2})?\)?$/.test(t) && /\.\d{2,3},/.test(t)) {
      var parts = t.split(/[.,]/), last = parts.pop();
      t = parts.join(",") + (/\.\d{1,2}\)?$/.test(t) && t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",") + last;
    }
    var m = /^([A-Z]{4})[Oo]([A-Z0-9]{6})([.,;]?)$/.exec(t);                       // IFSC: 5th character is always zero
    if (m && /\d/.test(m[2])) t = m[1] + "0" + m[2] + m[3];
    t = t.replace(/^([A-Z]{2,})[!\]|]$/, "$1I").replace(/^([A-Z]+)[!\]|]([A-Z]+)$/, "$1I$2");
    if (/\//.test(t)) t = t.replace(/([A-Za-z])'(\d)/g, "$1/$2");
    return t;
  }
  /* Accounting voucher abbreviations (Tally, Busy, Marg…) that OCR often garbles: Jrnl → Irnl / 3rni. */
  var VCH_WORDS = ["Jrnl", "Journal", "BPmt", "BRct", "Pymt", "Rcpt", "Rect", "Pmt", "Rct", "Cntr", "Contra", "Sale", "Sales", "Purc", "Purchase", "Payment", "Receipt", "CrNt", "DrNt"];
  function lookNorm(t) { return t.toLowerCase().replace(/[i1|!\]]/g, "l").replace(/3/g, "j").replace(/0/g, "o"); }
  function editDist(a, b) {
    var d = []; for (var i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (var j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function fixVoucherWord(t) {
    if (t.length < 4 || t.length > 9 || !/^[A-Za-z0-9|!\]]+$/.test(t) || /^\d+$/.test(t)) return null;
    if (VCH_WORDS.indexOf(t) >= 0) return null;
    var n = lookNorm(t), best = null, bd = 9;
    VCH_WORDS.forEach(function (v) { var dd = editDist(n, lookNorm(v)); if (dd < bd) { bd = dd; best = v; } });
    if (!best) return null;
    var garbled = /[0-9|!\]]/.test(t) || /^[Il]/.test(t) || /[a-z][A-Z]/.test(t.slice(1).replace(/^[A-Z]+/, "")) ;
    if (bd === 0 || (bd === 1 && best.length >= 4 && garbled)) return best;
    return null;
  }
  /* OCR gives ink boxes, not font sizes: allow for which letters reach up or down, then even out a line
     and snap near-body sizes to the page's body size so ordinary text doesn't come out in five sizes. */
  function inkSize(t, h) {
    var up = /[A-Z0-9bdfhklt()\/|\[\]{}!?'"#$%&@]/.test(t), down = /[gjpqy()\[\]{}|]/.test(t);
    var frac = (up ? 0.72 : 0.52) + (down ? 0.21 : 0);
    return h / frac;
  }
  function evenSizes(words) {
    if (!words.length) return;
    var sorted = words.slice().sort(function (a, b) { return a.top - b.top; }), lines = [];
    sorted.forEach(function (w) {
      var L = lines[lines.length - 1], cy = (w.top + w.bottom) / 2;
      if (L && cy > L.top && cy < L.bottom) { L.ws.push(w); L.bottom = Math.max(L.bottom, w.bottom); } else lines.push({ top: w.top, bottom: w.bottom, ws: [w] });
    });
    var all = [];
    lines.forEach(function (L) { L.size = median(L.ws.filter(function (w) { return /[A-Za-z0-9]{2}/.test(w.text); }).map(function (w) { return w.size; })) || median(L.ws.map(function (w) { return w.size; })); for (var i = 0; i < L.ws.length; i++) all.push(L.size); });
    var body = median(all);
    lines.forEach(function (L) {
      var sz = Math.abs(L.size / body - 1) < 0.2 ? body : L.size;
      sz = Math.round(sz * 2) / 2;
      L.ws.forEach(function (w) { w.size = sz; });
    });
  }
  var NUMISH = /^[\d.,:\/\-()%₹$]+$/;
  function numericish(t) {
    var d = (t.match(/\d/g) || []).length;
    if (d < 1 || d / t.length < 0.55) return false;
    var odd = t.replace(/[\d.,:\/\-()%₹$]/g, "");
    return odd.length <= 2 && /^[OoIlSBsZz§|!]*$/.test(odd);          // at most two look-alike characters, never real letters
  }
  /* OCR one page. ocr = {worker} from createOcr(). Returns words/rules in viewport (pt) space. */
  function ocrPage(page, ocr, vecInfo, onProgress) {
    var vp1 = page.getViewport({ scale: 1 });
    var scale = 300 / 72;
    var maxSide = 5200;
    if (Math.max(vp1.width, vp1.height) * scale > maxSide) scale = maxSide / Math.max(vp1.width, vp1.height);
    var vp = page.getViewport({ scale: scale });
    var c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    try { ctx.imageSmoothingQuality = "high"; } catch (e) { /* older browsers */ }
    return page.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" }).promise.then(function () {
      var W = c.width, H = c.height;
      var gray = toGray(ctx.getImageData(0, 0, W, H));
      var soft = blur3(gray, W, H), th = otsu(soft), bin = new Uint8Array(W * H);
      for (var i = 0; i < bin.length; i++) bin[i] = soft[i] <= th ? 0 : 255;
      var rules = findRules(bin, W, H);
      var clean = eraseRules(bin, W, rules);
      var pageCanvas = grayCanvas(clean, W, H);
      return ocr.read(pageCanvas, { psm: "6" }, function (p) { if (onProgress) onProgress(p * 0.8); }).then(function (data) {
        var raw = parseTsv(data.tsv).filter(function (w) { return !(w.conf < 25 && !/[A-Za-z0-9]{2}/.test(w.text)); });
        raw = raw.filter(function (w) { return !(/^[|_~`'"!]+$/.test(w.text) || (/^[—=]+$/.test(w.text) && w.conf < 60)); });
        // bold: stroke thickness vs the page's typical text of the same height
        raw = glueSplitTokens(raw);
        raw.forEach(function (w) {
          w.text = fixOcrToken(w.text);
          var v = fixVoucherWord(w.text); if (v) { w.text = v; w.unsure = true; }
        });
        raw.forEach(function (w) { w.sw = strokeWidth(bin, W, w); });
        var hs = raw.map(function (w) { return w.y1 - w.y0; }).sort(function (a, b) { return a - b; });
        var hMed = hs.length ? hs[Math.floor(hs.length / 2)] : 1;
        raw.forEach(function (w) { w.swn = w.sw / Math.sqrt(Math.max(4, w.y1 - w.y0) / hMed); });
        var sws = raw.filter(function (w) { return w.sw > 0 && /[A-Za-z0-9]{2}/.test(w.text); }).map(function (w) { return w.swn; }).sort(function (a, b) { return a - b; });
        var swMed = sws.length ? sws[Math.floor(sws.length * 0.4)] : 0;
        raw.forEach(function (w) { w.bold = swMed > 0 && w.swn > swMed * 1.3; });
        return rereadNumbers(raw, soft, W, H, ocr, onProgress).then(function () {
          var k = 1 / scale, confs = [];
          var words = raw.map(function (w) {
            confs.push(w.conf);
            return { x0: w.x0 * k, x1: w.x1 * k, top: w.y0 * k, bottom: w.y1 * k, text: w.text, bold: w.bold, italic: false,
                     size: inkSize(w.text, (w.y1 - w.y0) * k), conf: w.conf, alt: w.alt };
          });
          evenSizes(words);
          var hr = rules.hr.map(function (r) { return { y: (r.y0 + r.y1) / 2 * k, x0: r.x0 * k, x1: r.x1 * k, w: (r.y1 - r.y0 + 1) * k }; });
          var vr = rules.vr.map(function (r) { return { x: (r.x0 + r.x1) / 2 * k, y0: r.y0 * k, y1: r.y1 * k, w: (r.x1 - r.x0 + 1) * k }; });
          var mean = confs.length ? confs.reduce(function (a, b) { return a + b; }, 0) / confs.length : 0;
          return { w: vp1.width, h: vp1.height, words: words, hr: mergeRules(hr, "y", "x0", "x1"), vr: mergeRules(vr, "x", "y0", "y1"),
                   fills: [], ocr: true, conf: Math.round(mean * 10) / 10 };
        });
      });
    });
  }
  /* second (and if needed third) opinion on every number-like word, read with a digits-only alphabet */
  function stripRead(list, gray, W, H, ocr, targetH) {
    var pad = 6, gap = Math.round(targetH * 0.9), maxW = 0;
    var crops = list.map(function (w) {
      var sx = Math.max(pad, Math.round(0.28 * (w.y1 - w.y0)));
      var x0 = Math.max(0, w.x0 - sx), y0 = Math.max(0, w.y0 - pad), x1 = Math.min(W, w.x1 + sx), y1 = Math.min(H, w.y1 + pad);
      var s = targetH / Math.max(8, w.y1 - w.y0);
      var cw = Math.ceil((x1 - x0) * s), ch = Math.ceil((y1 - y0) * s);
      maxW = Math.max(maxW, cw);
      return { x0: x0, y0: y0, x1: x1, y1: y1, cw: cw, ch: ch };
    });
    var src = grayCanvas(gray, W, H);
    var c = document.createElement("canvas");
    c.width = maxW + 2 * gap;
    c.height = crops.reduce(function (s2, k) { return s2 + k.ch + gap; }, gap);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    try { ctx.imageSmoothingQuality = "high"; } catch (e) { /* ignore */ }
    var y = gap;
    crops.forEach(function (k) { k.cy = y + k.ch / 2; k.ty = y; ctx.drawImage(src, k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0, gap, y, k.cw, k.ch); y += k.ch + gap; });
    return ocr.read(c, { psm: "6", whitelist: "0123456789.,/-:()%" }).then(function (data) {
      var ws = parseTsv(data.tsv), res = crops.map(function () { return { parts: [], conf: [] }; });
      ws.forEach(function (w) {
        var cy = (w.y0 + w.y1) / 2, best = -1, bd = 1e9;
        crops.forEach(function (k, idx) { var d = Math.abs(k.cy - cy); if (d < bd) { bd = d; best = idx; } });
        if (best >= 0 && bd < crops[best].ch * 0.8) { res[best].parts.push(w); }
      });
      return res.map(function (r) {
        r.parts.sort(function (a, b) { return a.x0 - b.x0; });
        return { text: r.parts.map(function (p) { return p.text; }).join(""),
                 conf: r.parts.length ? Math.min.apply(null, r.parts.map(function (p) { return p.conf; })) : 0 };
      });
    });
  }
  function shapeOf(t) { return t.replace(/\d/g, "9"); }
  function rereadNumbers(raw, gray, W, H, ocr, onProgress) {
    var list = raw.filter(function (w) { return numericish(w.text); });
    if (!list.length) return Promise.resolve();
    var CH = 220, chunks = [];
    for (var i = 0; i < list.length; i += CH) chunks.push(list.slice(i, i + CH));
    var seq = Promise.resolve();
    chunks.forEach(function (chunk, ci) {
      seq = seq.then(function () {
        if (onProgress) onProgress(0.8 + 0.15 * ci / chunks.length);
        return stripRead(chunk, gray, W, H, ocr, 46).then(function (B) {
          var dis = [];
          chunk.forEach(function (w, j) {
            var a = w.text, b = B[j].text;
            if (!b || a === b) return;
            dis.push({ w: w, b: B[j] });
          });
          if (!dis.length) return;
          return stripRead(dis.map(function (d) { return d.w; }), gray, W, H, ocr, 70).then(function (C) {
            dis.forEach(function (d, j) {
              var a = d.w.text, b = d.b.text, c = C[j].text, pick = a;
              var aa = a.replace(/[OoIlSBsZz§|!]/g, "9");
              if (b && b === c && (shapeOf(b) === shapeOf(aa) || Math.abs(b.length - a.length) <= 1)) pick = b;   // two digit-only reads agree
              else if (c && c === a) pick = a;
              else if (b && shapeOf(b) === shapeOf(aa) && d.b.conf >= (d.w.conf || 0) - 5) pick = b;
              if (pick !== a) { d.w.alt = a; d.w.text = pick; }
              if (!(b === c || c === a)) d.w.unsure = true;
            });
          });
        });
      });
    });
    return seq;
  }
  /* one Tesseract worker per conversion (tesseract.js v5) */
  function createOcr(T, langs, logger) {
    var worker = null, lastPsm = null, lastWl = null, cb = null;
    function ensure() {
      if (worker) return Promise.resolve(worker);
      var o = { logger: function (m) { if (cb && m && m.status === "recognizing text") cb(m.progress || 0); if (logger) logger(m); } };
      for (var k in XT.ocrConfig) o[k] = XT.ocrConfig[k];     // test harness can point at local copies
      return Promise.resolve(T.createWorker(langs, 1, o)).then(function (w) { worker = w; return w; });
    }
    return {
      read: function (canvas, opt, onProgress) {
        cb = onProgress || null;
        return ensure().then(function (w) {
          var params = {};
          if (opt.psm !== lastPsm) { params.tessedit_pageseg_mode = opt.psm; lastPsm = opt.psm; }
          var wl = opt.whitelist || "";
          if (wl !== lastWl) { params.tessedit_char_whitelist = wl; lastWl = wl; }
          params.preserve_interword_spaces = "1";
          return w.setParameters(params).then(function () { return w.recognize(canvas, {}, { tsv: true, text: true }); });
        }).then(function (r) { cb = null; return r.data; });
      },
      done: function () { var w = worker; worker = null; return w && w.terminate ? w.terminate() : Promise.resolve(); }
    };
  }
  XT.ocrConfig = {};
  XT.ocrPage = ocrPage; XT.createOcr = createOcr;

  /* ======================= 2. layout: lines → tables → columns → rows ======================= */
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; }
  var VOCAB = /^(date|dt|dated|particulars?|description|desc|narration|details?|debit|credit|dr|cr|amount|amt|balance|bal|qty|quantity|rate|price|total|name|sr|s\.?no|sl|no|nos|number|chq|cheque|check|ref|reference|withdrawals?|deposits?|value|voucher|vch|type|account|a\/c|opening|closing|gst|gstin|hsn|sac|tax|taxable|cgst|sgst|igst|cess|unit|units|nav|item|items|code|remarks?|mode|status|email|e-mail|phone|mobile|contact|address|city|state|id|year|month|period|invoice|bill|party|ledger|group|tds|interest|principal|emi|due|paid|net|gross|discount|%|receipt|payment|scheme|folio|isin|scrip|security|transaction|txn|tran|posting|instrument|branch|charges|fee|fees|days|rs\.?|inr|₹|percentage|share|holder|designation|department|dept|age|dob|gender|pan|marks|grade|subject|class|roll|serial|particular|head|heads|nature|purchase|sale|sales|cost|gain|loss|profit|market|current|previous|prev|cy|py|fy|mrp|uom|batch|expiry|size|weight|from|to|in|out|basis|basic|hra|allowance|deduction|deductions|salary|employee|emp|code|location|remark)$/i;
  function cleanTok(t) { return t.replace(/^[^\w%₹]+|[^\w%₹.]+$/g, "").replace(/\.$/, ""); }

  function buildLines(words) {
    var hs = words.map(function (w) { return w.bottom - w.top; }).filter(function (h) { return h > 0; });
    var H = median(hs) || 8;
    var ws = words.slice().sort(function (a, b) { return (a.top + a.bottom) - (b.top + b.bottom); });
    var lines = [];
    ws.forEach(function (w) {
      var cy = (w.top + w.bottom) / 2, h = w.bottom - w.top, best = null, bo = 0;
      for (var i = lines.length - 1; i >= 0 && i >= lines.length - 4; i--) {
        var L = lines[i];
        var ov = Math.min(L.bottom, w.bottom) - Math.max(L.top, w.top);
        var need = 0.45 * Math.min(h, L.bottom - L.top);
        if (ov >= need && Math.abs(cy - L.cy) <= 0.6 * Math.max(h, L.h) && ov > bo) { best = L; bo = ov; }
      }
      if (best) {
        best.words.push(w); best.top = Math.min(best.top, w.top); best.bottom = Math.max(best.bottom, w.bottom);
        best.cy = (best.cy * (best.words.length - 1) + cy) / best.words.length;
      } else lines.push({ words: [w], top: w.top, bottom: w.bottom, cy: cy, h: h });
    });
    lines.forEach(function (L) {
      L.words.sort(function (a, b) { return a.x0 - b.x0; });
      // glue fragments printed without a space (character-by-character PDFs)
      var out = [];
      L.words.forEach(function (w) {
        var p = out[out.length - 1];
        if (p && w.x0 - p.x1 < 0.1 * Math.max(1, p.bottom - p.top) && w.x0 - p.x1 > -0.25 * Math.max(1, p.bottom - p.top) &&
            (p.frag || p.text.length <= 1 || w.text.length <= 1)) {
          p.frag = true;
          p.text += w.text; p.x1 = Math.max(p.x1, w.x1); p.bold = p.bold && w.bold;
        } else out.push({ x0: w.x0, x1: w.x1, top: w.top, bottom: w.bottom, text: w.text, bold: !!w.bold, italic: !!w.italic, size: w.size, conf: w.conf, alt: w.alt, unsure: w.unsure });
      });
      L.words = out;
      L.h = median(out.map(function (w) { return w.bottom - w.top; })) || H;
      L.x0 = out[0].x0; L.x1 = out[out.length - 1].x1;
    });
    lines.sort(function (a, b) { return a.top - b.top; });
    return lines;
  }
  function spaceWidth(lines) {
    var g = [];
    lines.forEach(function (L) {
      for (var i = 1; i < L.words.length; i++) {
        var d = L.words[i].x0 - L.words[i - 1].x1;
        if (d > 0 && d < 0.9 * L.h) g.push(d);
      }
    });
    g.sort(function (a, b) { return a - b; });
    var s = g.length ? g[Math.floor(g.length * 0.35)] : 0;
    var hs = median(lines.map(function (L) { return L.h; })) || 8;
    return Math.max(s || hs * 0.28, hs * 0.18);
  }
  function segmentsOf(L, gapMin) {
    var segs = [], cur = null;
    L.words.forEach(function (w) {
      if (cur && w.x0 - cur.x1 <= gapMin) { cur.words.push(w); cur.x1 = Math.max(cur.x1, w.x1); }
      else { cur = { words: [w], x0: w.x0, x1: w.x1 }; segs.push(cur); }
    });
    segs.forEach(function (s) { s.text = s.words.map(function (w) { return w.text; }).join(" "); });
    return segs;
  }
  function lineText(L) { return L.words.map(function (w) { return w.text; }).join(" "); }
  function dataCount(L) { return L.words.filter(function (w) { return isDataToken(w.text); }).length; }

  /* ---------- header lines ---------- */
  function ruleNear(page, y0, y1, x0, x1) {
    return (page.hr || []).some(function (r) { return r.y >= y0 && r.y <= y1 && Math.min(r.x1, x1) - Math.max(r.x0, x0) > 0.5 * (x1 - x0); });
  }
  function fillBehind(page, L) {
    return (page.fills || []).some(function (f) { return f.y0 <= L.cy && f.y1 >= L.cy && Math.min(f.x1, L.x1) - Math.max(f.x0, L.x0) > 0.5 * (L.x1 - L.x0); });
  }
  function headerScore(page, lines, i, sp) {
    var L = lines[i], toks = L.words;
    if (toks.length < 2) return 0;
    var txt = lineText(L);
    if (/\w\s*:\s*\S/.test(txt) && !/^\s*\S+\s*:\s*$/.test(txt)) return 0;           // "Key : value" pairs are not headers
    var amounts = toks.filter(function (w) { return parseNum(w.text) && !parseDate(w.text, "dmy") && !/^(19|20)\d\d$/.test(w.text); }).length;
    if (amounts / toks.length > 0.25) return 0;                            // dates / years as column titles are fine
    if (toks.some(function (w) { var n = parseNum(w.text); return n && (n.dec > 0 || n.group !== "none" || Math.abs(n.v) >= 10000); })) return 0;
    var vocab = toks.filter(function (w) { return VOCAB.test(cleanTok(w.text)); }).length;
    var segs = segmentsOf(L, L.sp * 2.2);
    var bold = toks.every(function (w) { return w.bold; });
    var italic = toks.every(function (w) { return w.italic; });
    var ruled = ruleNear(page, L.bottom - 2, L.bottom + 1.2 * L.h, L.x0, L.x1) || (toks.every(function (w) { return w.bold; }) && ruleNear(page, L.top - 1.2 * L.h, L.top + 2, L.x0, L.x1));
    var filled = fillBehind(page, L);
    var styled = bold || ruled || filled;
    if (italic && !filled) return 0;
    if (segs.length < 2 && !(vocab >= 2 && styled)) return 0;          // one run of words is a sentence, not a header row
    if (vocab === 0 && !(bold && segs.length >= 2) && !filled) return 0;
    var nextData = false;
    for (var j = i + 1; j < lines.length && j <= i + 5; j++) {
      if (lines[j].top - L.bottom > 6 * L.h) break;
      var sj = segmentsOf(lines[j], L.sp * 2.2).length, dj = dataCount(lines[j]);
      if ((dj >= 1 && (sj >= 2 || dj >= 2)) || (styled && sj >= 2 && !lines[j].words.every(function (w) { return w.bold; }))) { nextData = true; break; }
    }
    if (!nextData) return 0;
    var score = Math.min(vocab, 4) * 1.0 + (bold ? 1.5 : 0) + (segs.length >= 3 ? 1 : segs.length === 2 ? 0.5 : 0) + (ruled ? 1.5 : 0) + (filled ? 1.5 : 0);
    L.hdrStyled = styled;
    return score;
  }

  /* ---------- whitespace gutters across a set of lines ---------- */
  function gutters(lines, X0, X1, minW, tol) {
    // exact sweep over word intervals: free where at most `tol` lines cover x
    var ev = [];
    lines.forEach(function (L) { L.words.forEach(function (w) { ev.push([w.x0, 1]); ev.push([w.x1, -1]); }); });
    ev.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var out = [], cov = 0, freeFrom = null;
    for (var i = 0; i < ev.length; i++) {
      var x = ev[i][0];
      var before = cov;
      cov += ev[i][1];
      if (before > tol && cov <= tol) freeFrom = x;
      else if (before <= tol && cov > tol && freeFrom != null) {
        if (x - freeFrom >= minW && freeFrom > X0 && x < X1) out.push({ a: freeFrom, b: x, w: x - freeFrom, c: (freeFrom + x) / 2 });
        freeFrom = null;
      }
    }
    return out;
  }
  /* ---------- header labels: last header line defines them; lines above stack or span ---------- */
  function headerLabels(hdrLines, gut, sp) {
    var last = hdrLines[hdrLines.length - 1], labels = [];
    function gutterBetween(a, b) {   // a body column gap between the two header words' centres → separate labels
      var ca = (a.words[a.words.length - 1].x0 + a.words[a.words.length - 1].x1) / 2, cb = (b.x0 + b.x1) / 2;
      return gut.some(function (g) {
        var ov = Math.min(g.b, cb) - Math.max(g.a, ca);
        return ov > 0 && ov >= 0.3 * Math.min(g.w, cb - ca) && g.b > a.x1 - 0.6 * (a.x1 - a.x0) && g.a < b.x0 + 0.6 * (b.x1 - b.x0);
      });
    }
    last.words.forEach(function (w) {
      var cur = labels[labels.length - 1];
      if (cur && !gutterBetween(cur, w) && w.x0 - cur.x1 < 3.2 * sp) { cur.words.push(w); cur.x1 = Math.max(cur.x1, w.x1); }
      else labels.push({ words: [w], x0: w.x0, x1: w.x1 });
    });
    labels.forEach(function (l) { l.text = l.words.map(function (w) { return w.text; }).join(" "); l.cx = (l.x0 + l.x1) / 2; l.top = []; });
    var spans = [], upper = [];
    hdrLines.slice(0, -1).forEach(function (U) {
      segmentsOf(U, 1.6 * sp).forEach(function (seg) {
        var hit = labels.filter(function (l) { return Math.min(l.x1, seg.x1) - Math.max(l.x0, seg.x0) > 0; });
        if (hit.length === 1) { hit[0].top.push(seg.text); upper.push({ seg: seg, line: U, label: hit[0] }); }
        else if (hit.length > 1) spans.push({ text: seg.text, x0: seg.x0, x1: seg.x1, line: U, bold: seg.words.every(function (w) { return w.bold; }) });
        else {   // stacked label above an empty spot: make it its own label
          labels.push({ words: seg.words, x0: seg.x0, x1: seg.x1, cx: (seg.x0 + seg.x1) / 2, text: "", top: [seg.text] });
        }
      });
    });
    labels.sort(function (a, b) { return a.x0 - b.x0; });
    labels.forEach(function (l) { l.full = l.top.concat(l.text ? [l.text] : []).join("\n"); });
    return { labels: labels, spans: spans, upper: upper };
  }

  function classifySpans(hl, seps) {
    if (!hl.upper || !hl.upper.length || !seps.length) return;
    var lo = function (j) { return j === 0 ? -1e9 : seps[j - 1]; }, hi = function (j) { return j === seps.length ? 1e9 : seps[j]; };
    hl.upper.forEach(function (u) {
      var seg = u.seg, c = (seg.x0 + seg.x1) / 2, j = colOf(seps, c);
      var single = (Math.max(lo(j), seg.x0 - 200) + Math.min(hi(j), seg.x1 + 200)) / 2;
      var best = null;
      [[j - 1, j], [j, j + 1]].forEach(function (pr) {
        if (pr[0] < 0 || pr[1] > seps.length) return;
        var a = pr[0] === 0 ? Math.min(seg.x0, seps[0] - 60) : seps[pr[0] - 1], b = pr[1] === seps.length ? Math.max(seg.x1, seps[seps.length - 1] + 60) : seps[pr[1]];
        var pc = (a + b) / 2;
        if (seg.x1 > seps[pr[0]] - 0.5 && seg.x0 < seps[pr[0]] + 0.5 && (!best || Math.abs(pc - c) < best.d)) best = { d: Math.abs(pc - c), pr: pr };
      });
      if (best && best.d < Math.abs(single - c) && u.label) {
        // undo the stacking and record a span
        u.label.top = u.label.top.filter(function (t) { return t !== seg.text; });
        u.label.full = u.label.top.concat(u.label.text ? [u.label.text] : []).join("\n");
        hl.spans.push({ text: seg.text, x0: seg.x0, x1: seg.x1, line: u.line, bold: seg.words.every(function (w) { return w.bold; }) });
      }
    });
  }

  function isProse(L, X0, X1, sp) {
    var segs = segmentsOf(L, 2.2 * sp);
    if (segs.length !== 1) return false;
    if (dataCount(L) > 0 && L.words.length <= 4) return false;
    return (segs[0].x1 - segs[0].x0) > 0.45 * (X1 - X0) && dataCount(L) / L.words.length < 0.3;
  }

  /* separators (x positions) for one table, from vertical rules, header labels and body gutters */
  function tableColumns(T, sp) {
    var all = (T.header ? T.header : []).concat(T.body);
    var X0 = Math.min.apply(null, all.map(function (L) { return L.x0; })), X1 = Math.max.apply(null, all.map(function (L) { return L.x1; }));
    var bodyG = T.body.filter(function (L) { return !isProse(L, X0, X1, sp); });
    if (!bodyG.length) bodyG = T.body;
    var tol = bodyG.length >= 18 ? 1 : 0;
    var gut = gutters(bodyG, X0, X1, Math.max(0.8, 0.4 * sp), tol);
    var seps = [], gapSeps = [];
    var hl = null;
    // vertical rules that run through most of the table force column edges
    var forced = [];
    var yTop = all[0].top, yBot = all[all.length - 1].bottom, span = 0;
    T.pages.forEach(function (pg) {
      (pg.vr || []).forEach(function (r) {
        if (r.x <= X0 + 2 || r.x >= X1 - 2) return;
        var lines = all.filter(function (L) { return L.page === pg; });
        if (!lines.length) return;
        var t0 = lines[0].top, t1 = lines[lines.length - 1].bottom;
        var ov = Math.min(r.y1, t1) - Math.max(r.y0, t0);
        if (ov > 0.6 * (t1 - t0)) forced.push(r.x);
      });
    });
    forced.sort(function (a, b) { return a - b; });
    forced = forced.filter(function (x, i) { return i === 0 || x - forced[i - 1] > 3; });
    if (T.header) {
      hl = headerLabels(T.header, gut, sp);
      var labels = hl.labels;
      for (var i = 0; i + 1 < labels.length; i++) {
        var A = labels[i], B = labels[i + 1];
        var forcedIn = forced.filter(function (x) { return x > A.cx && x < B.cx; });
        if (forcedIn.length) { seps.push(forcedIn[0]); continue; }
        var cand = gut.filter(function (g) { return g.c > A.cx && g.c < B.cx && g.a >= A.x1 - 0.6 * (A.x1 - A.x0) && g.b <= B.x0 + 0.6 * (B.x1 - B.x0) + sp; });
        if (!cand.length) cand = gut.filter(function (g) { return g.c > A.cx && g.c < B.cx; });
        if (cand.length) {
          var best = cand.reduce(function (m, g) { return g.w > m.w * 1.15 ? g : m; });
          var near = cand.filter(function (g) { return g.w >= best.w / 1.15; });
          if (near.length > 1) {
            var mid = (A.x1 + B.x0) / 2;
            best = near.reduce(function (m, g) { return Math.abs(g.c - mid) < Math.abs(m.c - mid) ? g : m; });
          }
          seps.push(best.c);
          gapSeps.push(best.c);
          cand.forEach(function (g) {
            if (g === best || g.w < 2.4 * sp) return;
            var leftAl = bodyG.filter(function (L) { return L.words.some(function (w) { return w.x1 <= g.a + 0.3 && w.x1 >= g.a - 1.2 * sp; }); }).length;
            var rightAl = bodyG.filter(function (L) { return L.words.some(function (w) { return w.x0 >= g.b - 0.3 && w.x0 <= g.b + 1.2 * sp; }); }).length;
            var rightNum = bodyG.filter(function (L) { return L.words.some(function (w) { return w.x0 >= g.b - 0.3 && w.x0 <= g.b + 6 * sp && parseNum(w.text); }); }).length;
            if (leftAl >= 2 && (rightAl >= 2 || rightNum >= 2)) { seps.push(g.c); gapSeps.push(g.c); }
          });
        } else seps.push(B.x0 > A.x1 ? (A.x1 + B.x0) / 2 : (A.cx + B.cx) / 2);
      }
      // unlabeled columns left of the first / right of the last label
      var strong = 2.4 * sp;
      gut.forEach(function (g) {
        if (g.w < strong) return;
        if (g.b < labels[0].x0 - sp && bodyG.some(function (L) { return L.words.some(function (w) { return w.x1 < g.a + 0.5; }); })) seps.push(g.c);
        if (g.a > labels[labels.length - 1].x1 + sp && bodyG.some(function (L) { return L.words.some(function (w) { return w.x0 > g.b - 0.5; }); })) seps.push(g.c);
      });
    } else {
      var hs = median(bodyG.map(function (L) { return L.h; }));
      gut.forEach(function (g) { if (g.w >= Math.max(2.2 * sp, 0.55 * hs)) seps.push(g.c); });
    }
    forced.forEach(function (x) { if (!seps.some(function (s) { return Math.abs(s - x) < 4; })) seps.push(x); gapSeps.push(x); });
    seps.sort(function (a, b) { return a - b; });
    seps = seps.filter(function (x, i) { return i === 0 || x - seps[i - 1] > 2; });
    // numbers right-aligned on their own edge form a column even when they overlap a neighbour's numbers (Tally inner columns)
    var nx1 = [];
    bodyG.forEach(function (L) { L.words.forEach(function (w) { var n = parseNum(w.text); if (n && (n.dec > 0 || n.group !== "none")) nx1.push(w.x1); }); });
    nx1.sort(function (a, b) { return a - b; });
    var edges = [];
    nx1.forEach(function (x) { var e = edges[edges.length - 1]; if (e && x - e.x <= 1.5) { e.n++; e.x = (e.x * (e.n - 1) + x) / e.n; } else edges.push({ x: x, n: 1 }); });
    edges = edges.filter(function (e) { return e.n >= Math.max(2, 0.06 * nx1.length); });
    for (var ei = 0; ei + 1 < edges.length; ei++) {
      var e1 = edges[ei].x, e2 = edges[ei + 1].x;
      if (!seps.some(function (x) { return x > e1 - 0.5 && x < e2 + 0.5; })) { var xs = e1 + Math.min(0.4 * sp, (e2 - e1) / 2); seps.push(xs); gapSeps.push(xs); }
    }
    seps.sort(function (a, b) { return a - b; });
    // a header fragment over an empty gap (label wider than its column) joins its closest neighbouring label
    var changed = true;
    while (changed && hl) {
      changed = false;
      var cnt = new Array(seps.length + 1).fill(0);
      bodyG.forEach(function (L) { L.words.forEach(function (w) { cnt[colOf(seps, (w.x0 + w.x1) / 2)]++; }); });
      for (var q = 0; q <= seps.length && !changed; q++) {
        if (cnt[q] > 0) continue;
        var here = hl.labels.filter(function (l) { return colOf(seps, l.cx) === q; });
        var leftS = q - 1, rightS = q;
        if (here.length === 1) {
          var lb = here[0], li = hl.labels.indexOf(lb), Lft = hl.labels[li - 1], Rgt = hl.labels[li + 1];
          var gl = Lft ? lb.x0 - Lft.x1 : 1e9, gr = Rgt ? Rgt.x0 - lb.x1 : 1e9;
          var into = gl + 1 < gr ? Lft : Rgt;
          if (!into) continue;
          if (into === Lft) { into.words = into.words.concat(lb.words); into.text = (into.text ? into.text + " " : "") + lb.text; into.x1 = lb.x1; }
          else { into.words = lb.words.concat(into.words); into.text = lb.text + (into.text ? " " + into.text : ""); into.x0 = lb.x0; }
          into.full = into.top.concat(into.text ? [into.text] : []).join("\n"); into.cx = (into.x0 + into.x1) / 2;
          hl.labels.splice(li, 1);
          var rm = into === Lft ? leftS : rightS;
          if (rm >= 0 && rm < seps.length) seps.splice(rm, 1);
          // keep the moved column edge inside the real gap next to it
          changed = true;
        } else if (!here.length) {
          var cands = [];
          if (rightS < seps.length && gapSeps.indexOf(seps[rightS]) < 0) cands.push(rightS);
          if (leftS >= 0 && gapSeps.indexOf(seps[leftS]) < 0) cands.push(leftS);
          if (cands.length) { seps.splice(cands[0], 1); changed = true; }
        }
      }
    }
    // every remaining label-pair edge should sit in a real body gap when one exists
    if (hl) seps = seps.map(function (x) {
      if (gapSeps.indexOf(x) >= 0) return x;
      var g = gut.filter(function (g2) { return g2.a <= x + 3 * sp && g2.b >= x - 3 * sp; }).sort(function (a2, b2) { return b2.w - a2.w; })[0];
      return g ? g.c : x;
    });
    var numEdges = edges.map(function (e) { return e.x; });
    if (hl) classifySpans(hl, seps);
    return { seps: seps, X0: X0, X1: X1, labels: hl, gutters: gut, forced: forced, numEdges: numEdges };
  }
  function colOf(seps, x) { var j = 0; while (j < seps.length && x >= seps[j]) j++; return j; }
  function lineCells(L, seps, numEdges) {
    var cells = {};
    L.words.forEach(function (w) {
      var j = colOf(seps, (w.x0 + w.x1) / 2);
      if (numEdges && numEdges.length && parseNum(w.text)) {
        for (var e = 0; e < numEdges.length; e++) if (Math.abs(w.x1 - numEdges[e]) <= 1.5) { j = colOf(seps, numEdges[e] - 0.3); break; }
      }
      var c = cells[j] || (cells[j] = { words: [], x0: w.x0, x1: w.x1 });
      c.words.push(w); c.x0 = Math.min(c.x0, w.x0); c.x1 = Math.max(c.x1, w.x1);
    });
    Object.keys(cells).forEach(function (j) { var c = cells[j]; c.text = c.words.map(function (w) { return w.text; }).join(" "); });
    return cells;
  }
  XT._lines = buildLines; XT._gutters = gutters; XT._tableColumns = tableColumns; XT._headerScore = headerScore; XT._segmentsOf = segmentsOf;

  /* ---------- find tables on every page (header-led, continued across pages, or headerless runs) ---------- */
  function normSig(s) { return String(s).toLowerCase().replace(/[^a-z]/g, ""); }
  var PAGE_NO = /^\s*(page\s*(no\.?)?\s*:?\s*\d+(\s*(of|\/)\s*\d+)?|\d+\s*(of|\/)\s*\d+|-\s*\d+\s*-|\d{1,3})\s*$/i;
  function footerish(L) {
    var t = lineText(L);
    return PAGE_NO.test(t) || (L.page && L.top > 0.9 * L.page.h) || !L.words.some(function (w) {
      var n = parseNum(w.text); return (n && (n.dec > 0 || n.group !== "none")) || parseDate(w.text, "dmy");
    });
  }
  function findTables(pages) {
    var tables = [], open = null;
    pages.forEach(function (pg, pi) {
      var lines = pg.lines, n = lines.length, used = new Array(n), i, k;
      pg.lineTable = new Array(n);
      var cand = lines.map(function (L, idx) { return headerScore(pg, lines, idx, pg.sp) >= 2.5; });
      // header blocks: consecutive candidates (plus a data-free line hugging the top of one)
      var blocks = [];
      for (i = 0; i < n; i++) {
        if (!cand[i]) continue;
        if (blocks.length && !lines[i].hdrStyled && normSig(lineText(lines[i])) !== normSig(lines.slice(blocks[0].s, blocks[0].e + 1).map(lineText).join(" "))) continue;
        if (blocks.length && blocks[blocks.length - 1].e === i - 1) continue;      // the line right under a header is its first data row
        var b = { s: i, e: i };
        var boldOf = function (L) { return L.words.every(function (w) { return w.bold; }); };
        var hdrish = function (L) { var v = L.words.filter(function (w) { return VOCAB.test(cleanTok(w.text)); }).length; return L.words.length <= 5 || v >= 0.5 * L.words.length; };
        while (b.e + 1 < n && cand[b.e + 1] && lines[b.e + 1].top - lines[b.e].bottom < 0.9 * lines[b.e].h && boldOf(lines[b.e + 1]) === boldOf(lines[b.e]) && hdrish(lines[b.e + 1])) b.e++;
        var up = b.s - 1;
        if (up >= 0 && !cand[up] && dataCount(lines[up]) === 0 && !/:\s*\S/.test(lineText(lines[up])) &&
            lines[b.s].top - lines[up].bottom < 0.6 * lines[b.s].h &&
            lines[up].x0 >= lines[b.s].x0 - 4 * pg.sp && lines[up].x1 <= lines[b.s].x1 + 4 * pg.sp && segmentsOf(lines[up], 2.2 * pg.sp).length >= 2) b.s = up;
        blocks.push(b); i = b.e;
      }
      function bodyFrom(start, stop) {
        var body = [], gaps = [];
        for (k = start; k < stop; k++) {
          var L = lines[k];
          if (PAGE_NO.test(lineText(L))) break;
          if (body.length) {
            var g = L.top - body[body.length - 1].bottom, mg = median(gaps);
            if (g > Math.max(gaps.length >= 3 ? 3.2 * mg + 0.8 * L.h : 0, 2.8 * L.h)) break;
            gaps.push(Math.max(0, g));
          }
          body.push(L);
        }
        return body;
      }
      var firstBlockStart = blocks.length ? blocks[0].s : n;
      // continuation of a table left open on the previous page
      if (open) {
        var sigPrev = normSig(open.header ? open.header.map(lineText).join(" ") : "");
        var b0 = blocks[0];
        var repeat = b0 && open.header && normSig(lines.slice(b0.s, b0.e + 1).map(lineText).join(" ")) === sigPrev;
        var startAt = -1, hdrRep = null;
        if (repeat) { startAt = b0.e + 1; hdrRep = lines.slice(b0.s, b0.e + 1); blocks.shift(); firstBlockStart = blocks.length ? blocks[0].s : n; }
        else {
          for (k = 0; k < firstBlockStart; k++) {
            if (dataCount(lines[k]) >= 1 && (segmentsOf(lines[k], 2.2 * pg.sp).length >= 2 || dataCount(lines[k]) >= 2)) { startAt = k; break; }
          }
        }
        if (startAt >= 0) {
          var body = bodyFrom(startAt, firstBlockStart);
          if (body.length) {
            if (hdrRep) { open.repeatHeaders.push(hdrRep); hdrRep.forEach(function (L) { used[lines.indexOf(L)] = true; L.repeatHeader = open; }); }
            body.forEach(function (L) { used[lines.indexOf(L)] = true; open.body.push(L); });
            if (open.pages.indexOf(pg) < 0) open.pages.push(pg);
            var lastIdx = lines.indexOf(body[body.length - 1]);
            if (!(lastIdx === n - 1 || lines.slice(lastIdx + 1).every(footerish))) open = null;
          } else open = null;
        } else open = null;
      }
      blocks.forEach(function (b, bi) {
        var stop = bi + 1 < blocks.length ? blocks[bi + 1].s : n;
        var header = lines.slice(b.s, b.e + 1);
        var body = bodyFrom(b.e + 1, stop);
        if (!body.length) return;
        var T = { header: header, body: body, pages: [pg], repeatHeaders: [] };
        header.concat(body).forEach(function (L) { used[lines.indexOf(L)] = true; });
        tables.push(T);
        var lastIdx = lines.indexOf(body[body.length - 1]);
        open = (lastIdx === n - 1 || lines.slice(lastIdx + 1).every(footerish)) ? T : null;
      });
      if (!blocks.length && open && open.pages.indexOf(pg) < 0) open = null;
      // headerless tables: runs of multi-column lines carrying data
      var run = [];
      function flushRun() {
        if (run.length >= 3 && run.filter(function (L) { return dataCount(L) > 0; }).length >= Math.ceil(run.length * 0.5)) {
          var T2 = { header: null, body: run.slice(), pages: [pg], repeatHeaders: [] };
          var cols = tableColumns(T2, pg.sp);
          if (cols.seps.length >= 1) { T2.cols = cols; tables.push(T2); run.forEach(function (L) { used[lines.indexOf(L)] = true; }); }
        }
        run = [];
      }
      for (i = 0; i < n; i++) {
        var L = lines[i];
        var multi = !used[i] && segmentsOf(L, 2.2 * pg.sp).length >= 2;
        if (multi && run.length && L.top - run[run.length - 1].bottom > 2.6 * L.h) flushRun();
        if (multi) run.push(L); else flushRun();
      }
      flushRun();
      tables.forEach(function (T) {
        T.body.concat(T.header || []).forEach(function (L) { if (L.page === pg) L.table = T; });
      });
    });
    tables.forEach(function (T) {
      if (!T.cols) T.cols = tableColumns(T, T.pages[0].sp);
      // trailing prose (notes, disclaimers) is page text, not table rows
      while (T.body.length > 1 && isProse(T.body[T.body.length - 1], T.cols.X0, T.cols.X1, T.pages[0].sp) &&
             dataCount(T.body[T.body.length - 1]) === 0) { var L = T.body.pop(); L.table = null; }
    });
    tables.sort(function (a, b) { return pages.indexOf(a.pages[0]) - pages.indexOf(b.pages[0]) || a.body[0].top - b.body[0].top; });
    return tables;
  }

  /* ---------- rows: rules → bands; dated records; otherwise true word-wrap test ---------- */
  function groupRows(T, order) {
    var seps = T.cols.seps, sp = T.pages[0].sp, ncol = seps.length + 1;
    var lines = T.body.map(function (L) { return { L: L, cells: lineCells(L, seps, T.cols.numEdges) }; });
    // text that runs on past its column (normal word spacing, not starting where the next column's values start) stays in its cell
    var edgeL = [], edgeR = [];
    (function () {
      var lx = {}, rx = {};
      lines.forEach(function (o) { Object.keys(o.cells).forEach(function (jj) {
        var c = o.cells[jj], a = Math.round(c.x0), b = Math.round(c.x1);
        (lx[jj] || (lx[jj] = {}))[a] = (lx[jj][a] || 0) + 1; (rx[jj] || (rx[jj] = {}))[b] = (rx[jj][b] || 0) + 1;
      }); });
      function modes(m) { var out = []; Object.keys(m || {}).forEach(function (k) { if (m[k] >= 2) out.push(+k); }); return out; }
      for (var jx = 0; jx <= seps.length; jx++) { edgeL[jx] = modes(lx[jx]); edgeR[jx] = modes(rx[jx]); }
    })();
    function nearAny(x, arr) { return arr.some(function (e) { return Math.abs(e - x) <= 1.5 * sp; }); }
    lines.forEach(function (o) {
      for (var jj = 0; jj < seps.length; jj++) {
        var a = o.cells[jj], b = o.cells[jj + 1];
        if (!a || !b) continue;
        var lastA = a.words[a.words.length - 1], firstB = b.words[0];
        if (firstB.x0 - lastA.x1 > 1.6 * sp) continue;
        if (nearAny(firstB.x0, edgeL[jj + 1]) || nearAny(lastA.x1, edgeR[jj])) continue;
        if (isDataToken(firstB.text) && !isDataToken(lastA.text) && nearAny(b.x1, edgeR[jj + 1])) continue;
        // move the run that continues a's text
        var k = 0, prev = lastA;
        while (k < b.words.length && b.words[k].x0 - prev.x1 <= 1.6 * sp) { prev = b.words[k]; k++; }
        var moved = b.words.splice(0, k);
        a.words = a.words.concat(moved); a.x1 = Math.max(a.x1, moved[moved.length - 1].x1);
        a.text = a.words.map(function (w) { return w.text; }).join(" ");
        if (!b.words.length) delete o.cells[jj + 1];
        else { b.x0 = b.words[0].x0; b.text = b.words.map(function (w) { return w.text; }).join(" "); }
      }
    });
    // column profile
    var prof = [];
    for (var j = 0; j < ncol; j++) prof.push({ fill: 0, data: 0, date: 0, n: 0, right: [], maxX1: -1e9, minX0: 1e9 });
    lines.forEach(function (o) {
      Object.keys(o.cells).forEach(function (jj) {
        var c = o.cells[jj], p = prof[jj];
        p.n++; if (parseNum(c.text) || parseDate(c.text, order)) p.data++;
        if (parseDate(c.text.split(" ")[0], order)) p.date++;
        p.maxX1 = Math.max(p.maxX1, c.x1); p.minX0 = Math.min(p.minX0, c.x0);
      });
    });
    prof.forEach(function (p) { p.fill = p.n / Math.max(1, lines.length); p.dataFrac = p.n ? p.data / p.n : 0; p.dateFrac = p.n ? p.date / p.n : 0; });
    var keyCols = [];
    prof.forEach(function (p, j) { if (p.fill >= 0.5 && p.dataFrac >= 0.6) keyCols.push(j); });
    if (!keyCols.length) prof.forEach(function (p, j) { if (!keyCols.length && p.fill >= 0.6) keyCols.push(j); });
    var dateKey = prof.some(function (p) { return p.dateFrac >= 0.6 && p.fill >= 0.35; });
    function hasData(o) {
      return Object.keys(o.cells).some(function (jj) { var t = o.cells[jj].text; return (parseNum(t) || parseDate(t.split(" ")[0], order)) && prof[jj].dataFrac >= 0.5; });
    }
    function isAnchor(o) { return keyCols.some(function (j) { return o.cells[j]; }) || hasData(o); }
    function textOnly(o) { return Object.keys(o.cells).every(function (jj) { return prof[jj].dataFrac < 0.5; }); }
    function wraps(a, b, jj) {     // does b's first word continue a's text in column jj?
      var ca = a.cells[jj], cb = b.cells[jj];
      if (!ca || !cb) return false;
      if (Math.abs(cb.x0 - ca.x0) > 2.5 * sp && cb.x0 < ca.x0) return false;
      if (/[-\/,&(]$/.test(ca.text)) return true;
      var w0 = cb.words[0], wwidth = w0.x1 - w0.x0;
      var limit = jj < seps.length ? Math.min(seps[jj], prof[jj].maxX1 + 0.5 * sp) : prof[jj].maxX1;
      return ca.x1 + sp + wwidth > limit - 1.0 * sp;
    }
    // ruled tables: horizontal rules between most body lines → each band is one row
    var bands = null;
    if (lines.length >= 2) {
      var X0 = T.cols.X0, X1 = T.cols.X1, between = 0, pairs = 0, ruleYs = new Map();
      T.pages.forEach(function (pg) {
        ruleYs.set(pg, (pg.hr || []).filter(function (r) { return Math.min(r.x1, X1) - Math.max(r.x0, X0) > 0.5 * (X1 - X0); })
          .map(function (r) { return r.y; }).sort(function (a, b) { return a - b; }));
      });
      for (var q = 1; q < lines.length; q++) {
        if (lines[q].L.page !== lines[q - 1].L.page) continue;
        pairs++;
        var y0 = lines[q - 1].L.bottom - 1, y1 = lines[q].L.top + 1;
        if (ruleYs.get(lines[q].L.page).some(function (y) { return y >= y0 && y <= y1; })) between++;
      }
      if (pairs && between >= 2 && between >= 0.3 * pairs) bands = ruleYs;
    }
    var rows = [];
    if (bands) {
      var cur = null, curBand = -2, curPage = null;
      lines.forEach(function (o) {
        var ys = bands.get(o.L.page) || [], bi = 0;
        while (bi < ys.length && ys[bi] < o.L.cy) bi++;
        if (bi !== curBand || o.L.page !== curPage || !cur) { cur = { lines: [o] }; rows.push(cur); curBand = bi; curPage = o.L.page; }
        else cur.lines.push(o);
      });
      // guard: a band holding several anchored lines is a set of rows, not one wrapped row
      var split = [];
      rows.forEach(function (r) {
        var anchors = r.lines.filter(isAnchor).length;
        if (anchors > 1 && r.lines.every(isAnchor)) r.lines.forEach(function (o) { split.push({ lines: [o] }); });
        else split.push(r);
      });
      rows = split;
    } else if (dateKey) {
      // dated records: each anchor starts a record; text-only lines between anchors split at the widest gap
      var anchorsIdx = [];
      lines.forEach(function (o, idx) { if (isAnchor(o)) anchorsIdx.push(idx); });
      var owner = new Array(lines.length);
      anchorsIdx.forEach(function (a) { owner[a] = a; });
      for (var t = 0; t < lines.length; t++) {
        if (owner[t] != null) continue;
        var o2 = lines[t];
        if (!textOnly(o2)) { owner[t] = t; anchorsIdx.push(t); continue; }
        var prevA = -1, nextA = -1;
        for (var u = t - 1; u >= 0; u--) if (owner[u] === u) { prevA = u; break; }
        for (u = t + 1; u < lines.length; u++) if (isAnchor(lines[u])) { nextA = u; break; }
        if (prevA < 0 && nextA < 0) { owner[t] = t; continue; }
        if (prevA >= 0 && lines[prevA].L.page !== o2.L.page) prevA = -1;
        if (nextA >= 0 && lines[nextA].L.page !== o2.L.page) nextA = -1;
        // gaps along prevA..nextA: cut at a clearly widest gap, otherwise everything belongs to the entry above
        var from = prevA >= 0 ? prevA : t, to = nextA >= 0 ? nextA : t, cut = to + 1, gs = [];
        for (u = from + 1; u <= to; u++) gs.push({ u: u, g: lines[u].L.top - lines[u - 1].L.bottom });
        if (gs.length >= 2) {
          var gmax = gs.reduce(function (m, x) { return x.g > m.g ? x : m; });
          var gmin = Math.min.apply(null, gs.map(function (x) { return x.g; }));
          if (gmax.g - gmin > 0.3 * o2.L.h) cut = gmax.u;
        } else if (gs.length === 1 && prevA < 0) cut = gs[0].u;
        var tooFar = prevA >= 0 && lines[t].L.top - lines[t - 1].L.bottom > 2.2 * lines[t].L.h;
        if (prevA < 0) owner[t] = nextA;
        else if (nextA < 0) owner[t] = tooFar ? t : prevA;
        else owner[t] = t < cut ? prevA : nextA;
      }
      var byOwner = {};
      lines.forEach(function (o, idx) { var k = owner[idx]; (byOwner[k] || (byOwner[k] = [])).push(o); });
      Object.keys(byOwner).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
        rows.push({ lines: byOwner[k].sort(function (a, b) { return a.L.top - b.L.top; }) });
      });
      rows.sort(function (a, b) { return a.lines[0].L.page === b.lines[0].L.page ? a.lines[0].L.top - b.lines[0].L.top : T.pages.indexOf(a.lines[0].L.page) - T.pages.indexOf(b.lines[0].L.page); });
    } else {
      lines.forEach(function (o, idx) {
        var prev = rows[rows.length - 1];
        if (prev && !isAnchor(o) && textOnly(o) && o.L.page === prev.lines[prev.lines.length - 1].L.page) {
          var pl = prev.lines[prev.lines.length - 1];
          var gap = o.L.top - pl.L.bottom;
          var keys = Object.keys(o.cells);
          var w = gap < 1.6 * o.L.h && keys.every(function (jj) { return wraps(pl, o, jj) || (/^[a-z(]/.test(o.cells[jj].text) && pl.cells[jj]); });
          if (w) { prev.lines.push(o); return; }
          // a short lead line whose continuation is the next anchored line (vertically centred amounts)
          var nx = lines[idx + 1];
          if (nx && isAnchor(nx) && keys.every(function (jj) { return wraps(o, nx, jj); }) && nx.L.top - o.L.bottom < 0.8 * o.L.h &&
              nx.L.top - o.L.bottom < gap) { o.lead = true; }
        }
        if (prev && prev.leadOnly) { prev.lines.push(o); prev.leadOnly = false; return; }
        var row = { lines: [o] }; if (o.lead) row.leadOnly = true;
        rows.push(row);
      });
    }
    T.prof = prof; T.keyCols = keyCols;
    return rows.map(function (r) {
      var cells = {};
      r.lines.forEach(function (o) {
        Object.keys(o.cells).forEach(function (jj) {
          var c = o.cells[jj], d = cells[jj];
          if (!d) cells[jj] = { text: c.text, words: c.words.slice(), x0: c.x0, x1: c.x1, lines: 1 };
          else { d.text += "\n" + c.text; d.words = d.words.concat(c.words); d.x0 = Math.min(d.x0, c.x0); d.x1 = Math.max(d.x1, c.x1); d.lines++; }
        });
      });
      var Ls = r.lines.map(function (o) { return o.L; });
      return { cells: cells, lines: Ls, top: Math.min.apply(null, Ls.map(function (L) { return L.top; })),
               bottom: Math.max.apply(null, Ls.map(function (L) { return L.bottom; })), page: Ls[0].page, table: T };
    });
  }
  XT._findTables = findTables; XT._groupRows = groupRows;

  /* ======================= 3. pages → sheet model ======================= */
  function stdev(a) { if (a.length < 2) return 0; var m = a.reduce(function (s, x) { return s + x; }, 0) / a.length; return Math.sqrt(a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / a.length); }
  function wordsMeta(words, baseH) {
    var chars = 0, bc = 0, ic = 0, hs = [], unsure = false, minConf = 100;
    words.forEach(function (w) {
      var n = w.text.length; chars += n; if (w.bold) bc += n; if (w.italic) ic += n;
      hs.push(w.size || (w.bottom - w.top) / 0.72);
      if (w.unsure) unsure = true;
      if (w.conf != null) minConf = Math.min(minConf, w.conf);
    });
    var sz = median(hs), rel = baseH ? sz / baseH : 1;
    return { bold: chars && bc / chars >= 0.6, italic: chars && ic / chars >= 0.6, rel: rel, unsure: unsure, minConf: minConf };
  }
  function mkCell(text, words, baseH, order, keepText) {
    var m = wordsMeta(words || [], baseH);
    var c = { v: text, t: "s", b: m.bold, i: m.italic };
    if (Math.abs(m.rel - 1) > 0.16) c.sz = Math.max(6, Math.min(28, Math.round(10 * m.rel * 2) / 2));
    if (!keepText && text.indexOf("\n") < 0) {
      var d = parseDate(text, order);
      if (d && !d.text) { c.t = "d"; c.v = d.serial; c.fmt = d.fmt; c.src = text; }
      else {
        var n = parseNum(text);
        if (n) { c.t = "n"; c.v = n.v; c.fmt = n.fmt; c.src = text; if (n.suffix) c.sfx = n.suffix; }
      }
    }
    if (text.indexOf("\n") >= 0) c.wrap = true;
    if (m.unsure || (m.minConf < 55 && /\d/.test(text))) c.verify = true;
    return c;
  }
  /* scanned amounts: when a column clearly uses one number pattern, fix separators OCR swapped (never digits) */
  function regroupByColumn(T, jj, c) {
    if (!c.words.some(function (w) { return w.conf != null; })) return null;
    var t = c.text.trim();
    if (!/^-?\(?[\d.,]+\)?$/.test(t) || !/\d/.test(t) || parseDate(t, "dmy")) return null;
    if (!T.numPat) {
      T.numPat = {};
      T.rows.forEach(function (R) {
        Object.keys(R.cells).forEach(function (k) {
          var n = parseNum(R.cells[k].text); if (!n) return;
          var m = T.numPat[k] || (T.numPat[k] = { n: 0, by: {}, style: {} }); m.n++;
          var intDigits = String(Math.floor(Math.abs(n.v))).length;
          var g = n.group === "none" ? "none" : "grp";
          var key = g + "|" + n.dec; m.by[key] = (m.by[key] || 0) + 1;
          if (n.group !== "none" && intDigits >= 6) m.style[n.group] = (m.style[n.group] || 0) + 1;
        });
      });
    }
    var P = T.numPat[jj]; if (!P || P.n < 3) return null;
    var top = Object.keys(P.by).reduce(function (a, b) { return P.by[a] >= P.by[b] ? a : b; });
    if (P.by[top] < 0.6 * P.n || P.by[top] < 3) return null;
    var grp = top.split("|")[0], dec = +top.split("|")[1];
    if (grp === "grp") { var st = P.style; grp = (st.in || 0) >= (st.intl || 0) && (st.in || st.intl) ? ((st.in || 0) >= (st.intl || 0) ? "in" : "intl") : null; if (!grp) return null; }
    var cur = parseNum(t);
    if (cur && cur.dec === dec) return null;                              // already a valid amount with the column's decimals
    if (grp === "none" && cur) return null;
    var neg = /^-/.test(t) ? "-" : "", paren = /^\(.*\)$/.test(t);
    var core = t.replace(/^-/, "").replace(/^\(|\)$/g, ""), digits = core.replace(/[^\d]/g, "");
    var lastSep = Math.max(core.lastIndexOf("."), core.lastIndexOf(",")), tail = lastSep >= 0 ? core.length - lastSep - 1 : 0;
    if (dec === 0 && !(lastSep >= 0 && tail >= 3)) return null;          // a 1–2 digit tail could really be decimals
    if (dec > 0 && tail !== dec) return null;
    var ip = dec ? digits.slice(0, digits.length - dec) : digits, dp = dec ? digits.slice(-dec) : "";
    if (!ip) return null;
    var out = ip;
    if (grp === "intl") out = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    else if (grp === "in") out = ip.length > 3 ? ip.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + ip.slice(-3) : ip;
    out = out + (dec ? "." + dp : "");
    out = paren ? "(" + out + ")" : neg + out;
    return parseNum(out) ? out : null;
  }
  function textKey(s) { return String(s).toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim(); }

  function buildSheet(pgs, tables, order, opt, name) {
    var oneSheet = pgs.length > 1;
    var sheetTables = tables.filter(function (T) { return T.pages.some(function (p) { return pgs.indexOf(p) >= 0; }); });
    var lines = [];
    pgs.forEach(function (pg) { lines = lines.concat(pg.lines); });
    if (!lines.length) return { name: name, rows: [], merges: [], widths: [], rowHeights: {}, meta: [] };
    var baseH = median(lines.map(function (L) { return median(L.words.map(function (w) { return w.size || (w.bottom - w.top) / 0.72; })); }));
    var X0 = Math.min.apply(null, lines.map(function (L) { return L.x0; })), X1 = Math.max.apply(null, lines.map(function (L) { return L.x1; }));
    var sp = median(pgs.map(function (p) { return p.sp; }));
    // union column grid
    var raw = [];
    sheetTables.forEach(function (T) { T.cols.seps.forEach(function (x) { raw.push(x); }); });
    if (!sheetTables.length) {     // text-only pages: columns where several line segments start
      var starts = [];
      lines.forEach(function (L) { segmentsOf(L, 2.6 * sp).forEach(function (s, i) { if (i > 0) starts.push(s.x0); }); });
      starts.sort(function (a, b) { return a - b; });
      var cl = [];
      starts.forEach(function (x) { var c = cl[cl.length - 1]; if (c && x - c.x < 6) { c.n++; c.x = (c.x * (c.n - 1) + x) / c.n; } else cl.push({ x: x, n: 1 }); });
      cl.forEach(function (c) { if (c.n >= 2) raw.push(c.x - 1); });
    }
    raw.sort(function (a, b) { return a - b; });
    var seps = [];
    raw.forEach(function (x) { var p = seps[seps.length - 1]; if (p != null && x - p < 3) seps[seps.length - 1] = (p + x) / 2; else seps.push(x); });
    var ncol = seps.length + 1;
    var edges = [X0].concat(seps).concat([X1]);
    function ucol(x) { return colOf(seps, x); }

    // map each table column to a sheet column (by where its content sits)
    sheetTables.forEach(function (T) {
      var nT = T.cols.seps.length + 1, votes = [];
      for (var j = 0; j < nT; j++) votes.push({});
      T.rows.forEach(function (R) {
        Object.keys(R.cells).forEach(function (jj) {
          var c = R.cells[jj], num = parseNum(c.text) != null;
          var u = ucol(num ? c.x1 - 0.5 : c.x0 + 0.5);
          votes[jj][u] = (votes[jj][u] || 0) + 1;
        });
      });
      T.map = votes.map(function (v, j) {
        var ks = Object.keys(v);
        if (!ks.length) {
          var lo = j === 0 ? T.cols.X0 : T.cols.seps[j - 1], hi = j === nT - 1 ? T.cols.X1 : T.cols.seps[j];
          return ucol((lo + hi) / 2);
        }
        return +ks.reduce(function (a, b) { return v[a] >= v[b] ? a : b; });
      });
      // per-column alignment from the PDF geometry
      T.align = [];
      for (var j2 = 0; j2 < nT; j2++) {
        var xs0 = [], xs1 = [];
        T.rows.forEach(function (R) { var c = R.cells[j2]; if (c && c.text.indexOf("\n") < 0) { xs0.push(c.x0); xs1.push(c.x1); } });
        var s0 = stdev(xs0), s1 = stdev(xs1), al = null;
        if (xs0.length >= 2) {
          if (s1 < 0.45 * s0 && s1 < 2 * sp) al = "right";
          else if (s0 < 0.45 * s1 && s0 < 2 * sp) al = "left";
          else if (s0 > 2 * sp && s1 > 2 * sp && stdev(xs0.map(function (x, i) { return (x + xs1[i]) / 2; })) < 0.5 * Math.min(s0, s1)) al = "center";
        }
        T.align.push(al);
      }
    });

    // collect items in reading order
    var items = [];
    var seen = {}, keyPages = {};
    if (oneSheet) {
      pgs.forEach(function (pg) {
        pg.lines.forEach(function (L) {
          if (L.table) return;
          var k = textKey(lineText(L));
          (keyPages[k] || (keyPages[k] = {}))[pg.index] = 1;
        });
      });
    }
    pgs.forEach(function (pg) {
      var its = [];
      pg.lines.forEach(function (L) {
        if (L.table || L.repeatHeader) return;
        if (oneSheet && PAGE_NO.test(lineText(L))) return;
        if (oneSheet) {
          var k = textKey(lineText(L));
          if (Object.keys(keyPages[k] || {}).length >= 2) { if (seen[k]) return; seen[k] = 1; }
        }
        its.push({ kind: "text", top: L.top, bottom: L.bottom, L: L, page: pg });
      });
      sheetTables.forEach(function (T) {
        if (T.header && T.header[0].page === pg) its.push({ kind: "hdr", top: T.header[0].top, bottom: T.header[T.header.length - 1].bottom, T: T, lines: T.header, page: pg });
        if (!oneSheet) T.repeatHeaders.forEach(function (hl) { if (hl[0].page === pg) its.push({ kind: "hdr", top: hl[0].top, bottom: hl[hl.length - 1].bottom, T: T, lines: hl, page: pg }); });
        T.rows.forEach(function (R) { if (R.page === pg) its.push({ kind: "row", top: R.top, bottom: R.bottom, R: R, T: T, page: pg }); });
      });
      its.sort(function (a, b) { return a.top - b.top; });
      items = items.concat(its);
    });

    var rows = [], merges = [], rowMeta = [];
    function put(r, c, cell) { (rows[r] || (rows[r] = []))[c] = cell; }
    items.forEach(function (it) {
      var r = rows.length; rows.push([]);
      rowMeta.push({ top: it.top, bottom: it.bottom, page: it.page, kind: it.kind, T: it.T });
      if (it.kind === "text") {
        var L = it.L, segs = segmentsOf(L, 2.6 * sp);
        var mid = (X0 + X1) / 2, single = segs.length === 1 ? segs[0] : null;
        var sc = single ? (single.x0 + single.x1) / 2 : 0, pw = (L.page && L.page.w) || 0;
        var centred = single && (Math.abs(sc - mid) < 0.05 * (X1 - X0) || (pw && Math.abs(sc - pw / 2) < 0.035 * pw && single.x0 > X0 + 8 * sp));
        if (single && ncol > 1 && centred && (single.x1 - single.x0) < 0.85 * (X1 - X0) && single.x0 > X0 + 4 * sp) {
          var cc = mkCell(single.text, single.words, baseH, order, true); cc.al = "center";
          put(r, 0, cc); merges.push({ r: r, c: 0, c2: ncol - 1 });
          return;
        }
        segs.forEach(function (s, si) {
          var rightish = si > 0 && si === segs.length - 1 && s.x1 > X1 - 3 * sp;
          var c = ucol(rightish ? s.x1 - 0.5 : s.x0 + 0.5);
          while (rows[r][c] && c < ncol - 1) c++;
          var cell = mkCell(s.text, s.words, baseH, order, segs.length > 1 && s.words.length > 1 && !isDataToken(s.text));
          if (rightish && cell.t === "s") cell.al = "right";
          if (rows[r][c]) { rows[r][c].v += " " + s.text; return; }
          put(r, c, cell);
        });
        return;
      }
      var T = it.T;
      if (it.kind === "hdr") {
        var hl = T.cols.labels;
        if (!hl) return;
        if (hl.spans.length) {
          // group headers that span several columns sit on their own row above
          rows.pop(); rowMeta.pop();
          var spanLines = [];
          hl.spans.forEach(function (s) { if (spanLines.indexOf(s.line) < 0) spanLines.push(s.line); });
          spanLines.forEach(function (SL) {
            var rr = rows.length; rows.push([]); rowMeta.push({ top: SL.top, bottom: SL.bottom, page: it.page, kind: "hdr", T: T });
            hl.spans.filter(function (s) { return s.line === SL; }).forEach(function (s) {
              var a = T.map[colOf(T.cols.seps, s.x0 + 0.5)], b = T.map[colOf(T.cols.seps, s.x1 - 0.5)];
              var ws = SL.words.filter(function (w) { return w.x0 >= s.x0 - 0.5 && w.x1 <= s.x1 + 0.5; });
              var cell = mkCell(s.text, ws, baseH, order, true); cell.al = "center"; cell.hdr = true;
              put(rr, a, cell); if (b > a) merges.push({ r: rr, c: a, c2: b });
            });
          });
          r = rows.length; rows.push([]); rowMeta.push({ top: it.lines[it.lines.length - 1].top, bottom: it.bottom, page: it.page, kind: "hdr", T: T });
        }
        hl.labels.forEach(function (lb) {
          var j = colOf(T.cols.seps, lb.cx), u = T.map[j];
          var cell = mkCell(lb.full, lb.words, baseH, order, true); cell.hdr = true;
          // label alignment relative to its column's content
          var p = T.prof && T.prof[j];
          if (p && p.n) {
            if (Math.abs(lb.x1 - p.maxX1) <= 1.5 * sp && lb.x0 > p.minX0 + sp) cell.al = "right";
            else if (Math.abs(lb.x0 - p.minX0) <= 1.5 * sp) cell.al = "left";
            else cell.al = "center";
          }
          if (rows[r][u]) rows[r][u].v += " " + lb.full; else put(r, u, cell);
        });
        return;
      }
      var R = it.R;
      Object.keys(R.cells).forEach(function (jj) {
        var c = R.cells[jj], u = T.map[jj];
        var fixed = regroupByColumn(T, jj, c);
        var cell = mkCell(fixed || c.text, c.words, baseH, order, false);
        if (fixed) cell.verify = true;
        if (T.align[jj]) cell.al = T.align[jj];
        if (rows[r][u]) { rows[r][u].v = String(rows[r][u].src || rows[r][u].v) + " " + c.text; rows[r][u].t = "s"; delete rows[r][u].fmt; }
        else put(r, u, cell);
      });
    });

    // ---------- borders from ruling lines, shading from filled boxes ----------
    var colX = [];
    for (var cI = 0; cI < ncol; cI++) colX.push([edges[cI], edges[cI + 1]]);
    colX[0][0] = Math.min(colX[0][0], X0 - 2 * sp);
    function setB(r, c, side, style) {
      var cell = rows[r][c] || (rows[r][c] = { v: "", t: "s", blank: true });
      cell.bd = cell.bd || {};
      if (!cell.bd[side] || style === "double" || style === "medium") cell.bd[side] = style;
    }
    pgs.forEach(function (pg) {
      var idx = []; rowMeta.forEach(function (m, i) { if (m.page === pg) idx.push(i); });
      if (!idx.length) return;
      var hrs = (pg.hr || []).slice().sort(function (a, b) { return a.y - b.y; });
      hrs.forEach(function (h, hi) {
        var style = h.w >= 1.4 ? "medium" : "thin";
        var twin = hrs.some(function (o, oi) { return oi !== hi && Math.abs(o.y - h.y) <= 3.5 && Math.abs(o.y - h.y) > 0.4 && Math.min(o.x1, h.x1) - Math.max(o.x0, h.x0) > 0.6 * (h.x1 - h.x0); });
        if (twin) style = "double";
        // which row boundary does this rule sit on?
        var target = null, side = "b";
        for (var q = 0; q < idx.length; q++) {
          var m = rowMeta[idx[q]], nxt = q + 1 < idx.length ? rowMeta[idx[q + 1]] : null;
          if (q === 0 && h.y < m.top + 0.3 * (m.bottom - m.top)) { target = idx[q]; side = "t"; break; }
          if (h.y >= m.top + 0.3 * (m.bottom - m.top) && (!nxt || h.y < nxt.top + 0.3 * (nxt.bottom - nxt.top))) {
            target = idx[q]; side = "b";
            if (nxt && h.y - m.bottom > nxt.top - h.y && h.y > m.bottom) { target = idx[q + 1]; side = "t"; }
            break;
          }
        }
        if (target == null) return;
        if (Math.abs(h.y - (side === "b" ? rowMeta[target].bottom : rowMeta[target].top)) > 3.5 * (rowMeta[target].bottom - rowMeta[target].top) + 6) return;
        for (var c2 = 0; c2 < ncol; c2++) {
          var a = colX[c2][0], b = colX[c2][1], ov = Math.min(b, h.x1) - Math.max(a, h.x0);
          if (ov > 0.5 * (b - a) || ov > 0.8 * (h.x1 - h.x0)) setB(target, c2, side, style);
        }
      });
      (pg.vr || []).forEach(function (v) {
        var j = -1, side = "l";
        for (var c3 = 0; c3 < ncol; c3++) {
          if (Math.abs(colX[c3][0] - v.x) <= 4 || (c3 === 0 && v.x < colX[0][0] + 2 * sp)) { j = c3; side = "l"; break; }
          if (c3 === ncol - 1 && Math.abs(v.x - Math.max(colX[c3][1], X1)) <= 3 * sp) { j = c3; side = "r"; }
        }
        if (j < 0) return;
        idx.forEach(function (i) {
          var m = rowMeta[i], ov = Math.min(v.y1, m.bottom + 2) - Math.max(v.y0, m.top - 2);
          if (ov > 0.5 * (m.bottom - m.top + 4)) setB(i, j, side, v.w >= 1.4 ? "medium" : "thin");
        });
      });
      (pg.fills || []).forEach(function (f) {
        idx.forEach(function (i) {
          var m = rowMeta[i], hy = Math.min(f.y1, m.bottom + 1) - Math.max(f.y0, m.top - 1);
          if (hy < 0.6 * (m.bottom - m.top)) return;
          for (var c4 = 0; c4 < ncol; c4++) {
            var a = colX[c4][0], b = colX[c4][1], ov = Math.min(b, f.x1) - Math.max(a, f.x0);
            if (ov > 0.6 * (b - a)) { var cell = rows[i][c4] || (rows[i][c4] = { v: "", t: "s", blank: true }); cell.fill = f.color; }
          }
        });
      });
    });

    // ---------- column widths & row heights ----------
    var widths = [];
    for (var c5 = 0; c5 < ncol; c5++) {
      var wpt = colX[c5][1] - colX[c5][0];
      var need = 0;
      rows.forEach(function (row) {
        var cell = row && row[c5];
        if (!cell || cell.blank) return;
        if (cell.t !== "s") need = Math.max(need, String(cell.src || cell.v).length + 2);
        else if (cell.wrap) need = Math.max(need, Math.min(60, Math.max.apply(null, String(cell.v).split("\n").map(function (s) { return s.length; })) * 0.85));
      });
      widths.push(Math.max(3, Math.round(Math.max(wpt / 5.2 + 0.7, need) * 10) / 10));
    }
    var rowHeights = {};
    rows.forEach(function (row, i) {
      var n = 1, sz = 10;
      (row || []).forEach(function (cell) { if (cell && cell.wrap) n = Math.max(n, String(cell.v).split("\n").length); if (cell && cell.sz) sz = Math.max(sz, cell.sz); });
      if (n > 1 || sz > 11) rowHeights[i] = Math.round(n * sz * 1.32 * 10) / 10;
    });
    return { name: name, rows: rows, merges: merges, widths: widths, rowHeights: rowHeights, rowMeta: rowMeta, tables: sheetTables };
  }

  /* ---------- checks: column totals, bank balance continuity ---------- */
  function sheetChecks(sh) {
    var out = [];
    var byT = new Map();
    sh.rowMeta.forEach(function (m, i) { if (m.T) { if (!byT.has(m.T)) byT.set(m.T, []); byT.get(m.T).push(i); } });
    byT.forEach(function (idx, T) {
      var hdrRows = idx.filter(function (i) { return sh.rowMeta[i].kind === "hdr"; });
      var hdrRow = hdrRows.length ? hdrRows[0] : null;
      var body = idx.filter(function (i) { return sh.rowMeta[i].kind === "row"; });
      if (body.length < 2) return;
      var ncol = sh.widths.length;
      var head = function (c) {
        var parts = [];
        hdrRows.forEach(function (i) { var cell = sh.rows[i][c]; if (cell && cell.t !== "n" && cell.v != null && !/^page\s*\d/i.test(cell.v) && parts.indexOf(String(cell.v)) < 0) parts.push(String(cell.v)); });
        return parts.join(" ").toLowerCase();
      };
      // totals: the last number in a column, on a row set apart as a total, must equal what it adds up
      var rowTxt = function (i) { return (sh.rows[i] || []).map(function (x) { return x && x.t === "s" ? String(x.v) : ""; }).join(" "); };
      var setApart = function (i, c, prevI) {
        var cell = sh.rows[i][c], prev = prevI != null ? sh.rows[prevI][c] : null;
        if (/\b(total|grand total|sub-?total)\b/i.test(rowTxt(i))) return true;
        if (!cell) return false;
        var rule = (cell.bd && cell.bd.t) || (prevI != null && prev && prev.bd && prev.bd.b);
        var prevRule = prevI != null && prevI > 0 && ((sh.rows[prevI][c] && sh.rows[prevI][c].bd && sh.rows[prevI][c].bd.t) || (sh.rows[prevI - 1] && sh.rows[prevI - 1][c] && sh.rows[prevI - 1][c].bd && sh.rows[prevI - 1][c].bd.b));
        return (cell.b && !(prev && prev.b) && rule) || (rule && !prevRule && cell.b) || (cell.b && !(prev && prev.b) && /total/i.test(rowTxt(i)));
      };
      for (var c = 0; c < ncol; c++) {
        var nums = body.map(function (i) { var cell = sh.rows[i][c]; return cell && cell.t === "n" ? { i: i, v: cell.v } : null; }).filter(Boolean);
        if (nums.length < 3 || /balance/.test(head(c))) continue;
        var last = nums[nums.length - 1];
        var apart = setApart(last.i, c, nums[nums.length - 2].i);
        var lastCell = sh.rows[last.i][c];
        if (!apart && !lastCell.b) continue;
        // earlier subtotal rows in this column restart the sum
        var start = 0, carry = 0;
        for (var q = 1; q < nums.length - 1; q++) {
          if (/\b(total|sub-?total)\b/i.test(rowTxt(nums[q].i)) || (sh.rows[nums[q].i][c].b && sh.rows[nums[q].i][c].bd && sh.rows[nums[q].i][c].bd.t && !(sh.rows[nums[q - 1].i][c] || {}).b)) { start = q + 1; carry = nums[q].v; }
        }
        var sum = carry + nums.slice(start, -1).reduce(function (s2, x) { return s2 + x.v; }, 0);
        var near = function (a, b) { return Math.abs(a - b) < 0.011 + 1e-9 * Math.abs(a); };
        var ok = near(sum, last.v), from = start > 0 ? nums[start - 1].i : nums[0].i;
        if (!ok) {                                                            // a subtotal row partway down (e.g. "Taxable value", then taxes)
          var run = 0;
          for (var q2 = 0; q2 < nums.length - 2 && !ok; q2++) {
            if (q2 > 0 && near(run, nums[q2].v)) {
              var rest = nums.slice(q2, -1).reduce(function (s3, x) { return s3 + x.v; }, 0);
              if (near(rest, last.v)) { ok = true; sum = rest; from = nums[q2].i; }
            }
            run += nums[q2].v;
          }
        }
        if (!apart && !ok) continue;                                          // a bold last figure that adds up counts; otherwise only real total rows are judged
        out.push({ kind: "total", col: c, row: last.i, ok: ok, sum: Math.round(sum * 100) / 100, total: last.v, head: head(c), from: from });
      }
      // statements: balance column with debit/credit (withdrawal/deposit) columns
      var bal = -1, dr = -1, cr = -1;
      for (var c2 = 0; c2 < ncol; c2++) {
        var h = head(c2);
        if (/balance|bal\b/.test(h) && bal < 0) bal = c2;
        else if (/withdraw|debit|\bdr\b|paid out|payments?/.test(h) && dr < 0) dr = c2;
        else if (/deposit|credit|\bcr\b|paid in|receipts?/.test(h) && cr < 0) cr = c2;
      }
      if (bal >= 0 && dr >= 0 && cr >= 0) {
        var tryConv = function (sgn) {
          var prev = null, pass = 0, fail = 0, bad = [];
          body.forEach(function (i) {
            var b = sh.rows[i][bal]; if (!b || b.t !== "n") return;
            var bv = b.sfx === "Dr" ? sgn * b.v : b.sfx === "Cr" ? -sgn * b.v : b.v;
            var d = sh.rows[i][dr], k = sh.rows[i][cr];
            var dv = d && d.t === "n" ? d.v : 0, kv = k && k.t === "n" ? k.v : 0;
            if (prev != null && (dv || kv)) {
              var e1 = prev - dv + kv, e2 = prev + dv - kv;
              if (Math.abs(e1 - bv) < 0.011 || Math.abs(e2 - bv) < 0.011) pass++; else { fail++; bad.push(i); }
            }
            prev = bv;
          });
          return { pass: pass, fail: fail, bad: bad };
        };
        var A = tryConv(1), B = tryConv(-1), best = B.pass > A.pass ? B : A;
        if (best.pass + best.fail >= 2) out.push({ kind: "balance", pass: best.pass, fail: best.fail, bad: best.bad, col: bal });
      }
    });
    return out;
  }

  /* ---------- main entry: pages → workbook model ---------- */
  function convertPages(pages, opt) {
    opt = opt || {};
    var allText = [];
    pages.forEach(function (pg, pi) {
      pg.index = pi;
      var words = (pg.words || []).filter(function (w) { return w.text && w.x1 > w.x0 && w.bottom > w.top; });
      pg.lines = buildLines(words);
      pg.hr = (pg.hr || []).slice();
      pg.lines = pg.lines.filter(function (L) {
        var t = lineText(L).replace(/\s+/g, "");
        if (t.length >= 8 && /^[-=_]+$/.test(t)) {
          pg.hr.push({ y: L.cy, x0: L.x0, x1: L.x1, w: 0.6 });
          if (/^=+$/.test(t)) pg.hr.push({ y: L.cy + 1.5, x0: L.x0, x1: L.x1, w: 0.6 });
          return false;
        }
        return true;
      });
      pg.sp = spaceWidth(pg.lines);
      pg.lines.forEach(function (L) { L.page = pg; L.sp = pg.sp; L.words.forEach(function (w) { allText.push(w.text); }); });
    });
    var order = dateOrder(allText);
    var tables = findTables(pages.filter(function (p) { return p.lines.length; }));
    XT._last = { pages: pages, tables: tables };
    tables.forEach(function (T) { T.rows = groupRows(T, order); });
    var groups = opt.oneSheet === false ? pages.map(function (p) { return [p]; }) : [pages];
    var sheets = groups.map(function (g, gi) {
      var nm = groups.length === 1 ? "Sheet1" : "Page " + (gi + 1);
      var sh = buildSheet(g, tables, order, opt, nm);
      sh.checks = sh.rowMeta ? sheetChecks(sh) : [];
      sh.checks.forEach(function (ck) {
        if (ck.kind === "balance") ck.bad.forEach(function (i) { var cell = sh.rows[i][ck.col]; if (cell) { cell.fill = "FFE1E1"; cell.flag = true; } });
        if (ck.kind === "total" && ck.ok && opt.formulas !== false) {          // a verified total becomes a live SUM (same value, still shows as printed)
          var inRange = true;
          for (var ri = ck.from; ri < ck.row; ri++) { var rc = sh.rows[ri] && sh.rows[ri][ck.col]; if (rc && rc.t === "n" && sh.rowMeta[ri].kind !== "row") inRange = false; }
          if (inRange && ck.from < ck.row) sh.rows[ck.row][ck.col].f = "SUM(" + colName(ck.col) + (ck.from + 1) + ":" + colName(ck.col) + ck.row + ")";
        }
        if (ck.kind === "total" && !ck.ok) { var cell2 = sh.rows[ck.row][ck.col]; if (cell2) { cell2.fill = "FFE1E1"; cell2.flag = true; } }
      });
      return sh;
    });
    return { sheets: sheets, tables: tables.length, order: order };
  }
  XT.convertPages = convertPages;

  /* ======================= 4. XLSX writer (styles, borders, merges, formats) ======================= */
  function xesc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
  function colName(n) { var s = ""; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function Styles() {
    this.fonts = ['<font><sz val="10"/><name val="Arial"/><family val="2"/></font>'];
    this.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    this.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    this.numFmts = []; this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    this.idx = { f: {}, fi: {}, b: {}, n: {}, x: {} };
  }
  Styles.prototype.add = function (list, map, key, xml) { if (map[key] == null) { map[key] = list.length; list.push(xml); } return map[key]; };
  Styles.prototype.xf = function (c) {
    var sz = c.sz || 10;
    var fkey = [c.b ? 1 : 0, c.i ? 1 : 0, sz, c.color || ""].join("|");
    var fid = this.add(this.fonts, this.idx.f, fkey, "<font>" + (c.b ? "<b/>" : "") + (c.i ? "<i/>" : "") + '<sz val="' + sz + '"/>' +
      (c.color ? '<color rgb="FF' + c.color + '"/>' : "") + '<name val="Arial"/><family val="2"/></font>');
    var fiid = 0;
    if (c.fill) fiid = this.add(this.fills, this.idx.fi, c.fill, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c.fill + '"/><bgColor indexed="64"/></patternFill></fill>');
    var bid = 0;
    if (c.bd) {
      var bk = ["l", "r", "t", "b"].map(function (k) { return c.bd[k] || ""; }).join("|");
      if (bk !== "|||") {
        var side = function (tag, st) { return st ? "<" + tag + ' style="' + st + '"><color indexed="64"/></' + tag + ">" : "<" + tag + "/>"; };
        bid = this.add(this.borders, this.idx.b, bk, "<border>" + side("left", c.bd.l) + side("right", c.bd.r) + side("top", c.bd.t) + side("bottom", c.bd.b) + "<diagonal/></border>");
      }
    }
    var nid = 0;
    if (c.fmt && c.fmt !== "General") {
      var self = this;
      if (this.idx.n[c.fmt] == null) { this.idx.n[c.fmt] = 164 + this.numFmts.length; this.numFmts.push('<numFmt numFmtId="' + this.idx.n[c.fmt] + '" formatCode="' + xesc(c.fmt) + '"/>'); }
      nid = self.idx.n[c.fmt];
    }
    var al = "";
    if (c.al || c.wrap) al = '<alignment' + (c.al ? ' horizontal="' + c.al + '"' : "") + (c.wrap ? ' wrapText="1"' : "") + ' vertical="top"/>';
    var key = [fid, fiid, bid, nid, al].join("|");
    if (this.idx.x[key] == null) {
      this.idx.x[key] = this.xfs.length;
      this.xfs.push('<xf numFmtId="' + nid + '" fontId="' + fid + '" fillId="' + fiid + '" borderId="' + bid + '" xfId="0"' +
        (nid ? ' applyNumberFormat="1"' : "") + (fid ? ' applyFont="1"' : "") + (fiid ? ' applyFill="1"' : "") + (bid ? ' applyBorder="1"' : "") +
        (al ? ' applyAlignment="1">' + al + "</xf>" : "/>"));
    }
    return this.idx.x[key];
  };
  Styles.prototype.xml = function () {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (this.numFmts.length ? '<numFmts count="' + this.numFmts.length + '">' + this.numFmts.join("") + "</numFmts>" : "") +
      '<fonts count="' + this.fonts.length + '">' + this.fonts.join("") + "</fonts>" +
      '<fills count="' + this.fills.length + '">' + this.fills.join("") + "</fills>" +
      '<borders count="' + this.borders.length + '">' + this.borders.join("") + "</borders>" +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + this.xfs.length + '">' + this.xfs.join("") + "</cellXfs>" +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  };
  function sheetXml(sh, st) {
    var out = [], maxC = 0;
    sh.rows.forEach(function (row, r) {
      if (!row) return;
      var cells = [];
      for (var c = 0; c < row.length; c++) {
        var cell = row[c]; if (!cell) continue;
        maxC = Math.max(maxC, c);
        var s = st.xf(cell), ref = colName(c) + (r + 1), sAttr = s ? ' s="' + s + '"' : "";
        if (cell.blank || cell.v === "" || cell.v == null) { if (s) cells.push('<c r="' + ref + '"' + sAttr + "/>"); continue; }
        if (cell.t === "n" && cell.f) cells.push('<c r="' + ref + '"' + sAttr + "><f>" + cell.f + "</f><v>" + cell.v + "</v></c>");
        else if (cell.t === "n" || cell.t === "d") cells.push('<c r="' + ref + '"' + sAttr + "><v>" + cell.v + "</v></c>");
        else cells.push('<c r="' + ref + '"' + sAttr + ' t="inlineStr"><is><t xml:space="preserve">' + xesc(cell.v) + "</t></is></c>");
      }
      var ht = sh.rowHeights && sh.rowHeights[r];
      out.push('<row r="' + (r + 1) + '"' + (ht ? ' ht="' + ht + '" customHeight="1"' : "") + ">" + cells.join("") + "</row>");
    });
    var cols = (sh.widths || []).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("");
    var merges = (sh.merges || []).map(function (m) { return '<mergeCell ref="' + colName(m.c) + (m.r + 1) + ":" + colName(m.c2) + (m.r2 != null ? m.r2 + 1 : m.r + 1) + '"/>'; });
    var dim = "A1:" + colName(Math.max(maxC, (sh.widths || [1]).length - 1)) + Math.max(1, sh.rows.length);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="' + dim + '"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="13.2"/>' +
      (cols ? "<cols>" + cols + "</cols>" : "") + "<sheetData>" + out.join("") + "</sheetData>" +
      (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.join("") + "</mergeCells>" : "") +
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>';
  }
  function workbookFiles(sheets) {
    var st = new Styles(), files = {};
    var names = [];
    sheets.forEach(function (sh, i) {
      var nm = String(sh.name || "Sheet" + (i + 1)).replace(/[\[\]\*\?\/\\:]/g, " ").slice(0, 31) || "Sheet" + (i + 1);
      while (names.indexOf(nm) >= 0) nm = nm.slice(0, 28) + " " + (i + 1);
      names.push(nm);
      files["xl/worksheets/sheet" + (i + 1) + ".xml"] = sheetXml(sh, st);
    });
    files["xl/styles.xml"] = st.xml();
    files["[Content_Types].xml"] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("") +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    files["_rels/.rels"] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    files["docProps/core.xml"] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      "<dc:creator>ProPDF — Kothari Jain &amp; Associates</dc:creator></cp:coreProperties>";
    files["xl/workbook.xml"] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
      names.map(function (n, i) { return '<sheet name="' + xesc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join("") + "</sheets></workbook>";
    files["xl/_rels/workbook.xml.rels"] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      names.map(function (n, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join("") +
      '<Relationship Id="rId' + (names.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    return files;
  }
  function buildXlsx(sheets, JSZip) {
    var zip = new JSZip(), files = workbookFiles(sheets);
    Object.keys(files).forEach(function (k) { zip.file(k, files[k]); });
    return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression: "DEFLATE" });
  }
  function infoSheet(model, meta) {
    var rows = [], put = function (a, b) { rows.push([{ v: a, t: "s", b: !b }, b != null ? { v: String(b), t: "s" } : null]); };
    put("ProPDF — PDF to Excel conversion report");
    meta.forEach(function (m) { put(m[0], m[1]); });
    model.sheets.forEach(function (sh) {
      (sh.checks || []).forEach(function (ck) {
        if (ck.kind === "total") put("Check · " + sh.name + " · column " + colName(ck.col) + (ck.head ? " (" + ck.head.replace(/\n/g, " ") + ")" : ""),
          ck.ok ? "✔ total " + ck.total + " = sum of the rows above" : "⚠ total " + ck.total + " but the rows above add up to " + ck.sum + " — check the highlighted cell");
        if (ck.kind === "balance") put("Check · " + sh.name + " · running balance", ck.fail ? "⚠ " + ck.fail + " of " + (ck.pass + ck.fail) + " rows do not continue the balance — highlighted in red" : "✔ every one of " + ck.pass + " rows continues the balance");
      });
      var ver = [];
      sh.rows.forEach(function (row, r) { (row || []).forEach(function (c, ci) { if (c && c.verify) ver.push(colName(ci) + (r + 1)); }); });
      if (ver.length) put("Verify · " + sh.name, "OCR was unsure of " + ver.length + " cell(s): " + ver.slice(0, 60).join(", ") + (ver.length > 60 ? " …" : ""));
    });
    return { name: "Conversion Info", rows: rows, widths: [48, 90], merges: [], rowHeights: {} };
  }
  XT.buildXlsx = buildXlsx; XT.workbookFiles = workbookFiles; XT.infoSheet = infoSheet;

  root.ProPDFXtract = XT;
  if (typeof module !== "undefined" && module.exports) module.exports = XT;

  /* ======================= browser integration ======================= */
  var P = root.ProPDF, L = root.ProPDFLibs;
  if (!P || !L) return;
  var el = P.el;
  function row(html) { return el("div", { class: "controls" }, html); }
  function field(label, inner) { return '<div class="field"><label>' + label + '</label>' + inner + '</div>'; }
  var OCR_OPTS = '<option value="eng">English</option><option value="eng+hin">English + Hindi</option>' +
    '<option value="eng+mar">English + Marathi</option><option value="eng+guj">English + Gujarati</option>' +
    '<option value="eng+tam">English + Tamil</option><option value="eng+tel">English + Telugu</option>' +
    '<option value="eng+kan">English + Kannada</option><option value="eng+ben">English + Bengali</option>' +
    '<option value="eng+pan">English + Punjabi</option>';

  /* ======================= 5. file → workbook (browser) ======================= */
  function openPdf(file) {
    return Promise.all([L.ensure("pdfjs"), P.readAB(file)]).then(function (r) {
      var ab = r[1];
      function attempt(pw) {
        var params = { data: ab.slice(0) };
        if (pw != null) params.password = pw;
        return root.pdfjsLib.getDocument(params).promise.catch(function (e) {
          if ((e && e.name) === "PasswordException" || /password/i.test((e && e.message) || "")) {
            var entered = root.prompt('"' + file.name + '" is password-protected. Enter its password:');
            if (entered == null) throw new Error("Cancelled — no password entered.");
            return attempt(entered);
          }
          throw e;
        });
      }
      return attempt(null);
    });
  }
  /* reads every page (text layer, or OCR when the page is a picture) and returns the workbook */
  function convertPdf(pdf, opts, progress) {
    opts = opts || {};
    progress = progress || function () {};
    var lib = root.pdfjsLib, OPS = lib.OPS, Util = lib.Util;
    var n = pdf.numPages, pages = [], ocr = null, usedOcr = 0, confs = [];
    function step(i) {
      if (i > n) return Promise.resolve();
      progress(((i - 1) / n) * 88, "Reading page " + i + " of " + n + "…");
      return pdf.getPage(i).then(function (page) {
        return textPage(page, OPS, Util).then(function (tp) {
          var needOcr = opts.forceOcr || tp.words.length < 6 || (tp.imageCover > 0.45 && tp.words.length < 25);
          if (!needOcr) { pages.push(tp); return step(i + 1); }
          return L.ensure("tesseract").then(function () {
            if (!ocr) ocr = createOcr(root.Tesseract, opts.langs || "eng");
            progress(((i - 1) / n) * 88, "Reading scanned page " + i + " of " + n + " (OCR)…");
            return ocrPage(page, ocr, tp, function (p) { progress(((i - 1 + p) / n) * 88, "Reading scanned page " + i + " of " + n + " — " + Math.round(p * 100) + "%"); });
          }).then(function (op) {
            usedOcr++; if (op.conf) confs.push(op.conf);
            // keep vector rules/shading from the PDF too, if any
            op.fills = tp.fills; if (!op.hr.length) op.hr = tp.hr; if (!op.vr.length) op.vr = tp.vr;
            pages.push(op); return step(i + 1);
          });
        });
      });
    }
    return step(1).then(function () {
      if (ocr) ocr.done();
      progress(90, "Rebuilding the tables…");
      var model = convertPages(pages, { oneSheet: opts.oneSheet !== false });
      model.pages = n; model.ocrPages = usedOcr;
      model.ocrConf = confs.length ? Math.round(confs.reduce(function (a, b) { return a + b; }, 0) / confs.length * 10) / 10 : null;
      return model;
    }, function (e) { if (ocr) ocr.done(); throw e; });
  }
  function modelSummary(model, fileName) {
    var cells = 0, rowsN = 0, verify = 0;
    model.sheets.forEach(function (sh) {
      sh.rows.forEach(function (row) { var any = false; (row || []).forEach(function (c) { if (c && !c.blank && c.v !== "") { cells++; any = true; if (c.verify) verify++; } }); if (any) rowsN++; });
    });
    var meta = [["Source", fileName], ["Pages", String(model.pages)], ["Tables found", String(model.tables)], ["Rows / cells", rowsN + " / " + cells],
                ["Dates read as", model.order === "mdy" ? "month/day/year" : "day/month/year"]];
    if (model.ocrPages) meta.push(["Scanned pages read with OCR", model.ocrPages + (model.ocrConf != null ? " (mean confidence " + model.ocrConf + "%)" : "")]);
    return { cells: cells, rows: rowsN, verify: verify, meta: meta };
  }
  XT.convertPdf = convertPdf; XT.modelSummary = modelSummary; XT.openPdf = openPdf;

  /* ======================= 6. the tool screen ======================= */
  var tool = P.getTool ? P.getTool("pdf2excel") : null;
  if (tool) tool.render = function (panel) { renderXtract(panel); };
  function saveBlob(name, blob) {
    if (P.download) return P.download(name, blob);
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function renderXtract(panel) {
    var info = el("div", { class: "note-box" });
    info.style.cssText = "font-size:13.5px;margin:0 0 14px;padding:10px 14px;border-radius:10px;background:var(--brand-soft);border:1px solid color-mix(in srgb, var(--brand) 25%, transparent);";
    info.innerHTML = "<strong>Any PDF → Excel, exactly as it looks.</strong> Ledgers, Tally reports, statements, invoices, lists — even pages with only text. " +
      "Columns, bold text, borders, shading and number &amp; date formats are copied across; scanned pages are read with OCR and every number is double-checked. Runs entirely in your browser.";
    panel.appendChild(info);
    var zone = P.fileZone({ accept: "application/pdf,.pdf", hint: "one PDF (text or scanned)" });
    panel.appendChild(zone.el);
    panel.appendChild(row(
      field("Pages", '<select id="xtSheets"><option value="one">All pages in one sheet</option><option value="multi">One sheet per page</option></select>') +
      field("Language (scanned pages)", '<select id="xtLang">' + OCR_OPTS + "</select>") +
      field("Mode", '<select id="xtMode"><option value="auto">Auto (OCR only scanned pages)</option><option value="ocr">Treat every page as scanned</option></select>')
    ));
    var prog = P.progressWidget(), res = P.resultWidget();
    panel.appendChild(prog.el); panel.appendChild(res.el);
    var go = el("button", { class: "btn" }, "Convert to Excel");
    panel.appendChild(el("div", { class: "btn-row" })).appendChild(go);
    go.onclick = function () {
      if (!zone.files.length) return P.toast("Add a PDF", true);
      res.clear(); prog.show("Loading…"); go.disabled = true;
      var file = zone.files[0];
      var opts = { oneSheet: document.getElementById("xtSheets").value === "one", langs: document.getElementById("xtLang").value || "eng",
                   forceOcr: document.getElementById("xtMode").value === "ocr" };
      openPdf(file).then(function (pdf) {
        return convertPdf(pdf, opts, function (p, msg) { prog.set(p, msg); });
      }).then(function (model) {
        prog.set(95, "Writing the Excel file…");
        var sum = modelSummary(model, file.name);
        var sheets = model.sheets.concat([infoSheet(model, sum.meta)]);
        return L.ensure("jszip").then(function () { return buildXlsx(sheets, root.JSZip); }).then(function (blob) {
          saveBlob(file.name.replace(/\.[^.]+$/, "") + ".xlsx", blob);
          var msg = sum.cells ? "Converted <strong>" + model.pages + " page(s)</strong> — " + sum.rows + " rows, " + sum.cells + " cells" +
            (model.tables ? " in " + model.tables + " table(s)" : "") + "." :
            "No text could be found. If this is a scan, choose “Treat every page as scanned” and the right language.";
          var checks = [];
          model.sheets.forEach(function (sh) { (sh.checks || []).forEach(function (ck) { checks.push(ck); }); });
          var totOk = checks.filter(function (c) { return c.kind === "total" && c.ok; }).length, totBad = checks.filter(function (c) { return c.kind === "total" && !c.ok; }).length;
          var bal = checks.filter(function (c) { return c.kind === "balance"; });
          if (totOk || totBad) msg += "<br>Column totals: " + (totBad ? "⚠️ " + totBad + " do not add up (highlighted) · " : "") + (totOk ? "✔ " + totOk + " add up exactly" : "");
          bal.forEach(function (b) { msg += "<br>Running balance: " + (b.fail ? "⚠️ " + b.fail + " of " + (b.pass + b.fail) + " rows don't continue (highlighted)" : "✔ all " + b.pass + " rows continue correctly"); });
          if (model.ocrPages) msg += "<br>OCR used on " + model.ocrPages + " page(s)" + (model.ocrConf != null ? ", confidence " + model.ocrConf + "%" : "") + "." +
            (sum.verify ? " " + sum.verify + " cell(s) worth a second look are listed on the “Conversion Info” sheet." : " Every number was read twice and agreed.");
          prog.hide(); res.ok(msg); go.disabled = false;
        });
      }).catch(function (e) {
        prog.hide(); go.disabled = false;
        res.err(e && e.message ? e.message : String(e));
      });
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
