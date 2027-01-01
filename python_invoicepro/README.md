# InvoicePro (Python Edition)

A complete Python implementation of **InvoicePro** featuring:
- **FastAPI** REST API with user-isolated sessions (`app.py`)
- **Salted `scrypt` password hashing** & parameterized **SQLite** database (`database.py`)
- **Decimal-safe INR arithmetic** & Indian Amount in Words (`money.py`)
- **Indian GST Calculation Engine** with Intra-State CGST/SGST vs Inter-State IGST, HSN summary, and round-off (`gst.py`)
- **ReportLab A4 PDF Generator** supporting GST Tax Invoices and Cash Memos (`pdf_generator.py`)
- **CSV Reports** with formula-injection protection (`reports.py`)

## Quick Start

```bash
cd python_invoicepro
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```

Then open interactive API docs at `http://localhost:8000/docs`.
