# Security Summary

**Reviewed Files**: 22 (frontend source, config, and companion Python backend)
**Issues Resolved**: 12

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| PDF Markup Injection | `python_invoicepro/pdf_generator.py` | 13, 51–197 | Dynamic invoice, business, customer, bank, and terms strings were placed directly into ReportLab XML markup without escaping. | High | Fixed | Added `_esc()` using XML escaping (including quotes) and applied it to every dynamic field before rendering. |
| Download Header Injection | `python_invoicepro/app.py` | 76, 332 | Raw `invoice_number` values were inserted directly into the PDF `Content-Disposition` response header. | High | Fixed | Sanitized filenames via `_safe_filename()` allowlisting `[A-Za-z0-9_-]` and capping length to 64 characters. |
| Payment Race Condition & Numeric Crashes | `python_invoicepro/app.py`, `python_invoicepro/gst.py` | 81, 348, 36 | Concurrent payments could exceed an invoice balance, and `NaN`, `Infinity`, invalid text, or huge numbers could crash or corrupt calculations. | High | Fixed | Wrapped balance check and insert in `BEGIN IMMEDIATE`, added `_parse_positive_amount()`, and added `_safe_non_neg_decimal()` with finite and upper-bound checks. |
| Session & Auth Hardening | `python_invoicepro/database.py`, `python_invoicepro/app.py` | 17, 61, 117, 238 | Companion backend stored raw session tokens, had no token expiry or logout endpoint, no auth rate limiting, wildcard CORS risk, and no response security headers. | High | Fixed | Stored SHA-256 hashes of session tokens with 24-hour expiry, added `/api/auth/logout`, sliding-window rate limiting, explicit `ALLOWED_ORIGINS` (blocking `*`), security response headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `CSP`, `no-store` on `/api/*`), Pydantic size bounds, and `sqlite3.IntegrityError` handling. |
| Password Hashing & Randomness | `src/lib/storage.ts` | 104, 153 | Local accounts used single-pass SHA-256, non-constant-time hash comparison, `Math.random()` fallbacks, and distinct login error messages that could reveal registered emails. | Medium | Fixed | Upgraded to WebCrypto PBKDF2-SHA256 (100,000 iterations) with transparent legacy hash migration, constant-time comparison, crypto-only IDs/salts, and a unified login error message. |
| Unsafe JSON Backup Import | `src/lib/storage.ts`, `src/components/SettingsView.tsx` | 425, 443 | Imported workspace JSON backups lacked file size limits, prototype-key filtering, record validation, and image URL safety checks. | Medium | Fixed | Enforced a 5 MB upload cap, stripped `__proto__`/`constructor`/`prototype` keys, validated record shapes and counts, and allowed only base64 PNG/JPEG/WebP logos. |
| Unchecked Logo Data URLs | `src/components/InvoiceSheets.tsx`, `src/lib/pdf.ts` | 661, 323 | `invoice.business.logoDataUrl` was rendered without a strict raster base64 check and lacked `WEBP` format mapping during PDF export. | Medium | Fixed | Restricted accepted data URLs to base64 PNG, JPEG, or WebP and mapped WebP explicitly for PDF export. |
| Spreadsheet Formula Injection | `python_invoicepro/reports.py` | 1 | CSV neutralization missed leading tab (`\t`) and carriage return (`\r`) prefixes. | Medium | Fixed | Extended formula neutralization to also prefix cells starting with `\t` and `\r`. |
| CSV Download Filename | `src/lib/storage.ts` | 515 | Client-side CSV export filenames were not sanitized against special characters or overly long strings. | Low | Fixed | Restricted CSV export filenames to `[a-zA-Z0-9_-]` with an 80-character limit. |
| Referrer Policy | `index.html` | 1 | The HTML entry point lacked an explicit referrer policy meta tag. | Low | Fixed | Added `<meta name="referrer" content="strict-origin-when-cross-origin" />`. |
| Integer Bounds Clamping | `src/lib/money.ts` | 1 | Oversized money and quantity inputs could exceed safe integer bounds during paise/milli-quantity conversion. | Low | Fixed | Clamped `toPaise` to `99_999_999_999` and `toMilliQty` to `1_000_000_000`. |
| Phone Length Validation | `src/lib/whatsapp.ts` | 1 | WhatsApp phone normalization accepted unrealistically short or overlong digit strings. | Low | Fixed | Enforced standard international digit bounds (7–15 digits). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Audit | `package.json` / `bun.lock` | `bun audit` checked 322 packages and reported zero known vulnerabilities. |
| Hardcoded Secrets Scan | `src/`, `python_invoicepro/`, `index.html`, `vite.config.ts` | Regex scan found zero hardcoded API keys, tokens, or private keys. |
| Unsafe Browser Sinks | `src/` | No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`; external links use `rel="noopener noreferrer"`. |
| SQL Query Safety | `python_invoicepro/app.py`, `python_invoicepro/database.py` | All SQLite queries use parameterized placeholders (`?`) with `timeout=10.0`, `busy_timeout=5000`, and WAL mode. |
| Local-Only Scope | `src/lib/storage.ts` | Because cloud database setup was declined, accounts and invoices stay in browser `localStorage` for single-device use only. |

### Follow-Up Items Requiring External Configuration
| Area | Status | Action Needed |
|---|---|---|
| Static Hosting Headers | Needs Follow-Up | Configure `Strict-Transport-Security`, `Content-Security-Policy` (including `frame-ancestors`), and `X-Content-Type-Options: nosniff` at the hosting/CDN layer for the Vite SPA. |
| Production Backend Deployment | Needs Follow-Up | If deploying `python_invoicepro/`, set explicit `ALLOWED_ORIGINS`, replace the in-memory rate limiter with Redis for multi-worker setups, and run `pip-audit` against `requirements.txt` in an environment with Python packages installed. |
| Legacy SQLite Databases | Needs Follow-Up | Any SQLite database created before `sessions.expires_at` was added needs migration or recreation before starting the updated backend. |

## PoC Verification

### PDF Markup Injection in Companion Backend
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped XML Markup in PDF Generation |
| Impact | High |
| Affected File | `python_invoicepro/pdf_generator.py:13` |
| Test Scenario | `<font color="red">Tom & Jerry's</font>` passed into `_esc()` |

#### How It Was Fixed
Added `_esc()` using XML entity escaping including double and single quotes, and applied it to all dynamic fields before interpolating into ReportLab `Paragraph` markup.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted text containing `<font>`, quotes, and `&` enters `generate_invoice_pdf()` | Input enters PDF builder |
| 2 | `_esc()` at `python_invoicepro/pdf_generator.py:13-14` escapes `<`, `>`, `&`, `"`, and `'` | Markup tags neutralized |
| 3 | Output passed to `Paragraph(...)` (e.g., lines 51, 177, 196–197) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Direct unit execution of `_esc()` confirmed angle brackets, ampersands, and quotes are fully escaped (`&quot;`, `&#39;`, `&amp;`), preventing ReportLab XML injection. (Full PDF rendering was skipped because `reportlab` is not installed in this container.)

### Download Header Injection on PDF Export
#### Summary
| Field | Value |
|---|---|
| Issue Type | HTTP Response Header / Filename Injection |
| Impact | High |
| Affected File | `python_invoicepro/app.py:76` |
| Test Scenario | `INV/001\r\nSet-Cookie: bad=1` passed to `_safe_filename()` |

#### How It Was Fixed
Introduced `_safe_filename()` to replace any character outside `[A-Za-z0-9_-]` with `_`, trim underscores, cap length to 64 characters, and fall back to `"invoice"`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed invoice number with CR/LF and slashes reaches `invoice_pdf()` at line 332 | Enters filename sanitizer |
| 2 | `_safe_filename()` strips CR, LF, `/`, spaces, and quotes via `_SAFE_FILE_RE` | Control characters removed |
| 3 | Returned string interpolated into `Content-Disposition` at line 336 | **Handled Safely** |

#### Conclusion
**Fix Verified** - Direct unit execution confirmed `\r`, `\n`, `/`, and `"` are stripped and `"///"` falls back to `"invoice"`.

### Backup Import Prototype Pollution & Unsafe Logo URL
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe JSON Deserialization & Malicious Image URI |
| Impact | Medium |
| Affected File | `src/lib/storage.ts:425` |
| Test Scenario | JSON containing `{"__proto__":{"polluted":true},"profile":{"logoDataUrl":"data:image/svg+xml;base64,..."}}` and `"javascript:alert(1)"` |

#### How It Was Fixed
Added `stripUnsafeKeys()` to recursively drop `__proto__`, `constructor`, and `prototype` keys, enforced shape/count checks in `sanitizeImportedWorkspace()`, and filtered `logoDataUrl` with `SAFE_DATA_IMAGE_RE` allowing only base64 PNG/JPEG/WebP images.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted backup JSON enters `sanitizeImportedWorkspace()` at `src/lib/storage.ts:443` | Enters sanitizer |
| 2 | `stripUnsafeKeys()` drops `__proto__`, `constructor`, and `prototype` keys recursively | Prototype chain untouched |
| 3 | `SAFE_DATA_IMAGE_RE.test()` rejects `svg+xml` and `javascript:` URIs while keeping valid `image/png` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Executed via `npx tsx -e`; `({}).polluted` remained falsy, SVG and `javascript:` URLs were cleared to `""`, valid PNG URLs were preserved, and valid invoice/customer/payment records were retained.

### GST Calculation & CSV Formula Edge Cases
#### Summary
| Field | Value |
|---|---|
| Issue Type | Numeric Validation & Spreadsheet Formula Injection |
| Impact | High / Medium |
| Affected File | `python_invoicepro/gst.py:36`, `python_invoicepro/reports.py:1` |
| Test Scenario | Non-finite/oversized rates (`NaN`, `Infinity`, `-Infinity`, `abc`, `999999999999999`) and CSV cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` |

#### How It Was Fixed
Added `_safe_non_neg_decimal()` to reject non-numeric, non-finite, and out-of-range values with `ValueError`, and extended `_safe_csv_cell()` to neutralize leading `\t` and `\r` in addition to `=`, `+`, `-`, and `@`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed rates enter `calculate_invoice()` and hit `_safe_non_neg_decimal()` at `python_invoicepro/gst.py:36` | `ValueError` raised cleanly |
| 2 | Valid intra-state and inter-state 18% GST test cases run through `calculate_invoice()` | Correct `236.00` total with CGST/SGST or IGST split |
| 3 | Formula-prefixed strings pass through `reports._safe_csv_cell()` | Prefixed with single quote (`'`) |

#### Conclusion
**Fix Verified** - All invalid numeric inputs raised `ValueError`, valid GST totals matched expected values, and all six formula-injection prefixes were neutralized.

### Money Bounds & Phone Length Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Input Range & Format Validation |
| Impact | Low |
| Affected File | `src/lib/money.ts:1`, `src/lib/whatsapp.ts:1` |
| Test Scenario | Oversized values (`99999999999999999`, `999999999999`) and invalid phones (`123`, `1234567890123456789`) |

#### How It Was Fixed
Clamped `toPaise()` and `toMilliQty()` to safe upper bounds and restricted `normalizeWhatsAppPhone()` to E.164 digit lengths (7–15 digits).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Oversized money/qty strings enter `toPaise()` / `toMilliQty()` | Clamped safely within `99_999_999_999` / `1_000_000_000` |
| 2 | Out-of-range phone strings enter `normalizeWhatsAppPhone()` | Returns `""` |
| 3 | Valid Indian numbers (`9876543210`, `+91 98765 43210`) processed | Normalized to `919876543210` |

#### Conclusion
**Fix Verified** - Executed via `npx tsx -e` and passed all boundary and valid-input assertions.
