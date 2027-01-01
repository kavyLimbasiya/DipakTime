"""Decimal-safe monetary arithmetic and Indian amount-in-words helper."""
from decimal import Decimal, ROUND_HALF_UP

PAISE = Decimal("0.01")
ONE_RUPEE = Decimal("1")


def to_decimal(value: str | int | float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(PAISE, rounding=ROUND_HALF_UP)


def round_rupee(amount: Decimal) -> Decimal:
    return amount.quantize(ONE_RUPEE, rounding=ROUND_HALF_UP)


def format_inr(amount: Decimal) -> str:
    val = amount.quantize(PAISE, rounding=ROUND_HALF_UP)
    neg = val < 0
    s = f"{abs(val):.2f}"
    int_part, frac_part = s.split(".")
    if len(int_part) > 3:
        last3 = int_part[-3:]
        rest = int_part[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        int_part = ",".join(groups) + "," + last3
    return f"{'-' if neg else ''}Rs. {int_part}.{frac_part}"


_ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
]
_TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]


def _two_digits(n: int) -> str:
    if n < 20:
        return _ONES[n]
    return f"{_TENS[n // 10]} {_ONES[n % 10]}".strip()


def _three_digits(n: int) -> str:
    h, rest = divmod(n, 100)
    if h and rest:
        return f"{_ONES[h]} Hundred {_two_digits(rest)}"
    if h:
        return f"{_ONES[h]} Hundred"
    return _two_digits(rest)


def _indian_int(n: int) -> str:
    if n < 100:
        return _two_digits(n)
    if n < 1000:
        return _three_digits(n)
    q, r = divmod(n, 1000)
    return f"{_indian_int(q)} Thousand {_three_digits(r)}".strip()


def amount_in_words(amount: Decimal, currency: str = "INR") -> str:
    val = abs(amount.quantize(PAISE, rounding=ROUND_HALF_UP))
    major = int(val)
    minor = int(((val - major) * 100).to_integral_value(rounding=ROUND_HALF_UP))
    major_unit = {"INR": "Rupees", "USD": "Dollars", "EUR": "Euros", "GBP": "Pounds"}.get(currency, "Rupees")
    minor_unit = {"INR": "Paise", "GBP": "Pence"}.get(currency, "Cents")
    if major == 0 and minor == 0:
        return f"Zero {major_unit} Only"

    parts: list[str] = []
    if major:
        if currency == "INR":
            crore, rem = divmod(major, 10_000_000)
            lakh, rem = divmod(rem, 100_000)
            thousand, rest = divmod(rem, 1_000)
            if crore:
                parts.append(f"{_indian_int(crore)} Crore")
            if lakh:
                parts.append(f"{_two_digits(lakh)} Lakh")
            if thousand:
                parts.append(f"{_two_digits(thousand)} Thousand")
            if rest:
                parts.append(_three_digits(rest))
        else:
            parts.append(f"{major:,}")

    prefix = "Minus " if amount < 0 else ""
    major_str = f"{' '.join(parts)} {major_unit}" if parts else ""
    minor_str = f"{_two_digits(minor)} {minor_unit}" if minor else ""
    if major_str and minor_str:
        return f"{prefix}{major_str} and {minor_str} Only"
    return f"{prefix}{major_str or minor_str} Only"
