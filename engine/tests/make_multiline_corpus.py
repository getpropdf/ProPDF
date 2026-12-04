"""Multi-line-cell corpus: documents where one logical entry spans several
printed lines. Each file has a ground-truth JSON of the expected logical rows.
  ml_hdfc_grid    – fully ruled statement, wrapped dates (01-APR-/2025) + 2-3 line details (user's screenshot)
  ml_hdfc_hlines  – same, horizontal rules only (no verticals), 3-line records
  ml_pnl_tformat  – Tally-style T-format P&L, vertical rules, wrapped particulars with amount on LAST line,
                    headings without amounts, partner sub-lines
  ml_ledger       – borderless ledger, particulars wrap 2-3 lines, amounts on FIRST line
  ml_broker_cg    – borderless broker capital-gains report, scrip names wrap
"""
import json, os, random, sys
from decimal import Decimal
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.pdfbase.pdfmetrics import stringWidth

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ml"
os.makedirs(OUT, exist_ok=True)
W, H = A4
random.seed(7)


def ifmt(n, dec=True):
    neg = n < 0; n = abs(Decimal(n))
    whole, _, frac = f"{n:.2f}".partition(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]; parts = []
        while len(head) > 2: parts.insert(0, head[-2:]); head = head[:-2]
        if head: parts.insert(0, head)
        whole = ",".join(parts) + "," + tail
    s = whole + ("." + frac if dec else "")
    return ("-" if neg else "") + s


def wrap(text, font, size, width):
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if stringWidth(t, font, size) <= width: cur = t
        else:
            if cur: lines.append(cur)
            while stringWidth(w, font, size) > width:   # hard-break long tokens
                k = len(w)
                while k > 1 and stringWidth(w[:k], font, size) > width: k -= 1
                lines.append(w[:k]); w = w[k:]
            cur = w
    if cur: lines.append(cur)
    return lines


NARR = ["CREDIT- UPI FUND TRANSFER FROMNICE MOBILE CENTRE50",
        "CREDIT- UPI FUND TRANSFER FROMDEVILAL DAYALCHAND J",
        "ANNUAL MAINTENANCE CHARGES FOR Q4OF FY 2024-25",
        "ANIL GOYALDB: 02910179039519 0001 DR ANIL K GOY",
        "INWARD CLEARINGPAYEE SAGAR PLAZA PREMISESPRESENTIN",
        "RENTMB REFNO: 202504220000178234535 11215163358",
        "NEFT CR SBIN0001234 SHREE GANESH TRADERS INVOICE 2214 PAYMENT",
        "ATM WDL",
        "IMPS P2A 512233445566 KOTHARI JAIN AND ASSOCIATES PROFESSIONAL FEES FOR GST AUDIT FY 2024-25 REF 8812"]
MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]


def statement(path, verticals=True, n=36):
    cols = [10*mm, 27*mm, 44*mm, 98*mm, 114*mm, 140*mm, 166*mm, 199*mm]   # boundaries
    heads = [["TRANS", "DATE"], ["VALUE", "DATE"], ["DETAILS"], ["CHQ", "NO"], ["DEBIT"], ["CREDIT"], ["BALANCE"]]
    fs, lh = 7.5, 3.4*mm
    bal = Decimal("185000.00"); opening = bal
    recs = []
    d = 1
    for i in range(n):
        d = min(28, d + random.choice([0, 0, 1, 2]))
        date = f"{d:02d}-APR-2025"
        narr = random.choice(NARR)
        if random.random() < 0.5:
            amt = Decimal(random.randint(100, 900000)) / 100; deb, cre = amt, None; bal -= amt
        else:
            amt = Decimal(random.randint(100, 2500000)) / 100; deb, cre = None, amt; bal += amt
        recs.append({"date": date, "narr": narr, "deb": deb, "cre": cre, "bal": bal,
                     "chq": str(random.randint(100000, 999999)) if random.random() < 0.2 else ""})
    c = canvas.Canvas(path, pagesize=A4)
    y_top = H - 20*mm
    c.setFont("Helvetica-Bold", 11); c.drawString(14*mm, y_top + 4*mm, "DEMO CO-OP BANK LTD - STATEMENT OF ACCOUNT")
    c.setFont("Helvetica", 7.5); c.drawString(14*mm, y_top, "Account No: 0291017903951  IFSC: DEMO0000291   Period 01-04-2025 to 30-04-2025")

    def hline(y):
        c.line(cols[0], y, cols[-1], y)

    def row_block(y, cells_lines, bold=False):
        nlines = max(len(x) for x in cells_lines)
        c.setFont("Helvetica-Bold" if bold else "Helvetica", fs)
        for j, lines in enumerate(cells_lines):
            for k, t in enumerate(lines):
                yy = y - 2.6*mm - k*lh
                if j >= 4 and not bold: c.drawRightString(cols[j+1] - 1.5*mm, yy, t)
                else: c.drawString(cols[j] + 1.2*mm, yy, t)
        return y - (nlines*lh + 1.6*mm)

    y = y_top - 6*mm
    page_top = y
    hline(y)
    y2 = row_block(y, heads, bold=True); hline(y2)
    def vlines(top, bot):
        if verticals:
            for x in cols: c.line(x, top, x, bot)
        else:
            c.line(cols[0], top, cols[0], bot); c.line(cols[-1], top, cols[-1], bot)
    y = y2
    # opening row
    y3 = row_block(y, [[""], [""], ["B/F ..."], [""], [""], [""], [ifmt(opening)]]); hline(y3); y = y3
    for r in recs:
        dl = [r["date"][:7], r["date"][7:]]          # '01-APR-' / '2025'
        nl = wrap(r["narr"], "Helvetica", fs, cols[3]-cols[2]-2.4*mm)
        cells = [dl, dl, nl, [r["chq"]] if r["chq"] else [""],
                 [ifmt(r["deb"])] if r["deb"] is not None else [""],
                 [ifmt(r["cre"])] if r["cre"] is not None else [""], [ifmt(r["bal"])]]
        need = max(len(x) for x in cells)*lh + 1.6*mm
        if y - need < 18*mm:
            vlines(page_top, y); c.showPage(); y = H - 20*mm; page_top = y; hline(y)
            y = row_block(y, heads, bold=True); hline(y)
        y4 = row_block(y, cells); hline(y4); y = y4
    vlines(page_top, y)
    c.showPage(); c.save()
    gt = {"kind": "statement", "n_rows": len(recs), "opening": str(opening), "closing": str(recs[-1]["bal"]),
          "total_debits": str(sum((r["deb"] or 0) for r in recs)),
          "total_credits": str(sum((r["cre"] or 0) for r in recs)),
          "narrations": [r["narr"] for r in recs]}
    json.dump(gt, open(path + ".json", "w"), indent=1)


def pnl(path):
    # T-format: Dr particulars | Dr amount | Dr total || Cr particulars | Cr amount | Cr total
    x = [15*mm, 75*mm, 95*mm, 115*mm, 160*mm, 180*mm, 198*mm]
    fs, lh = 7, 3.1*mm
    dr = [("To Opening Stock", "", "4,12,500"),
          ("To Purchases of construction material, steel, cement and aggregates for site works", "", "2,18,45,960"),
          ("To Site Expenses", "", "50,262"),
          ("To Site Salaries", "", "70,000"),
          ("To Gross Profit c/d", "", "37,72,132"),
          ("To Advertisement Expenses", "", "10,206"),
          ("To Professional Fees paid to consultants for statutory audit and certification work", "", "2,61,000"),
          ("To Interest to Partners", "", ""),
          ("Hardik A Baldaniya", "9,14,631", ""),
          ("Parth D Gupta", "10,69,770", ""),
          ("Rohit R Surve", "10,50,295", "30,34,696"),
          ("To Repair & Maintenance of office premises, furniture and electrical fittings", "", "13,650"),
          ("To Book Profit c/d", "", "33,34,696")]
    cr = [("By Sales of residential units and commercial shops during the year", "", "2,98,74,120"),
          ("By Closing Stock", "", "6,12,400"),
          ("By Gross Profit b/d", "", "37,72,132"),
          ("By Interest received on fixed deposits with banks", "", "1,22,310")]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 10); c.drawCentredString(W/2, H-18*mm, "M/S. TRICON DEVELOPERS")
    c.setFont("Helvetica-Bold", 8.5); c.drawCentredString(W/2, H-23*mm, "PROFIT AND LOSS ACCOUNT FOR THE YEAR ENDED 31-03-2026")
    top = H - 28*mm
    c.line(x[0], top, x[-1], top)
    c.setFont("Helvetica-Bold", fs)
    for j, t in enumerate(["PARTICULARS", "AMOUNT", "AMOUNT", "PARTICULARS", "AMOUNT", "AMOUNT"]):
        c.drawCentredString((x[j]+x[j+1])/2, top - 3*mm, t)
    hy = top - 4.4*mm; c.line(x[0], hy, x[-1], hy)
    c.setFont("Helvetica", fs)

    def side(items, xp, xa, xt, x_text_w):
        y = hy - 3*mm; recs = []
        for t, a1, a2 in items:
            lines = wrap(t, "Helvetica", fs, x_text_w)
            for k, ln in enumerate(lines):
                c.drawString(xp + 1.2*mm, y - k*lh, ln)
            yl = y - (len(lines)-1)*lh               # amounts on LAST line
            if a1: c.drawRightString(xa - 1.2*mm, yl, a1)
            if a2: c.drawRightString(xt - 1.2*mm, yl, a2)
            recs.append({"text": t, "amounts": [a for a in (a1, a2) if a]})
            y -= len(lines)*lh + 0.9*mm
        return recs, y
    rd, yd = side(dr, x[0], x[1] + (x[2]-x[1]), x[3], x[1]-x[0]-2.4*mm)
    rc, yc = side(cr, x[3], x[4] + (x[5]-x[4]), x[6], x[4]-x[3]-2.4*mm)
    # fix: amount columns = x[1]..x[2] and x[2]..x[3]
    bot = min(yd, yc) - 4*mm
    c.line(x[0], bot, x[-1], bot)
    for xx in x: c.line(xx, top, xx, bot)
    c.setFont("Helvetica-Bold", fs)
    c.drawRightString(x[3]-1.2*mm, bot - 3*mm, "3,43,80,962"); c.drawRightString(x[6]-1.2*mm, bot - 3*mm, "3,43,80,962")
    c.line(x[0], bot - 4.4*mm, x[-1], bot - 4.4*mm)
    for xx in x: c.line(xx, bot, xx, bot - 4.4*mm)
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": rd + rc}, open(path + ".json", "w"), indent=1)


def ledger(path):
    x = [15*mm, 33*mm, 105*mm, 125*mm, 140*mm, 168*mm, 196*mm]
    fs, lh = 7.5, 3.3*mm
    items = []
    d = 1
    parts = ["Shree Ganesh Traders", "Being goods purchased vide invoice no. GT/2025/118 dated 02-04-2025 freight extra",
             "Cash", "Being amount paid towards site expenses as per vouchers attached for April 2025",
             "HDFC Bank A/c 50100123456789", "Being cheque received against bill no. 44 towards professional fees for tax audit",
             "Rent", "TDS on Professional Fees @10% u/s 194J deducted on bill dated 15-04-2025"]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 10); c.drawString(15*mm, H-18*mm, "Ledger Account : Suspense / Journal Register")
    c.setFont("Helvetica", 8); c.drawString(15*mm, H-23*mm, "1-Apr-2025 to 30-Apr-2025")
    y = H - 32*mm
    c.setFont("Helvetica-Bold", fs)
    for j, t in enumerate(["Date", "Particulars", "Vch Type", "Vch No.", "Debit", "Credit"]):
        if j >= 4: c.drawRightString(x[j+1] - 1*mm, y, t)
        else: c.drawString(x[j] + 1*mm, y, t)
    c.line(x[0], y - 1.5*mm, x[-1], y - 1.5*mm)
    y -= 6*mm
    c.setFont("Helvetica", fs)
    for i in range(18):
        d = min(30, d + random.choice([0, 1, 2]))
        dt = f"{d}-Apr-2025"
        t = random.choice(parts)
        vt = random.choice(["Journal", "Payment", "Receipt", "Purchase"])
        vn = str(100 + i)
        amt = ifmt(Decimal(random.randint(1000, 5000000)) / 100)
        isdr = random.random() < 0.5
        lines = wrap(t, "Helvetica", fs, x[2] - x[1] - 2*mm)
        c.drawString(x[0] + 1*mm, y, dt)
        for k, ln in enumerate(lines): c.drawString(x[1] + 1*mm, y - k*lh, ln)
        c.drawString(x[2] + 1*mm, y, vt); c.drawString(x[3] + 1*mm, y, vn)
        c.drawRightString((x[5] if isdr else x[6]) - 1*mm, y, amt)            # amount on FIRST line
        items.append({"text": t, "amounts": [amt]})
        y -= len(lines)*lh + 1.4*mm
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": items}, open(path + ".json", "w"), indent=1)


def broker(path):
    x = [12*mm, 62*mm, 90*mm, 104*mm, 122*mm, 142*mm, 160*mm, 180*mm, 199*mm]
    fs, lh = 7, 3.1*mm
    scrips = ["HDFC BANK LIMITED - EQUITY SHARES OF RS 1 EACH", "TATA CONSULTANCY SERVICES LTD", "RELIANCE INDUSTRIES LIMITED PARTLY PAID UP EQUITY",
              "ITC LTD", "ADANI PORTS AND SPECIAL ECONOMIC ZONE LIMITED", "NIPPON INDIA ETF NIFTY 50 BEES"]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 10); c.drawString(12*mm, H-18*mm, "DEMO SECURITIES LTD - Realised Capital Gains Report FY 2025-26")
    c.setFont("Helvetica", 7.5); c.drawString(12*mm, H-23*mm, "Client: SUNNY S GAWADE   UCC: 5030172513   PAN: XXXXX2126X")
    y = H - 32*mm
    c.setFont("Helvetica-Bold", fs)
    hdr = ["Scrip Name", "ISIN", "Qty", "Buy Date", "Buy Value", "Sell Date", "Sell Value", "Gain/Loss"]
    for j, t in enumerate(hdr):
        if j in (2, 4, 6, 7): c.drawRightString(x[j+1] - 1*mm, y, t)
        else: c.drawString(x[j] + 1*mm, y, t)
    c.line(x[0], y - 1.5*mm, x[-1], y - 1.5*mm)
    y -= 5.5*mm; c.setFont("Helvetica", fs)
    recs = []
    for i, s in enumerate(scrips * 2):
        q = random.randint(1, 300); bv = Decimal(random.randint(10000, 900000)) / 100
        sv = (bv * Decimal(random.uniform(0.8, 1.4))).quantize(Decimal("0.01"))
        g = sv - bv
        lines = wrap(s, "Helvetica", fs, x[1] - x[0] - 2*mm)
        for k, ln in enumerate(lines): c.drawString(x[0] + 1*mm, y - k*lh, ln)
        vals = [f"INE{random.randint(100000,999999)}01{random.randint(10,99)}", str(q), f"{random.randint(1,28):02d}/0{random.randint(1,9)}/2024",
                ifmt(bv), f"{random.randint(1,28):02d}/0{random.randint(1,9)}/2025", ifmt(sv), ifmt(g)]
        for j, v in enumerate(vals, start=1):
            if j in (2, 4, 6, 7): c.drawRightString(x[j+1] - 1*mm, y, v)
            else: c.drawString(x[j] + 1*mm, y, v)
        recs.append({"text": s, "amounts": [vals[3], vals[5], vals[6]]})
        y -= len(lines)*lh + 1.6*mm
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": recs}, open(path + ".json", "w"), indent=1)


if __name__ == "__main__":
    statement(os.path.join(OUT, "ml_hdfc_grid.pdf"), verticals=True)
    statement(os.path.join(OUT, "ml_hdfc_hlines.pdf"), verticals=False)
    pnl(os.path.join(OUT, "ml_pnl_tformat.pdf"))
    ledger(os.path.join(OUT, "ml_ledger.pdf"))
    broker(os.path.join(OUT, "ml_broker_cg.pdf"))
    print("written to", OUT)


def balance_sheet(path):
    x = [15*mm, 78*mm, 98*mm, 118*mm, 178*mm, 198*mm]
    fs, lh = 7, 3.1*mm
    liab = [("Partners' Capital Account", "1,12,45,300"), ("Secured Loans from HDFC Bank Ltd against hypothecation of construction equipment", "48,20,000"),
            ("Unsecured Loans from relatives of partners", "15,00,000"), ("Sundry Creditors for goods and services", "36,71,240"),
            ("Duties & Taxes payable (GST, TDS)", "2,14,560")]
    assets = [("Fixed Assets (as per Schedule A)", "64,10,220"), ("Closing Stock of work-in-progress at site, valued at cost", "98,40,000"),
              ("Sundry Debtors", "31,22,880"), ("Cash & Bank Balances", "20,78,000")]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 10); c.drawCentredString(W/2, H-18*mm, "BALANCE SHEET AS AT 31-03-2026")
    top = H - 26*mm; c.line(x[0], top, x[-1], top)
    c.setFont("Helvetica-Bold", fs)
    for j, t in enumerate(["LIABILITIES", "AMOUNT", "ASSETS", "AMOUNT"]):
        c.drawCentredString(([x[0], x[1], x[2], x[4]][j] + [x[1], x[2], x[4], x[5]][j]) / 2, top - 3*mm, t)
    hy = top - 4.4*mm; c.line(x[0], hy, x[-1], hy); c.setFont("Helvetica", fs)
    def side(items, xp, xr, tw):
        y = hy - 3*mm; recs = []
        for t, a in items:
            lines = wrap(t, "Helvetica", fs, tw)
            for k, ln in enumerate(lines): c.drawString(xp + 1.2*mm, y - k*lh, ln)
            c.drawRightString(xr - 1.2*mm, y - (len(lines)-1)*lh, a)
            recs.append({"text": t, "amounts": [a]}); y -= len(lines)*lh + 0.9*mm
        return recs, y
    rl, yl = side(liab, x[0], x[2], x[1]-x[0]-2.4*mm)
    ra, ya = side(assets, x[2], x[5], x[4]-x[2]-2.4*mm)
    bot = min(yl, ya) - 3*mm
    c.line(x[0], bot, x[-1], bot)
    for xx in [x[0], x[1], x[2], x[4], x[5]]: c.line(xx, top, xx, bot)
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": rl + ra}, open(path + ".json", "w"), indent=1)


def form26as(path):
    x = [12*mm, 22*mm, 88*mm, 118*mm, 145*mm, 172*mm, 198*mm]
    fs, lh = 7, 3.1*mm
    names = ["KOTHARI JAIN AND ASSOCIATES CHARTERED ACCOUNTANTS", "HDFC BANK LIMITED", "TRICON DEVELOPERS PRIVATE LIMITED - THANE BRANCH OFFICE",
             "LIFE INSURANCE CORPORATION OF INDIA", "STATE BANK OF INDIA VASAI WEST BRANCH"]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 10); c.drawString(12*mm, H-18*mm, "Form 26AS - Annual Tax Statement - PART-I Details of Tax Deducted at Source")
    y = H - 26*mm; c.line(x[0], y, x[-1], y)
    heads = [["Sr.", "No."], ["Name of Deductor"], ["TAN of", "Deductor"], ["Total Amount", "Paid/Credited"], ["Total Tax", "Deducted"], ["Total TDS", "Deposited"]]
    c.setFont("Helvetica-Bold", fs)
    for j, hl in enumerate(heads):
        for k, t in enumerate(hl): c.drawString(x[j] + 1*mm, y - 2.8*mm - k*lh, t)
    y -= 2*lh + 2*mm; c.line(x[0], y, x[-1], y)
    c.setFont("Helvetica", fs); recs = []; top0 = H - 26*mm
    for i, nm in enumerate(names * 2):
        amt = Decimal(random.randint(1000000, 90000000)) / 100; tds = (amt * Decimal("0.1")).quantize(Decimal("0.01"))
        lines = wrap(nm, "Helvetica", fs, x[2]-x[1]-2*mm)
        vals = [str(i+1), None, f"MUMK{random.randint(10000,99999)}E", ifmt(amt), ifmt(tds), ifmt(tds)]
        for k, ln in enumerate(lines): c.drawString(x[1] + 1*mm, y - 2.8*mm - k*lh, ln)
        for j, v in enumerate(vals):
            if v is None: continue
            if j >= 3: c.drawRightString(x[j+1] - 1*mm, y - 2.8*mm, v)
            else: c.drawString(x[j] + 1*mm, y - 2.8*mm, v)
        recs.append({"text": nm, "amounts": [vals[3], vals[4]]})
        y -= len(lines)*lh + 1.8*mm; c.line(x[0], y, x[-1], y)
    for xx in x: c.line(xx, top0, xx, y)
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": recs}, open(path + ".json", "w"), indent=1)


def invoice(path):
    x = [15*mm, 25*mm, 115*mm, 135*mm, 150*mm, 172*mm, 196*mm]
    fs, lh = 8, 3.5*mm
    items = [("Statutory audit of accounts for the financial year 2025-26 including tax audit report in Form 3CD", "998221", "1", "1,50,000.00"),
             ("GST return filing (GSTR-1 and GSTR-3B) for 12 months", "998231", "12", "2,500.00"),
             ("Consultancy", "998231", "5", "3,000.00"),
             ("Representation before the Assessing Officer in scrutiny assessment proceedings u/s 143(3) for AY 2024-25", "998215", "1", "45,000.00")]
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 12); c.drawString(15*mm, H-18*mm, "TAX INVOICE")
    c.setFont("Helvetica", 8); c.drawString(15*mm, H-24*mm, "Kothari Jain & Associates  GSTIN 27ABCDE1234F1Z5   Invoice No KJ/2026/0412   Date 26/05/2026")
    y = H - 34*mm; c.setFont("Helvetica-Bold", fs)
    for j, t in enumerate(["Sr", "Description of Service", "SAC", "Qty", "Rate", "Amount"]):
        if j >= 3: c.drawRightString(x[j+1] - 1*mm, y, t)
        else: c.drawString(x[j] + 1*mm, y, t)
    c.line(x[0], y - 1.8*mm, x[-1], y - 1.8*mm); y -= 6*mm; c.setFont("Helvetica", fs); recs = []
    for i, (d, sac, q, r) in enumerate(items, 1):
        amt = ifmt(Decimal(q) * Decimal(r.replace(",", "")))
        lines = wrap(d, "Helvetica", fs, x[2]-x[1]-2*mm)
        c.drawString(x[0] + 1*mm, y, str(i))
        for k, ln in enumerate(lines): c.drawString(x[1] + 1*mm, y - k*lh, ln)
        c.drawString(x[2] + 1*mm, y, sac); c.drawRightString(x[4] - 1*mm, y, q); c.drawRightString(x[5] - 1*mm, y, r); c.drawRightString(x[6] - 1*mm, y, amt)
        recs.append({"text": d, "amounts": [r, amt]}); y -= len(lines)*lh + 2*mm
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": recs}, open(path + ".json", "w"), indent=1)


if __name__ == "__main__":
    balance_sheet(os.path.join(OUT, "ml_balance_sheet.pdf"))
    form26as(os.path.join(OUT, "ml_26as_ruled.pdf"))
    invoice(os.path.join(OUT, "ml_invoice.pdf"))


def two_accounts(path):
    """P&L A/c and P&L Appropriation A/c on the same page (user's real layout)."""
    x = [15*mm, 75*mm, 95*mm, 115*mm, 160*mm, 180*mm, 198*mm]
    fs, lh = 7, 3.1*mm
    c = canvas.Canvas(path, pagesize=A4)
    recs = []

    def account(top, title, dr, cr):
        c.setFont("Helvetica-Bold", 8.5); c.drawCentredString(W/2, top + 6*mm, "M/S. TRICON DEVELOPERS")
        c.drawCentredString(W/2, top + 2*mm, title)
        c.line(x[0], top, x[-1], top); c.setFont("Helvetica-Bold", fs)
        for j, t in enumerate(["PARTICULARS", "AMOUNT", "AMOUNT", "PARTICULARS", "AMOUNT", "AMOUNT"]):
            c.drawCentredString((x[j]+x[j+1])/2, top - 3*mm, t)
        hy = top - 4.4*mm; c.line(x[0], hy, x[-1], hy); c.setFont("Helvetica", fs)
        def side(items, xp, xa, xt, tw):
            y = hy - 3*mm
            for t, a1, a2 in items:
                lines = wrap(t, "Helvetica", fs, tw)
                for k, ln in enumerate(lines): c.drawString(xp + 1.2*mm, y - k*lh, ln)
                yl = y - (len(lines)-1)*lh
                if a1: c.drawRightString(xa - 1.2*mm, yl, a1)
                if a2: c.drawRightString(xt - 1.2*mm, yl, a2)
                recs.append({"text": t, "amounts": [a for a in (a1, a2) if a]})
                y -= len(lines)*lh + 0.9*mm
            return y
        yd = side(dr, x[0], x[2], x[3], x[1]-x[0]-2.4*mm)
        yc = side(cr, x[3], x[5], x[6], x[4]-x[3]-2.4*mm)
        bot = min(yd, yc) - 3*mm
        c.line(x[0], bot, x[-1], bot)
        for xx in x: c.line(xx, top, xx, bot)
        return bot

    b1 = account(H - 30*mm, "PROFIT AND LOSS ACCOUNT FOR THE YEAR ENDED 31-03-2026",
                 [("To Advertisement Expenses", "", "10,206"), ("To Bank Charges", "", "59"),
                  ("To Loading & Unloading expenses incurred at site for cement and steel deliveries", "", "8,121"),
                  ("To Book Profit c/d", "", "33,34,696")],
                 [("By Gross Profit b/d", "", "37,72,132")])
    nb = len(recs)
    account(b1 - 22*mm, "PROFIT AND LOSS APPROPRIATION A/C FOR THE YEAR ENDED 31-03-2026",
            [("To Interest to Partners", "", ""), ("Hardik A Baldaniya", "9,14,631", ""), ("Parth D Gupta", "10,69,770", ""),
             ("Rohit R Surve", "10,50,295", "30,34,696"), ("To Salary to Partners", "", ""), ("Hardik A Baldaniya", "1,00,000", ""),
             ("Parth D Gupta", "1,00,000", ""), ("Rohit R Surve", "1,00,000", "3,00,000")],
            [("By Book Profit B/d", "", "33,34,696")])
    recs[nb]["gap_ok"] = True      # second account starts after its own title + header rows
    c.showPage(); c.save()
    json.dump({"kind": "generic", "records": recs}, open(path + ".json", "w"), indent=1)


if __name__ == "__main__":
    two_accounts(os.path.join(OUT, "ml_two_accounts.pdf"))
