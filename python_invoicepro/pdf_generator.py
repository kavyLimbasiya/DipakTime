"""A4 PDF invoice & Dipak Time Cash Memo generator built with ReportLab."""
from decimal import Decimal
from io import BytesIO
from xml.sax.saxutils import escape as xml_escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from money import amount_in_words, format_inr


def _esc(val: object) -> str:
    return xml_escape(str(val if val is not None else ""), {'"': "&quot;", "'": "&#39;"})

BRAND_GREEN = colors.HexColor("#15803d")
BRAND_GREEN_LIGHT = colors.HexColor("#e8f5eb")
SLATE_DARK = colors.HexColor("#0f172a")
SLATE_MUTED = colors.HexColor("#475569")
LINE_GRAY = colors.HexColor("#cbd5e1")


def generate_invoice_pdf(invoice: dict, paid_total: Decimal = Decimal("0.00")) -> bytes:
    """Render either a GST Tax Invoice or Dipak Time Cash Memo as an A4 PDF."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TitleGreen", parent=styles["Heading1"], textColor=BRAND_GREEN, fontSize=18, leading=21
    )
    normal = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9, textColor=SLATE_DARK, leading=12)
    muted = ParagraphStyle("Muted", parent=styles["Normal"], fontSize=8, textColor=SLATE_MUTED, leading=11)

    biz = invoice["business"]
    cust = invoice["customer"]
    totals = invoice["totals"]
    is_cash_memo = invoice.get("template") == "dipak_cash_memo"
    elements = []

    # Header block
    doc_heading = "CASH MEMO" if is_cash_memo and not totals["gst_enabled"] else "TAX INVOICE"
    header_data = [
        [
            Paragraph(
                f"<b>{_esc(biz.get('name', 'Business'))}</b><br/>"
                f"{_esc(biz.get('address', ''))}<br/>"
                f"Ph: {_esc(biz.get('phone', ''))}  {_esc(biz.get('email', ''))}<br/>"
                f"{'GSTIN: ' + _esc(biz['gstin']) if biz.get('gstin') else ''}",
                normal,
            ),
            Paragraph(
                f"<b>{_esc(doc_heading)}</b><br/>"
                f"Invoice No: <b>{_esc(invoice['invoice_number'])}</b><br/>"
                f"Date: {_esc(invoice['invoice_date'])}<br/>"
                f"Due Date: {_esc(invoice['due_date'])}",
                ParagraphStyle("Right", parent=normal, alignment=2),
            ),
        ]
    ]
    header_tbl = Table(header_data, colWidths=[116 * mm, 70 * mm])
    header_tbl.setStyle(
        TableStyle([
            ("LINEABOVE", (0, 0), (-1, 0), 2, BRAND_GREEN),
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_GREEN_LIGHT if is_cash_memo else colors.white),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("BOX", (0, 0), (-1, -1), 0.75 if is_cash_memo else 0, BRAND_GREEN),
        ])
    )
    elements.append(header_tbl)
    elements.append(Spacer(1, 6 * mm))

    # Bill To & Supply details
    bill_tbl = Table(
        [[
            Paragraph(
                f"<font color='#15803d'><b>BILL TO</b></font><br/>"
                f"<b>{_esc(cust.get('name', ''))}</b><br/>"
                f"{_esc(cust.get('billing_address', ''))}<br/>"
                f"Ph: {_esc(cust.get('phone', ''))} {('GSTIN: ' + _esc(cust['gstin'])) if cust.get('gstin') else ''}",
                normal,
            ),
            Paragraph(
                f"<font color='#15803d'><b>SUPPLY DETAILS</b></font><br/>"
                f"Place of Supply: State {_esc(invoice['place_of_supply_code'])}<br/>"
                f"Supply Type: {'Intra-State (CGST+SGST)' if totals['supply_type'] == 'intra' else 'Inter-State (IGST)'}<br/>"
                f"{_esc(biz.get('jurisdiction', ''))}",
                ParagraphStyle("RightBill", parent=normal, alignment=2),
            ),
        ]],
        colWidths=[106 * mm, 80 * mm],
    )
    bill_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    elements.append(bill_tbl)
    elements.append(Spacer(1, 5 * mm))

    # Line items
    table_rows = [["#", "Item & Description", "HSN/SAC", "Qty", "Rate", "Disc", "Taxable", "GST", "Total"]]
    for idx, it in enumerate(totals["items"], start=1):
        label = f"{it['name']}" + (f" - {it['description']}" if it.get("description") else "")
        table_rows.append([
            str(idx),
            label,
            it.get("hsn_sac", "-"),
            f"{it['quantity']} {it.get('unit', 'Nos')}",
            it["rate"],
            it["discount"],
            it["taxable"],
            "Exempt" if it["exempt"] else f"{it['tax_rate']}%",
            it["line_total"],
        ])

    item_tbl = Table(
        table_rows,
        colWidths=[8 * mm, 56 * mm, 18 * mm, 18 * mm, 20 * mm, 15 * mm, 20 * mm, 13 * mm, 18 * mm],
    )
    item_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_GREEN),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.8),
            ("GRID", (0, 0), (-1, -1), 0.35, LINE_GRAY),
            ("ALIGN", (0, 0), (0, -1), "CENTER"),
            ("ALIGN", (3, 1), (-1, -1), "RIGHT"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(item_tbl)
    elements.append(Spacer(1, 6 * mm))

    # Totals & Amount in Words
    grand = Decimal(totals["grand_total"])
    balance = max(Decimal("0.00"), grand - paid_total)
    summary_rows = [
        ["Gross Subtotal", format_inr(Decimal(totals["gross_subtotal"]))],
        ["Discount", f"-{format_inr(Decimal(totals['total_discount']))}"],
        ["Taxable Amount", format_inr(Decimal(totals["taxable_subtotal"]) + Decimal(totals["exempt_subtotal"]))],
    ]
    if totals["gst_enabled"]:
        if totals["supply_type"] == "intra":
            summary_rows.append(["CGST Total", format_inr(Decimal(totals["cgst_total"]))])
            summary_rows.append(["SGST Total", format_inr(Decimal(totals["sgst_total"]))])
        else:
            summary_rows.append(["IGST Total", format_inr(Decimal(totals["igst_total"]))])
    summary_rows.append(["Round Off", format_inr(Decimal(totals["round_off"]))])
    summary_rows.append(["Grand Total", format_inr(grand)])
    if paid_total > 0:
        summary_rows.append(["Amount Paid", format_inr(paid_total)])
        summary_rows.append(["Balance Due", format_inr(balance)])

    sum_tbl = Table(summary_rows, colWidths=[38 * mm, 38 * mm])
    sum_tbl.setStyle(
        TableStyle([
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ("ALIGN", (1, 0), (1, -1), "RIGHT"),
            ("LINEABOVE", (0, -1 if paid_total == 0 else -3), (-1, -1 if paid_total == 0 else -3), 0.8, BRAND_GREEN),
            ("BACKGROUND", (0, -1 if paid_total == 0 else -3), (-1, -1 if paid_total == 0 else -3), BRAND_GREEN_LIGHT),
            ("FONTNAME", (0, -1 if paid_total == 0 else -3), (-1, -1 if paid_total == 0 else -3), "Helvetica-Bold"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ])
    )

    bottom_tbl = Table(
        [[
            Paragraph(
                f"<b>Amount in Words</b><br/>{_esc(amount_in_words(grand, invoice.get('currency', 'INR')))}<br/><br/>"
                f"<b>Bank Details</b><br/>{_esc(biz.get('bank_name', ''))} {_esc(biz.get('bank_account_number', ''))} "
                f"{('IFSC: ' + _esc(biz['bank_ifsc'])) if biz.get('bank_ifsc') else ''}<br/>"
                f"{('UPI: ' + _esc(biz['upi_id'])) if biz.get('upi_id') else ''}",
                muted,
            ),
            sum_tbl,
        ]],
        colWidths=[110 * mm, 76 * mm],
    )
    bottom_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    elements.append(bottom_tbl)
    elements.append(Spacer(1, 8 * mm))

    # Terms & Signature
    terms_text = _esc(biz.get("terms") or "").replace("\n", "<br/>")
    foot_tbl = Table(
        [[
            Paragraph(f"<b>Notes & Terms</b><br/>{terms_text}", muted),
            Paragraph(f"<b>For, {_esc(biz.get('name', 'Authorized Signatory'))}</b><br/><br/><br/>Authorised Signatory",
                      ParagraphStyle("Sig", parent=muted, alignment=2)),
        ]],
        colWidths=[126 * mm, 60 * mm],
    )
    foot_tbl.setStyle(TableStyle([("LINEABOVE", (0, 0), (-1, 0), 0.5, LINE_GRAY), ("TOPPADDING", (0, 0), (-1, 0), 6)]))
    elements.append(foot_tbl)

    doc.build(elements)
    return buf.getvalue()
