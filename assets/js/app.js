/* ============================================================
   ProPDF — UI shell & utilities
   Prepared by Kothari Jain & Associates
   ============================================================ */
(function () {
  "use strict";

  var App = {
    tools: [],
    groups: ["Convert to PDF", "Convert from PDF", "Organize", "Optimize & Secure", "OCR & Data", "Review & Compare"],
    current: "home"
  };

  /* ---------------- tool registry ---------------- */
  App.registerTool = function (def) { App.tools.push(def); };
  App.getTool = function (id) { return App.tools.filter(function (t) { return t.id === id; })[0]; };

  /* ---------------- DOM helpers ---------------- */
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") e.className = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (html != null) e.innerHTML = html;
    return e;
  }
  App.el = el;

  /* Icons: Lucide (ISC licence, lucide.dev) — inner SVG markup keyed by tool id */
  var ICONS = {
    "home": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/> <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>",
    "img2pdf": "<path d=\"m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16\"/> <path d=\"M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2\"/> <circle cx=\"13\" cy=\"7\" r=\"1\" fill=\"currentColor\"/> <rect x=\"8\" y=\"2\" width=\"14\" height=\"14\" rx=\"2\"/>",
    "txt2pdf": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <path d=\"M10 9H8\"/> <path d=\"M16 13H8\"/> <path d=\"M16 17H8\"/>",
    "pdf2img": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <circle cx=\"10\" cy=\"12\" r=\"2\"/> <path d=\"m20 17-1.296-1.296a2.41 2.41 0 0 0-3.408 0L9 22\"/>",
    "pdf2txt": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <path d=\"M11 18h2\"/> <path d=\"M12 12v6\"/> <path d=\"M9 13v-.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v.5\"/>",
    "pdf2html": "<path d=\"m18 16 4-4-4-4\"/> <path d=\"m6 8-4 4 4 4\"/> <path d=\"m14.5 4-5 16\"/>",
    "pdf2word": "<path d=\"M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z\"/> <path d=\"M14.487 7.858A1 1 0 0 1 14 7V2\"/> <path d=\"M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516\"/> <path d=\"M8 18h1\"/>",
    "pdf2excel": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <path d=\"M8 13h2\"/> <path d=\"M14 13h2\"/> <path d=\"M8 17h2\"/> <path d=\"M14 17h2\"/>",
    "merge": "<path d=\"M14 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1\"/> <path d=\"M19 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1\"/> <path d=\"m7 15 3 3\"/> <path d=\"m7 21 3-3H5a2 2 0 0 1-2-2v-2\"/> <rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/> <rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/>",
    "split": "<circle cx=\"6\" cy=\"6\" r=\"3\"/> <path d=\"M8.12 8.12 12 12\"/> <path d=\"M20 4 8.12 15.88\"/> <circle cx=\"6\" cy=\"18\" r=\"3\"/> <path d=\"M14.8 14.8 20 20\"/>",
    "rotate": "<path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\"/> <path d=\"M21 3v5h-5\"/>",
    "organize": "<rect width=\"7\" height=\"7\" x=\"3\" y=\"3\" rx=\"1\"/> <rect width=\"7\" height=\"7\" x=\"14\" y=\"3\" rx=\"1\"/> <rect width=\"7\" height=\"7\" x=\"14\" y=\"14\" rx=\"1\"/> <rect width=\"7\" height=\"7\" x=\"3\" y=\"14\" rx=\"1\"/>",
    "compress": "<path d=\"m14 10 7-7\"/> <path d=\"M20 10h-6V4\"/> <path d=\"m3 21 7-7\"/> <path d=\"M4 14h6v6\"/>",
    "watermark": "<path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7\"/>",
    "pagenum": "<path d=\"M11 5h10\"/> <path d=\"M11 12h10\"/> <path d=\"M11 19h10\"/> <path d=\"M4 4h1v5\"/> <path d=\"M4 9h2\"/> <path d=\"M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02\"/>",
    "unlock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\"/> <path d=\"M7 11V7a5 5 0 0 1 9.9-1\"/>",
    "ocr": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\"/> <path d=\"M17 3h2a2 2 0 0 1 2 2v2\"/> <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\"/> <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\"/> <path d=\"M7 8h8\"/> <path d=\"M7 12h10\"/> <path d=\"M7 16h6\"/>",
    "extract": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\"/> <path d=\"M17 3h2a2 2 0 0 1 2 2v2\"/> <path d=\"M21 17v2a2 2 0 0 1-2 2h-2\"/> <path d=\"M7 21H5a2 2 0 0 1-2-2v-2\"/> <circle cx=\"12\" cy=\"12\" r=\"3\"/> <path d=\"m16 16-1.9-1.9\"/>",
    "redact": "<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49\"/> <path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\"/> <path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\"/> <path d=\"m2 2 20 20\"/>",
    "overlay": "<path d=\"M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13\"/> <path d=\"M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z\"/> <path d=\"M5 22h14\"/>",
    "compare": "<circle cx=\"18\" cy=\"18\" r=\"3\"/> <circle cx=\"6\" cy=\"6\" r=\"3\"/> <path d=\"M13 6h3a2 2 0 0 1 2 2v7\"/> <path d=\"M11 18H8a2 2 0 0 1-2-2V9\"/>",
    "ocrworkbench": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/> <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/> <path d=\"m9 14 2 2 4-4\"/>",
    "removebg": "<path d=\"m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72\"/> <path d=\"m14 7 3 3\"/> <path d=\"M5 6v4\"/> <path d=\"M19 14v4\"/> <path d=\"M10 2v2\"/> <path d=\"M7 8H3\"/> <path d=\"M21 16h-4\"/> <path d=\"M11 3H9\"/>",
    "changelog": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/> <path d=\"M3 3v5h5\"/> <path d=\"M12 7v5l4 2\"/>",
    "office2pdf": "<path d=\"M2 3h20\"/> <path d=\"M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3\"/> <path d=\"m7 21 5-5 5 5\"/>",
    "protect": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\"/> <path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/>",
    "repair": "<path d=\"M10 10.01h.01\"/> <path d=\"M10 14.01h.01\"/> <path d=\"M14 10.01h.01\"/> <path d=\"M14 14.01h.01\"/> <path d=\"M18 6v12\"/> <path d=\"M6 6v12\"/> <rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/>",
    "searchocr": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <circle cx=\"11.5\" cy=\"14.5\" r=\"2.5\"/> <path d=\"M13.3 16.3 15 18\"/>",
    "flatten": "<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"/> <path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"/> <path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"/>",
    "stripmeta": "<path d=\"m16 22-1-4\"/> <path d=\"M19 14a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2h-3a1 1 0 0 1-1-1V4a2 2 0 0 0-4 0v5a1 1 0 0 1-1 1H6a2 2 0 0 0-2 2v1a1 1 0 0 0 1 1\"/> <path d=\"M19 14H5l-1.973 6.767A1 1 0 0 0 4 22h16a1 1 0 0 0 .973-1.233z\"/> <path d=\"m8 22 1-4\"/>",
    "eximgs": "<path d=\"M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21\"/> <path d=\"m14 19 3 3v-5.5\"/> <path d=\"m17 22 3-3\"/> <circle cx=\"9\" cy=\"9\" r=\"2\"/>",
    "croppdf": "<path d=\"M6 2v14a2 2 0 0 0 2 2h14\"/> <path d=\"M18 22V8a2 2 0 0 0-2-2H2\"/>",
    "resize": "<path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/> <path d=\"M14 15H9v-5\"/> <path d=\"M16 3h5v5\"/> <path d=\"M21 3 9 15\"/>",
    "deskew": "<path d=\"M20 9V7a2 2 0 0 0-2-2h-6\"/> <path d=\"m15 2-3 3 3 3\"/> <path d=\"M20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2\"/>",
    "_search": "<path d=\"m21 21-4.34-4.34\"/> <circle cx=\"11\" cy=\"11\" r=\"8\"/>",
    "_sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/> <path d=\"M12 2v2\"/> <path d=\"M12 20v2\"/> <path d=\"m4.93 4.93 1.41 1.41\"/> <path d=\"m17.66 17.66 1.41 1.41\"/> <path d=\"M2 12h2\"/> <path d=\"M20 12h2\"/> <path d=\"m6.34 17.66-1.41 1.41\"/> <path d=\"m19.07 4.93-1.41 1.41\"/>",
    "_moon": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>",
    "_menu": "<path d=\"M4 5h16\"/> <path d=\"M4 12h16\"/> <path d=\"M4 19h16\"/>",
    "_x": "<path d=\"M18 6 6 18\"/> <path d=\"m6 6 12 12\"/>",
    "_upload": "<path d=\"M12 13v8\"/> <path d=\"M5 16.75A7 7 0 1 1 15.71 9h1.79a4.5 4.5 0 0 1 1.5 8.742\"/> <path d=\"m9 16 3-3 3 3\"/>",
    "_back": "<path d=\"m12 19-7-7 7-7\"/> <path d=\"M19 12H5\"/>",
    "_shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/> <path d=\"m9 12 2 2 4-4\"/>",
    "_offline": "<path d=\"M12 20h.01\"/> <path d=\"M8.5 16.429a5 5 0 0 1 7 0\"/> <path d=\"M5 12.859a10 10 0 0 1 5.17-2.69\"/> <path d=\"M19 12.859a10 10 0 0 0-2.007-1.523\"/> <path d=\"M2 8.82a15 15 0 0 1 4.177-2.643\"/> <path d=\"M22 8.82a15 15 0 0 0-11.288-3.764\"/> <path d=\"m2 2 20 20\"/>",
    "_zap": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\"/>",
    "_chev": "<path d=\"m9 18 6-6-6-6\"/>",
    "_mail": "<path d=\"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7\"/> <rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\"/>",
    "_phone": "<path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\"/>",
    "_spark": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"/> <path d=\"M20 2v4\"/> <path d=\"M22 4h-4\"/> <circle cx=\"4\" cy=\"20\" r=\"2\"/>",
    "_check": "<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76\"/> <path d=\"m16 9-5.5 5.5L8 12\"/>",
    "_lock": "<path d=\"M4 9.8V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3\"/> <path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/> <path d=\"M9 17v-2a2 2 0 0 0-4 0v2\"/> <rect width=\"8\" height=\"5\" x=\"3\" y=\"17\" rx=\"1\"/>",
    "_user": "<circle cx=\"12\" cy=\"8\" r=\"5\"/> <path d=\"M20 21a8 8 0 0 0-16 0\"/>"
    };

  var GROUP_TONE = { "Convert to PDF": "blue", "Convert from PDF": "indigo", "Organize": "teal",
    "Optimize & Secure": "saffron", "OCR & Data": "violet", "Review & Compare": "green", "Image Tools": "pink" };
  App.icon = function (key, fallback) {
    var b = ICONS[key];
    if (!b) return '<span class="ic-emoji" aria-hidden="true">' + (fallback || "") + "</span>";
    return '<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + b + "</svg>";
  };
  App.toolIcon = function (t) { return App.icon(t.id, t.emoji); };
  App.tone = function (t) { return GROUP_TONE[t.group] || "blue"; };

  /* ---------------- theme ---------------- */
  App.toggleTheme = function () {
    var html = document.documentElement;
    var next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    syncThemeBtn();
    try { window.localStorage.setItem("propdf-theme", next); } catch (e) {}
  };
  function syncThemeBtn() {
    var b = document.getElementById("themeBtn"); if (!b) return;
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    b.innerHTML = App.icon(dark ? "_sun" : "_moon");
    b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    b.title = b.getAttribute("aria-label");
  }
  App.syncThemeBtn = syncThemeBtn;
  (function initTheme() {
    var saved;
    try { saved = window.localStorage.getItem("propdf-theme"); } catch (e) {}
    if (!saved) { try { saved = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : ""; } catch (e) {} }
    if (saved) {
      document.documentElement.setAttribute("data-theme", saved);
    }
  })();

  /* ---------------- toast ---------------- */
  var toastTimer;
  App.toast = function (msg, isErr) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 3800);
  };

  /* ---------------- file helpers ---------------- */
  App.readAB = function (file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = rej;
      r.readAsArrayBuffer(file);
    });
  };
  App.fmtSize = function (b) {
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    return (b / 1048576).toFixed(2) + " MB";
  };
  App.download = function (filename, data, mime) {
    var blob = (data instanceof Blob) ? data : new Blob([data], { type: mime || "application/octet-stream" });
    var url = URL.createObjectURL(blob);
    var a = el("a", { href: url, download: filename });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  };

  /* ---------------- reusable file zone ----------------
     opts: { multiple, accept, hint, onChange(files) }
     returns { files: [], el, refresh() }
  ---------------------------------------------------- */
  App.fileZone = function (opts) {
    opts = opts || {};
    var state = { files: [] };
    var wrap = el("div");
    var dz = el("div", { class: "dropzone" });
    dz.innerHTML =
      '<div class="dz-icon">' + App.icon("_upload") + '</div>' +
      '<h4>Drag &amp; drop files here</h4>' +
      '<p>' + (opts.hint || "or click to browse") + '</p>';
    var input = el("input", { type: "file", style: "display:none" });
    if (opts.multiple) input.setAttribute("multiple", "multiple");
    if (opts.accept) input.setAttribute("accept", opts.accept);
    var list = el("div", { class: "filelist" });
    var previewWrap = el("div", { class: "preview-wrap" });

    function add(fileList) {
      var arr = Array.prototype.slice.call(fileList);
      if (!opts.multiple) { state.files = arr.slice(0, 1); }
      else { state.files = state.files.concat(arr); }
      render();
      if (opts.onChange) opts.onChange(state.files);
    }
    function render() {
      list.innerHTML = "";
      state.files.forEach(function (f, i) {
        var item = el("div", { class: "fileitem", draggable: opts.multiple ? "true" : "false" });
        item.innerHTML =
          (opts.multiple ? '<span class="grip">⠿</span>' : '') +
          '<span class="fname">' + escapeHtml(f.name) + '</span>' +
          '<span class="fsize">' + App.fmtSize(f.size) + '</span>' +
          '<span class="rm" title="Remove">✕</span>';
        item.querySelector(".rm").onclick = function () {
          state.files.splice(i, 1); render();
          if (opts.onChange) opts.onChange(state.files);
        };
        if (opts.multiple) enableRowDrag(item, i);
        list.appendChild(item);
      });
      renderPreview();
    }
    function enableRowDrag(item, idx) {
      item.addEventListener("dragstart", function (e) {
        item.classList.add("dragging");
        e.dataTransfer.setData("text/plain", idx);
      });
      item.addEventListener("dragend", function () { item.classList.remove("dragging"); });
      item.addEventListener("dragover", function (e) { e.preventDefault(); });
      item.addEventListener("drop", function (e) {
        e.preventDefault();
        var from = parseInt(e.dataTransfer.getData("text/plain"), 10);
        if (isNaN(from) || from === idx) return;
        var moved = state.files.splice(from, 1)[0];
        state.files.splice(idx, 0, moved);
        render();
        if (opts.onChange) opts.onChange(state.files);
      });
    }

    dz.onclick = function () { input.click(); };
    dz.setAttribute("tabindex", "0"); dz.setAttribute("role", "button");
    dz.setAttribute("aria-label", "Add files: " + (opts.hint || "click to browse"));
    dz.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.onchange = function () { add(input.files); input.value = ""; };
    dz.addEventListener("dragover", function (e) { e.preventDefault(); dz.classList.add("drag"); });
    dz.addEventListener("dragleave", function () { dz.classList.remove("drag"); });
    dz.addEventListener("drop", function (e) {
      e.preventDefault(); dz.classList.remove("drag");
      if (e.dataTransfer.files && e.dataTransfer.files.length) add(e.dataTransfer.files);
    });

    wrap.appendChild(dz);
    wrap.appendChild(input);
    wrap.appendChild(list);
    wrap.appendChild(previewWrap);
    state.el = wrap;
    state.clear = function () { state.files = []; render(); };

    function isPdf(f) { return /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name); }
    function isImg(f) { return /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name); }
    var previewToken = 0;
    function renderPreview() {
      if (opts.preview === false) return;
      previewWrap.innerHTML = "";
      if (!state.files.length) return;
      if (!state.files.some(function (f) { return isPdf(f) || isImg(f); })) return;
      var myToken = ++previewToken;
      previewWrap.appendChild(el("div", { class: "preview-head" }, "Preview"));
      var box = el("div"); previewWrap.appendChild(box);
      var MAX = 60, shown = 0, multi = state.files.length > 1;
      var needPdf = state.files.some(isPdf);
      var prep = (needPdf && window.ProPDFLibs) ? window.ProPDFLibs.ensure("pdfjs") : Promise.resolve();
      prep.then(function () {
        return state.files.reduce(function (chain, f) {
          return chain.then(function () {
            if (myToken !== previewToken) return;
            if (multi) box.appendChild(el("div", { class: "preview-file-label" }, "📄 " + escapeHtml(f.name)));
            if (isImg(f)) {
              var gi = el("div", { class: "thumbs" }); box.appendChild(gi);
              var ti = el("div", { class: "thumb" });
              var im = el("img"); im.src = URL.createObjectURL(f); ti.appendChild(im); gi.appendChild(ti);
              shown++; return;
            }
            if (!isPdf(f)) return;
            return App.readAB(f).then(function (ab) {
              return window.pdfjsLib.getDocument({ data: ab }).promise.then(function (pdf) {
                var g = el("div", { class: "thumbs" }); box.appendChild(g);
                var n = pdf.numPages, i = 1;
                function nextPage() {
                  if (i > n || shown >= MAX || myToken !== previewToken) {
                    if (n > MAX) box.appendChild(el("div", { class: "muted", style: "margin:8px 2px;font-size:12.5px" }, "Showing first " + MAX + " of " + n + " pages."));
                    return;
                  }
                  return pdf.getPage(i).then(function (pg) {
                    var vp = pg.getViewport({ scale: 0.3 });
                    var t = el("div", { class: "thumb" });
                    var c = el("canvas"); c.width = vp.width; c.height = vp.height;
                    t.appendChild(c); t.appendChild(el("div", { class: "pg" }, "Page " + i));
                    g.appendChild(t);
                    return pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () { shown++; i++; return nextPage(); });
                  });
                }
                return nextPage();
              });
            });
          });
        }, Promise.resolve());
      }).catch(function () {});
    }

    return state;
  };

  /* ---------------- progress + result widgets ---------------- */
  App.progressWidget = function () {
    var wrap = el("div", { class: "progress-wrap" });
    wrap.innerHTML =
      '<div class="progress-bar"><div class="progress-fill"></div></div>' +
      '<div class="progress-label"></div>';
    var fill = wrap.querySelector(".progress-fill");
    var label = wrap.querySelector(".progress-label");
    return {
      el: wrap,
      show: function (msg) { wrap.classList.add("show"); if (msg) label.textContent = msg; },
      set: function (pct, msg) { fill.style.width = Math.max(0, Math.min(100, pct)) + "%"; if (msg != null) label.textContent = msg; },
      hide: function () { wrap.classList.remove("show"); fill.style.width = "0%"; }
    };
  };
  App.resultWidget = function () {
    var w = el("div", { class: "result" });
    return {
      el: w,
      ok: function (msg) { w.className = "result show ok"; w.innerHTML = msg; },
      err: function (msg) { w.className = "result show err"; w.innerHTML = "⚠️ " + msg; },
      clear: function () { w.className = "result"; w.innerHTML = ""; }
    };
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  App.escapeHtml = escapeHtml;

  /* parse page ranges like "1-3,5,8-10" into 0-based index array */
  App.parseRanges = function (str, max) {
    var out = [], seen = {};
    String(str).split(",").forEach(function (part) {
      part = part.trim(); if (!part) return;
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) { var t = a; a = b; b = t; }
        for (var i = a; i <= b; i++) push(i);
      } else if (/^\d+$/.test(part)) {
        push(parseInt(part, 10));
      }
    });
    function push(n) { if (n >= 1 && n <= max && !seen[n]) { seen[n] = 1; out.push(n - 1); } }
    return out;
  };

  /* ---------------- navigation / rendering ---------------- */
  /* ---------------- routing (#/tool-id — Back button + shareable links) ---------------- */
  function routeFromHash() {
    var m = /^#\/?([\w-]*)/.exec(location.hash || "");
    return (m && m[1]) || "home";
  }
  App.go = function (id) {
    id = id || "home";
    var want = id === "home" ? "" : "#/" + id;
    var have = location.hash === "#/" ? "" : (location.hash || "");
    if (have !== want) {
      try { history.pushState({ id: id }, "", want || (location.pathname + location.search)); }
      catch (e) { location.hash = want || "#/"; return; }
    }
    render(id);
  };
  window.addEventListener("popstate", function () { render(routeFromHash()); });
  window.addEventListener("hashchange", function () { if (routeFromHash() !== App.current) render(routeFromHash()); });

  function render(id) {
    App.current = id;
    document.body.classList.remove("nav-open");
    var mbtn = document.getElementById("menuBtn"); if (mbtn) mbtn.setAttribute("aria-expanded", "false");
    renderSidebar();
    var main = document.getElementById("main");
    main.innerHTML = "";
    window.scrollTo(0, 0);
    if (id === "home") { document.title = "ProPDF — Free, private PDF tools | Kothari Jain & Associates"; return renderHome(main); }
    if (id === "changelog") { document.title = "Changelog — ProPDF"; return renderChangelog(main); }
    var tool = App.getTool(id);
    if (!tool) return renderHome(main);
    document.title = tool.name + " — ProPDF";
    if (App.track) App.track("tool/" + id, "Tool: " + tool.name);

    var head = el("div", { class: "tool-page-head" });
    head.innerHTML =
      '<nav class="crumbs" aria-label="Breadcrumb"><a href="#/" class="back" onclick="ProPDF.go(\'home\');return false;">' + App.icon("_back") + ' All tools</a>' +
      '<span class="crumb-sep">/</span><span class="crumb-group">' + escapeHtml(tool.group || "") + '</span></nav>' +
      '<div class="tool-head"><span class="tool-tile tone-' + App.tone(tool) + '">' + App.toolIcon(tool) + '</span><div class="tool-title"><h1>' + tool.name + '</h1>' +
      (tool.status === "soon" ? ' <span class="pill pill-warn">Roadmap</span>' : (tool.badge ? ' <span class="pill pill-soft">' + escapeHtml(tool.badge) + '</span>' : '')) +
      '</div></div>' +
      '<p class="tool-sub">' + tool.long + '</p>';
    main.appendChild(head);

    var panel = el("div", { class: "panel" });
    main.appendChild(panel);
    if (tool.status === "soon" && !tool.render) {
      panel.innerHTML = '<p class="muted">This capability is planned for the optional ProPDF Power Pack (local Python engine). ' +
        'See the roadmap in <code>docs/ROADMAP.md</code>. The lean browser edition focuses on features that run fully client-side.</p>';
      return;
    }
    try { tool.render(panel); }
    catch (e) { panel.innerHTML = '<p class="result show err">Failed to load tool: ' + escapeHtml(e.message) + '</p>'; }
  }

  function sideLink(id, label, iconHtml, tone) {
    var b = el("a", { class: "side-link" + (App.current === id ? " active" : ""), href: id === "home" ? "#/" : "#/" + id },
      '<span class="side-ic tone-' + (tone || "blue") + '">' + iconHtml + '</span><span class="side-label">' + label + '</span>');
    if (App.current === id) b.setAttribute("aria-current", "page");
    b.onclick = function (e) { e.preventDefault(); App.go(id); };
    return b;
  }
  function renderSidebar() {
    var sb = document.getElementById("sidebar");
    sb.innerHTML = "";
    sb.appendChild(sideLink("home", "All tools", App.icon("home"), "blue"));
    App.groups.forEach(function (g) {
      var tools = App.tools.filter(function (t) { return t.group === g; });
      if (!tools.length) return;
      sb.appendChild(el("div", { class: "side-group-title" }, g));
      tools.forEach(function (t) { sb.appendChild(sideLink(t.id, t.name, App.toolIcon(t), App.tone(t))); });
    });
    sb.appendChild(el("div", { class: "side-group-title" }, "About"));
    sb.appendChild(sideLink("changelog", "What's new", App.icon("changelog"), "blue"));
  }

  /* @@CHANGELOG:start — generated by tools/build.py from CHANGELOG.md; do not edit by hand */
  var CHANGELOG = [
   {
    "v": "v18.0",
    "title": "PDF to Excel, rebuilt for any PDF",
    "date": "December 2026",
    "html": "<p>The PDF → Excel tool has been rebuilt from scratch. It no longer assumes every PDF is a bank statement: it reads the page the way you see it and copies it into Excel as it looks.</p><p><strong>Works on any kind of PDF</strong></p><ul><li>Ledgers (including two-sided Debit / Credit ledgers), Tally and other accounting reports, bank statements, invoices, trial balances, balance sheets, P&amp;L accounts, lists of names, plain-text pages, and old printer-style reports made of dashes.</li><li>Finds the table, its columns and its rows on its own — from ruled lines where they exist, otherwise from the gaps between columns. Narrow columns and columns nested inside each other (as in a trial balance) are kept apart.</li><li>Headings, report titles, addresses and notes above or below the table are kept in their place; centred titles stay centred across the table.</li><li>Long entries that wrap onto two or three lines stay in one row. Tables that run over many pages become one continuous sheet, without the repeated page headers and page numbers (or choose one sheet per page).</li></ul><p><strong>Looks like the PDF</strong></p><ul><li>Bold and italic text, borders (thin, thick and double underlines under totals), shading, alignment, column widths and wrapped text are copied across.</li><li>Amounts become real numbers in the same style as the PDF — Indian (1,25,000.00) or international (125,000.00), with Dr / Cr, brackets or minus signs. Dates become real Excel dates in the same format. Codes with leading zeros stay as typed.</li></ul><p><strong>Checks the numbers for you</strong></p><ul><li>Column totals are checked, and a total that adds up is written as a live SUM formula.</li><li>Running balances in statements and ledgers are checked row by row.</li><li>Anything that doesn't add up is highlighted, and a \"Conversion Info\" sheet lists what was found and any cells worth a second look.</li></ul><p><strong>Scanned PDFs</strong></p><ul><li>Scanned pages are read with OCR automatically. Every number is read a second time with a numbers-only reader and the two readings are compared; common misreads (such as \"Jrnl\" read as \"Irnl\") are corrected and flagged.</li></ul><p>Tested on more than 30 different PDF layouts, text and scanned (including a 40-page, 1,900-row statement that converts in about a second), with every cell compared against the original. All other tools were re-tested and work as before.</p>"
   },
   {
    "v": "v17.0",
    "title": "New brand & redesign",
    "date": "December 2026",
    "html": "<p>A complete visual overhaul under the <strong>Kothari Jain &amp; Associates</strong> brand. Every tool works exactly as before — all 22 browser tools were run before and after the change with the same files and produced the same results.</p><p><strong>Look &amp; feel</strong></p><ul><li>New ProPDF logo, \"Pro Blue\" colour system (echoing the CA India blue, with a saffron accent and a tricolour hairline in the footer) and the Plus Jakarta Sans typeface, bundled with the app so it works offline.</li><li>Emoji replaced by one consistent outline icon set, colour-coded by tool group.</li><li>Cleaner, flatter cards and panels; refined light and dark themes (dark follows your system setting on first visit).</li><li>Firm identity in the header and footer: the official CA India logo with Kothari Jain &amp; Associates, Chartered Accountants; prepared by CA Shubham Kothari, with phone and email.</li></ul><p><strong>Easier to use</strong></p><ul><li>Every tool has its own link (e.g. <code>…/ProPDF.html#/pdf2excel</code>) — the browser and phone Back button now return to the tool list instead of leaving the site, and you can share a direct link to one tool.</li><li>Phones: no more sideways scrolling; a ☰ menu opens the full tool list; two compact cards per row; a shorter banner.</li><li>New \"Popular\" row (PDF → Excel, Merge, Compress, Sign/Stamp, Split, Remove Background).</li><li>Smarter search: finds tools by what you want to do (\"bank statement\", \"signature\", \"reduce size\"); press <code>/</code> to search and Enter to open the first match.</li><li>Keyboard and screen-reader friendly: every tool card and menu item can be reached with Tab, with a visible focus ring; \"Skip to tools\" link; labelled buttons.</li><li>The \"Power Pack\" badge now appears only when the optional local engine is running.</li></ul>"
   },
   {
    "v": "v16.0",
    "title": "Remove Background",
    "date": "December 2026",
    "html": "<p>New tool under <strong>Image Tools → Remove Background</strong>: make a transparent PNG of a stamp, signature, logo or photo — processed entirely on your computer.</p><p><strong>Stamps &amp; signatures (and any ink on paper)</strong> — built specifically so the result works as an overlay on documents:</p><ul><li>Paper becomes <strong>100% transparent</strong> (verified on your stamp and signature: 0.00% of paper pixels left), so the document text shows through everywhere except under the ink.</li><li>Ink keeps its <strong>true colour and full strength</strong> — no washed-out, half- transparent strokes. The paper colour is measured locally, so yellowed paper, shadows and uneven phone lighting are handled.</li><li><strong>Crisp at any size</strong>: small scans are upscaled (your 152 px stamp → 1216 px) and every edge is placed where the ink falls to half its strength, so stroke thickness matches the original.</li><li>Clean colour: the distinct inks are detected (e.g. a red stamp with a blue signature over it) and JPEG colour noise is removed without recolouring a second ink. Hairline pen strokes are detected and kept dark and slim.</li><li>Options: ink strength, edge softness, natural / exact / single colour (with presets), intensity, output size (auto HD, 1×–8×).</li></ul><p><strong>Photos (people, objects)</strong> — a local AI model (BRIA RMBG-1.4) runs in your browser; the mask is refined against the full-resolution photo and background colour is removed from edges, so hair and fur have no halo. The model (44 MB, in five parts) and its runtime ship inside ProPDF's <code>lib</code> folder: first use loads them once, after that they're cached. Model licence: free for non-commercial use (see <code>lib/rmbg/README.md</code>).</p><p><strong>Fine-tune</strong>: Auto-detects stamp/signature vs photo (switchable); click the original to pick the paper / background colour; <strong>Pick background colour</strong> mode for plain-backdrop product shots; <strong>Keep / Erase brush</strong> with size; preview on transparent / white / dark / <strong>on a document</strong>; Download PNG or <strong>Use in Sign / Stamp</strong> (drops it straight into that editor's library).</p><p><strong>Verified in real Chrome</strong>: tool opens, auto-detects, processes, brushes, single-colour, send-to-Sign/Stamp, pick mode and photo AI (loaded from ProPDF's own files) all work; all 22 tools open without errors. <code>server.py</code> now sets correct file types for the AI runtime on Windows.</p>"
   },
   {
    "v": "v15.0",
    "title": "Sign/Stamp editor + PDF→Excel for any document",
    "date": "October 2026",
    "html": "<h4>New: Sign / Stamp / Overlay editor (replaces the single-overlay tool)</h4><ul><li>Add <strong>any number</strong> of stamps, signatures, logos, letterheads (PNG/JPG/PDF) and text boxes — e.g. one firm stamp plus two partner signatures — on <strong>any pages</strong>.</li><li>Every element is independent: drag to move, corner handles to resize, top handle to rotate (Shift = 15° steps), opacity, delete.</li><li>Layers panel per page: reorder front/back, duplicate, rename, delete.</li><li><strong>Copy / Paste</strong> between pages (Ctrl+C / Ctrl+V), Duplicate (Ctrl+D), <strong>Copy to pages…</strong> (all / other / odd / even / specific pages), and \"copy everything on this page\" for whole-page sign-offs.</li><li>Library of everything you've added — click to place again on any page.</li><li>\"Remove white background\" for scanned stamps; text boxes with size, colour, bold/italic, alignment (double-click to edit).</li><li>Undo / Redo (Ctrl+Z / Ctrl+Y), arrow-key nudging, PageUp/PageDown.</li><li>Exact placement in the saved PDF on portrait, landscape, rotated and cropped pages (verified); also fixes the old tool saving rotation in the wrong direction.</li></ul><h4>PDF → Excel: works for any document, not just bank statements</h4><ul><li><strong>Multi-line entries stay in ONE cell.</strong> A description that wraps over 2–3 printed lines becomes one cell, and the next entry starts a new row — for statements, ledgers, P&amp;L, Balance Sheets, broker reports, 26AS, invoices.</li><li>Reads the table's own <strong>borders</strong> from the PDF: text between two horizontal rules is one cell; vertical rules give exact columns.</li><li>Borderless tables: a line is joined to the entry above only if it is a true word-wrap (its first word could not have fitted on the previous line), ends in a joiner, or starts lowercase — short headings like \"To Interest to Partners\" stay as their own rows. Amounts on the first or last line both work.</li><li><strong>Two-sided accounts</strong> (P&amp;L A/c, Appropriation A/c, Balance Sheet, Income &amp; Expenditure, Receipts &amp; Payments) are split into Dr | Cr, each side merged independently, then laid side by side; several accounts on one page are handled separately.</li><li>Wrapped dates (\"01-APR-\" / \"2025\") are rejoined; left-aligned headers over right-aligned amounts land in the right column; stacked headers read top-to-bottom (\"TDS Amount\").</li><li>Bank statements: record boundaries now use the largest vertical gap between dated lines (works whether narration sits above or below the date).</li></ul><h4>Verified</h4><p>New multi-line test set (9 document types: fully-ruled and horizontal-rule statements with 3–4 line narrations, T-format P&amp;L, P&amp;L + Appropriation on one page, Balance Sheet, ledger, broker capital-gains, Form 26AS-style, invoice): <strong>9/9 exact, every entry in consecutive rows</strong>. Regression: real Axis statement 428/428 with totals to the paisa and 100% balance continuity; real MF statement comes out as a clean 10-column table; synthetic statements unchanged. 120-page statement analysed in ~5 seconds in the browser. All tests run through the real UI.</p>"
   },
   {
    "v": "v14.0",
    "title": "Clean tables for every document, not just statements",
    "date": "July 2026",
    "html": "<p>Tested against a real mutual-fund capital-gains statement (JSP Wealth / CAMS-style). Earlier versions nailed bank statements but dumped this into 2 messy columns; now it produces a clean 10-column table — Date, Transaction Nature, Amount, Price, Units, Balance Units, Stamp Duty, TDS Amount, STT, Total Amount — with every value in the right cell.</p><p><strong>Rebuilt the generic-table path (any PDF, any layout):</strong></p><ul><li>Column detection now uses only genuinely tabular rows, so address blocks, titles and footers can't distort the column grid (the exact cause of the 2-column mess).</li><li>A rewritten scorer rewards clean, separated numeric/date columns and penalises \"several numbers jammed in one cell\", so the best split wins.</li><li>Wrapped headers are stacked back together (\"Balance\"/\"Units\" -&gt; \"Balance Units\"), and a merged Date+field column is split into two, matching how the original reads.</li><li>Prose lines (titles, addresses, section names) are kept whole instead of being sliced across columns.</li><li>Output is now a styled, bordered workbook with a real blue header row and Indian number formatting — both in the browser and the engine.</li></ul><p><strong>Unchanged and re-verified:</strong> all bank-statement handling. Real Axis statement still 428/428 rows, totals exact, 100% balance-continuity; synthetic corpus 99.6/100; the browser pipeline passes the same tests end-to-end through real pdf.js; page-load smoke test clean.</p>"
   },
   {
    "v": "v13.0",
    "title": "Real-statement rebuild, tested on a real bank statement",
    "date": "July 2026",
    "html": "<p>Tested directly against a real 15-page Axis Bank statement (428 transactions). Result on that file: 428/428 transactions, one clean row each, every total exact to the paisa, 100% balance-continuity, zero rows flagged.</p><p><strong>Fixed (the \"entry split across 2 rows\" defect):</strong> Axis-style statements print the narration's first line ABOVE the dated line. Transactions are now grouped by vertical position — every line attaches to its nearest dated anchor line — so multi-line entries always land in ONE row, whether the narration sits above (Axis) or below (HDFC-style) the date.</p><p><strong>Fixed:</strong> the table header is now found anywhere in the document (real statements have long account-info blocks first; detection previously only scanned the top rows, which silently degraded output to generic mode). Cheque numbers bleeding into the date column no longer destroy rows — a leading date is recognised and the remainder moved to the Ref column.</p><p><strong>New (professional-grade neatness in the browser):</strong> the web app now writes a properly styled workbook — bordered table, blue header row, frozen header, Indian number formatting, red-highlighted rows needing review — via its own OOXML writer (SheetJS community edition cannot write styles). The account- holder block from page 1 is preserved above the table, and original columns that ProPDF doesn't recognise (e.g. Init/Br) are kept for fidelity.</p><p><strong>Verified:</strong> browser logic passes the real-statement test end-to-end through actual pdf.js extraction; the generated styled workbook opens cleanly and its styles/values were programmatically inspected; full corpus regression (ruled/borderless/scanned/rotated statements, trial balance) still ≥97.8/100, mean 99.6/100; page-load smoke test with zero JS errors.</p>"
   },
   {
    "v": "v12.0",
    "title": "Smart converter in the browser + web-ready",
    "date": "July 2026",
    "html": "<p>Driven by a real bank statement that converted badly in v11.0: the columns drifted from page 2 onward. Root cause found, fixed, and regression-tested — and the whole flagship pipeline now also runs <strong>directly in the browser</strong>, so the GitHub Pages link needs no installation.</p><p><strong>Fixed:</strong> multi-page statements where later pages have no header row and a Value-Date column is empty no longer misalign. Column geometry is now derived from the WHOLE document, not per page. Header mapping is verified and repaired using column content (dates/amounts/text), so merged or garbled header cells can't scramble the output. Candidate extractions are judged by a strict balance-continuity score that counts unreadable balances against the result — the failure mode from the real statement can no longer win selection.</p><p><strong>New — browser smart converter (<code>assets/js/xtract.js</code>):</strong> the PDF→Excel tool in the web app now does whole-document column detection, bank-statement reconstruction, Indian number/date parsing, balance-continuity validation, a REVIEW column marking every suspicious row, and a Validation sheet — 100% client-side, works from the GitHub link, file://, anywhere. Scanned PDFs auto-OCR in the browser (Tesseract.js) with confidence reporting.</p><p><strong>Changed:</strong> the optional local engine is now presented as the \"Power Pack\" — its tool cards only appear when it is actually detected, so web visitors never see tools that need an install. Everything shown on the website works as-is.</p><p><strong>Verified:</strong> Python engine suite 99.6/100 mean; the browser pipeline passes identical ground-truth tests (150-txn realistic statement, ruled multi-page, borderless: all totals exact to the paisa, 100% continuity), including an end-to-end test through real pdf.js extraction; full-page load smoke test on a simulated GitHub Pages URL with zero JS errors.</p>"
   },
   {
    "v": "v11.0",
    "title": "ProPDF Engine",
    "date": "July 2026",
    "html": "<p>The largest engineering iteration so far, benchmarked against the tool range of leading PDF suites. Adds an optional <strong>local</strong> Python engine (127.0.0.1 only) that the browser app auto-detects.</p><p><strong>Rebuilt:</strong> PDF→Excel — document classification → multi-engine table extraction (pdfplumber lines/text, PyMuPDF, ProPDF whitespace-stream) → multi-page linking → bank-statement semantic reconstruction → balance- continuity validation with a Validation sheet. Tested exact-to-the-paisa on ruled, borderless and scanned statements. PDF→Word — real .docx (layout mode via pdf2docx, editable mode via python-docx), auto-OCR, replaces the old HTML-based .doc when the engine runs.</p><p><strong>New:</strong> Word/Excel/PowerPoint→PDF (LibreOffice headless), Protect PDF (AES-256), Repair PDF, Make Searchable PDF (OCR text layer + confidence), Flatten PDF, Remove Metadata, Extract Images, Crop PDF, Page Size Converter, Deskew &amp; Auto-Rotate Scans, scan-aware Compress presets, engine status pill, honest offline notices (no fake tools, ever).</p><p><strong>Testing:</strong> ground-truth corpus + automated quality scoring (<code>engine/tests/</code>). 18 tests, mean score ≈ 99/100; 120-page statement → 2,850 rows in ~42 s.</p>"
   },
   {
    "v": "v10.6",
    "title": "PDF → Excel for any bank statement + password prompt",
    "date": "",
    "html": "<ul><li><strong>PDF → Excel</strong> rebuilt to handle almost any statement layout — fully ruled grids, partly-ruled tables, and completely <strong>borderless</strong> statements. Columns are now detected <strong>once across the whole document</strong>, so every page lines up, and wrapped multi-line entries are merged into one transaction row using a <strong>date anchor</strong>. Verified across HDFC, ICICI, SBI, IDBI, Federal, South Indian Bank and Bank of Baroda statement formats.</li><li><strong>Password-protected PDFs</strong> now <strong>prompt for the password</strong> before any tool runs and are unlocked in memory — no more blank output. Applies to every tool (Excel, Word, Merge, Split, Rotate, Compress, Watermark, Page Numbers, Redact…).</li></ul>"
   },
   {
    "v": "v10.5",
    "title": "PDF → Excel: true grid extraction + sheet layout",
    "date": "",
    "html": "<ul><li><strong>PDF → Excel</strong> now reads the table as a <strong>true grid</strong> — it detects both the <strong>horizontal and vertical ruled lines</strong> and places every word in its exact cell. Multi-line entries (e.g. wrapped bank-statement transactions) now stay in <strong>one row on every page</strong>. This fixes the bug where the first rows of pages 2, 3, … were dumped into a single column, and a stray extra column that shifted some pages out of alignment.</li><li>New <strong>Layout</strong> option: export <strong>one combined sheet</strong> (default) or <strong>one sheet per page</strong>, like the major online converters.</li><li>Repeated column headers on later pages are removed automatically in combined mode.</li></ul>"
   },
   {
    "v": "v10.4",
    "title": "Much better PDF → Excel",
    "date": "",
    "html": "<ul><li><strong>PDF → Excel</strong> now detects the table's <strong>ruled lines</strong> for exact column splits, <strong>groups multi-line rows</strong> (e.g. bank-statement transactions) into a single row, and keeps amounts as numbers. Borderless tables fall back to smart whitespace detection. A major accuracy improvement on real statements.</li></ul>"
   },
   {
    "v": "v10.3",
    "title": "Fix: Redaction preview shows full pages",
    "date": "",
    "html": "<ul><li><strong>Redact</strong> — the preview is now a single scrollable area that shows every page at full height. Scroll through all pages and draw redaction boxes anywhere. (Multi-page PDFs previously shrank each page to a thin strip.)</li></ul>"
   },
   {
    "v": "v10.2",
    "title": "Fix: Redaction page preview",
    "date": "",
    "html": "<ul><li><strong>Redact</strong> — the page preview now shows each page at full size; multi-page PDFs previously collapsed to a thin strip. You can now see every page clearly and draw redaction boxes anywhere.</li><li>Hardened the Compare visual-diff preview sizing.</li></ul>"
   },
   {
    "v": "v10.1",
    "title": "Fixes: Redaction detect & Interactive Overlay",
    "date": "",
    "html": "<ul><li><strong>Redact</strong> — auto-detect now catches sensitive values split across text fragments (e.g. PAN, account numbers, emails) in iText / government PDFs; previously some were missed.</li><li><strong>Overlay / Letterhead</strong> — redesigned with on-screen handles: drag to move, corner to resize, top handle to rotate, with a live preview.</li></ul>"
   },
   {
    "v": "v10",
    "title": "Redaction, Overlay, Compare & OCR Workbench",
    "date": "",
    "html": "<ul><li><strong>Redact PDF</strong> — auto-detects sensitive data (PAN, GSTIN, TAN, CIN, DIN, IFSC, Aadhaar, card / account numbers, emails, phones) and lets you draw redaction boxes by hand. Redacted pages are <strong>permanently flattened</strong> so hidden text can't be recovered; other pages keep their text. Works on scans via OCR; output is verified for no recoverable text.</li><li><strong>Overlay / Letterhead</strong> — stamp a letterhead, logo, signature or stamp (PDF/PNG/JPG) over chosen pages with position, size, rotation, opacity and a live preview.</li><li><strong>Compare PDFs</strong> — text differences (added / removed / changed) and visual pixel differences, with an exportable report; auto-OCR for scanned files.</li><li><strong>OCR Workbench</strong> — review and correct OCR text, validate PAN/GSTIN/Aadhaar/ CIN/IFSC by checksum, and export to TXT, Word, Excel or a <strong>searchable PDF</strong> (image + invisible, selectable text layer).</li></ul>"
   },
   {
    "v": "v9",
    "title": "Compress to a target size",
    "date": "",
    "html": "<ul><li><strong>Compress PDF</strong> can now hit a <strong>target file size</strong> — enter a limit in KB or MB (e.g. for GST / Income-Tax / MCA portals) and ProPDF automatically finds the best quality and resolution that stays under it.</li><li>Reports the final size, and warns if the target isn't achievable without unreadable quality.</li></ul>"
   },
   {
    "v": "v8",
    "title": "Cleanup & Changelog",
    "date": "",
    "html": "<ul><li>Removed the non-working <strong>Office → PDF</strong> and <strong>Password Protect</strong> placeholders.</li><li>Added an in-app <strong>Changelog</strong>.</li></ul>"
   },
   {
    "v": "v7",
    "title": "File previews",
    "date": "",
    "html": "<ul><li><strong>Page-thumbnail previews</strong> of the attached file in every tool (Split / Extract, Merge, Rotate, Compress, Watermark, Page Numbers and all PDF → tools), each page numbered.</li><li>Merge shows each file's pages grouped under its name, in the current order.</li><li>Images → PDF previews the actual images before converting.</li></ul>"
   },
   {
    "v": "v6",
    "title": "Much better PDF → Excel tables",
    "date": "",
    "html": "<ul><li>Columns are now anchored to the table's <strong>header row</strong>, with each word placed by position — so Client ID, Client Name, quantities and ISIN stay in their own columns even when names are long.</li><li>The table is automatically <strong>separated</strong> from the letterhead and signature text.</li><li>Rows that wrapped to a second line are merged back; trailing rows detected via their numeric columns.</li><li>Quantities saved as numbers; long IDs kept as text to avoid losing digits.</li></ul>"
   },
   {
    "v": "v5",
    "title": "Automatic OCR for scans",
    "date": "",
    "html": "<ul><li><strong>PDF → Excel</strong> detects a scanned page (no text layer) and runs <strong>OCR automatically</strong> — no separate step.</li><li>OCR reads word positions via TSV with confidence filtering; never produces a blank sheet.</li><li>The same auto-OCR fallback added to <strong>PDF → Text</strong> and <strong>PDF → Word</strong>.</li><li>Per-tool <strong>OCR language</strong> selector (English + Hindi, Marathi, Gujarati, Tamil, Telugu, Kannada, Bengali, Punjabi).</li></ul>"
   },
   {
    "v": "v4",
    "title": "One shareable file",
    "date": "",
    "html": "<ul><li>Repackaged the whole app into a <strong>single self-contained <code>index.html</code></strong>.</li><li>Fixed start-up / <code>file://</code> loading issues; added a cache-proof local launcher.</li></ul>"
   },
   {
    "v": "v3",
    "title": "Modern redesign",
    "date": "",
    "html": "<ul><li>New <strong>Material + Glassmorphism</strong> interface: frosted-glass panels, animated gradient background, refined dark / light themes and hover effects.</li></ul>"
   },
   {
    "v": "v2",
    "title": "Stability fix",
    "date": "",
    "html": "<ul><li>Fixed a critical bug where the tools failed to load, leaving buttons unresponsive.</li></ul>"
   },
   {
    "v": "v1",
    "title": "First release",
    "date": "",
    "html": "<ul><li>100% local, DPDP-aligned PDF suite — no uploads, no cloud, no telemetry.</li><li>Convert to PDF (Images, Text / CSV) and from PDF (JPG/PNG, Text, HTML, Word, Excel).</li><li>Organize: Merge, Split / Extract, Rotate, Organize Pages.</li><li>Optimize &amp; Secure: Compress, Watermark, Page Numbers, Unlock.</li><li>OCR (English + 10 Indian languages) and Smart Data Extract (PAN / GSTIN / TAN / CIN / DIN).</li><li>Dark / light mode, drag-and-drop, search and full documentation.</li></ul>"
   }
  ];
  /* @@CHANGELOG:end */

  function renderChangelog(main) {
    var head = el("div", { class: "page-head" });
    head.innerHTML = '<h1>What\'s new</h1><p>Every ProPDF release, newest first. You are on <strong>' + App.VERSION + '</strong>.</p>';
    main.appendChild(head);
    CHANGELOG.forEach(function (rel, n) {
      var item = el("details", { class: "panel cl-rel" + (rel.v === App.VERSION ? " cl-current" : "") });
      if (n < 3) item.setAttribute("open", "");
      /* rel.html is generated by tools/build.py from our own CHANGELOG.md, with all text HTML-escaped */
      item.innerHTML =
        '<summary class="cl-head"><span class="cl-ver">' + escapeHtml(rel.v) + '</span>' +
        '<span class="cl-title">' + escapeHtml(rel.title) + '</span>' +
        (rel.date ? '<span class="cl-date">' + escapeHtml(rel.date) + '</span>' : '') +
        (rel.v === App.VERSION ? '<span class="pill pill-green">Current</span>' : '') + '</summary>' +
        '<div class="cl-body">' + rel.html + '</div>';
      main.appendChild(item);
    });
  }

  var POPULAR = ["pdf2excel", "merge", "compress", "overlay", "split", "removebg"];
  var KEYWORDS = {
    pdf2excel: "bank statement xlsx spreadsheet table ledger 26as tally convert", merge: "combine join append",
    compress: "reduce size small kb mb portal upload gst income tax", overlay: "sign signature stamp letterhead logo seal",
    split: "extract pages separate", removebg: "transparent png background stamp signature cutout",
    redact: "hide blackout pan aadhaar mask privacy", unlock: "password remove restriction", ocr: "scan scanned image text recognise",
    extract: "pan gstin tan cin din data", pdf2word: "doc docx edit", img2pdf: "jpg png photo scan to pdf",
    pdf2img: "jpg png image picture", organize: "reorder delete pages arrange", rotate: "turn orientation",
    watermark: "confidential draft", pagenum: "page numbers footer", compare: "difference diff changes",
    ocrworkbench: "review correct ocr", txt2pdf: "csv text to pdf", pdf2txt: "copy text", pdf2html: "web html"
  };
  function matches(t, q) {
    if (!q) return true;
    var hay = (t.name + " " + t.desc + " " + t.long + " " + t.group + " " + (KEYWORDS[t.id] || "")).toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function toolCard(t, compact) {
    var card = el("a", { class: "card" + (compact ? " card-compact" : ""), href: "#/" + t.id });
    card.innerHTML =
      '<span class="tool-tile tone-' + App.tone(t) + '">' + App.toolIcon(t) + '</span>' +
      '<span class="card-body"><span class="card-title">' + t.name + '</span>' +
      (compact ? '' : '<span class="card-desc">' + t.desc + '</span>') + '</span>' +
      (compact ? '' : (t.status === "soon" ? '<span class="badge soon">Roadmap</span>'
        : (t.badge ? '<span class="badge">' + escapeHtml(t.badge) + '</span>' : '')));
    card.onclick = function (e) { e.preventDefault(); App.go(t.id); };
    return card;
  }
  function renderHome(main) {
    var q = (document.getElementById("toolSearch").value || "").toLowerCase().trim();
    if (!q) {
      var hero = el("section", { class: "hero" });
      hero.innerHTML =
        '<div class="hero-copy"><span class="eyebrow">' + App.icon("_shield") + ' Free · Private · Made in India</span>' +
        '<h1>Every PDF tool your office needs.<br><span class="grad-text">Nothing leaves your computer.</span></h1>' +
        '<p>Convert, merge, compress, sign and extract — all inside your browser. No uploads, no sign-up, no cloud.' +
        '<span class="hero-by"> Built for Chartered Accountants, advocates and businesses by <strong>Kothari Jain &amp; Associates</strong>.</span></p>' +
        '<ul class="trust"><li>' + App.icon("_offline") + ' Works offline</li><li>' + App.icon("_lock") + ' Files never uploaded</li>' +
        '<li>' + App.icon("_check") + ' DPDP-aligned</li></ul></div>';
      main.appendChild(hero);
      var pop = App.tools.filter(function (t) { return POPULAR.indexOf(t.id) !== -1; })
        .sort(function (a, b) { return POPULAR.indexOf(a.id) - POPULAR.indexOf(b.id); });
      if (pop.length) {
        main.appendChild(el("h2", { class: "section-title" }, "Popular"));
        var pg = el("div", { class: "grid grid-popular" });
        pop.forEach(function (t) { pg.appendChild(toolCard(t, true)); });
        main.appendChild(pg);
      }
    } else {
      main.appendChild(el("div", { class: "page-head" }, '<h1>Results for “' + escapeHtml(q) + '”</h1>'));
    }

    var any = false;
    App.groups.forEach(function (g) {
      var items = App.tools.filter(function (t) { return t.group === g && matches(t, q); });
      if (!items.length) return;
      any = true;
      main.appendChild(el("h2", { class: "section-title" }, g));
      var grid = el("div", { class: "grid" });
      items.forEach(function (t) { grid.appendChild(toolCard(t, false)); });
      main.appendChild(grid);
    });
    if (!any) main.appendChild(el("div", { class: "empty" }, 'No tool matches “' + escapeHtml(q) + '”. Try “excel”, “sign”, “compress” or “merge”.'));
  }

  App.filterTools = function () {
    var main = document.getElementById("main");
    if (App.current !== "home") App.go("home");
    else { main.innerHTML = ""; renderHome(main); }
  };
  App.openFirstMatch = function () {
    var first = document.querySelector("#main .grid:not(.grid-popular) .card");
    if (first) first.click();
  };

  /* expose */
  window.ProPDF = App;

  /* ---------------- version + update check ---------------- */
  App.VERSION = "v18.0";
  var GC_ENDPOINT = "";
  function initAnalytics(url) {
    if (GC_ENDPOINT || !url || typeof location === "undefined" || !/^https?:/.test(location.protocol)) return;
    GC_ENDPOINT = url;
    var s = document.createElement("script");
    s.async = true; s.src = "https://gc.zgo.at/count.js"; s.setAttribute("data-goatcounter", url);
    document.head.appendChild(s);
  }
  App.track = function (path, title) {
    try { if (GC_ENDPOINT && window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: path, title: title || path, event: true }); } catch (e) {}
  };
  function cmpVer(a, b) { var pa = String(a).match(/\d+/g) || [], pb = String(b).match(/\d+/g) || []; var n = Math.max(pa.length, pb.length); for (var i = 0; i < n; i++) { var x = parseInt(pa[i] || 0, 10), y = parseInt(pb[i] || 0, 10); if (x !== y) return x > y; } return false; }
  function injectVersionBadge() {
    var bn = document.querySelector(".brand-name");
    if (bn && !bn.querySelector(".ver-badge")) bn.appendChild(el("span", { class: "ver-badge" }, App.VERSION));
  }
  function showUpdateBar(ver, notes) {
    if (document.querySelector(".update-bar")) return;
    var bar = el("div", { class: "update-bar" });
    bar.appendChild(el("span", { class: "update-msg" }, "✨ ProPDF " + escapeHtml(ver) + " is available" + (notes ? " — " + escapeHtml(notes) : "")));
    var b = el("button", { class: "btn" }, "Reload to update");
    b.onclick = function () { location.href = location.pathname + "?u=" + Date.now(); };
    var x = el("span", { class: "update-x", title: "Dismiss" }, "✕");
    x.onclick = function () { bar.remove(); };
    bar.appendChild(b); bar.appendChild(x);
    document.body.appendChild(bar);
  }
  App.checkForUpdate = function () {
    if (typeof location === "undefined" || !/^https?:/.test(location.protocol)) return;  // only when hosted online
    fetch("version.json?_=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!j) return; if (j.analytics) initAnalytics(j.analytics); if (j.version && cmpVer(j.version, App.VERSION)) showUpdateBar(j.version, j.notes || ""); })
      .catch(function () {});
  };

  /* header controls: mobile menu, search shortcuts, theme icon */
  function initShell() {
    syncThemeBtn();
    var mb = document.getElementById("menuBtn");
    if (mb) {
      mb.innerHTML = App.icon("_menu");
      mb.onclick = function () {
        var open = !document.body.classList.contains("nav-open");
        document.body.classList.toggle("nav-open", open);
        mb.setAttribute("aria-expanded", open ? "true" : "false");
      };
    }
    var scrim = document.getElementById("navScrim");
    if (scrim) scrim.onclick = function () { document.body.classList.remove("nav-open"); };
    var si = document.getElementById("searchIcon"); if (si) si.innerHTML = App.icon("_search");
    var input = document.getElementById("toolSearch");
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); App.openFirstMatch(); }
        if (e.key === "Escape") { input.value = ""; App.filterTools(); input.blur(); }
      });
    }
    document.addEventListener("keydown", function (e) {
      var t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing && input) { e.preventDefault(); input.focus(); input.select(); }
      if (e.key === "Escape") document.body.classList.remove("nav-open");
    });
    document.querySelectorAll("[data-icon]").forEach(function (n) { n.innerHTML = App.icon(n.getAttribute("data-icon")); });
  }

  /* boot once tools.js has registered everything */
  function boot() {
    try { initShell(); render(routeFromHash()); injectVersionBadge(); App.checkForUpdate(); }
    catch (e) { console.error("ProPDF boot error:", e); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
