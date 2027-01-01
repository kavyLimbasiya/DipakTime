"""FastAPI backend for InvoicePro (Python edition) with full CRUD, GST, PDF, and CSV exports."""
from collections import defaultdict, deque
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import json
import os
import re
import sqlite3
import threading
import time
import uuid

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import (
    default_profile,
    get_conn,
    hash_password,
    hash_session_token,
    init_db,
    new_token,
    now_iso,
    session_expiry_iso,
    verify_password,
)
from gst import calculate_invoice, is_valid_gstin
from pdf_generator import generate_invoice_pdf
from reports import gst_summary_csv, monthly_revenue_csv

app = FastAPI(title="InvoicePro API", version="1.0.0")

# Explicit origin allowlist configured via environment (comma-separated); never wildcard with credentials.
_allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if o.strip() and o.strip() != "*"
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Simple in-memory sliding-window rate limiter for auth endpoints (use Redis for multi-worker deployments).
_AUTH_RATE_LIMIT = int(os.getenv("AUTH_RATE_LIMIT", "15"))
_AUTH_RATE_WINDOW_SEC = 60
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)
_rate_lock = threading.Lock()
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_SAFE_FILE_RE = re.compile(r"[^A-Za-z0-9_-]")
_ALLOWED_TEMPLATES = {"gst_tax", "dipak_cash_memo"}
_ALLOWED_CURRENCIES = {"INR", "USD", "EUR", "GBP"}
_ALLOWED_METHODS = {"Cash", "UPI", "Bank Transfer", "Card", "Cheque"}


def _enforce_rate_limit(bucket_key: str) -> None:
    now = time.monotonic()
    with _rate_lock:
        q = _rate_buckets[bucket_key]
        while q and now - q[0] > _AUTH_RATE_WINDOW_SEC:
            q.popleft()
        if len(q) >= _AUTH_RATE_LIMIT:
            raise HTTPException(
                status_code=429,
                detail="Too many authentication attempts. Please wait a minute and try again.",
                headers={"Retry-After": str(_AUTH_RATE_WINDOW_SEC)},
            )
        q.append(now)


def _safe_filename(raw: str, fallback: str = "invoice") -> str:
    cleaned = _SAFE_FILE_RE.sub("_", raw.strip()).strip("_")[:64]
    return cleaned or fallback


def _parse_positive_amount(raw: str) -> Decimal:
    try:
        amt = Decimal(str(raw).strip())
    except (InvalidOperation, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid payment amount") from exc
    if not amt.is_finite() or amt <= 0 or amt > Decimal("999999999.99"):
        raise HTTPException(status_code=400, detail="Payment amount must be a positive finite number")
    return amt.quantize(Decimal("0.01"))


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.on_event("startup")
def startup() -> None:
    init_db()


def _extract_bearer(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    token = authorization.split(" ", 1)[1].strip()
    if len(token) < 20:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return token


def current_user_id(authorization: str | None = Header(default=None)) -> str:
    token = _extract_bearer(authorization)
    token_hash = hash_session_token(token)
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id, expires_at FROM sessions WHERE token = ?",
            (token_hash,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Invalid or expired session")
        try:
            expires_at = datetime.fromisoformat(row["expires_at"])
        except (ValueError, TypeError):
            conn.execute("DELETE FROM sessions WHERE token = ?", (token_hash,))
            raise HTTPException(status_code=401, detail="Invalid or expired session")
        if expires_at <= datetime.now(timezone.utc):
            conn.execute("DELETE FROM sessions WHERE token = ?", (token_hash,))
            raise HTTPException(status_code=401, detail="Invalid or expired session")
    return row["user_id"]


class AuthPayload(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(default="", max_length=120)


class LoginPayload(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)


class LineItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=500)
    hsn_sac: str = Field(default="", max_length=20)
    quantity: str = Field(default="1", max_length=24)
    unit: str = Field(default="Nos", max_length=20)
    rate: str = Field(default="0", max_length=24)
    discount_type: str = Field(default="percent", max_length=10)
    discount_value: str = Field(default="0", max_length=24)
    tax_rate: int = Field(default=18, ge=0, le=28)
    exempt: bool = False


class InvoiceIn(BaseModel):
    invoice_number: str = Field(min_length=1, max_length=40)
    invoice_date: str = Field(max_length=10)
    due_date: str = Field(max_length=10)
    place_of_supply_code: str = Field(default="24", max_length=4)
    customer_id: str | None = Field(default=None, max_length=64)
    customer_name: str = Field(min_length=1, max_length=200)
    customer_address: str = Field(default="", max_length=500)
    customer_phone: str = Field(default="", max_length=32)
    customer_gstin: str = Field(default="", max_length=15)
    template: str = Field(default="gst_tax", max_length=32)
    gst_enabled: bool = True
    currency: str = Field(default="INR", max_length=6)
    items: list[LineItemIn] = Field(min_length=1, max_length=100)


class PaymentIn(BaseModel):
    invoice_id: str = Field(min_length=1, max_length=64)
    amount: str = Field(max_length=24)
    payment_date: str = Field(max_length=10)
    method: str = Field(default="UPI", max_length=32)
    reference: str = Field(default="", max_length=100)
    notes: str = Field(default="", max_length=300)


@app.post("/api/auth/signup")
def signup(payload: AuthPayload, request: Request):
    client_host = request.client.host if request.client else "unknown"
    _enforce_rate_limit(f"signup:{client_host}")
    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Invalid email address")
    pw_hash, salt = hash_password(payload.password)
    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    token = new_token()
    ts = now_iso()
    exp = session_expiry_iso()
    try:
        with get_conn() as conn:
            conn.execute(
                "INSERT INTO users (id, full_name, email, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (user_id, (payload.full_name.strip() or email.split("@")[0]), email, pw_hash, salt, ts),
            )
            conn.execute(
                "INSERT INTO profiles (user_id, data_json, updated_at) VALUES (?, ?, ?)",
                (user_id, json.dumps(default_profile(email)), ts),
            )
            conn.execute(
                "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                (hash_session_token(token), user_id, ts, exp),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Email already registered")
    return {"token": token, "user_id": user_id, "email": email, "expires_at": exp}


@app.post("/api/auth/login")
def login(payload: LoginPayload, request: Request):
    client_host = request.client.host if request.client else "unknown"
    email = payload.email.strip().lower()
    _enforce_rate_limit(f"login:{client_host}")
    _enforce_rate_limit(f"login_acct:{email}")
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"], row["salt"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        token = new_token()
        ts = now_iso()
        exp = session_expiry_iso()
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (hash_session_token(token), row["id"], ts, exp),
        )
    return {"token": token, "user_id": row["id"], "email": email, "expires_at": exp}


@app.post("/api/auth/logout")
def logout(authorization: str | None = Header(default=None)):
    token = _extract_bearer(authorization)
    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (hash_session_token(token),))
    return {"ok": True}


@app.post("/api/invoices")
def create_invoice(payload: InvoiceIn, user_id: str = Depends(current_user_id)):
    if not is_valid_gstin(payload.customer_gstin):
        raise HTTPException(status_code=400, detail="Invalid customer GSTIN")
    if not _DATE_RE.match(payload.invoice_date) or not _DATE_RE.match(payload.due_date):
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format")
    if payload.template not in _ALLOWED_TEMPLATES:
        raise HTTPException(status_code=400, detail="Unsupported invoice template")
    if payload.currency not in _ALLOWED_CURRENCIES:
        raise HTTPException(status_code=400, detail="Unsupported currency")
    with get_conn() as conn:
        prof_row = conn.execute("SELECT data_json FROM profiles WHERE user_id = ?", (user_id,)).fetchone()
        biz = json.loads(prof_row["data_json"]) if prof_row else default_profile()
        try:
            totals = calculate_invoice(
                [item.model_dump() for item in payload.items],
                biz.get("state_code", "24"),
                payload.place_of_supply_code,
                payload.gst_enabled,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        inv_id = f"inv_{uuid.uuid4().hex[:12]}"
        record = {
            "id": inv_id,
            "invoice_number": payload.invoice_number.strip(),
            "invoice_date": payload.invoice_date,
            "due_date": payload.due_date,
            "place_of_supply_code": payload.place_of_supply_code,
            "template": payload.template,
            "currency": payload.currency,
            "business": biz,
            "customer": {
                "customer_id": payload.customer_id or "",
                "name": payload.customer_name.strip(),
                "billing_address": payload.customer_address.strip(),
                "phone": payload.customer_phone.strip(),
                "gstin": payload.customer_gstin.strip().upper(),
            },
            "totals": totals,
        }
        try:
            conn.execute(
                """INSERT INTO invoices
                (id, user_id, invoice_number, invoice_date, due_date, place_of_supply_code,
                 customer_id, customer_name, template, gst_enabled, currency, grand_total,
                 payload_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    inv_id, user_id, record["invoice_number"], payload.invoice_date, payload.due_date,
                    payload.place_of_supply_code, payload.customer_id, record["customer"]["name"],
                    payload.template, int(payload.gst_enabled), payload.currency, totals["grand_total"],
                    json.dumps(record), now_iso(), now_iso(),
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Invoice number already exists")
    return record


@app.get("/api/invoices")
def list_invoices(user_id: str = Depends(current_user_id)):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT payload_json FROM invoices WHERE user_id = ? ORDER BY invoice_date DESC LIMIT 500",
            (user_id,),
        ).fetchall()
    return [json.loads(r["payload_json"]) for r in rows]


@app.get("/api/invoices/{invoice_id}/pdf")
def invoice_pdf(invoice_id: str, user_id: str = Depends(current_user_id)):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json FROM invoices WHERE id = ? AND user_id = ?",
            (invoice_id, user_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Invoice not found")
        pay_rows = conn.execute(
            "SELECT amount FROM payments WHERE invoice_id = ? AND user_id = ?",
            (invoice_id, user_id),
        ).fetchall()
    inv = json.loads(row["payload_json"])
    paid_total = sum((Decimal(p["amount"]) for p in pay_rows), Decimal("0.00"))
    pdf_bytes = generate_invoice_pdf(inv, paid_total)
    safe_no = _safe_filename(inv.get("invoice_number", "invoice"), "invoice")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Invoice_{safe_no}.pdf"'},
    )


@app.post("/api/payments")
def add_payment(payload: PaymentIn, user_id: str = Depends(current_user_id)):
    amount = _parse_positive_amount(payload.amount)
    if not _DATE_RE.match(payload.payment_date):
        raise HTTPException(status_code=400, detail="Payment date must use YYYY-MM-DD format")
    if payload.method not in _ALLOWED_METHODS:
        raise HTTPException(status_code=400, detail="Unsupported payment method")
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        inv_row = conn.execute(
            "SELECT invoice_number, customer_name, grand_total FROM invoices WHERE id = ? AND user_id = ?",
            (payload.invoice_id, user_id),
        ).fetchone()
        if not inv_row:
            raise HTTPException(status_code=404, detail="Invoice not found")
        existing = conn.execute(
            "SELECT amount FROM payments WHERE invoice_id = ? AND user_id = ?",
            (payload.invoice_id, user_id),
        ).fetchall()
        already_paid = sum((Decimal(r["amount"]) for r in existing), Decimal("0.00"))
        if already_paid + amount > Decimal(inv_row["grand_total"]):
            raise HTTPException(status_code=400, detail="Payment exceeds outstanding balance")
        pid = f"pay_{uuid.uuid4().hex[:12]}"
        conn.execute(
            """INSERT INTO payments
            (id, user_id, invoice_id, invoice_number, customer_name, amount, payment_date, method, reference, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                pid, user_id, payload.invoice_id, inv_row["invoice_number"], inv_row["customer_name"],
                f"{amount:.2f}", payload.payment_date, payload.method, payload.reference.strip(), payload.notes.strip(), now_iso(),
            ),
        )
    return {"id": pid, "amount": f"{amount:.2f}"}


@app.get("/api/reports/monthly.csv")
def report_monthly(user_id: str = Depends(current_user_id)):
    with get_conn() as conn:
        inv_rows = conn.execute("SELECT payload_json FROM invoices WHERE user_id = ?", (user_id,)).fetchall()
        pay_rows = conn.execute("SELECT invoice_id, amount FROM payments WHERE user_id = ?", (user_id,)).fetchall()
    invoices = [json.loads(r["payload_json"]) for r in inv_rows]
    paid_map: dict[str, Decimal] = {}
    for p in pay_rows:
        paid_map[p["invoice_id"]] = paid_map.get(p["invoice_id"], Decimal("0")) + Decimal(p["amount"])
    return Response(
        content=monthly_revenue_csv(invoices, paid_map),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="monthly_revenue.csv"'},
    )


@app.get("/api/reports/gst.csv")
def report_gst(user_id: str = Depends(current_user_id)):
    with get_conn() as conn:
        inv_rows = conn.execute("SELECT payload_json FROM invoices WHERE user_id = ?", (user_id,)).fetchall()
    invoices = [json.loads(r["payload_json"]) for r in inv_rows]
    return Response(
        content=gst_summary_csv(invoices),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="gst_summary.csv"'},
    )
