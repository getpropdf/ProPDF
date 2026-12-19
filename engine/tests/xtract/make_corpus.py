"""ProPDF v18 corpus: PDFs with the exact grid they should produce.
GT rows: {"t":"row","cells":[...]}  — table rows, column positions matter (mapped by header/first row)
         {"t":"text","cells":[...]} — text lines; only the order of the pieces matters
"""
import json, os, random, sys, subprocess, io
from decimal import Decimal
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.pdfbase.pdfmetrics import stringWidth
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/corp"
os.makedirs(OUT, exist_ok=True)
random.seed(11)
W, H = A4

def ind(n, dec=2):
    neg = n < 0; n = abs(Decimal(str(n)))
    whole, _, frac = f"{n:.{dec}f}".partition(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]; parts = []
        while len(head) > 2: parts.insert(0, head[-2:]); head = head[:-2]
        if head: parts.insert(0, head)
        whole = ",".join(parts) + "," + tail
    return ("-" if neg else "") + whole + ("." + frac if dec else "")
def intl(n, dec=2): return f"{n:,.{dec}f}"

def wrap(text, font, size, width):
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if stringWidth(t, font, size) <= width: cur = t
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines

class Doc:
    def __init__(self, name, pagesize=A4):
        self.name = name; self.path = os.path.join(OUT, name + ".pdf")
        self.c = canvas.Canvas(self.path, pagesize=pagesize); self.ps = pagesize; self.gt = []
        self.charlevel = False
    def text(self, x, y, s, font="Helvetica", size=9, align="left"):
        self.c.setFont(font, size)
        if self.charlevel and align == "left":
            xx = x
            for ch in s:
                self.c.drawString(xx, y, ch); xx += stringWidth(ch, font, size)
            return
        if align == "left": self.c.drawString(x, y, s)
        elif align == "right": self.c.drawRightString(x, y, s)
        else: self.c.drawCentredString(x, y, s)
    def hline(self, y, x0, x1, w=0.6): self.c.setLineWidth(w); self.c.line(x0, y, x1, y)
    def vline(self, x, y0, y1, w=0.6): self.c.setLineWidth(w); self.c.line(x, y0, x, y1)
    def fillrect(self, x0, y0, x1, y1, g=0.88):
        self.c.setFillGray(g); self.c.rect(x0, y0, x1 - x0, y1 - y0, stroke=0, fill=1); self.c.setFillGray(0)
    def T(self, *cells): self.gt.append({"t": "text", "cells": list(cells)})
    def R(self, *cells): self.gt.append({"t": "row", "cells": list(cells)})
    def save(self, meta=None):
        self.c.save()
        json.dump({"rows": self.gt, "meta": meta or {}}, open(self.path + ".json", "w"), indent=0)

# ------------------------------------------------------------------ 1. two-sided Debit/Credit ledger (scanned-ledger style)
def ledger2s(name="ledger2s_text"):
    d = Doc(name); c = d.c
    d.text(W / 2, 810, "SUNRISE WORLD", "Helvetica-Bold", 15, "center")
    d.text(W / 2, 796, "Unit 7, Ground Floor, Example Industrial Estate,", "Helvetica", 8, "center")
    d.text(W / 2, 786, "Pune (East) -411001 , Maharashtra (India).", "Helvetica", 8, "center")
    d.text(30, 774, "Account Statement For RAHUL SHARMA (Pune)", "Helvetica-Bold", 8.5)
    d.text(30, 762, "From 01/04/2021 To 31/03/2027", "Helvetica-Bold", 8.5); d.text(560, 762, "Page : 1", "Helvetica", 8, "right")
    d.hline(757, 30, 565)
    xd, xp, xc, xq = 150, 154, 395, 399
    d.text(xd, 748, "Debit", "Helvetica", 8, "right"); d.text(xp, 748, "Particulars", "Helvetica", 8)
    d.text(xc, 748, "Credit", "Helvetica", 8, "right"); d.text(xq, 748, "Particulars", "Helvetica", 8)
    d.hline(744, 30, 565)
    d.T("SUNRISE WORLD"); d.T("Unit 7, Ground Floor, Example Industrial Estate,"); d.T("Pune (East) -411001 , Maharashtra (India).")
    d.T("Account Statement For RAHUL SHARMA (Pune)"); d.T("From 01/04/2021 To 31/03/2027", "Page : 1")
    d.R("Debit", "Particulars", "Credit", "Particulars")
    y = 735
    d.text(xc, y, "29400.00", "Helvetica-Bold", 8, "right"); d.text(xq, y, "CR Opening Balance", "Helvetica-Bold", 8)
    d.R("", "", "29400.00", "CR Opening Balance")
    dr = [("01/12/2021 BPmt - 1920"), ("15/07/2022 BPmt - 1993"), ("09/10/2023 BPmt - 2150"), ("26/03/2024 BPmt - 2247"), ("27/03/2025 BPmt - 002367")]
    cr = ["19/03/2022 Jrnl - SK/155/2021-22", "04/03/2023 Jrnl - SK/167/2022-23", "19/02/2024 Jrnl - SK/104/2023-24", "03/03/2025 Jrnl - SK/071/2024-25"]
    for i in range(5):
        y -= 11
        d.text(xd, y, "29400.00", "Helvetica", 8, "right"); d.text(xp, y, dr[i], "Helvetica", 8)
        if i < 4: d.text(xc, y, "29400.00", "Helvetica", 8, "right"); d.text(xq, y, cr[i], "Helvetica", 8)
        d.R("29400.00", dr[i], "29400.00" if i < 4 else "", cr[i] if i < 4 else "")
    y -= 14
    d.hline(y + 10, 30, 152, 1.2); d.hline(y + 10, 330, 397, 1.2)
    d.text(xd, y, "147000.00", "Helvetica-Bold", 8, "right"); d.text(xc, y, "147000.00", "Helvetica-Bold", 8, "right")
    d.hline(y - 3, 30, 152, 1.2); d.hline(y - 3, 330, 397, 1.2)
    d.R("147000.00", "", "147000.00", "")
    d.save({"bold": ["SUNRISE WORLD", "147000.00"]})
    return d.path

# ------------------------------------------------------------------ 2. Tally ledger, 2 pages, narration lines
def tally(name="tally_ledger"):
    d = Doc(name); c = d.c
    cols = [(40, "left", "Date"), (95, "left", "Particulars"), (320, "left", "Vch Type"), (405, "right", "Vch No."), (480, "right", "Debit"), (555, "right", "Credit")]
    rnd = random.Random(5)
    entries = []
    bal = 0
    names = ["Sales A/c", "HDFC Bank", "Cash", "Purchase A/c", "Freight Inward", "GST Payable", "Rent Expenses", "Sundry Debtors - Mehta Traders"]
    for k in range(46):
        dd = f"{1 + k % 28:02d}-{['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'][k // 4]}-{'25' if k < 36 else '26'}"
        side = rnd.choice(["Dr", "Cr"])
        amt = Decimal(rnd.randint(500, 250000)) + Decimal(rnd.choice([0, 50, 75])) / 100
        part = ("To " if side == "Dr" else "By ") + rnd.choice(names)
        narr = rnd.choice([None, None, "Being goods sold on credit vide bill no. " + str(rnd.randint(100, 999)), "Being amount received through NEFT UTR HDFC" + str(rnd.randint(10**9, 10**10))])
        entries.append((dd, part, rnd.choice(["Sales", "Receipt", "Payment", "Journal"]), str(rnd.randint(1, 400)), amt, side, narr))
    def header(y, page):
        d.text(W / 2, y, "Shree Ganesh Enterprises", "Helvetica-Bold", 13, "center")
        d.text(W / 2, y - 13, "Ledger Account : Mehta Traders", "Helvetica", 9, "center")
        d.text(W / 2, y - 25, "1-Apr-2025 to 31-Mar-2026", "Helvetica", 9, "center")
        d.text(555, y - 25, f"Page {page}", "Helvetica", 8, "right")
        y -= 42
        d.hline(y + 10, 40, 560)
        for x, al, t in cols: d.text(x, y, t, "Helvetica-Bold", 8.5, al)
        d.hline(y - 4, 40, 560)
        return y - 16
    d.T("Shree Ganesh Enterprises"); d.T("Ledger Account : Mehta Traders"); d.T("1-Apr-2025 to 31-Mar-2026", "Page 1")
    d.R("Date", "Particulars", "Vch Type", "Vch No.", "Debit", "Credit")
    y = header(800, 1); page = 1
    d.text(40, y, "1-Apr-25", "Helvetica", 8.5); d.text(95, y, "Opening Balance", "Helvetica-Bold", 8.5); d.text(480, y, ind(125000), "Helvetica-Bold", 8.5, "right")
    d.R("1-Apr-25", "Opening Balance", "", "", ind(125000), "")
    y -= 13
    tdr = Decimal(125000); tcr = Decimal(0)
    for e in entries:
        need = 13 + (11 if e[6] else 0)
        if y - need < 60:
            c.showPage(); page += 1; y = header(800, page)
        dd, part, vt, vn, amt, side, narr = e
        d.text(40, y, dd, "Helvetica", 8.5); d.text(95, y, part, "Helvetica", 8.5); d.text(320, y, vt, "Helvetica", 8.5); d.text(405, y, vn, "Helvetica", 8.5, "right")
        if side == "Dr": d.text(480, y, ind(amt), "Helvetica", 8.5, "right"); tdr += amt
        else: d.text(555, y, ind(amt), "Helvetica", 8.5, "right"); tcr += amt
        cellp = part
        if narr:
            y -= 11; d.text(105, y, narr, "Helvetica-Oblique", 7.5); cellp = part + " " + narr
        d.R(dd, cellp, vt, vn, ind(amt) if side == "Dr" else "", ind(amt) if side == "Cr" else "")
        y -= 13
    d.hline(y + 9, 420, 560)
    d.text(480, y, ind(tdr), "Helvetica-Bold", 8.5, "right"); d.text(555, y, ind(tcr), "Helvetica-Bold", 8.5, "right")
    d.R("", "", "", "", ind(tdr), ind(tcr))
    y -= 13
    cl = tdr - tcr
    d.text(95, y, "By Closing Balance", "Helvetica-Bold", 8.5); d.text(555, y, ind(cl), "Helvetica-Bold", 8.5, "right")
    d.R("", "By Closing Balance", "", "", "", ind(cl))
    y -= 4; d.hline(y, 420, 560); d.hline(y - 2.5, 420, 560)
    y -= 12
    d.text(480, y, ind(tdr), "Helvetica-Bold", 8.5, "right"); d.text(555, y, ind(tdr), "Helvetica-Bold", 8.5, "right")
    d.R("", "", "", "", ind(tdr), ind(tdr))
    d.save({"pages": page})
    return d.path

# ------------------------------------------------------------------ 3. bank statement, borderless, wrapped narration, shaded header, 3 pages
def bank(name="bank_hdfc", grid=False, n=70, above=False):
    d = Doc(name); c = d.c; rnd = random.Random(21 if not grid else 22)
    cx = [(36, "left", "Date"), (82, "left", "Narration"), (262, "left", "Chq./Ref.No."), (330, "left", "Value Dt"),
          (440, "right", "Withdrawal Amt."), (500, "right", "Deposit Amt."), (565, "right", "Closing Balance")]
    edges = [34, 80, 258, 326, 388, 445, 510, 568]
    bal = Decimal("152340.55")
    narrs = ["UPI-RAJESH KIRANA STORE-PAYTMQR281005050101-UPI", "NEFT CR-HDFC0000060-ACME CONSULTANTS PVT LTD-SALARY NOV 2025", "ACH D- TP ACH ICICI LOMBARD-1234567", "POS 416021XXXXXX1234 AMAZON PAY INDIA", "IMPS-533512345678-MEHTA TRADERS-SBIN-XXXXXXX1234-PAYMENT FOR INVOICE 2231", "ATW-416021XXXXXX1234-S1ANMU12-MUMBAI", "INTEREST PAID TILL 30-NOV-2025", "CHQ DEP - MICR 3 - PUNE BRANCH", "BIL/ONL/000123456789/ELECTRICITY BILL MSEDCL PUNE/REF 99812"]
    page = 1
    def header(y):
        d.text(36, y, "HDFC BANK LIMITED", "Helvetica-Bold", 12)
        d.text(36, y - 14, "Account Name : RAHUL SHARMA", "Helvetica", 8.5); d.text(330, y - 14, "Account No : 50100123456789", "Helvetica", 8.5)
        d.text(36, y - 25, "Statement From : 01/11/2025 To : 30/11/2025", "Helvetica", 8.5); d.text(330, y - 25, "Branch : PUNE WEST", "Helvetica", 8.5)
        y -= 44
        d.fillrect(edges[0], y - 4, edges[-1], y + 11)
        for x, al, t in cx: d.text(x, y, t, "Helvetica-Bold", 8, al)
        if grid:
            d.hline(y + 11, edges[0], edges[-1]); d.hline(y - 4, edges[0], edges[-1])
        return y - 14
    def footer(p, total):
        d.text(W / 2, 30, f"Page {p} of {total}", "Helvetica", 7.5, "center")
    rows = []
    for k in range(n):
        day = 1 + k * 29 // n
        dt = f"{day:02d}/11/25"
        nar = rnd.choice(narrs)
        ref = rnd.choice(["0000" + str(rnd.randint(10**8, 10**9)), "", "MB" + str(rnd.randint(10**6, 10**7))])
        if rnd.random() < 0.55: wd = Decimal(rnd.randint(50, 60000)) + Decimal(rnd.randint(0, 99)) / 100; dp = None; bal -= wd
        else: dp = Decimal(rnd.randint(500, 90000)) + Decimal(rnd.randint(0, 99)) / 100; wd = None; bal += dp
        rows.append((dt, nar, ref, dt, wd, dp, bal))
    # paginate first to know page count
    pages = []; cur = []; y = 760
    for r in rows:
        nl = len(wrap(r[1], "Helvetica", 7.5, 172))
        hgt = 10 * nl + 4
        if y - hgt < 70: pages.append(cur); cur = []; y = 760
        cur.append(r); y -= hgt
    pages.append(cur)
    d.T("HDFC BANK LIMITED"); d.T("Account Name : RAHUL SHARMA", "Account No : 50100123456789"); d.T("Statement From : 01/11/2025 To : 30/11/2025", "Branch : PUNE WEST")
    d.R(*[t for _, _, t in cx])
    for pi, pr in enumerate(pages):
        if pi: c.showPage()
        y = header(800)
        for r in pr:
            lines = wrap(r[1], "Helvetica", 7.5, 172)
            top = y
            ydate = y - (10 * (len(lines) - 1) if above else 0)
            vals = [r[0], None, r[2], r[3], ind(r[4]) if r[4] else "", ind(r[5]) if r[5] else "", ind(r[6])]
            for (x, al, _), v in zip(cx, vals):
                if v: d.text(x, ydate, v, "Helvetica", 7.5, al)
            for li, ln in enumerate(lines): d.text(82, y - 10 * li, ln, "Helvetica", 7.5)
            y -= 10 * len(lines) + 4
            if grid:
                d.hline(y + 7, edges[0], edges[-1], 0.4)
            d.R(r[0], " ".join(lines), r[2], r[3], vals[4], vals[5], vals[6])
        if grid:
            for x in edges: d.vline(x, y + 7, 800 - 44 + 11)
        footer(pi + 1, len(pages))
    d.save({"pages": len(pages), "balance": True})
    return d.path

# ------------------------------------------------------------------ 4. contacts — text only, wrapped remarks
def contacts(name="contacts_text", charlevel=False):
    d = Doc(name); d.charlevel = charlevel; rnd = random.Random(31)
    d.text(40, 800, "Client Contact List — Pune Office", "Helvetica-Bold", 12)
    d.T("Client Contact List — Pune Office")
    xs = [40, 165, 260, 400]; heads = ["Client Name", "City", "Email", "Remarks"]
    for x, t in zip(xs, heads): d.text(x, 775, t, "Helvetica-Bold", 9)
    d.hline(770, 40, 560)
    d.R(*heads)
    first = ["Amit", "Priya", "Rahul", "Sneha", "Vikram", "Neha", "Arjun", "Kavita", "Rohan", "Meera", "Suresh", "Anita"]
    last = ["Shah", "Patil", "Mehta", "Iyer", "Desai", "Jain", "Kulkarni", "Rao"]
    cities = ["Mumbai", "Pune", "Thane", "Pune", "Nashik", "Surat", "Ahmedabad"]
    rem = ["Prefers WhatsApp", "Call after 6 pm on weekdays only, never on Sundays", "Audit client since 2019", "GST filings quarterly; reminder needed two weeks before due date", "", "Sends documents by courier"]
    y = 758
    for k in range(22):
        nm = rnd.choice(first) + " " + rnd.choice(last); ct = rnd.choice(cities)
        em = nm.lower().replace(" ", ".") + "@gmail.com"; rm = rnd.choice(rem)
        rl = wrap(rm, "Helvetica", 9, 155) if rm else [""]
        d.text(40, y, nm, "Helvetica", 9); d.text(165, y, ct, "Helvetica", 9); d.text(260, y, em, "Helvetica", 9)
        for i, l in enumerate(rl):
            if l: d.text(400, y - 11 * i, l, "Helvetica", 9)
        d.R(nm, ct, em, " ".join(rl))
        y -= 11 * len(rl) + 6
    d.save({})
    return d.path

# ------------------------------------------------------------------ 5. trial balance with groups
def tb(name="trial_balance"):
    d = Doc(name)
    d.text(W / 2, 805, "ABC Private Limited", "Helvetica-Bold", 13, "center")
    d.text(W / 2, 790, "Trial Balance as at 31-Mar-2026", "Helvetica", 9.5, "center")
    d.T("ABC Private Limited"); d.T("Trial Balance as at 31-Mar-2026")
    d.hline(778, 60, 540); d.text(66, 768, "Particulars", "Helvetica-Bold", 9); d.text(440, 768, "Debit", "Helvetica-Bold", 9, "right"); d.text(535, 768, "Credit", "Helvetica-Bold", 9, "right"); d.hline(763, 60, 540)
    d.R("Particulars", "", "Debit", "", "Credit")
    groups = [("Capital Account", [("Share Capital", None, 1000000), ("Reserves & Surplus", None, 2456789.5)]),
              ("Current Liabilities", [("Sundry Creditors", None, 845210.25), ("Duties & Taxes", None, 112340), ("Provisions", None, 75000)]),
              ("Fixed Assets", [("Plant & Machinery", 1825000, None), ("Furniture & Fixtures", 245600.75, None), ("Computers", 132450, None)]),
              ("Current Assets", [("Sundry Debtors", 1234567, None), ("Closing Stock", 845000, None), ("Cash-in-Hand", 23456.5, None), ("HDFC Bank", 183276, None)]),
              ("Indirect Expenses", [("Rent", 0, None), ("Audit Fees", 0, None)])]
    # balance it
    dsum = sum(Decimal(str(a or 0)) for g in groups for _, a, _ in g[1]); csum = sum(Decimal(str(b or 0)) for g in groups for _, _, b in g[1])
    diff = csum - dsum
    groups[-1] = ("Indirect Expenses", [("Rent", diff - Decimal("50000"), None), ("Audit Fees", Decimal("50000"), None)])
    y = 750; td = Decimal(0); tc = Decimal(0)
    for gname, items in groups:
        gd = sum(Decimal(str(a or 0)) for _, a, _ in items); gc = sum(Decimal(str(b or 0)) for _, _, b in items)
        d.text(66, y, gname, "Helvetica-Bold", 9)
        d.text(440, y, ind(gd) if gd else "", "Helvetica-Bold", 9, "right"); d.text(535, y, ind(gc) if gc else "", "Helvetica-Bold", 9, "right")
        d.R(gname, "", ind(gd) if gd else "", "", ind(gc) if gc else "")
        y -= 12
        for nm, a, b in items:
            d.text(80, y, nm, "Helvetica-Oblique", 8.5)
            d.text(380, y, ind(Decimal(str(a))) if a else "", "Helvetica-Oblique", 8.5, "right")
            d.text(470, y, ind(Decimal(str(b))) if b else "", "Helvetica-Oblique", 8.5, "right")
            d.R(nm, ind(Decimal(str(a))) if a else "", "", ind(Decimal(str(b))) if b else "", "")
            y -= 11
        td += gd; tc += gc; y -= 4
    d.hline(y + 9, 340, 540)
    d.text(66, y, "Grand Total", "Helvetica-Bold", 9); d.text(440, y, ind(td), "Helvetica-Bold", 9, "right"); d.text(535, y, ind(tc), "Helvetica-Bold", 9, "right")
    d.hline(y - 4, 340, 540); d.hline(y - 6.5, 340, 540)
    d.R("Grand Total", "", ind(td), "", ind(tc))
    # sub items are a separate inner column set: GT rows for them inserted in order
    gt2 = []
    it = iter(d.gt)
    d.save({"note": "sub-ledger rows (italic) sit in inner columns"})
    return d.path

def tb_fix():
    # rebuild GT for trial balance including the italic sub-items (their own column positions)
    pass

# ------------------------------------------------------------------ 6. invoice
def invoice(name="invoice"):
    d = Doc(name)
    d.text(40, 805, "TAX INVOICE", "Helvetica-Bold", 14); d.T("TAX INVOICE")
    d.text(40, 785, "Example Traders", "Helvetica-Bold", 10); d.text(330, 785, "Invoice No : KT/2025-26/0142", "Helvetica", 9)
    d.T("Example Traders", "Invoice No : KT/2025-26/0142")
    d.text(40, 773, "Shop 4, Station Road, Pune West", "Helvetica", 9); d.text(330, 773, "Invoice Date : 18/12/2025", "Helvetica", 9)
    d.T("Shop 4, Station Road, Pune West", "Invoice Date : 18/12/2025")
    d.text(40, 761, "GSTIN : 27ABCDE1234F1Z5", "Helvetica", 9); d.text(330, 761, "Place of Supply : Maharashtra (27)", "Helvetica", 9)
    d.T("GSTIN : 27ABCDE1234F1Z5", "Place of Supply : Maharashtra (27)")
    xs = [40, 70, 300, 360, 420, 480, 555]
    heads = [("Sr", "left"), ("Description of Goods", "left"), ("HSN", "left"), ("Qty", "right"), ("Rate", "right"), ("Amount", "right")]
    top = 740
    d.fillrect(xs[0], top - 14, xs[-1], top, 0.85)
    pos = [44, 74, 304, 414, 474, 551]
    for (t, al), x in zip(heads, pos): d.text(x, top - 10, t, "Helvetica-Bold", 8.5, al)
    d.R(*[t for t, _ in heads])
    items = [("A4 Copier Paper 75 GSM (Box of 5 reams)", "4802", 10, 1250.00), ("HP 88A Toner Cartridge, original, black", "8443", 3, 4350.00),
             ("Stapler Kangaro HD-45 with 2000 pins", "8472", 5, 185.50), ("Box File, PVC, legal size, assorted colours, pack of 12 files", "4820", 2, 960.00),
             ("Whiteboard Marker", "9608", 24, 22.75)]
    y = top - 14; total = Decimal(0)
    d.hline(top, xs[0], xs[-1]); d.hline(y, xs[0], xs[-1])
    for i, (ds, hsn, q, r) in enumerate(items):
        dl = wrap(ds, "Helvetica", 8.5, 222)
        h = 11 * len(dl) + 5
        amt = Decimal(str(q)) * Decimal(str(r)); total += amt
        d.text(44, y - 10, str(i + 1), "Helvetica", 8.5)
        for li, l in enumerate(dl): d.text(74, y - 10 - 11 * li, l, "Helvetica", 8.5)
        d.text(304, y - 10, hsn, "Helvetica", 8.5); d.text(414, y - 10, str(q), "Helvetica", 8.5, "right")
        d.text(474, y - 10, intl(r), "Helvetica", 8.5, "right"); d.text(551, y - 10, intl(amt), "Helvetica", 8.5, "right")
        y -= h; d.hline(y, xs[0], xs[-1], 0.4)
        d.R(str(i + 1), " ".join(dl), hsn, str(q), intl(r), intl(amt))
    for x in [xs[0], 70, 300, 360, 420, 480, xs[-1]]: d.vline(x, y, top)
    y -= 16
    cg = (total * Decimal("0.09")).quantize(Decimal("0.01"))
    for lab, v, b in [("Taxable Value", total, False), ("CGST @ 9%", cg, False), ("SGST @ 9%", cg, False), ("Invoice Total", total + 2 * cg, True)]:
        d.text(470, y, lab, "Helvetica-Bold" if b else "Helvetica", 9, "right"); d.text(551, y, intl(v), "Helvetica-Bold" if b else "Helvetica", 9, "right")
        d.T(lab, intl(v)); y -= 13
    d.text(40, y - 6, "Amount in words : Rupees Twenty Seven Thousand Only", "Helvetica-Oblique", 8.5)
    d.T("Amount in words : Rupees Twenty Seven Thousand Only")
    d.save({})
    return d.path

# ------------------------------------------------------------------ 7. two different tables on one page
def two_tables(name="two_tables"):
    d = Doc(name)
    d.text(40, 805, "Branch Summary", "Helvetica-Bold", 12); d.T("Branch Summary")
    xs = [(40, "left", "Category"), (250, "right", "Count"), (360, "right", "Amount")]
    for x, al, t in xs: d.text(x, 785, t, "Helvetica-Bold", 9, al)
    d.R("Category", "Count", "Amount")
    data = [("Savings accounts", "1,245", "4,56,78,900.00"), ("Current accounts", "312", "2,34,56,700.50"), ("Fixed deposits", "876", "12,45,00,000.00"), ("Loans", "143", "8,90,12,345.00")]
    y = 772
    for r in data:
        for (x, al, _), v in zip(xs, r): d.text(x, y, v, "Helvetica", 9, al)
        d.R(*r); y -= 12
    y -= 30
    d.text(40, y, "Monthly Sales", "Helvetica-Bold", 12); d.T("Monthly Sales"); y -= 20
    xs2 = [(40, "left", "Month"), (160, "right", "Sales"), (260, "right", "Returns"), (370, "right", "Net"), (470, "right", "Growth %")]
    for x, al, t in xs2: d.text(x, y, t, "Helvetica-Bold", 9, al)
    d.R("Month", "Sales", "Returns", "Net", "Growth %"); y -= 13
    rnd = random.Random(4)
    for m in ["April", "May", "June", "July", "August", "September"]:
        s = rnd.randint(100000, 900000); r = rnd.randint(1000, 20000); g = rnd.uniform(-12, 25)
        vals = [m, intl(s, 0), intl(r, 0), intl(s - r, 0), f"{g:.1f}%"]
        for (x, al, _), v in zip(xs2, vals): d.text(x, y, v, "Helvetica", 9, al)
        d.R(*vals); y -= 12
    d.save({})
    return d.path

# ------------------------------------------------------------------ 8. plain text (no table)
def plain(name="plain_text"):
    d = Doc(name)
    lines = ["ABC & ASSOCIATES", "Chartered Accountants", "", "To,", "The Board of Directors,", "Example Labs Limited, Pune.",
             "", "Subject : Appointment as Statutory Auditors for FY 2025-26", "",
             "We thank you for appointing us as the statutory auditors of the Company for the financial year",
             "2025-26. We confirm that we are eligible for the appointment under the Companies Act, 2013 and",
             "that the appointment is within the limits prescribed.", "", "Yours faithfully,", "For ABC & Associates", "CA A. B. Partner, Partner"]
    y = 800
    for l in lines:
        if l: d.text(50, y, l, "Helvetica-Bold" if y > 780 else "Helvetica", 10); d.T(l)
        y -= 15
    d.save({})
    return d.path

# ------------------------------------------------------------------ 9. merged two-level header, ruled grid
def merged_header(name="merged_header"):
    d = Doc(name)
    d.text(W / 2, 805, "Comparative Statement of Expenses", "Helvetica-Bold", 12, "center"); d.T("Comparative Statement of Expenses")
    edges = [40, 220, 310, 360, 450, 500]
    top = 785
    d.text(130, top - 22, "Particulars", "Helvetica-Bold", 9, "center")
    d.text(290, top - 11, "Current Year", "Helvetica-Bold", 9, "center"); d.text(430, top - 11, "Previous Year", "Helvetica-Bold", 9, "center")
    for (a, b), t in zip([(220, 310), (310, 360), (360, 450), (450, 500)], ["Amount", "%", "Amount", "%"]):
        d.text((a + b) / 2, top - 26, t, "Helvetica-Bold", 9, "center")
    d.T("Current Year", "Previous Year")
    d.R("Particulars", "Amount", "%", "Amount", "%")
    d.hline(top, 40, 500); d.hline(top - 15, 220, 500); d.hline(top - 31, 40, 500)
    rows = [("Salaries and wages", 1250000, 41.2, 1100000, 40.1), ("Rent", 360000, 11.9, 360000, 13.1), ("Electricity", 84500.5, 2.8, 79000, 2.9),
            ("Travelling and conveyance", 145600, 4.8, 132000, 4.8), ("Professional fees", 220000, 7.3, 180000, 6.6), ("Repairs and maintenance of office equipment and premises", 56000, 1.8, 61250.75, 2.2)]
    y = top - 31
    for r in rows:
        pl = wrap(r[0], "Helvetica", 9, 170); h = 12 * len(pl) + 4
        for i, l in enumerate(pl): d.text(45, y - 11 - 12 * i, l, "Helvetica", 9)
        vals = [ind(Decimal(str(r[1]))), f"{r[2]:.1f}", ind(Decimal(str(r[3]))), f"{r[4]:.1f}"]
        for (a, b), v in zip([(220, 310), (310, 360), (360, 450), (450, 500)], vals): d.text(b - 4, y - 11, v, "Helvetica", 9, "right")
        y -= h; d.hline(y, 40, 500, 0.4)
        d.R(" ".join(pl), *vals)
    for x in edges: d.vline(x, y, top)
    d.vline(310, top - 15, top) if False else None
    d.save({})
    return d.path

# ------------------------------------------------------------------ 10. landscape wide table (13 columns)
def wide(name="landscape_wide"):
    d = Doc(name, landscape(A4)); LW, LH = landscape(A4)
    months = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"]
    d.text(30, LH - 30, "Expense head-wise monthly summary FY 2025-26", "Helvetica-Bold", 11); d.T("Expense head-wise monthly summary FY 2025-26")
    x0 = 150; step = (LW - 40 - x0) / 12
    y = LH - 55
    d.text(30, y, "Head", "Helvetica-Bold", 7.5)
    for i, m in enumerate(months): d.text(x0 + step * (i + 1) - 3, y, m, "Helvetica-Bold", 7.5, "right")
    d.R("Head", *months); d.hline(y - 4, 30, LW - 30)
    rnd = random.Random(9); y -= 15
    for hd in ["Salary", "Rent", "Electricity", "Telephone & Internet", "Printing & Stationery", "Travel", "Repairs", "Bank Charges", "Audit Fees", "Miscellaneous"]:
        vals = [intl(rnd.randint(0, 900000) / 100) if rnd.random() > 0.1 else "-" for _ in months]
        d.text(30, y, hd, "Helvetica", 7.5)
        for i, v in enumerate(vals): d.text(x0 + step * (i + 1) - 3, y, v, "Helvetica", 7.5, "right")
        d.R(hd, *vals); y -= 11
    d.save({})
    return d.path

# ------------------------------------------------------------------ 11. narrow single-space gaps under labels
def narrow(name="narrow_gaps"):
    d = Doc(name)
    d.text(40, 800, "Stock Statement", "Helvetica-Bold", 11); d.T("Stock Statement")
    # columns: Item (left) | Qty (right) | Unit (left) | Rate (right) | Value (right) — tight spacing
    y = 780
    lab = [("Item", 40, "left"), ("Qty", 178, "right"), ("Unit", 182, "left"), ("Rate", 245, "right"), ("Value", 300, "right")]
    for t, x, al in lab: d.text(x, y, t, "Helvetica-Bold", 8.5, al)
    d.R("Item", "Qty", "Unit", "Rate", "Value"); y -= 12
    rnd = random.Random(2)
    items = ["Cement OPC 53 grade bag", "TMT Steel bar 12mm", "River sand (brass)", "Bricks red clay", "Paint primer 20 L", "PVC pipe 4 inch", "Tiles vitrified 2x2"]
    for it in items:
        q = rnd.randint(1, 900); r = rnd.randint(10, 5000) + 0.5
        vals = [it, str(q), rnd.choice(["Nos", "Bag", "Kg", "Brass", "Ltr"]), intl(r), intl(q * r)]
        for (t, x, al), v in zip(lab, vals): d.text(x, y, v, "Helvetica", 8.5, al)
        d.R(*vals); y -= 11
    d.save({})
    return d.path

# ------------------------------------------------------------------ 12. T-format P&L with a centre rule
def pnl(name="pnl_tformat"):
    d = Doc(name)
    d.text(W / 2, 805, "Profit & Loss Account for the year ended 31st March 2026", "Helvetica-Bold", 10.5, "center")
    d.T("Profit & Loss Account for the year ended 31st March 2026")
    top = 790
    d.hline(top, 40, 555); d.hline(top - 15, 40, 555)
    d.text(45, top - 11, "Particulars", "Helvetica-Bold", 9); d.text(292, top - 11, "Amount", "Helvetica-Bold", 9, "right")
    d.text(302, top - 11, "Particulars", "Helvetica-Bold", 9); d.text(550, top - 11, "Amount", "Helvetica-Bold", 9, "right")
    d.R("Particulars", "Amount", "Particulars", "Amount")
    left = [("To Opening Stock", ind(450000)), ("To Purchases", ind(3250000)), ("To Direct Expenses", ""), ("Wages", ind(240000)), ("Freight", ind(56000)), ("To Gross Profit c/d", ind(1404000))]
    right = [("By Sales", ind(4800000)), ("By Closing Stock", ind(600000)), ("", ""), ("", ""), ("", ""), ("", "")]
    y = top - 27
    for (lp, la), (rp, ra) in zip(left, right):
        ind_x = 55 if not lp.startswith("To") else 45
        if lp: d.text(ind_x, y, lp, "Helvetica", 9)
        if la: d.text(292, y, la, "Helvetica", 9, "right")
        if rp: d.text(302, y, rp, "Helvetica", 9)
        if ra: d.text(550, y, ra, "Helvetica", 9, "right")
        d.R(lp, la, rp, ra); y -= 12
    d.hline(y + 8, 40, 555)
    d.text(292, y - 2, ind(5400000), "Helvetica-Bold", 9, "right"); d.text(550, y - 2, ind(5400000), "Helvetica-Bold", 9, "right")
    d.R("", ind(5400000), "", ind(5400000))
    y -= 8; d.hline(y, 40, 555)
    for x in [40, 297.5, 555]: d.vline(x, y, top)
    d.save({})
    return d.path

def rasterize(src, name, dpi, quality=70, noise=6, skew=0.0):
    out = os.path.join(OUT, name + ".pdf")
    tmp = os.path.join(OUT, "_r_" + name)
    subprocess.run(["pdftoppm", "-r", str(dpi), "-gray", src, tmp], check=True)
    from PIL import Image, ImageFilter
    import glob, numpy as np
    imgs = sorted(glob.glob(tmp + "*.pgm"))
    c = canvas.Canvas(out, pagesize=A4)
    for f in imgs:
        im = Image.open(f).convert("L")
        if skew: im = im.rotate(skew, resample=Image.BICUBIC, fillcolor=255)
        a = np.array(im).astype("int16"); a = a + np.random.RandomState(1).randint(-noise, noise + 1, a.shape); im = Image.fromarray(a.clip(0, 255).astype("uint8"))
        bio = io.BytesIO(); im.save(bio, "JPEG", quality=quality); bio.seek(0)
        from reportlab.lib.utils import ImageReader
        pw, ph = (im.size[0] * 72 / dpi, im.size[1] * 72 / dpi)
        c.setPageSize((pw, ph)); c.drawImage(ImageReader(bio), 0, 0, pw, ph); c.showPage()
        os.remove(f)
    c.save()
    gt = json.load(open(src + ".json")); gt["meta"]["scan"] = dpi
    json.dump(gt, open(out + ".json", "w"), indent=0)
    return out

if __name__ == "__main__":
    ledger2s(); tally(); bank("bank_hdfc"); bank("bank_grid", grid=True, n=40); bank("bank_above", above=True, n=40)
    contacts(); contacts("contacts_charlevel", charlevel=True); tb(); invoice(); two_tables(); plain(); merged_header(); wide(); narrow(); pnl()
    rasterize(os.path.join(OUT, "ledger2s_text.pdf"), "ledger2s_scan100", 100, quality=60, noise=8)
    rasterize(os.path.join(OUT, "tally_ledger.pdf"), "tally_scan150", 150)
    rasterize(os.path.join(OUT, "bank_hdfc.pdf"), "bank_scan200", 200)
    rasterize(os.path.join(OUT, "contacts_text.pdf"), "contacts_scan150", 150)
    rasterize(os.path.join(OUT, "invoice.pdf"), "invoice_scan200", 200)
    print("ok", sorted(f for f in os.listdir(OUT) if f.endswith(".pdf")))

# ====================================================================== round 2: harder combinations
def mono_report(name="mono_dos_report"):
    """Old accounting-software printout: every line is ONE Courier string, columns made with spaces."""
    d = Doc(name)
    hdr = f"{'Date':<10} {'Voucher':<8} {'Particulars':<30} {'Debit':>12} {'Credit':>12} {'Balance':>14}"
    lines = ["          SHREE SAI DISTRIBUTORS, PUNE", "        Party Ledger : Patel Medical Stores", "", hdr, "-" * len(hdr)]
    d.T("SHREE SAI DISTRIBUTORS, PUNE"); d.T("Party Ledger : Patel Medical Stores")
    d.R("Date", "Voucher", "Particulars", "Debit", "Credit", "Balance")
    rnd = random.Random(8); bal = Decimal(0)
    for k in range(18):
        dt = f"{1 + k:02d}-04-2025"; v = f"SL{100 + k}"; part = rnd.choice(["Sales Bill", "Receipt - Cash", "Sales Return", "Receipt - NEFT", "Debit Note"])
        a = Decimal(rnd.randint(100, 90000)) + Decimal(rnd.randint(0, 99)) / 100
        if "Receipt" in part or "Return" in part: dr, cr = "", ind(a); bal -= a
        else: dr, cr = ind(a), ""; bal += a
        bs = ind(abs(bal)) + (" Dr" if bal >= 0 else " Cr")
        lines.append(f"{dt:<10} {v:<8} {part:<30} {dr:>12} {cr:>12} {bs:>14}")
        d.R(dt, v, part, dr, cr, bs)
    y = 800
    for l in lines:
        d.c.setFont("Courier", 8); d.c.drawString(30, y, l); y -= 10
    d.save({})
    return d.path

def rotated(name="rotated_page"):
    """Landscape table stored as a portrait page with /Rotate 90."""
    src = wide("_wide_src")
    from pypdf import PdfReader, PdfWriter
    r = PdfReader(src); w = PdfWriter()
    for pg in r.pages:
        pg.rotate(90); w.add_page(pg)
    out = os.path.join(OUT, name + ".pdf")
    # rotate content back so the page *displays* landscape like the source
    w2 = PdfWriter()
    from pypdf import Transformation
    for pg in PdfReader(src).pages:
        mb = pg.mediabox; Wd, Ht = float(mb.width), float(mb.height)
        pg.add_transformation(Transformation().rotate(-90).translate(0, Wd))
        pg.mediabox.upper_right = (Ht, Wd)
        pg.rotate(90)
        w2.add_page(pg)
    w2.write(out)
    gt = json.load(open(src + ".json")); json.dump(gt, open(out + ".json", "w"))
    os.remove(src); os.remove(src + ".json")
    return out

def continued(name="continued_no_header"):
    """Table runs onto page 2 with NO repeated header."""
    d = Doc(name); rnd = random.Random(14)
    d.text(40, 805, "Fixed Asset Register", "Helvetica-Bold", 12); d.T("Fixed Asset Register")
    xs = [(40, "left", "Asset"), (220, "left", "Purchased"), (330, "right", "Cost"), (420, "right", "Depreciation"), (520, "right", "WDV")]
    for x, al, t in xs: d.text(x, 785, t, "Helvetica-Bold", 9, al)
    d.hline(780, 40, 525); d.R(*[t for _, _, t in xs])
    y = 768
    for k in range(95):
        if y < 60: d.c.showPage(); y = 800
        cost = rnd.randint(5000, 900000); dep = cost * rnd.randint(5, 40) // 100
        vals = [f"Asset {k + 1:03d} - " + rnd.choice(["Laptop", "Printer", "Air Conditioner", "Office Chair", "Server Rack"]),
                f"{rnd.randint(1, 28):02d}/{rnd.randint(1, 12):02d}/20{rnd.randint(18, 25)}", intl(cost), intl(dep), intl(cost - dep)]
        for (x, al, _), v in zip(xs, vals): d.text(x, y, v, "Helvetica", 8.5, al)
        d.R(*vals); y -= 11.5
    d.save({})
    return d.path

def sbi_style(name="bank_sbi_drcr"):
    """Single amount column style: Debit/Credit + Balance with Dr/Cr suffix; zebra shading, no rules."""
    d = Doc(name); rnd = random.Random(17)
    d.text(36, 805, "STATE BANK OF INDIA", "Helvetica-Bold", 12); d.T("STATE BANK OF INDIA")
    d.text(36, 790, "Account Statement  01-10-2025 to 31-10-2025", "Helvetica", 8.5); d.T("Account Statement 01-10-2025 to 31-10-2025")
    xs = [(36, "left", "Txn Date"), (100, "left", "Description"), (330, "left", "Ref No./Cheque No."), (450, "right", "Debit"), (500, "right", "Credit"), (565, "right", "Balance")]
    d.fillrect(34, 762, 568, 776, 0.75)
    for x, al, t in xs: d.text(x, 766, t, "Helvetica-Bold", 8, al)
    d.R(*[t for _, _, t in xs])
    y = 750; bal = Decimal("-15000.00")
    for k in range(32):
        if k % 2 == 0: d.fillrect(34, y - 3, 568, y + 9, 0.94)
        amt = Decimal(rnd.randint(100, 50000)) + Decimal(rnd.randint(0, 99)) / 100
        isdr = rnd.random() < 0.5; bal = bal - amt if isdr else bal + amt
        bs = ind(abs(bal)) + (" Cr" if bal >= 0 else " Dr")
        vals = [f"{1 + k * 30 // 32:02d}-10-2025", rnd.choice(["BY TRANSFER-UPI/CR/5281", "TO TRANSFER-INB IMPS", "ATM WDL ATM CASH 4401", "BY CLEARING CHQ", "DEBIT INTEREST"]),
                str(rnd.randint(10**9, 10**10)), ind(amt) if isdr else "", "" if isdr else ind(amt), bs]
        for (x, al, _), v in zip(xs, vals):
            if v: d.text(x, y, v, "Helvetica", 7.5, al)
        d.R(*vals); y -= 12
    d.save({"balance": True})
    return d.path

def boxed(name="boxed_cells"):
    """Every cell drawn as its own rectangle; centred and right-aligned text columns."""
    d = Doc(name)
    d.text(W / 2, 805, "Staff Attendance Summary - November 2025", "Helvetica-Bold", 11, "center"); d.T("Staff Attendance Summary - November 2025")
    cols = [(40, 160, "left"), (160, 260, "center"), (260, 330, "center"), (330, 400, "right"), (400, 520, "left")]
    heads = ["Employee", "Department", "Days", "Leave %", "Status"]
    rows = [("Ritesh Sharma", "Accounts", "22", "4.5%", "Regular"), ("Pooja Nair", "Audit", "20", "9.1%", "Regular"), ("Imran Shaikh", "Taxation", "18", "18.2%", "On notice"),
            ("Deepa Joshi", "Audit", "22", "0.0%", "Regular"), ("Kunal Bhatt", "IT", "21", "4.5%", "Probation")]
    y = 780
    for r_i, r in enumerate([heads] + rows):
        for (a, b, al), v in zip(cols, r):
            d.c.setLineWidth(0.5); d.c.rect(a, y - 15, b - a, 15, stroke=1, fill=0)
            x = a + 4 if al == "left" else ((a + b) / 2 if al == "center" else b - 4)
            d.text(x, y - 11, v, "Helvetica-Bold" if r_i == 0 else "Helvetica", 8.5, al)
        d.R(*r); y -= 15
    d.save({})
    return d.path

def twoline_header(name="twoline_header"):
    """Non-bold two-line header labels (Value / Date, Cheque / No.)."""
    d = Doc(name); rnd = random.Random(23)
    d.text(36, 805, "Union Bank - Account Statement", "Helvetica", 11); d.T("Union Bank - Account Statement")
    top = [(36, "left", "Tran"), (90, "left", ""), (300, "left", "Cheque"), (360, "left", "Value"), (460, "right", ""), (565, "right", "")]
    bot = [(36, "left", "Date"), (90, "left", "Particulars"), (300, "left", "No."), (360, "left", "Date"), (460, "right", "Amount"), (565, "right", "Balance")]
    for x, al, t in top:
        if t: d.text(x, 785, t, "Helvetica", 8, al)
    for x, al, t in bot: d.text(x, 776, t, "Helvetica", 8, al)
    d.hline(772, 34, 568)
    d.R("Tran Date", "Particulars", "Cheque No.", "Value Date", "Amount", "Balance")
    y = 760; bal = Decimal(50000)
    for k in range(25):
        a = Decimal(rnd.randint(100, 9000)) + Decimal(rnd.randint(0, 99)) / 100; bal += a
        vals = [f"{k + 1:02d}/09/2025", rnd.choice(["NEFT-ACME LTD", "UPI-SWIGGY", "CASH DEPOSIT", "INTEREST CREDIT"]), str(rnd.randint(100000, 999999)), f"{k + 1:02d}/09/2025", ind(a), ind(bal)]
        for (x, al, _), v in zip(bot, vals): d.text(x, y, v, "Helvetica", 8, al)
        d.R(*vals); y -= 11
    d.save({})
    return d.path

def headerless(name="headerless_list"):
    """A list with no header row at all."""
    d = Doc(name); rnd = random.Random(29)
    d.text(40, 805, "Pending documents", "Helvetica-Bold", 11); d.T("Pending documents")
    y = 785
    for k in range(14):
        vals = [f"{k + 1}.", rnd.choice(["Form 16", "Bank statement Apr-Mar", "Rent receipts", "LIC premium receipt", "Capital gains statement", "Home loan certificate"]),
                rnd.choice(["Mehta", "Shah", "Iyer", "Patil"]) + " family", f"{rnd.randint(1, 28):02d}/12/2025"]
        for x, v in zip([40, 70, 260, 420], vals): d.text(x, y, v, "Helvetica", 9)
        d.R(*vals); y -= 13
    d.save({})
    return d.path

def text_then_table(name="text_then_table"):
    """Page 1 is a letter; page 2 holds the schedule table."""
    d = Doc(name)
    for i, l in enumerate(["Dear Sir,", "Please find enclosed the schedule of TDS deducted during the quarter.", "Kindly verify and confirm.", "Regards,"]):
        d.text(50, 800 - 16 * i, l, "Helvetica", 10); d.T(l)
    d.c.showPage()
    d.text(40, 805, "Schedule of TDS - Q3 FY 2025-26", "Helvetica-Bold", 11); d.T("Schedule of TDS - Q3 FY 2025-26")
    xs = [(40, "left", "Deductee"), (200, "left", "PAN"), (300, "left", "Section"), (420, "right", "Amount Paid"), (510, "right", "TDS")]
    for x, al, t in xs: d.text(x, 785, t, "Helvetica-Bold", 9, al)
    d.R(*[t for _, _, t in xs]); y = 771; rnd = random.Random(3)
    for k in range(9):
        amt = rnd.randint(10000, 500000)
        vals = [rnd.choice(["Ravi Contractors", "Sunil Kumar", "Om Logistics", "Neha Consultancy"]), "ABCDE" + str(rnd.randint(1000, 9999)) + "F", rnd.choice(["194C", "194J", "194I"]), intl(amt), intl(amt / 10)]
        for (x, al, _), v in zip(xs, vals): d.text(x, y, v, "Helvetica", 9, al)
        d.R(*vals); y -= 12
    d.save({})
    return d.path

def times_font(name="times_balance_sheet"):
    """Serif font, centred headings, notes column, (negative) numbers in brackets."""
    d = Doc(name)
    d.text(W / 2, 805, "XYZ LLP", "Times-Bold", 13, "center"); d.T("XYZ LLP")
    d.text(W / 2, 790, "Balance Sheet as at 31 March 2026", "Times-Roman", 10, "center"); d.T("Balance Sheet as at 31 March 2026")
    xs = [(50, "left", "Particulars"), (330, "center", "Note"), (450, "right", "31.03.2026"), (545, "right", "31.03.2025")]
    for x, al, t in xs: d.text(x, 768, t, "Times-Bold", 10, al)
    d.hline(764, 45, 550); d.R("Particulars", "Note", "31.03.2026", "31.03.2025")
    data = [("Partners' capital", "3", "45,00,000", "40,00,000"), ("Current account", "4", "(2,35,600)", "1,12,400"), ("Long-term borrowings", "5", "18,75,000", "22,50,000"),
            ("Trade payables", "6", "9,84,320", "7,65,210"), ("Property, plant and equipment", "7", "32,10,450", "29,87,600"), ("Trade receivables", "8", "21,45,600", "19,80,250")]
    y = 750
    for r in data:
        for (x, al, _), v in zip(xs, r): d.text(x, y, v, "Times-Roman", 10, al)
        d.R(*r); y -= 14
    d.save({})
    return d.path

if __name__ == "__main__" and len(sys.argv) > 2 and sys.argv[2] == "round2":
    mono_report(); rotated(); continued(); sbi_style(); boxed(); twoline_header(); headerless(); text_then_table(); times_font()
    rasterize(os.path.join(OUT, "sbi_style.pdf") if False else os.path.join(OUT, "bank_sbi_drcr.pdf"), "sbi_scan_skew", 200, skew=0.35)
    rasterize(os.path.join(OUT, "mono_dos_report.pdf"), "mono_scan150", 150)
    rasterize(os.path.join(OUT, "boxed_cells.pdf"), "boxed_scan200", 200)
    rasterize(os.path.join(OUT, "times_balance_sheet.pdf"), "times_scan120", 120, quality=55)
    print("round2 ok")
