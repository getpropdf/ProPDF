/* ============================================================
   ProPDF — Remove Background
   • Stamps / signatures / documents: ink extraction by colour
     un-mixing against a locally-estimated paper colour → crisp,
     fully transparent paper, true ink colour, no white fringe.
   • Photos (people, objects): RMBG-1.4 AI model run LOCALLY
     (onnxruntime-web), mask refined + edge colour decontamination.
   • Fine-tune: pick-background eyedropper, keep / erase brush.
   Nothing is uploaded — all pixels stay on this computer.
   ============================================================ */
(function (root) {
  "use strict";

  /* ======================= pure image core ======================= */
  // images: { w, h, d: Uint8ClampedArray RGBA }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* Catmull-Rom bicubic resize (RGBA, premultiplied to avoid halos) */
  function resize(img, W, H) {
    var w = img.w, h = img.h, s = img.d, out = new Uint8ClampedArray(W * H * 4);
    var sx = w / W, sy = h / H;
    function k(x) { x = Math.abs(x); return x <= 1 ? 1.5 * x * x * x - 2.5 * x * x + 1 : x < 2 ? -0.5 * x * x * x + 2.5 * x * x - 4 * x + 2 : 0; }
    // horizontal pass into float buffer (premultiplied)
    var tmp = new Float32Array(W * h * 4);
    for (var y = 0; y < h; y++) {
      for (var X = 0; X < W; X++) {
        var fx = (X + 0.5) * sx - 0.5, x0 = Math.floor(fx), r = 0, g = 0, b = 0, a = 0, ws = 0;
        var support = sx > 1 ? sx : 1;
        var lo = Math.floor(fx - 2 * support) + 1, hi = Math.floor(fx + 2 * support);
        for (var xi = lo; xi <= hi; xi++) {
          var wgt = k((xi - fx) / support);
          if (!wgt) continue;
          var xx = clamp(xi, 0, w - 1), p = (y * w + xx) * 4, al = s[p + 3] / 255;
          r += wgt * s[p] * al; g += wgt * s[p + 1] * al; b += wgt * s[p + 2] * al; a += wgt * al; ws += wgt;
        }
        var q = (y * W + X) * 4;
        tmp[q] = r / ws; tmp[q + 1] = g / ws; tmp[q + 2] = b / ws; tmp[q + 3] = a / ws;
      }
    }
    for (var Y = 0; Y < H; Y++) {
      var fy = (Y + 0.5) * sy - 0.5, sup = sy > 1 ? sy : 1;
      var ylo = Math.floor(fy - 2 * sup) + 1, yhi = Math.floor(fy + 2 * sup);
      for (var X2 = 0; X2 < W; X2++) {
        var r2 = 0, g2 = 0, b2 = 0, a2 = 0, ws2 = 0;
        for (var yi = ylo; yi <= yhi; yi++) {
          var wg = k((yi - fy) / sup);
          if (!wg) continue;
          var t = (clamp(yi, 0, h - 1) * W + X2) * 4;
          r2 += wg * tmp[t]; g2 += wg * tmp[t + 1]; b2 += wg * tmp[t + 2]; a2 += wg * tmp[t + 3]; ws2 += wg;
        }
        var o = (Y * W + X2) * 4, A = clamp(a2 / ws2, 0, 1);
        out[o + 3] = Math.round(A * 255);
        if (A > 1e-4) { out[o] = r2 / ws2 / A; out[o + 1] = g2 / ws2 / A; out[o + 2] = b2 / ws2 / A; }
      }
    }
    return { w: W, h: H, d: out };
  }

  function lum(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }

  /* paper / background colour field: per-block bright percentile,
     max-filtered (paper is brighter than ink), smoothed, interpolated */
  function estimatePaper(img, uniform) {
    var w = img.w, h = img.h, d = img.d, bg = new Float32Array(w * h * 3);
    if (uniform) {
      for (var i = 0; i < w * h; i++) { bg[i * 3] = uniform[0]; bg[i * 3 + 1] = uniform[1]; bg[i * 3 + 2] = uniform[2]; }
      return bg;
    }
    var B = Math.max(12, Math.round(Math.min(w, h) / 10));
    var gw = Math.ceil(w / B), gh = Math.ceil(h / B), grid = [];
    for (var gy = 0; gy < gh; gy++) for (var gx = 0; gx < gw; gx++) {
      var px = [];
      for (var y = gy * B; y < Math.min(h, (gy + 1) * B); y++)
        for (var x = gx * B; x < Math.min(w, (gx + 1) * B); x++) {
          var p = (y * w + x) * 4;
          px.push([lum(d[p], d[p + 1], d[p + 2]), d[p], d[p + 1], d[p + 2]]);
        }
      px.sort(function (a, b) { return b[0] - a[0]; });
      var n = Math.max(1, Math.floor(px.length * 0.15)), c = [0, 0, 0, 0];
      for (var k = 0; k < n; k++) { c[0] += px[k][0]; c[1] += px[k][1]; c[2] += px[k][2]; c[3] += px[k][3]; }
      grid.push([c[0] / n, c[1] / n, c[2] / n, c[3] / n]);
    }
    // max filter (3x3) on luminance, then 3x3 mean -> robust paper colour per block
    function at(g, x, y) { return g[clamp(y, 0, gh - 1) * gw + clamp(x, 0, gw - 1)]; }
    var g2 = [];
    for (gy = 0; gy < gh; gy++) for (gx = 0; gx < gw; gx++) {
      var best = at(grid, gx, gy);
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var q = at(grid, gx + dx, gy + dy); if (q[0] > best[0]) best = q; }
      g2.push(best);
    }
    var g3 = [];
    for (gy = 0; gy < gh; gy++) for (gx = 0; gx < gw; gx++) {
      var s = [0, 0, 0], m = 0;
      for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) { var q2 = at(g2, gx + dx, gy + dy); s[0] += q2[1]; s[1] += q2[2]; s[2] += q2[3]; m++; }
      g3.push([s[0] / m, s[1] / m, s[2] / m]);
    }
    for (y = 0; y < h; y++) {
      var fy = clamp((y + 0.5) / B - 0.5, 0, gh - 1), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (x = 0; x < w; x++) {
        var fx = clamp((x + 0.5) / B - 0.5, 0, gw - 1), x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
        var a00 = g3[y0 * gw + x0], a10 = g3[y0 * gw + x1], a01 = g3[y1 * gw + x0], a11 = g3[y1 * gw + x1];
        for (var ch = 0; ch < 3; ch++) {
          bg[(y * w + x) * 3 + ch] = (a00[ch] * (1 - tx) + a10[ch] * tx) * (1 - ty) + (a01[ch] * (1 - tx) + a11[ch] * tx) * ty;
        }
      }
    }
    return bg;
  }

  /* raw ink coverage: how far the pixel is pulled from paper toward black/ink.
     a = max over channels of (paper - pixel) / paper  (subtractive ink model) */
  function inkCoverage(img, bg) {
    var n = img.w * img.h, d = img.d, A = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var p = i * 4, q = i * 3, m = 0;
      for (var c = 0; c < 3; c++) {
        var pb = Math.max(1, bg[q + c]);
        var v = (pb - d[p + c]) / pb;
        if (v > m) m = v;
      }
      A[i] = m;
    }
    return A;
  }

  function percentile(arr, p) {
    var a = Array.prototype.slice.call(arr).sort(function (x, y) { return x - y; });
    if (!a.length) return 0;
    return a[clamp(Math.floor(p * (a.length - 1)), 0, a.length - 1)];
  }

  /* automatic levels for the coverage map: noise floor & full-ink point */
  function autoLevels(A) {
    var sample = [];
    var step = Math.max(1, Math.floor(A.length / 60000));
    for (var i = 0; i < A.length; i += step) sample.push(A[i]);
    sample.sort(function (x, y) { return x - y; });
    // paper = lower half; noise floor from its spread
    var half = sample.slice(0, Math.floor(sample.length * 0.5));
    var mean = half.reduce(function (s, v) { return s + v; }, 0) / Math.max(1, half.length);
    var sd = Math.sqrt(half.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / Math.max(1, half.length));
    var lo = clamp(mean + 4 * sd + 0.03, 0.06, 0.35);
    var ink = sample.filter(function (v) { return v > lo * 1.6; });
    var hi = ink.length ? ink[Math.floor(ink.length * 0.6)] : lo + 0.4;
    hi = clamp(hi, lo + 0.12, 0.92);
    return { lo: lo, hi: hi, inkFrac: ink.length / Math.max(1, sample.length) };
  }

  /* remove tiny isolated specks (paper grain / JPEG noise) */
  function despeckle(alpha, w, h, minArea) {
    var n = w * h, lab = new Int32Array(n), stack = [], comp = 0;
    for (var i = 0; i < n; i++) {
      if (lab[i] || alpha[i] < 0.35) continue;
      comp++; var px = []; stack.push(i); lab[i] = comp;
      while (stack.length) {
        var j = stack.pop(); px.push(j);
        var x = j % w, y = (j - x) / w;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          var k = Y * w + X;
          if (!lab[k] && alpha[k] >= 0.35) { lab[k] = comp; stack.push(k); }
        }
      }
      if (px.length < minArea) {
        // clear the speck and its faint halo
        px.forEach(function (j2) {
          var x2 = j2 % w, y2 = (j2 - x2) / w;
          for (var ey = -2; ey <= 2; ey++) for (var ex = -2; ex <= 2; ex++) {
            var XX = x2 + ex, YY = y2 + ey;
            if (XX >= 0 && YY >= 0 && XX < w && YY < h) { var kk = YY * w + XX; if (alpha[kk] < 0.35 || kk === j2) alpha[kk] = 0; }
          }
        });
      }
    }
    // faint pixels not touching any kept ink are noise
    return alpha;
  }

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) {
      var dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    if (!s) return [l * 255, l * 255, l * 255];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }

  function flattenOnWhite(img) {
    var d = img.d, o = new Uint8ClampedArray(d.length);
    for (var i = 0; i < d.length; i += 4) {
      var a = d[i + 3] / 255;
      o[i] = d[i] * a + 255 * (1 - a); o[i + 1] = d[i + 1] * a + 255 * (1 - a); o[i + 2] = d[i + 2] * a + 255 * (1 - a); o[i + 3] = 255;
    }
    return { w: img.w, h: img.h, d: o };
  }

  function autoScale(img, target) {
    var L = Math.max(img.w, img.h);
    return clamp(Math.ceil((target || 1200) / L), 1, 8);
  }


  function maxFilter(f, w, h, r) {
    var tmp = new Float32Array(f.length), out = new Float32Array(f.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var m = 0, x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (var k = x0; k <= x1; k++) { var v = f[y * w + k]; if (v > m) m = v; }
      tmp[y * w + x] = m;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var m2 = 0, y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (var k2 = y0; k2 <= y1; k2++) { var v2 = tmp[k2 * w + x]; if (v2 > m2) m2 = v2; }
      out[y * w + x] = m2;
    }
    return out;
  }


  /* distinct inks in a scan (e.g. violet stamp ring + blue signature) and the
     natural colour of each, measured at the original size */
  function inkPalette(src, bgColor, hair) {
    var img = flattenOnWhite(src), w = img.w, h = img.h, d = img.d, n = w * h;
    var bg = estimatePaper(img, bgColor), A = inkCoverage(img, bg), lv = autoLevels(A);
    var samples = [];
    for (var i = 0; i < n; i++) {
      if (A[i] < Math.max(lv.lo * 1.5, 0.15)) continue;
      var r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], hs = rgb2hsl(r, g, b);
      samples.push({ rgb: [r, g, b], hsl: hs, a: A[i] });
    }
    if (!samples.length) return { colors: [{ rgb: [20, 20, 20], hsl: [0, 0, 0.08], neutral: true }] };
    var chrom = samples.filter(function (p) { return p.hsl[1] >= 0.2; }), neutral = samples.filter(function (p) { return p.hsl[1] < 0.2; });
    var groups = [];
    if (chrom.length) {
      var BINS = 36, hist = new Float32Array(BINS);
      chrom.forEach(function (p) { hist[Math.floor(p.hsl[0] * BINS) % BINS] += p.a; });
      var sm = new Float32Array(BINS);
      for (var k = 0; k < BINS; k++) sm[k] = hist[(k + BINS - 1) % BINS] * 0.25 + hist[k] * 0.5 + hist[(k + 1) % BINS] * 0.25;
      var tot = 0; for (k = 0; k < BINS; k++) tot += sm[k];
      var peaks = [];
      for (k = 0; k < BINS; k++) {
        if (sm[k] >= sm[(k + BINS - 1) % BINS] && sm[k] > sm[(k + 1) % BINS] && sm[k] / tot >= 0.035) peaks.push(k);
      }
      // merge peaks closer than 3 bins (30°)
      peaks.sort(function (x, y) { return sm[y] - sm[x]; });
      var keep = [];
      peaks.forEach(function (pk) { if (keep.every(function (q) { var dd = Math.abs(q - pk); return Math.min(dd, BINS - dd) >= 3; })) keep.push(pk); });
      keep = keep.slice(0, 3);
      var buckets = keep.map(function () { return []; });
      chrom.forEach(function (p) {
        var bi = 0, bd = 1e9;
        keep.forEach(function (pk, j) { var hh = (pk + 0.5) / BINS, dd = Math.abs(p.hsl[0] - hh); dd = Math.min(dd, 1 - dd); if (dd < bd) { bd = dd; bi = j; } });
        buckets[bi].push(p);
      });
      buckets.forEach(function (bk) { if (bk.length >= Math.max(8, chrom.length * 0.04)) groups.push(bk); });
    }
    // a neutral ink must be genuinely dark (black / grey pen), not pale blurred edges
    var darkNeutral = neutral.filter(function (p) { return p.hsl[2] < 0.42; });
    if (darkNeutral.length >= Math.max(8, samples.length * 0.2)) groups.push(darkNeutral);
    if (!groups.length) groups.push(samples);
    function med(arr) { arr.sort(function (x, y) { return x - y; }); return arr[Math.floor(arr.length / 2)]; }
    var colors = groups.map(function (g) {
      // natural colour = median of the stronger half of this ink's pixels
      g.sort(function (x, y) { return x.a - y.a; });
      // thick strokes: mid-strength band = colour as seen; hairlines never reach
      // full strength, so their truest colour is in the strongest pixels
      var lo0 = hair ? 0.75 : 0.4, hi0 = hair ? 0.98 : 0.85;
      var top = g.slice(Math.floor(g.length * lo0), Math.max(Math.floor(g.length * lo0) + 1, Math.ceil(g.length * hi0)));
      var rgb = [med(top.map(function (p) { return p.rgb[0]; })), med(top.map(function (p) { return p.rgb[1]; })), med(top.map(function (p) { return p.rgb[2]; }))];
      var hs = rgb2hsl(rgb[0], rgb[1], rgb[2]);
      return { rgb: rgb, hsl: hs, neutral: hs[1] < 0.2, weight: g.length };
    });
    colors.sort(function (x, y) { return y.weight - x.weight; });
    return { colors: colors };
  }


  /* share of ink pixels fully surrounded by ink: ~0 for hairline pen strokes,
     higher for stamp rubber strokes */
  function interiorFraction(src, bgColor) {
    var img = flattenOnWhite(src), w = img.w, h = img.h;
    var A = inkCoverage(img, estimatePaper(img, bgColor)), lv = autoLevels(A), th = Math.max(lv.lo * 1.5, 0.15);
    var ink = 0, inner = 0;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var i = y * w + x;
      if (A[i] < th) continue;
      ink++;
      if (A[i - 1] >= th && A[i + 1] >= th && A[i - w] >= th && A[i + w] >= th) inner++;
    }
    return ink ? inner / ink : 0;
  }

  /* ---------------- stamps / signatures / document ink ---------------- */
  function extractInk(src, opts) {
    opts = opts || {};
    var s = opts.scale || autoScale(src, opts.target);
    var img = flattenOnWhite(src);
    if (s > 1) img = resize(img, Math.round(src.w * s), Math.round(src.h * s));
    var w = img.w, h = img.h, d = img.d, n = w * h;
    var bg = estimatePaper(img, opts.bgColor || null);
    var A = inkCoverage(img, bg);
    var lv = autoLevels(A);
    var strength = opts.strength == null ? 0.5 : opts.strength;       // 0 = faint kept, 1 = only solid ink
    var lo = clamp(lv.lo * (0.6 + 0.8 * strength), 0.03, 0.6);
    var hi = clamp(lo + (lv.hi - lv.lo) * (1.6 - 1.2 * strength), lo + 0.06, 0.98);
    // edges sit where ink falls to HALF its local solid strength (faithful
    // stroke width at any upscale); the noise floor gates out paper grain
    var rad0 = Math.max(2, Math.round(s * 1.3));
    var AlocE = maxFilter(A, w, h, rad0);
    var interior = interiorFraction(src, opts.bgColor || null), hair = interior < 0.15;
    var centre = 0.25 + 0.34 * strength + (hair ? 0.08 : 0), soft = opts.softness == null ? 0.2 : opts.softness;
    var alpha = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var gate = smooth01((A[i] - lo) / Math.max(0.04, lo));
      var rel = A[i] / Math.max(AlocE[i], lo * 1.5);
      alpha[i] = gate * smooth01((rel - centre) / (2 * soft) + 0.5);
    }
    if (opts.despeckle !== false) despeckle(alpha, w, h, Math.max(4, Math.round(s * s * 2.5)));

    // solid-ink strength around each pixel (ink is not black: a violet stamp at
    // full strength only pulls the paper ~75% of the way) -> local max of coverage
    var Aloc = AlocE;
    // true ink colour by un-mixing relative to the local solid ink:
    //   pixel = t*ink + (1-t)*paper,   t = coverage / solid coverage
    var K = new Float32Array(n * 3), wK = new Float32Array(n * 4);
    for (var i2 = 0; i2 < n; i2++) {
      if (alpha[i2] <= 0) continue;
      var t0 = clamp(A[i2] / Math.max(Aloc[i2], 0.05), 0.08, 1), p0 = i2 * 4, q0 = i2 * 3;
      for (var c0 = 0; c0 < 3; c0++) K[q0 + c0] = clamp((d[p0 + c0] - (1 - t0) * bg[q0 + c0]) / t0, 0, 255);
      var wt = alpha[i2] * t0;                     // trust solid pixels most
      wK[i2 * 4] = K[q0] * wt; wK[i2 * 4 + 1] = K[q0 + 1] * wt; wK[i2 * 4 + 2] = K[q0 + 2] * wt; wK[i2 * 4 + 3] = wt;
    }
    // remove JPEG chroma noise: colour-only smoothing weighted by ink confidence
    var cr = Math.max(1, Math.round(s * 0.9));
    var sm = boxBlur(boxBlur(wK, w, h, 4, cr), w, h, 4, cr);
    var strong = [];
    for (i2 = 0; i2 < n; i2++) {
      if (alpha[i2] <= 0) continue;
      var q1 = i2 * 3, ww = sm[i2 * 4 + 3];
      if (ww > 1e-4) { K[q1] = sm[i2 * 4] / ww; K[q1 + 1] = sm[i2 * 4 + 1] / ww; K[q1 + 2] = sm[i2 * 4 + 2] / ww; }
      if (alpha[i2] > 0.85 && A[i2] > 0.85 * Aloc[i2] && strong.length < 200000) strong.push(i2);
    }
    // ---- ink palette: the distinct inks and their NATURAL colours, measured
    // on the original-size scan (what the stamp looks like to the eye) ----
    var pal = inkPalette(src, opts.bgColor || null, hair);
    var mode = opts.colorMode || "auto";                       // auto | uniform | original
    var boost = opts.boost == null ? 0.1 : opts.boost;          // -1 lighter … +1 richer/darker
    function enhance(c3) {
      if (!boost) return c3;
      var hs3 = rgb2hsl(c3[0], c3[1], c3[2]);
      return hsl2rgb(hs3[0], clamp(hs3[1] * (1 + 0.6 * boost), 0, 1), clamp(hs3[2] * (1 - 0.3 * boost), 0, 1));
    }
    var palE = pal.colors.map(function (p) { return enhance(p.rgb); });
    var uni = opts.inkColor ? enhance(opts.inkColor) : palE[0];
    function nearestInk(r0, g0, b0) {
      var hs4 = rgb2hsl(r0, g0, b0), best = 0, bd = 1e9;
      pal.colors.forEach(function (p, j) {
        var dd;
        if (p.neutral || hs4[1] < 0.12) dd = (p.neutral && hs4[1] < 0.2) ? 0 : 0.5 + Math.abs(hs4[1] - p.hsl[1]);
        else { var dh = Math.abs(hs4[0] - p.hsl[0]); dd = Math.min(dh, 1 - dh); }
        if (dd < bd) { bd = dd; best = j; }
      });
      // only snap when genuinely the same ink (≤ ~35° hue): a small second ink
      // the palette missed (e.g. a thin blue signature over a red stamp) keeps
      // its own colour instead of being recoloured
      return { far: bd > 0.1 && hs4[1] >= 0.15, ink: palE[best] };
    }
    var single = pal.colors.length === 1;
    var useUniform = mode === "uniform";
    var dom = pal.colors[0].rgb;
    // a pixel keeps its own colour (a second ink the palette missed) only when
    // its whole neighbourhood agrees — isolated JPEG-noise pixels snap to the ink
    var snap = new Array(n), farF = null;
    if (!useUniform && mode !== "original") {
      var far = new Float32Array(n * 2);
      for (i2 = 0; i2 < n; i2++) {
        if (alpha[i2] <= 0) continue;
        var q4 = i2 * 3, ni = nearestInk(K[q4], K[q4 + 1], K[q4 + 2]);
        snap[i2] = ni.ink;
        far[i2 * 2] = ni.far ? alpha[i2] : 0; far[i2 * 2 + 1] = alpha[i2];
      }
      var fr = Math.max(3, Math.round(s * 3));
      farF = boxBlur(boxBlur(far, w, h, 2, fr), w, h, 2, fr);
    }
    var out = new Uint8ClampedArray(n * 4);
    for (i2 = 0; i2 < n; i2++) {
      var al = alpha[i2];
      if (al <= 0) continue;
      var o = i2 * 4, q3 = i2 * 3, rgb;
      if (useUniform) rgb = uni;
      else if (mode === "original") rgb = enhance([K[q3], K[q3 + 1], K[q3 + 2]]);
      else rgb = (farF[i2 * 2] / Math.max(1e-4, farF[i2 * 2 + 1]) > 0.6) ? enhance([K[q3], K[q3 + 1], K[q3 + 2]]) : snap[i2];
      out[o] = rgb[0]; out[o + 1] = rgb[1]; out[o + 2] = rgb[2]; out[o + 3] = Math.round(al * 255);
    }
    return { img: { w: w, h: h, d: out }, info: { scale: s, lo: lo, hi: hi, mode: mode, hairline: hair, interior: Math.round(interior * 100) / 100, inks: pal.colors.map(function (p) { return p.rgb.map(Math.round); }), single: single, inkFrac: lv.inkFrac } };
  }

  /* ---------------- photo helpers (used with the AI mask) ---------------- */
  // box blur of a float field (separable, radius r)
  function boxBlur(f, w, h, ch, r) {
    var tmp = new Float32Array(f.length), out = new Float32Array(f.length);
    for (var y = 0; y < h; y++) for (var c = 0; c < ch; c++) {
      var acc = 0, cnt = 0;
      for (var x = -r; x <= r; x++) { if (x >= 0 && x < w) { acc += f[(y * w + x) * ch + c]; cnt++; } }
      for (x = 0; x < w; x++) {
        tmp[(y * w + x) * ch + c] = acc / cnt;
        var xo = x - r, xi = x + r + 1;
        if (xo >= 0) { acc -= f[(y * w + xo) * ch + c]; cnt--; }
        if (xi < w) { acc += f[(y * w + xi) * ch + c]; cnt++; }
      }
    }
    for (var x2 = 0; x2 < w; x2++) for (c = 0; c < ch; c++) {
      var acc2 = 0, cnt2 = 0;
      for (var yy = -r; yy <= r; yy++) { if (yy >= 0 && yy < h) { acc2 += tmp[(yy * w + x2) * ch + c]; cnt2++; } }
      for (var y2 = 0; y2 < h; y2++) {
        out[(y2 * w + x2) * ch + c] = acc2 / cnt2;
        var yo = y2 - r, yi = y2 + r + 1;
        if (yo >= 0) { acc2 -= tmp[(yo * w + x2) * ch + c]; cnt2--; }
        if (yi < h) { acc2 += tmp[(yi * w + x2) * ch + c]; cnt2++; }
      }
    }
    return out;
  }

  /* given an alpha matte, remove background colour spill from edge pixels:
     estimate local background colour (normalized blur weighted by 1-a),
     then un-mix  F = (C - (1-a)·B) / a   */
  function decontaminate(img, alpha) {
    var w = img.w, h = img.h, n = w * h, d = img.d;
    var r = Math.max(3, Math.round(Math.max(w, h) / 120));
    var wb = new Float32Array(n * 4);
    for (var i = 0; i < n; i++) {
      var k = 1 - alpha[i]; k = k * k;
      wb[i * 4] = d[i * 4] * k; wb[i * 4 + 1] = d[i * 4 + 1] * k; wb[i * 4 + 2] = d[i * 4 + 2] * k; wb[i * 4 + 3] = k;
    }
    var bl = boxBlur(boxBlur(wb, w, h, 4, r), w, h, 4, r);
    var out = new Uint8ClampedArray(n * 4);
    for (i = 0; i < n; i++) {
      var a = alpha[i], p = i * 4;
      out[p + 3] = Math.round(clamp(a, 0, 1) * 255);
      if (a <= 0.003) continue;
      if (a >= 0.97 || bl[p + 3] < 1e-4) { out[p] = d[p]; out[p + 1] = d[p + 1]; out[p + 2] = d[p + 2]; continue; }
      for (var c = 0; c < 3; c++) {
        var B = bl[p + c] / bl[p + 3];
        out[p + c] = clamp((d[p + c] - (1 - a) * B) / Math.max(a, 0.08), 0, 255);
      }
    }
    return { w: w, h: h, d: out };
  }

  /* bilinear resize of a float mask */
  function resizeMask(m, mw, mh, W, H) {
    var out = new Float32Array(W * H);
    for (var y = 0; y < H; y++) {
      var fy = clamp((y + 0.5) * mh / H - 0.5, 0, mh - 1), y0 = Math.floor(fy), y1 = Math.min(mh - 1, y0 + 1), ty = fy - y0;
      for (var x = 0; x < W; x++) {
        var fx = clamp((x + 0.5) * mw / W - 0.5, 0, mw - 1), x0 = Math.floor(fx), x1 = Math.min(mw - 1, x0 + 1), tx = fx - x0;
        out[y * W + x] = (m[y0 * mw + x0] * (1 - tx) + m[y0 * mw + x1] * tx) * (1 - ty) + (m[y1 * mw + x0] * (1 - tx) + m[y1 * mw + x1] * tx) * ty;
      }
    }
    return out;
  }

  /* edge-aware refinement of an upsampled AI mask (fast guided filter, gray guide) */
  function guidedRefine(img, mask, r, eps) {
    var w = img.w, h = img.h, n = w * h, I = new Float32Array(n);
    for (var i = 0; i < n; i++) I[i] = lum(img.d[i * 4], img.d[i * 4 + 1], img.d[i * 4 + 2]) / 255;
    var II = new Float32Array(n), Ip = new Float32Array(n);
    for (i = 0; i < n; i++) { II[i] = I[i] * I[i]; Ip[i] = I[i] * mask[i]; }
    var mI = boxBlur(I, w, h, 1, r), mp = boxBlur(mask, w, h, 1, r), mII = boxBlur(II, w, h, 1, r), mIp = boxBlur(Ip, w, h, 1, r);
    var A = new Float32Array(n), B = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var v = mII[i] - mI[i] * mI[i], cv = mIp[i] - mI[i] * mp[i];
      A[i] = cv / (v + eps); B[i] = mp[i] - A[i] * mI[i];
    }
    var mA = boxBlur(A, w, h, 1, r), mB = boxBlur(B, w, h, 1, r), out = new Float32Array(n);
    for (i = 0; i < n; i++) out[i] = clamp(mA[i] * I[i] + mB[i], 0, 1);
    return out;
  }

  /* ---------------- chroma key: user-picked background colour(s) ---------------- */
  function srgb2lab(r, g, b) {
    function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    r = lin(r); g = lin(g); b = lin(b);
    var X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
    var fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function chromaKey(img, colors, tol, soft, contiguous) {
    var w = img.w, h = img.h, n = w * h, d = img.d, dist = new Float32Array(n);
    var labs = colors.map(function (c) { return srgb2lab(c[0], c[1], c[2]); });
    for (var i = 0; i < n; i++) {
      var L = srgb2lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), best = 1e9;
      labs.forEach(function (q) { var e = Math.hypot(L[0] - q[0], L[1] - q[1], L[2] - q[2]); if (e < best) best = e; });
      dist[i] = best;
    }
    var alpha = new Float32Array(n);
    for (i = 0; i < n; i++) alpha[i] = smooth01((dist[i] - tol) / Math.max(1, soft));
    if (contiguous) {
      // only background connected to the picked areas / image border is removed
      var bgm = new Uint8Array(n), st = [];
      for (var x = 0; x < w; x++) { st.push(x); st.push((h - 1) * w + x); }
      for (var y = 0; y < h; y++) { st.push(y * w); st.push(y * w + w - 1); }
      while (st.length) {
        var j = st.pop();
        if (bgm[j] || alpha[j] > 0.5) continue;
        bgm[j] = 1;
        var xx = j % w, yy = (j - xx) / w;
        if (xx > 0) st.push(j - 1); if (xx < w - 1) st.push(j + 1); if (yy > 0) st.push(j - w); if (yy < h - 1) st.push(j + w);
      }
      for (i = 0; i < n; i++) if (!bgm[i] && alpha[i] < 0.5) {
        // keep enclosed pixels unless they touch the background region
        alpha[i] = 1;
      }
    }
    return alpha;
  }

  /* is this a document-type image (ink on paper) or a photo? */
  function classify(src) {
    var s = Math.min(1, 400 / Math.max(src.w, src.h));
    var img = flattenOnWhite(s < 1 ? resize(src, Math.max(8, Math.round(src.w * s)), Math.max(8, Math.round(src.h * s))) : src);
    var bg = estimatePaper(img, null), A = inkCoverage(img, bg), lv = autoLevels(A);
    var w = img.w, h = img.h, n = w * h, ink = 0, edge = 0, paperL = 0, paperC = 0;
    for (var i = 0; i < n; i++) {
      var b0 = bg[i * 3], b1 = bg[i * 3 + 1], b2 = bg[i * 3 + 2];
      paperL += lum(b0, b1, b2); paperC += Math.max(b0, b1, b2) - Math.min(b0, b1, b2);
      if (A[i] <= lv.lo) continue;
      ink++;
      var x = i % w, y = (i - x) / w, touches = false;
      for (var dy = -2; dy <= 2 && !touches; dy++) for (var dx = -2; dx <= 2; dx++) {
        var X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && A[Y * w + X] <= lv.lo) { touches = true; break; }
      }
      if (touches) edge++;
    }
    var inkFrac = ink / n, thin = ink ? edge / ink : 1;
    paperL /= n; paperC /= n;
    var doc = inkFrac < 0.45 && thin > 0.45 && paperL > 140 && paperC < 60;
    return { kind: doc ? "ink" : "photo", inkFrac: inkFrac, thin: thin, paperL: paperL, paperC: paperC };
  }


  /* ---------------- photos: AI matte (RMBG-1.4) + refinement ---------------- */
  var NET = 1024;
  function toTensor(img) {           // img already NET×NET
    var n = NET * NET, t = new Float32Array(3 * n), d = img.d;
    for (var i = 0; i < n; i++) {
      t[i] = d[i * 4] / 255 - 0.5; t[n + i] = d[i * 4 + 1] / 255 - 0.5; t[2 * n + i] = d[i * 4 + 2] / 255 - 0.5;
    }
    return t;
  }
  /* run(tensor) -> Promise<Float32Array NET×NET>; img = full-res source */
  function removePhoto(src, run, opts) {
    opts = opts || {};
    var img = flattenOnWhite(src);
    var small = opts.small || resize(img, NET, NET);
    return Promise.resolve(run(toTensor(small))).then(function (m) {
      var mn = Infinity, mx = -Infinity, i;
      for (i = 0; i < m.length; i++) { if (m[i] < mn) mn = m[i]; if (m[i] > mx) mx = m[i]; }
      var norm = new Float32Array(m.length);
      for (i = 0; i < m.length; i++) norm[i] = (m[i] - mn) / (mx - mn + 1e-8);
      var mask = resizeMask(norm, NET, NET, img.w, img.h);
      // edge-aware refinement on the full-resolution photo
      var r = Math.max(2, Math.round(Math.max(img.w, img.h) / 220));
      var refined = guidedRefine(img, mask, r, 1e-3);
      var shift = opts.edge == null ? 0 : opts.edge;   // -1 looser … +1 tighter
      var a = new Float32Array(refined.length);
      for (i = 0; i < a.length; i++) {
        // keep confident interior/exterior from the AI, refined values only at edges
        var v = mask[i] > 0.97 ? 1 : mask[i] < 0.03 ? 0 : refined[i];
        a[i] = smooth01((v - 0.5 - 0.15 * shift) / 0.9 + 0.5);
      }
      return { alpha: a, img: img };
    });
  }
  function composeRGBA(img, alpha, decon) {
    return decon === false ? (function () {
      var out = new Uint8ClampedArray(img.d.length);
      for (var i = 0; i < alpha.length; i++) { out[i * 4] = img.d[i * 4]; out[i * 4 + 1] = img.d[i * 4 + 1]; out[i * 4 + 2] = img.d[i * 4 + 2]; out[i * 4 + 3] = Math.round(alpha[i] * 255); }
      return { w: img.w, h: img.h, d: out };
    })() : decontaminate(img, alpha);
  }

  var BG = {
    resize: resize, estimatePaper: estimatePaper, inkCoverage: inkCoverage, autoLevels: autoLevels,
    extractInk: extractInk, inkPalette: inkPalette, decontaminate: decontaminate, resizeMask: resizeMask, guidedRefine: guidedRefine,
    chromaKey: chromaKey, classify: classify, removePhoto: removePhoto, composeRGBA: composeRGBA, toTensor: toTensor, NET: NET, flattenOnWhite: flattenOnWhite, autoScale: autoScale,
    rgb2hsl: rgb2hsl, hsl2rgb: hsl2rgb, boxBlur: boxBlur
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = BG; return; }
  root.ProPDFBG = BG;

  /* ======================= browser tool ======================= */
  var P = root.ProPDF, L = root.ProPDFLibs;
  if (!P) return;
  var el = P.el;

  var CSS =
    ".rb-modes{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}" +
    ".rb-modes button{padding:7px 12px;border-radius:8px;border:1px solid var(--glass-brd);background:var(--glass-2);color:var(--text);cursor:pointer;font-size:13px}" +
    ".rb-modes button.on{background:var(--brand);color:#fff;border-color:var(--brand)}" +
    ".rb-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}" +
    "@media(max-width:900px){.rb-grid{grid-template-columns:1fr}}" +
    ".rb-pane{border:1px solid var(--glass-brd);border-radius:10px;padding:8px;background:var(--glass)}" +
    ".rb-pane h4{margin:0 0 6px;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}" +
    ".rb-view{position:relative;display:flex;align-items:center;justify-content:center;min-height:240px;border-radius:8px;overflow:hidden}" +
    ".rb-view canvas{width:100%;height:auto;max-height:62vh;object-fit:contain;display:block;touch-action:none}" +
    ".rb-checker{background-color:#fff;background-image:linear-gradient(45deg,#d4d4d4 25%,transparent 25%),linear-gradient(-45deg,#d4d4d4 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d4d4d4 75%),linear-gradient(-45deg,transparent 75%,#d4d4d4 75%);background-size:18px 18px;background-position:0 0,0 9px,9px -9px,-9px 0}" +
    ".rb-white{background:#fff}.rb-dark{background:#1d2330}" +
    ".rb-bgsel{display:flex;gap:4px}.rb-bgsel button{font-size:11px;padding:3px 8px;border-radius:6px;border:1px solid var(--glass-brd);background:var(--glass-2);color:var(--text);cursor:pointer}" +
    ".rb-bgsel button.on{border-color:var(--brand);color:var(--brand)}" +
    ".rb-opts{display:flex;flex-wrap:wrap;gap:14px;margin-top:10px;align-items:flex-end}" +
    ".rb-opts .field{min-width:170px}.rb-opts input[type=range]{width:100%}" +
    ".rb-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;font-size:12.5px}" +
    ".rb-tools button{padding:5px 10px;border-radius:7px;border:1px solid var(--glass-brd);background:var(--glass-2);color:var(--text);cursor:pointer}" +
    ".rb-tools button.on{background:var(--brand);color:#fff;border-color:var(--brand)}" +
    ".rb-badge{font-size:12px;padding:6px 10px;border-radius:8px;background:rgba(31,111,235,.08);border:1px solid rgba(31,111,235,.3);margin-top:8px}" +
    ".rb-sw{display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid #999;vertical-align:middle;margin:0 2px}" +
    ".rb-cursor{position:absolute;border:1.5px solid #1f6feb;border-radius:50%;pointer-events:none;display:none;box-shadow:0 0 0 1px #fff}";

  function injectCss() {
    if (document.getElementById("rb-css")) return;
    var s = document.createElement("style"); s.id = "rb-css"; s.textContent = CSS; document.head.appendChild(s);
  }

  /* ---- AI runtime + model: local copy first (same site, works offline after
     first use), public CDN as fallback. Pixels never leave the browser. ---- */
  var ORT_VER = "1.31.1";
  var ORT_LOCAL = "lib/ort/", ORT_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + ORT_VER + "/dist/";
  var MODEL_LOCAL = "lib/rmbg/", MODEL_CDN = "https://unpkg.com/@rmbg/model-briaai@0.0.1/";
  var MODEL_PARTS = ["briaai-1.onnx", "briaai-2.onnx", "briaai-3.onnx", "briaai-4.onnx", "briaai-5.onnx"], MODEL_BYTES = 44403226;
  var sessionP = null;

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { s.remove(); rej(new Error("load " + src)); };
      document.head.appendChild(s);
    });
  }
  function loadOrt() {
    if (root.ort && root.ort.InferenceSession) return Promise.resolve(root.__ortBase || ORT_LOCAL);
    return loadScript(ORT_LOCAL + "ort.wasm.min.js").then(function () { return ORT_LOCAL; }, function () {
      return loadScript(ORT_CDN + "ort.wasm.min.js").then(function () { return ORT_CDN; });
    }).then(function (base) {
      root.__ortBase = base;
      var o = root.ort;
      o.env.wasm.wasmPaths = new URL(base, location.href).href;
      o.env.wasm.numThreads = root.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      return base;
    });
  }
  function fetchPart(base, name, onBytes) {
    return fetch(base + name).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { onBytes(b.byteLength); return new Uint8Array(b); });
      var reader = r.body.getReader(), chunks = [], got = 0;
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) {
            var out = new Uint8Array(got), o = 0;
            chunks.forEach(function (c) { out.set(c, o); o += c.length; });
            return out;
          }
          chunks.push(x.value); got += x.value.length; onBytes(x.value.length);
          return pump();
        });
      }
      return pump();
    });
  }
  function loadModel(onProgress) {
    if (sessionP) return sessionP;
    if (location.protocol === "file:") {
      return Promise.reject(new Error("Photo mode needs ProPDF opened from its web link (or via Start ProPDF.bat) — browsers block AI model files when a page is opened directly from disk. Stamp / signature mode works everywhere."));
    }
    var done = 0;
    function tick(n) { done += n; if (onProgress) onProgress(Math.min(1, done / MODEL_BYTES)); }
    function getAll(base) {
      done = 0;
      var parts = [], chain = Promise.resolve();
      MODEL_PARTS.forEach(function (nm) { chain = chain.then(function () { return fetchPart(base, nm, tick).then(function (u) { parts.push(u); }); }); });
      return chain.then(function () {
        var total = parts.reduce(function (s, u) { return s + u.length; }, 0), buf = new Uint8Array(total), o = 0;
        parts.forEach(function (u) { buf.set(u, o); o += u.length; });
        if (total !== MODEL_BYTES) throw new Error("model size mismatch");
        return buf;
      });
    }
    sessionP = loadOrt().then(function () {
      return getAll(MODEL_LOCAL).catch(function () { return getAll(MODEL_CDN); });
    }).then(function (buf) {
      return root.ort.InferenceSession.create(buf, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    });
    sessionP.catch(function () { sessionP = null; });
    return sessionP;
  }

  /* ---- image decode / canvas helpers ---- */
  function decodeFile(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var MAXP = 4200, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, MAXP / Math.max(w, h));
        var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
        var g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var id = g.getImageData(0, 0, c.width, c.height);
        res({ w: c.width, h: c.height, d: id.data, canvas: c, name: file.name, downsized: k < 1 });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error("This file could not be read as an image.")); };
      im.src = url;
    });
  }
  function canvasResize(img, W, H) {
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var g = c.getContext("2d"); g.imageSmoothingQuality = "high";
    var flat = flattenOnWhite(img), sc = document.createElement("canvas"); sc.width = img.w; sc.height = img.h;
    sc.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(flat.d), img.w, img.h), 0, 0);
    g.drawImage(sc, 0, 0, W, H);
    return { w: W, h: H, d: g.getImageData(0, 0, W, H).data };
  }
  function toCanvas(img, cv) {
    cv = cv || document.createElement("canvas"); cv.width = img.w; cv.height = img.h;
    cv.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.d), img.w, img.h), 0, 0);
    return cv;
  }
  var docBg = null;
  function documentBackdrop() {
    if (docBg) return docBg;
    var c = document.createElement("canvas"); c.width = 640; c.height = 400;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 640, 400); g.fillStyle = "#222"; g.font = "15px Arial";
    var lines = ["Total Income as per return            12,45,780", "Tax payable u/s 115BAC                  1,84,320", "Interest u/s 234B and 234C                3,412",
                 "Less: TDS / TCS credit                  1,22,000", "Balance tax payable                       65,732", "Verified that the above is true and correct."];
    for (var y = 24, i = 0; y < 400; y += 24, i++) g.fillText(lines[i % lines.length], 14, y);
    docBg = "url(" + c.toDataURL() + ")";
    return docBg;
  }

  function field(label, inner) { return '<div class="field"><label>' + label + "</label>" + inner + "</div>"; }

  function renderTool(panel) {
    injectCss();
    var S = { src: null, mode: "auto", kind: null, out: null, base: null, manual: null, picks: [], paper: null,
              rawMask: null, busy: false, brush: "off", brushR: 14, bg: "checker", token: 0 };

    panel.appendChild(el("div", { class: "rb-badge" },
      "🪄 Removes backgrounds from <strong>stamps, signatures, logos and photos</strong> (people, objects). " +
      "Stamps &amp; signatures: paper becomes fully transparent so the document text shows through, ink stays crisp in its true colour. " +
      "Photos: a local AI model. Everything runs on your computer — nothing is uploaded."));
    var zone = P.fileZone({ accept: "image/*", hint: "PNG, JPG, WEBP… (stamp, signature, logo or photo)", preview: false,
                            onChange: function (f) { if (f[0]) load(f[0]); } });
    panel.appendChild(zone.el);

    var modes = el("div", { class: "rb-modes" });
    [["auto", "✨ Auto"], ["ink", "🖋 Stamp / Signature / Document"], ["photo", "🧑 Photo (AI: people & objects)"], ["pick", "🎯 Pick background colour"]].forEach(function (m) {
      var b = el("button", { "data-m": m[0] }, m[1]);
      b.onclick = function () { S.mode = m[0]; syncModes(); buildOpts(); process(); };
      modes.appendChild(b);
    });
    panel.appendChild(modes);
    var badge = el("div", { class: "rb-badge", style: "display:none" });
    panel.appendChild(badge);
    var opts = el("div", { class: "rb-opts" });
    panel.appendChild(opts);
    var prog = P.progressWidget(), res = P.resultWidget();
    panel.appendChild(prog.el); panel.appendChild(res.el);

    var grid = el("div", { class: "rb-grid" }); grid.style.display = "none";
    var paneA = el("div", { class: "rb-pane" }), paneB = el("div", { class: "rb-pane" });
    paneA.innerHTML = '<h4><span>Original <span class="oe-muted" style="font-weight:normal">— click to pick the background colour</span></span></h4>';
    paneB.innerHTML = '<h4><span>Result</span><span class="rb-bgsel"></span></h4>';
    var viewA = el("div", { class: "rb-view rb-checker" }), viewB = el("div", { class: "rb-view rb-checker" });
    var cvA = el("canvas"), cvB = el("canvas"), cursor = el("div", { class: "rb-cursor" });
    viewA.appendChild(cvA); viewB.appendChild(cvB); viewB.appendChild(cursor);
    paneA.appendChild(viewA); paneB.appendChild(viewB);
    var tools = el("div", { class: "rb-tools" });
    tools.innerHTML = '<span>Fine-tune brush:</span><button data-b="off" class="on">Off</button><button data-b="keep">✚ Keep</button><button data-b="erase">✖ Erase</button>' +
      '<span>Size</span><input type="range" min="3" max="80" value="14" style="width:110px"><button data-b="reset">Reset brush edits</button>';
    paneB.appendChild(tools);
    grid.appendChild(paneA); grid.appendChild(paneB);
    panel.appendChild(grid);
    var actions = el("div", { class: "btn-row" });
    var bDl = el("button", { class: "btn" }, "Download PNG ▸"), bSend = el("button", { class: "btn secondary" }, "Use in Sign / Stamp ▸");
    actions.appendChild(bDl); actions.appendChild(bSend); actions.style.display = "none";
    panel.appendChild(actions);

    var bgsel = paneB.querySelector(".rb-bgsel");
    [["checker", "Transparent"], ["white", "White"], ["doc", "On a document"], ["dark", "Dark"]].forEach(function (b) {
      var x = el("button", { "data-bg": b[0] }, b[1]);
      x.onclick = function () { S.bg = b[0]; syncBg(); };
      bgsel.appendChild(x);
    });
    function syncBg() {
      viewB.className = "rb-view " + (S.bg === "checker" ? "rb-checker" : S.bg === "white" ? "rb-white" : S.bg === "dark" ? "rb-dark" : "");
      viewB.style.backgroundImage = S.bg === "doc" ? documentBackdrop() : "";
      viewB.style.backgroundSize = S.bg === "doc" ? "auto" : "";
      Array.prototype.forEach.call(bgsel.children, function (c) { c.classList.toggle("on", c.dataset.bg === S.bg); });
    }
    function syncModes() {
      Array.prototype.forEach.call(modes.children, function (b) { b.classList.toggle("on", b.dataset.m === S.mode); });
    }
    function effMode() { return S.mode === "auto" ? (S.kind || "ink") : S.mode; }

    /* ---- options per mode ---- */
    var O = { strength: 0.5, softness: 0.2, colorMode: "auto", inkColor: "#2b2f8f", boost: 0.1, scale: "auto",
              edge: 0, spill: true, tol: 12, soft: 10, contiguous: true };
    function buildOpts() {
      var m = effMode(), h = "";
      if (m === "ink") {
        h += field("Ink strength <span class='oe-muted'>(lower keeps faint ink)</span>", '<input type="range" min="0" max="1" step="0.05" data-o="strength" value="' + O.strength + '">');
        h += field("Edge softness", '<input type="range" min="0.06" max="0.4" step="0.02" data-o="softness" value="' + O.softness + '">');
        h += field("Ink colour", '<select data-o="colorMode"><option value="auto">Natural (clean)</option><option value="original">Keep exact colours</option><option value="uniform">Single colour…</option></select>');
        h += field("Single colour", '<span style="display:flex;gap:6px;align-items:center"><input type="color" data-o="inkColor" value="' + O.inkColor + '" style="width:42px;height:30px;padding:0;border:none;background:none"> ' +
          ['#1b2a8f', '#0d0d0d', '#5b1f87', '#b3122a'].map(function (c) { return '<span class="rb-sw" data-sw="' + c + '" style="background:' + c + ';cursor:pointer;width:20px;height:20px" title="' + c + '"></span>'; }).join("") + "</span>");
        h += field("Intensity", '<input type="range" min="-0.6" max="1" step="0.05" data-o="boost" value="' + O.boost + '">');
        h += field("Output size", '<select data-o="scale"><option value="auto">Auto (crisp HD)</option><option value="1">Same as original</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select>');
      } else if (m === "photo") {
        h += field("Edge <span class='oe-muted'>(looser ↔ tighter)</span>", '<input type="range" min="-1" max="1" step="0.1" data-o="edge" value="' + O.edge + '">');
        h += field("&nbsp;", '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-o="spill"' + (O.spill ? " checked" : "") + '> Remove background colour from edges</label>');
      } else {
        h += field("Tolerance", '<input type="range" min="2" max="60" step="1" data-o="tol" value="' + O.tol + '">');
        h += field("Edge softness", '<input type="range" min="1" max="40" step="1" data-o="soft" value="' + O.soft + '">');
        h += field("&nbsp;", '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-o="contiguous"' + (O.contiguous ? " checked" : "") + '> Only background touching the edges</label>');
        h += field("Picked colours", '<span class="rb-picks"></span> <button class="btn secondary" style="padding:4px 10px;font-size:12px" data-clear="1">Clear</button>');
      }
      opts.innerHTML = h;
      Array.prototype.forEach.call(opts.querySelectorAll("[data-o]"), function (inp) {
        var k = inp.dataset.o;
        if (inp.tagName === "SELECT") inp.value = String(O[k]);
        var ev = inp.type === "range" ? "input" : "change";
        inp.addEventListener(ev, function () {
          O[k] = inp.type === "checkbox" ? inp.checked : inp.type === "range" ? +inp.value : inp.value;
          if (k === "inkColor") { O.colorMode = "uniform"; var sel = opts.querySelector('[data-o="colorMode"]'); if (sel) sel.value = "uniform"; }
          schedule(k === "edge" || k === "spill" || k === "tol" || k === "soft" || k === "contiguous" ? 120 : 350);
        });
      });
      Array.prototype.forEach.call(opts.querySelectorAll("[data-sw]"), function (sw) {
        sw.onclick = function () {
          O.inkColor = sw.dataset.sw; O.colorMode = "uniform";
          opts.querySelector('[data-o="inkColor"]').value = O.inkColor; opts.querySelector('[data-o="colorMode"]').value = "uniform";
          schedule(50);
        };
      });
      var clr = opts.querySelector("[data-clear]");
      if (clr) clr.onclick = function () { S.picks = []; showPicks(); schedule(50); };
      showPicks();
    }
    function showPicks() {
      var p = opts.querySelector(".rb-picks");
      if (p) p.innerHTML = S.picks.length ? S.picks.map(function (c) { return '<span class="rb-sw" style="background:rgb(' + c.join(",") + ')"></span>'; }).join("") : '<span class="oe-muted">click the original to pick</span>';
    }
    var timer = null;
    function schedule(ms) { clearTimeout(timer); timer = setTimeout(process, ms); }

    /* ---- load + process ---- */
    function load(file) {
      res.clear(); prog.show("Reading image…");
      decodeFile(file).then(function (img) {
        S.src = img; S.kind = classify(img).kind; S.rawMask = null; S.picks = []; S.paper = null; S.manual = null; S.out = null;
        toCanvas(img, cvA);
        grid.style.display = ""; actions.style.display = "";
        syncModes(); buildOpts(); syncBg();
        process();
      }).catch(function (e) { prog.hide(); res.err(e.message); });
    }

    function process() {
      if (!S.src) return;
      var my = ++S.token, m = effMode();
      badge.style.display = "";
      badge.innerHTML = (S.mode === "auto" ? "Auto-detected: " : "Mode: ") +
        (m === "ink" ? "<strong>stamp / signature / ink on paper</strong> — paper removed by colour un-mixing" :
         m === "photo" ? "<strong>photo</strong> — local AI model (RMBG-1.4)" : "<strong>plain background</strong> — removing the picked colour(s)") +
        (S.paper && m === "ink" ? ' · paper colour picked <span class="rb-sw" style="background:rgb(' + S.paper.join(",") + ')"></span> <a href="#" data-unpaper="1">auto</a>' : "") +
        (S.src.downsized ? " · large image reduced to 4200 px for speed" : "");
      var up = badge.querySelector("[data-unpaper]");
      if (up) up.onclick = function (e) { e.preventDefault(); S.paper = null; schedule(10); };
      res.clear();
      if (m === "photo") return runPhoto(my);
      prog.show(m === "ink" ? "Separating ink from paper…" : "Removing background…");
      setTimeout(function () {
        if (my !== S.token) return;
        try {
          if (m === "ink") {
            var r = extractInk(S.src, { strength: O.strength, softness: O.softness, colorMode: O.colorMode, boost: O.boost,
              inkColor: O.colorMode === "uniform" ? hexToRgb(O.inkColor) : null, scale: O.scale === "auto" ? null : +O.scale, bgColor: S.paper });
            setOut(r.img);
            res.ok("Done — " + r.img.w + "×" + r.img.h + " px PNG" + (r.info.scale > 1 ? " (upscaled " + r.info.scale + "× for crisp edges)" : "") +
                   ". Inks found: " + r.info.inks.map(function (c) { return '<span class="rb-sw" style="background:rgb(' + c.join(",") + ')"></span>'; }).join("") +
                   ". Check it on <em>On a document</em> view; adjust <em>Ink strength</em> if faint parts are missing.");
          } else {
            var picks = S.picks.length ? S.picks : [borderColor(S.src)];
            var a = chromaKey(S.src, picks, O.tol, O.soft, O.contiguous);
            setOut(decontaminate(flattenOnWhite(S.src), a));
            res.ok("Done. " + (S.picks.length ? "" : "Background colour auto-picked from the image border — click the original to pick it yourself."));
          }
        } catch (e) { res.err(e.message || String(e)); }
        prog.hide();
      }, 30);
    }

    function runPhoto(my) {
      prog.show("Loading the AI model (first time ~45 MB, then cached)…");
      loadModel(function (f) { prog.set(f * 90, "Loading the AI model… " + Math.round(f * 100) + "%"); }).then(function (sess) {
        if (my !== S.token) return;
        prog.set(92, "Finding the subject…");
        return new Promise(function (r) { setTimeout(r, 30); }).then(function () {
          var run = function (tensor) {
            if (S.rawMask) return S.rawMask;
            var ortT = new root.ort.Tensor("float32", tensor, [1, 3, NET, NET]);
            return sess.run({ input: ortT }).then(function (o) { S.rawMask = o[Object.keys(o)[0]].data; return S.rawMask; });
          };
          var small = S.rawMask ? { w: NET, h: NET, d: new Uint8ClampedArray(NET * NET * 4) } : canvasResize(S.src, NET, NET);
          return removePhoto(S.src, run, { edge: O.edge, small: small }).then(function (r) {
            if (my !== S.token) return;
            setOut(composeRGBA(r.img, r.alpha, O.spill));
            prog.hide();
            res.ok("Done — " + S.src.w + "×" + S.src.h + " px PNG. Use the <em>Keep / Erase</em> brush for any spot the AI got wrong.");
          });
        });
      }).catch(function (e) { prog.hide(); res.err(e.message || String(e)); });
    }

    function hexToRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ""); var v = m ? parseInt(m[1], 16) : 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
    function borderColor(img) {
      var rs = [], gs = [], bs = [], w = img.w, h = img.h;
      function add(x, y) { var p = (y * w + x) * 4; rs.push(img.d[p]); gs.push(img.d[p + 1]); bs.push(img.d[p + 2]); }
      for (var x = 0; x < w; x += 2) { add(x, 0); add(x, h - 1); }
      for (var y = 0; y < h; y += 2) { add(0, y); add(w - 1, y); }
      function md(a) { a.sort(function (p, q) { return p - q; }); return a[a.length >> 1]; }
      return [md(rs), md(gs), md(bs)];
    }

    /* ---- output + brush edits ---- */
    function setOut(img) {
      var same = S.out && S.out.w === img.w && S.out.h === img.h;
      S.out = img; S.base = null;
      if (!same) S.manual = new Float32Array(img.w * img.h);
      draw();
    }
    function baseAt() {
      if (!S.base) S.base = (S.out.w === S.src.w && S.out.h === S.src.h) ? flattenOnWhite(S.src) : canvasResize(S.src, S.out.w, S.out.h);
      return S.base;
    }
    function composite() {
      var o = S.out, m = S.manual, d = new Uint8ClampedArray(o.d), b = null;
      for (var i = 0; i < m.length; i++) {
        var v = m[i];
        if (!v) continue;
        var p = i * 4;
        if (v < 0) d[p + 3] = Math.round(d[p + 3] * (1 + v));
        else {
          b = b || baseAt();
          var a0 = d[p + 3] / 255, a1 = Math.max(a0, v);
          for (var c = 0; c < 3; c++) d[p + c] = (d[p + c] * a0 + b.d[p + c] * (a1 - a0)) / Math.max(a1, 1e-3);
          d[p + 3] = Math.round(a1 * 255);
        }
      }
      return { w: o.w, h: o.h, d: d };
    }
    function draw() { if (S.out) toCanvas(composite(), cvB); }

    Array.prototype.forEach.call(tools.querySelectorAll("button"), function (b) {
      b.onclick = function () {
        if (b.dataset.b === "reset") { if (S.manual) S.manual.fill(0); draw(); return; }
        S.brush = b.dataset.b;
        Array.prototype.forEach.call(tools.querySelectorAll("[data-b]"), function (x) { x.classList.toggle("on", x.dataset.b === S.brush && x.dataset.b !== "reset"); });
        cvB.style.cursor = S.brush === "off" ? "" : "none";
      };
    });
    tools.querySelector("input[type=range]").oninput = function (e) { S.brushR = +e.target.value; };
    var painting = false;
    function paint(ev) {
      if (!S.out || S.brush === "off") return;
      var r = cvB.getBoundingClientRect(), k = cvB.width / r.width;
      var cx = (ev.clientX - r.left) * k, cy = (ev.clientY - r.top) * k, R = S.brushR * k, R2 = R * R;
      var x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(S.out.w - 1, Math.ceil(cx + R));
      var y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(S.out.h - 1, Math.ceil(cy + R));
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var dd = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (dd > R2) continue;
        var wgt = smooth01((1 - Math.sqrt(dd) / R) * 2.5), i = y * S.out.w + x;
        if (S.brush === "erase") S.manual[i] = Math.min(S.manual[i], -wgt);
        else S.manual[i] = Math.max(S.manual[i], wgt);
      }
      draw();
    }
    function moveCursor(ev) {
      if (S.brush === "off") { cursor.style.display = "none"; return; }
      var r = cvB.getBoundingClientRect(), vr = viewB.getBoundingClientRect();
      cursor.style.display = "block";
      cursor.style.width = cursor.style.height = (S.brushR * 2) + "px";
      cursor.style.left = (ev.clientX - vr.left - S.brushR) + "px"; cursor.style.top = (ev.clientY - vr.top - S.brushR) + "px";
    }
    cvB.addEventListener("pointerdown", function (e) { if (S.brush === "off") return; painting = true; try { cvB.setPointerCapture(e.pointerId); } catch (x) {} paint(e); });
    cvB.addEventListener("pointermove", function (e) { moveCursor(e); if (painting) paint(e); });
    cvB.addEventListener("pointerup", function () { painting = false; });
    cvB.addEventListener("pointerleave", function () { cursor.style.display = "none"; });

    /* ---- eyedropper on the original ---- */
    cvA.style.cursor = "crosshair";
    cvA.addEventListener("click", function (ev) {
      if (!S.src) return;
      var r = cvA.getBoundingClientRect(), x = Math.round((ev.clientX - r.left) * S.src.w / r.width), y = Math.round((ev.clientY - r.top) * S.src.h / r.height);
      var rs = [], gs = [], bs = [];
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var X = clamp(x + dx, 0, S.src.w - 1), Y = clamp(y + dy, 0, S.src.h - 1), p = (Y * S.src.w + X) * 4;
        rs.push(S.src.d[p]); gs.push(S.src.d[p + 1]); bs.push(S.src.d[p + 2]);
      }
      function md(a) { a.sort(function (p, q) { return p - q; }); return a[a.length >> 1]; }
      var c = [md(rs), md(gs), md(bs)];
      if (effMode() === "ink") { S.paper = c; P.toast("Paper colour set — the background will be matched to it."); }
      else { if (S.mode !== "pick") { S.mode = "pick"; syncModes(); buildOpts(); } S.picks.push(c); showPicks(); }
      schedule(20);
    });

    /* ---- outputs ---- */
    function baseName() { return ((S.src && S.src.name) || "image").replace(/\.[^.]+$/, ""); }
    bDl.onclick = function () {
      if (!S.out) return;
      cvB.toBlob(function (b) { P.download(baseName() + "_no-background.png", b, "image/png"); }, "image/png");
    };
    bSend.onclick = function () {
      if (!S.out) return;
      root.ProPDFOverlayInbox = (root.ProPDFOverlayInbox || []).concat([{ name: baseName(), url: cvB.toDataURL("image/png") }]);
      P.go("overlay");
      P.toast("Added to the Sign / Stamp library — open your PDF there and click it to place.");
    };
    syncModes(); buildOpts();
  }

  if (P.groups && P.groups.indexOf("Image Tools") < 0) P.groups.push("Image Tools");
  P.registerTool({
    id: "removebg", name: "Remove Background", emoji: "🪄", group: "Image Tools", badge: "New",
    desc: "Transparent PNG of a stamp, signature, logo or photo.",
    long: "Remove the background from stamps, signatures, logos and photos and save a crisp transparent PNG. " +
          "Stamps & signatures keep their true ink colour while the paper becomes fully transparent, so document text shows through. " +
          "Photos of people and objects use a local AI model. Fine-tune with the background picker and Keep / Erase brush. Nothing is uploaded.",
    render: renderTool
  });
})(typeof window !== "undefined" ? window : globalThis);
