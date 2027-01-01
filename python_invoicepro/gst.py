"""Indian GST calculation engine using Decimal arithmetic."""
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Literal
from money import PAISE, round_rupee

MAX_MONETARY = Decimal("999999999.99")
MAX_QTY = Decimal("1000000")
VALID_GST_RATES = {0, 5, 12, 18, 28}
GSTIN_RE = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")

INDIAN_STATES = {
    "07": "Delhi",
    "08": "Rajasthan",
    "09": "Uttar Pradesh",
    "23": "Madhya Pradesh",
    "24": "Gujarat",
    "27": "Maharashtra",
    "29": "Karnataka",
    "32": "Kerala",
    "33": "Tamil Nadu",
    "36": "Telangana",
    "37": "Andhra Pradesh",
}


def is_valid_gstin(gstin: str) -> bool:
    cleaned = gstin.strip().upper()
    return True if not cleaned else bool(GSTIN_RE.match(cleaned))


def determine_supply_type(business_state: str, place_of_supply: str) -> Literal["intra", "inter"]:
    return "intra" if business_state.strip() == place_of_supply.strip() else "inter"


def _safe_non_neg_decimal(value: object, max_val: Decimal) -> Decimal:
    try:
        dec = Decimal(str(value if value is not None else "0"))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError("Invalid numeric value") from exc
    if not dec.is_finite():
        raise ValueError("Numeric value must be finite")
    if dec < 0:
        return Decimal("0")
    if dec > max_val:
        raise ValueError("Numeric value exceeds allowed limit")
    return dec


def calculate_invoice(
    items: list[dict],
    business_state_code: str,
    place_of_supply_code: str,
    gst_enabled: bool = True,
) -> dict:
    supply_type = determine_supply_type(business_state_code, place_of_supply_code)

    gross_sub = Decimal("0.00")
    total_disc = Decimal("0.00")
    taxable_sub = Decimal("0.00")
    exempt_sub = Decimal("0.00")
    cgst_total = Decimal("0.00")
    sgst_total = Decimal("0.00")
    igst_total = Decimal("0.00")

    computed_items = []
    hsn_map: dict[tuple[str, int, bool], dict] = {}

    for raw in items:
        qty = _safe_non_neg_decimal(raw.get("quantity", "0"), MAX_QTY)
        rate = _safe_non_neg_decimal(raw.get("rate", "0"), MAX_MONETARY)
        gross = (qty * rate).quantize(PAISE, rounding=ROUND_HALF_UP)

        disc_type = raw.get("discount_type", "percent")
        disc_val = _safe_non_neg_decimal(raw.get("discount_value", "0"), MAX_MONETARY)
        if disc_type == "percent":
            pct = min(Decimal("100"), disc_val)
            disc = (gross * pct / Decimal("100")).quantize(PAISE, rounding=ROUND_HALF_UP)
        else:
            disc = disc_val.quantize(PAISE, rounding=ROUND_HALF_UP)
        disc = min(disc, gross)

        taxable = gross - disc
        tax_rate = int(raw.get("tax_rate", 0))
        if tax_rate not in VALID_GST_RATES:
            tax_rate = 0
        exempt = (not gst_enabled) or bool(raw.get("exempt", False)) or tax_rate == 0
        eff_rate = 0 if exempt else tax_rate

        cgst = sgst = igst = Decimal("0.00")
        cgst_rate = sgst_rate = igst_rate = Decimal("0")
        if not exempt and eff_rate > 0:
            if supply_type == "intra":
                cgst_rate = sgst_rate = Decimal(eff_rate) / Decimal("2")
                cgst = (taxable * cgst_rate / Decimal("100")).quantize(PAISE, rounding=ROUND_HALF_UP)
                sgst = (taxable * sgst_rate / Decimal("100")).quantize(PAISE, rounding=ROUND_HALF_UP)
            else:
                igst_rate = Decimal(eff_rate)
                igst = (taxable * igst_rate / Decimal("100")).quantize(PAISE, rounding=ROUND_HALF_UP)

        line_tax = cgst + sgst + igst
        line_total = taxable + line_tax

        gross_sub += gross
        total_disc += disc
        if exempt:
            exempt_sub += taxable
        else:
            taxable_sub += taxable
        cgst_total += cgst
        sgst_total += sgst
        igst_total += igst

        hsn = str(raw.get("hsn_sac", "") or "—").strip()
        key = (hsn, eff_rate, exempt)
        if key not in hsn_map:
            hsn_map[key] = {
                "hsn_sac": hsn,
                "tax_rate": eff_rate,
                "exempt": exempt,
                "taxable": Decimal("0.00"),
                "cgst_rate": cgst_rate,
                "cgst": Decimal("0.00"),
                "sgst_rate": sgst_rate,
                "sgst": Decimal("0.00"),
                "igst_rate": igst_rate,
                "igst": Decimal("0.00"),
                "total_tax": Decimal("0.00"),
            }
        hsn_map[key]["taxable"] += taxable
        hsn_map[key]["cgst"] += cgst
        hsn_map[key]["sgst"] += sgst
        hsn_map[key]["igst"] += igst
        hsn_map[key]["total_tax"] += line_tax

        computed_items.append({
            **raw,
            "quantity": str(qty),
            "rate": f"{rate:.2f}",
            "gross": f"{gross:.2f}",
            "discount": f"{disc:.2f}",
            "taxable": f"{taxable:.2f}",
            "tax_rate": eff_rate,
            "exempt": exempt,
            "cgst": f"{cgst:.2f}",
            "sgst": f"{sgst:.2f}",
            "igst": f"{igst:.2f}",
            "total_tax": f"{line_tax:.2f}",
            "line_total": f"{line_total:.2f}",
        })

    total_tax = cgst_total + sgst_total + igst_total
    before_round = taxable_sub + exempt_sub + total_tax
    grand_total = round_rupee(before_round).quantize(PAISE)
    round_off = grand_total - before_round

    return {
        "supply_type": supply_type,
        "gst_enabled": gst_enabled,
        "items": computed_items,
        "gross_subtotal": f"{gross_sub:.2f}",
        "total_discount": f"{total_disc:.2f}",
        "taxable_subtotal": f"{taxable_sub:.2f}",
        "exempt_subtotal": f"{exempt_sub:.2f}",
        "cgst_total": f"{cgst_total:.2f}",
        "sgst_total": f"{sgst_total:.2f}",
        "igst_total": f"{igst_total:.2f}",
        "total_tax": f"{total_tax:.2f}",
        "round_off": f"{round_off:.2f}",
        "grand_total": f"{grand_total:.2f}",
        "hsn_summary": [
            {
                **row,
                "taxable": f"{row['taxable']:.2f}",
                "cgst_rate": str(row["cgst_rate"]),
                "cgst": f"{row['cgst']:.2f}",
                "sgst_rate": str(row["sgst_rate"]),
                "sgst": f"{row['sgst']:.2f}",
                "igst_rate": str(row["igst_rate"]),
                "igst": f"{row['igst']:.2f}",
                "total_tax": f"{row['total_tax']:.2f}",
            }
            for row in hsn_map.values()
        ],
    }
