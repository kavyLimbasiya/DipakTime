"""CSV report generators for Monthly, Yearly, GST Summary, Outstanding, and Customer Sales."""
import csv
from collections import defaultdict
from decimal import Decimal
from io import StringIO


def _safe_csv_cell(val: object) -> str:
    s = str(val if val is not None else "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def build_csv(headers: list[str], rows: list[list[object]]) -> str:
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_safe_csv_cell(cell) for cell in row])
    return buf.getvalue()


def monthly_revenue_csv(invoices: list[dict], paid_by_invoice: dict[str, Decimal]) -> str:
    buckets: dict[str, dict] = defaultdict(lambda: {"count": 0, "billed": Decimal("0"), "paid": Decimal("0"), "tax": Decimal("0")})
    for inv in invoices:
        ym = inv["invoice_date"][:7]
        b = buckets[ym]
        b["count"] += 1
        b["billed"] += Decimal(inv["totals"]["grand_total"])
        b["paid"] += paid_by_invoice.get(inv["id"], Decimal("0"))
        b["tax"] += Decimal(inv["totals"]["total_tax"])
    rows = [[k, v["count"], f"{v['billed']:.2f}", f"{v['paid']:.2f}", f"{v['tax']:.2f}"] for k, v in sorted(buckets.items(), reverse=True)]
    return build_csv(["Month", "Invoices", "Total Billed", "Collected", "GST Total"], rows)


def gst_summary_csv(invoices: list[dict]) -> str:
    buckets: dict[str, dict] = defaultdict(lambda: {"taxable": Decimal("0"), "cgst": Decimal("0"), "sgst": Decimal("0"), "igst": Decimal("0"), "total": Decimal("0")})
    for inv in invoices:
        if not inv["totals"].get("gst_enabled"):
            continue
        for hsn in inv["totals"].get("hsn_summary", []):
            key = "Exempt" if hsn["exempt"] else f"{hsn['tax_rate']}%"
            b = buckets[key]
            b["taxable"] += Decimal(hsn["taxable"])
            b["cgst"] += Decimal(hsn["cgst"])
            b["sgst"] += Decimal(hsn["sgst"])
            b["igst"] += Decimal(hsn["igst"])
            b["total"] += Decimal(hsn["total_tax"])
    rows = [[k, f"{v['taxable']:.2f}", f"{v['cgst']:.2f}", f"{v['sgst']:.2f}", f"{v['igst']:.2f}", f"{v['total']:.2f}"] for k, v in sorted(buckets.items())]
    return build_csv(["GST Rate", "Taxable Value", "CGST", "SGST", "IGST", "Total Tax"], rows)
