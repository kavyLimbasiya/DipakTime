import type { CSSProperties } from 'react';
import { Invoice, PaymentRecord } from '../types';
import {
  amountInWords,
  formatDateIN,
  formatMoney,
  formatPlainDecimal,
  splitRupeesPaise,
  toGujaratiDigits,
} from '../lib/money';
import { ClockEmblem } from './ClockEmblem';

import { PaperTone } from '../lib/pdf';

interface SheetProps {
  invoice: Invoice;
  payments: PaymentRecord[];
  paperTone?: PaperTone;
}

/**
 * Crisp vector-style recreation of the Dipak Time (Rajkot) Gujarati Cash Memo
 * matching the clean green rounded-box template provided by the user, with
 * authentic Gujarati spelling, live line items, optional GST rows, amount in
 * words, and explicit hex colors for reliable html2canvas PDF export.
 */
export function DipakCashMemoSheet({ invoice, payments }: SheetProps) {
  const grandSplit = splitRupeesPaise(invoice.totals.grandTotalPaise);
  const paidPaise = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = Math.max(0, invoice.totals.grandTotalPaise - paidPaise);
  const warrantyMonths = invoice.warrantyMonths?.trim() || '12';
  const gujaratiTermsRaw =
    invoice.gujaratiTerms?.trim() ||
    '(૧) વોરંટી માસ __MONTHS__ અંદર કશી ભાંગતુટ અથવા પાણી વગર ક્લોક બંધ પડશે તો રીપેર કરી આપીશુ.\n(૨) ભુલચુક લેવીદેવી.';
  const gujaratiTerms = gujaratiTermsRaw.replace(/__MONTHS__/g, warrantyMonths);

  // Format date with clean dashes matching printed bill pad (DD - MM - YYYY)
  const formattedDate = formatDateIN(invoice.invoiceDate).replace(/[/.]/g, ' - ');

  // Filter visually meaningful rows while keeping the bill blank-friendly on fresh draft
  const itemRows = invoice.totals.items.filter(
    (it) =>
      it.name.trim().length > 0 ||
      it.description.trim().length > 0 ||
      it.ratePaise > 0 ||
      it.taxablePaise > 0
  );

  // Subtle green halftone dot fill matching the template headers
  const green = '#15732e';
  const redInk = '#a61414';
  const halftoneStyle: CSSProperties = {
    backgroundColor: '#edf7ef',
    backgroundImage: 'radial-gradient(#9ad0a8 0.95px, transparent 0.95px)',
    backgroundSize: '4px 4px',
  };

  // Show optional GST / round-off summary rows neatly inside the lower end of the table columns
  const summaryLines: { label: string; paise: number; isSigned?: boolean }[] = [];
  if (invoice.gstEnabled && invoice.totals.totalTaxPaise > 0) {
    if (invoice.totals.supplyType === 'intra') {
      summaryLines.push({ label: 'CGST (Intra-State)', paise: invoice.totals.cgstTotalPaise });
      summaryLines.push({ label: 'SGST (Intra-State)', paise: invoice.totals.sgstTotalPaise });
    } else {
      summaryLines.push({ label: 'IGST (Inter-State)', paise: invoice.totals.igstTotalPaise });
    }
  }
  if (invoice.totals.roundOffPaise !== 0) {
    summaryLines.push({
      label: 'Round Off',
      paise: invoice.totals.roundOffPaise,
      isSigned: true,
    });
  }

  return (
    <div
      className="font-gujarati mx-auto w-full max-w-[680px] rounded-sm p-5 shadow-[0_10px_34px_rgba(20,20,20,0.08)] sm:p-6 print:max-w-none print:rounded-none print:p-3 print:shadow-none"
      style={{ backgroundColor: '#ffffff', color: green }}
    >
      <div className="space-y-2.5">
        {/* 1. UNIFIED TOP HEADER BOX */}
        <div
          className="overflow-hidden"
          style={{
            border: `2px solid ${green}`,
            borderRadius: '16px',
            backgroundColor: '#ffffff',
          }}
        >
          <div className="flex items-stretch">
            {/* Left Half: Jurisdiction + Dealers + Clock Emblem */}
            <div
              className="flex w-[49%] flex-col justify-between px-3 py-2"
              style={{ borderRight: `2px solid ${green}` }}
            >
              <div
                className="text-[11px] font-bold tracking-tight"
                style={{
                  color: green,
                  textDecoration: 'underline',
                  textUnderlineOffset: '2px',
                }}
              >
                {invoice.business.jurisdiction || 'Subject to Rajkot Jurisdiction'}
              </div>
              <div className="mt-1 flex items-center justify-between gap-1.5">
                <div className="flex-1 text-center font-bold leading-snug" style={{ color: green }}>
                  <div className="text-[13px]">• ડીલર •</div>
                  <div className="mt-0.5 text-[12.5px] whitespace-nowrap">• અજન્તા • ઓરપેટ</div>
                  <div className="text-[12.5px] whitespace-nowrap">• સોનાટા • ટાઈટન</div>
                </div>
                <div className="shrink-0">
                  <ClockEmblem className="h-[78px] w-[78px]" stroke={green} />
                </div>
              </div>
            </div>

            {/* Right Half: Bold Framed Gujarati Shop Name + Address */}
            <div className="flex w-[51%] flex-col justify-between">
              <div className="p-1.5 pb-0">
                <div
                  className="px-3 py-1 text-center"
                  style={{
                    border: `2px solid ${green}`,
                    borderRadius: '4px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <div
                    className="text-[32px] font-extrabold leading-[1.15] tracking-wide"
                    style={{ color: green }}
                  >
                    {invoice.business.gujaratiName || 'દિપક ટાઈમ'}
                  </div>
                </div>
              </div>
              <div
                className="px-2.5 py-2 text-center text-[12.5px] font-bold leading-[1.35]"
                style={{ color: green }}
              >
                <div>
                  {invoice.business.gujaratiAddress ||
                    'બેડીપરા, પારેવડી ચોક, સુભાષ સ્ટેચ્યુ સામે,'}
                </div>
                <div className="tabular-nums">
                  {invoice.business.gujaratiAddress?.includes('રાજકોટ')
                    ? `મો. ${toGujaratiDigits(invoice.business.phone || '98251 96533')}`
                    : `રાજકોટ-૩. મો. ${toGujaratiDigits(invoice.business.phone || '98251 96533')}`}
                  {invoice.business.gstin ? ` · GSTIN: ${invoice.business.gstin}` : ''}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. PILL BAR: INVOICE NO | CASH MEMO | DATE */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-1"
          style={{
            border: `2px solid ${green}`,
            borderRadius: '9999px',
            backgroundColor: '#ffffff',
          }}
        >
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            <span className="shrink-0 text-[13px] font-bold" style={{ color: green }}>
              ઈન્વોઈસ નં.
            </span>
            <span
              className="truncate font-mono text-[22px] font-bold leading-none tracking-wide tabular-nums"
              style={{ color: redInk }}
            >
              {invoice.invoiceNumber || '0001'}
            </span>
          </div>

          <div
            className="shrink-0 px-6 py-1 text-[17px] font-extrabold leading-tight"
            style={{
              ...halftoneStyle,
              border: `2px solid ${green}`,
              borderRadius: '9999px',
              color: green,
            }}
          >
            {invoice.gstEnabled && invoice.totals.totalTaxPaise > 0 ? 'ટેક્સ ઈન્વોઈસ' : 'કેશ મેમો'}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <span className="shrink-0 text-[13px] font-bold" style={{ color: green }}>
              તા.
            </span>
            <span
              className="whitespace-nowrap font-mono text-[13px] font-bold tracking-wide tabular-nums"
              style={{ color: green }}
            >
              {formattedDate}
            </span>
          </div>
        </div>

        {/* 3. CUSTOMER BOX (Two clean green ruled lines) */}
        <div
          className="px-4 py-3"
          style={{
            border: `2px solid ${green}`,
            borderRadius: '14px',
            backgroundColor: '#ffffff',
          }}
        >
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 text-[15px] font-bold" style={{ color: green }}>
              શ્રી,
            </span>
            <div
              className="flex min-w-0 flex-1 items-baseline justify-between gap-3 pb-0.5"
              style={{ borderBottom: `1.8px solid ${green}` }}
            >
              <span
                className="truncate text-[14px] font-semibold"
                style={{ color: '#0f172a', minHeight: '1.25rem' }}
              >
                {invoice.customer.name || '\u00A0'}
              </span>
              {invoice.customer.phone ? (
                <span
                  className="shrink-0 font-mono text-[12px] font-medium tabular-nums"
                  style={{ color: '#1e293b' }}
                >
                  મો. {invoice.customer.phone}
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-2.5 flex items-end justify-end pl-6">
            <div
              className="flex min-h-[18px] w-full items-end justify-end pb-0.5 text-[11px]"
              style={{ borderBottom: `1.8px solid ${green}`, color: green }}
            >
              {invoice.customer.gstin ? (
                <span className="font-mono font-semibold">GSTIN: {invoice.customer.gstin}</span>
              ) : (
                <span>&nbsp;</span>
              )}
            </div>
          </div>
        </div>

        {/* 4. FOUR SEPARATED ROUNDED TABLE COLUMNS */}
        <div className="space-y-1.5">
          {/* Header Row: 4 distinct rounded halftone boxes */}
          <div className="grid grid-cols-[minmax(0,1fr)_66px_78px_132px] gap-[6px]">
            <div
              className="flex items-center justify-center px-3 py-2 text-[14px] font-extrabold"
              style={{ ...halftoneStyle, border: `2px solid ${green}`, borderRadius: '10px', color: green }}
            >
              વિગત
            </div>
            <div
              className="flex items-center justify-center px-1.5 py-2 text-[14px] font-extrabold"
              style={{ ...halftoneStyle, border: `2px solid ${green}`, borderRadius: '10px', color: green }}
            >
              નંગ
            </div>
            <div
              className="flex items-center justify-center px-1.5 py-2 text-[14px] font-extrabold"
              style={{ ...halftoneStyle, border: `2px solid ${green}`, borderRadius: '10px', color: green }}
            >
              ભાવ
            </div>
            <div
              className="flex flex-col items-center justify-center px-2 py-1 text-[12.5px] font-extrabold leading-tight"
              style={{ ...halftoneStyle, border: `2px solid ${green}`, borderRadius: '10px', color: green }}
            >
              <div>રકમ</div>
              <div className="mt-0.5 flex w-full items-center justify-between px-1 text-[11.5px]">
                <span>રૂ.</span>
                <span>પૈ.</span>
              </div>
            </div>
          </div>

          {/* Body Area: 4 visually continuous tall rounded boxes with row-locked alignment */}
          <div
            className="flex min-h-[370px] flex-col"
            style={{ backgroundColor: '#ffffff' }}
          >
            {/* Dynamic Item Rows */}
            {itemRows.map((item, idx) => {
              const split = splitRupeesPaise(item.taxablePaise);
              const isFirst = idx === 0;
              const metaParts = [
                item.hsnSac ? `HSN: ${item.hsnSac}` : '',
                item.discountPaise > 0 ? `Disc: -${formatPlainDecimal(item.discountPaise)}` : '',
                invoice.gstEnabled
                  ? item.exempt
                    ? 'GST Exempt'
                    : `GST ${item.taxRate}%`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ');

              const rowBorderTop = isFirst ? `2px solid ${green}` : 'none';
              const rowRadiusTop = isFirst ? '10px' : '0px';
              const itemDivider = idx > 0 ? '1px solid #d4ebd9' : 'none';

              return (
                <div
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_66px_78px_132px] gap-[6px]"
                >
                  <div
                    className="px-3 py-2 text-[13px]"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: rowBorderTop,
                      borderTopLeftRadius: rowRadiusTop,
                      borderTopRightRadius: rowRadiusTop,
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div
                      className="font-semibold leading-snug"
                      style={{
                        color: '#0f172a',
                        borderTop: itemDivider,
                        paddingTop: idx > 0 ? '4px' : '0px',
                      }}
                    >
                      {item.name || 'Item'}
                    </div>
                    {item.description && (
                      <div className="text-[11px]" style={{ color: '#475569' }}>
                        {item.description}
                      </div>
                    )}
                    {metaParts && (
                      <div className="mt-0.5 text-[10px]" style={{ color: green }}>
                        {metaParts}
                      </div>
                    )}
                  </div>
                  <div
                    className="px-1.5 py-2 text-center font-mono text-[13px] font-medium tabular-nums"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: rowBorderTop,
                      borderTopLeftRadius: rowRadiusTop,
                      borderTopRightRadius: rowRadiusTop,
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div style={{ borderTop: itemDivider, paddingTop: idx > 0 ? '4px' : '0px' }}>
                      {item.quantity}
                    </div>
                  </div>
                  <div
                    className="px-2 py-2 text-right font-mono text-[13px] font-medium tabular-nums"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: rowBorderTop,
                      borderTopLeftRadius: rowRadiusTop,
                      borderTopRightRadius: rowRadiusTop,
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div style={{ borderTop: itemDivider, paddingTop: idx > 0 ? '4px' : '0px' }}>
                      {formatPlainDecimal(item.ratePaise)}
                    </div>
                  </div>
                  <div
                    className="flex font-mono text-[13px] font-semibold tabular-nums"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: rowBorderTop,
                      borderTopLeftRadius: rowRadiusTop,
                      borderTopRightRadius: rowRadiusTop,
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div className="flex-1 px-2 py-2 text-right">
                      <div style={{ borderTop: itemDivider, paddingTop: idx > 0 ? '4px' : '0px' }}>
                        {split.rupees}
                      </div>
                    </div>
                    <div
                      className="w-[42px] shrink-0 px-1 py-2 text-center"
                      style={{ borderLeft: '1px solid #cce7d2' }}
                    >
                      <div style={{ borderTop: itemDivider, paddingTop: idx > 0 ? '4px' : '0px' }}>
                        {split.paise}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Stretch Filler Row (clean open white columns matching printed pad) */}
            <div className="grid flex-1 grid-cols-[minmax(0,1fr)_66px_78px_132px] gap-[6px]">
              <div
                style={{
                  borderLeft: `2px solid ${green}`,
                  borderRight: `2px solid ${green}`,
                  borderTop: itemRows.length === 0 ? `2px solid ${green}` : 'none',
                  borderBottom: summaryLines.length === 0 ? `2px solid ${green}` : 'none',
                  borderTopLeftRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderTopRightRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderBottomLeftRadius: summaryLines.length === 0 ? '10px' : '0px',
                  borderBottomRightRadius: summaryLines.length === 0 ? '10px' : '0px',
                  backgroundColor: '#ffffff',
                }}
              />
              <div
                style={{
                  borderLeft: `2px solid ${green}`,
                  borderRight: `2px solid ${green}`,
                  borderTop: itemRows.length === 0 ? `2px solid ${green}` : 'none',
                  borderBottom: summaryLines.length === 0 ? `2px solid ${green}` : 'none',
                  borderTopLeftRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderTopRightRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderBottomLeftRadius: summaryLines.length === 0 ? '10px' : '0px',
                  borderBottomRightRadius: summaryLines.length === 0 ? '10px' : '0px',
                  backgroundColor: '#ffffff',
                }}
              />
              <div
                style={{
                  borderLeft: `2px solid ${green}`,
                  borderRight: `2px solid ${green}`,
                  borderTop: itemRows.length === 0 ? `2px solid ${green}` : 'none',
                  borderBottom: summaryLines.length === 0 ? `2px solid ${green}` : 'none',
                  borderTopLeftRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderTopRightRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderBottomLeftRadius: summaryLines.length === 0 ? '10px' : '0px',
                  borderBottomRightRadius: summaryLines.length === 0 ? '10px' : '0px',
                  backgroundColor: '#ffffff',
                }}
              />
              <div
                className="flex"
                style={{
                  borderLeft: `2px solid ${green}`,
                  borderRight: `2px solid ${green}`,
                  borderTop: itemRows.length === 0 ? `2px solid ${green}` : 'none',
                  borderBottom: summaryLines.length === 0 ? `2px solid ${green}` : 'none',
                  borderTopLeftRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderTopRightRadius: itemRows.length === 0 ? '10px' : '0px',
                  borderBottomLeftRadius: summaryLines.length === 0 ? '10px' : '0px',
                  borderBottomRightRadius: summaryLines.length === 0 ? '10px' : '0px',
                  backgroundColor: '#ffffff',
                }}
              >
                <div className="flex-1" />
                <div className="w-[42px] shrink-0" style={{ borderLeft: '1px solid #cce7d2' }} />
              </div>
            </div>

            {/* Optional GST & Round Off Lines at bottom of columns */}
            {summaryLines.map((line, i) => {
              const isLast = i === summaryLines.length - 1;
              const split = splitRupeesPaise(line.paise);
              return (
                <div
                  key={line.label}
                  className="grid grid-cols-[minmax(0,1fr)_66px_78px_132px] gap-[6px]"
                >
                  <div
                    className="px-3 py-1 text-right text-[11px] font-bold"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: '1px solid #d4ebd9',
                      borderBottom: isLast ? `2px solid ${green}` : 'none',
                      borderBottomLeftRadius: isLast ? '10px' : '0px',
                      borderBottomRightRadius: isLast ? '10px' : '0px',
                      color: green,
                      backgroundColor: '#f7fbf8',
                    }}
                  >
                    {line.label}
                  </div>
                  <div
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: '1px solid #d4ebd9',
                      borderBottom: isLast ? `2px solid ${green}` : 'none',
                      borderBottomLeftRadius: isLast ? '10px' : '0px',
                      borderBottomRightRadius: isLast ? '10px' : '0px',
                      backgroundColor: '#f7fbf8',
                    }}
                  />
                  <div
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: '1px solid #d4ebd9',
                      borderBottom: isLast ? `2px solid ${green}` : 'none',
                      borderBottomLeftRadius: isLast ? '10px' : '0px',
                      borderBottomRightRadius: isLast ? '10px' : '0px',
                      backgroundColor: '#f7fbf8',
                    }}
                  />
                  <div
                    className="flex font-mono text-[11.5px] font-semibold tabular-nums"
                    style={{
                      borderLeft: `2px solid ${green}`,
                      borderRight: `2px solid ${green}`,
                      borderTop: '1px solid #d4ebd9',
                      borderBottom: isLast ? `2px solid ${green}` : 'none',
                      borderBottomLeftRadius: isLast ? '10px' : '0px',
                      borderBottomRightRadius: isLast ? '10px' : '0px',
                      color: green,
                      backgroundColor: '#f7fbf8',
                    }}
                  >
                    {line.isSigned ? (
                      <div className="w-full px-2 py-1 text-right">
                        {formatPlainDecimal(line.paise)}
                      </div>
                    ) : (
                      <>
                        <div className="flex-1 px-2 py-1 text-right">{split.rupees}</div>
                        <div
                          className="w-[42px] shrink-0 px-1 py-1 text-center"
                          style={{ borderLeft: '1px solid #cce7d2' }}
                        >
                          {split.paise}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 5. AMOUNT IN WORDS + TOTAL BAR */}
        <div className="grid grid-cols-[minmax(0,1fr)_78px_132px] items-stretch gap-[6px]">
          <div
            className="flex flex-col justify-center px-3.5 py-2"
            style={{
              border: `2px solid ${green}`,
              borderRadius: '10px',
              backgroundColor: '#ffffff',
            }}
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="shrink-0 text-[13.5px] font-extrabold" style={{ color: green }}>
                અંકે રૂપિયા
              </span>
              {invoice.totals.grandTotalPaise > 0 && (
                <span className="text-[11.5px] font-semibold" style={{ color: '#0f172a' }}>
                  {amountInWords(invoice.totals.grandTotalPaise, invoice.currency)}
                </span>
              )}
            </div>
            {paidPaise > 0 && (
              <div
                className="mt-1 font-mono text-[10px] tabular-nums"
                style={{ color: green }}
              >
                Paid: {formatMoney(paidPaise, invoice.currency)} · Balance Due:{' '}
                {formatMoney(balancePaise, invoice.currency)}
              </div>
            )}
          </div>

          <div
            className="flex items-center justify-center px-2 py-2 text-[14.5px] font-extrabold"
            style={{
              ...halftoneStyle,
              border: `2px solid ${green}`,
              borderRadius: '10px',
              color: green,
            }}
          >
            ટોટલ
          </div>

          <div
            className="flex items-stretch font-mono text-[15px] font-bold tabular-nums"
            style={{
              border: `2px solid ${green}`,
              borderRadius: '10px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
            }}
          >
            <div className="flex flex-1 items-center justify-end px-2 py-2">
              {invoice.totals.grandTotalPaise > 0 ? grandSplit.rupees : ''}
            </div>
            <div
              className="flex w-[42px] shrink-0 items-center justify-center px-1 py-2 text-[13px]"
              style={{ borderLeft: '1px solid #cce7d2' }}
            >
              {invoice.totals.grandTotalPaise > 0 ? grandSplit.paise : ''}
            </div>
          </div>
        </div>

        {/* 6. WARRANTY TERMS & AUTHORISED SIGNATORY BOX */}
        <div
          className="flex flex-wrap items-end justify-between gap-4 px-4 py-3"
          style={{
            border: `2px solid ${green}`,
            borderRadius: '14px',
            backgroundColor: '#ffffff',
          }}
        >
          <div
            className="max-w-[70%] space-y-0.5 whitespace-pre-line text-[12px] font-bold leading-[1.55]"
            style={{ color: green }}
          >
            {gujaratiTerms}
          </div>
          <div className="ml-auto text-right">
            <div className="h-7" />
            <div className="text-[15px] font-extrabold" style={{ color: green }}>
              ફોર, {invoice.business.gujaratiName || 'દિપક ટાઈમ'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Clean Standard A4 GST Tax Invoice preview sheet (matches vector PDF layout).
 */
export function StandardGstInvoiceSheet({ invoice, payments }: SheetProps) {
  const paidPaise = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = Math.max(0, invoice.totals.grandTotalPaise - paidPaise);
  const isIntra = invoice.totals.supplyType === 'intra';

  return (
    <div className="mx-auto w-full max-w-[794px] rounded-sm border border-slate-200 bg-white p-8 text-slate-900 shadow-sm print:border-0 print:shadow-none">
      {/* Top green hairline */}
      <div className="mb-6 h-1.5 w-full rounded-sm bg-emerald-800" />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
        <div className="flex items-start gap-4">
          {invoice.business.logoDataUrl &&
          /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
            invoice.business.logoDataUrl
          ) ? (
            <img
              src={invoice.business.logoDataUrl}
              alt={invoice.business.name}
              className="h-14 w-14 rounded-lg border border-slate-200 object-contain p-1"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-emerald-900 font-display text-lg font-bold text-white">
              {(invoice.business.name || 'IP').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {invoice.business.name || 'Your Business'}
            </h2>
            {invoice.business.address && (
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-600">
                {invoice.business.address}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-600">
              {[invoice.business.phone ? `Ph: ${invoice.business.phone}` : '', invoice.business.email]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-700">
              {invoice.business.gstin ? `GSTIN: ${invoice.business.gstin} · ` : ''}
              State: {invoice.business.stateName} ({invoice.business.stateCode})
            </p>
          </div>
        </div>

        <div className="text-right">
          <div className="font-display text-2xl font-bold tracking-tight text-emerald-800">
            {invoice.gstEnabled ? 'TAX INVOICE' : 'INVOICE'}
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-slate-900 tabular-nums">
            #{invoice.invoiceNumber}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-slate-600 tabular-nums">
            <div>Date: {formatDateIN(invoice.invoiceDate)}</div>
            <div>Due Date: {formatDateIN(invoice.dueDate)}</div>
            <div>Terms: {invoice.paymentTerms || 'Due on Receipt'}</div>
          </div>
        </div>
      </div>

      {/* Bill To & Supply Details */}
      <div className="grid grid-cols-1 gap-6 py-5 sm:grid-cols-2">
        <div>
          <div className="text-[11px] font-semibold tracking-wider text-emerald-800">
            Bill To
          </div>
          <div className="mt-1 font-display text-base font-semibold text-slate-900">
            {invoice.customer.name || 'Customer'}
          </div>
          {invoice.customer.billingAddress && (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {invoice.customer.billingAddress}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-600">
            {[invoice.customer.phone ? `Ph: ${invoice.customer.phone}` : '', invoice.customer.email]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {invoice.customer.gstin && (
            <p className="mt-1 font-mono text-xs font-medium text-slate-800">
              GSTIN: {invoice.customer.gstin}
            </p>
          )}
        </div>
        <div className="sm:text-right">
          <div className="text-[11px] font-semibold tracking-wider text-emerald-800">
            Supply Details
          </div>
          <div className="mt-1 text-xs font-medium text-slate-900">
            Place of Supply: {invoice.placeOfSupplyName} ({invoice.placeOfSupplyCode})
          </div>
          {invoice.gstEnabled && (
            <div className="mt-1 text-xs text-slate-600">
              Tax Regime: {isIntra ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
            </div>
          )}
          {invoice.business.jurisdiction && (
            <div className="mt-1 text-xs text-slate-500">{invoice.business.jurisdiction}</div>
          )}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-emerald-800 text-white">
              <th className="w-8 px-2 py-2.5 text-center font-semibold">#</th>
              <th className="px-3 py-2.5 text-left font-semibold">Item & Description</th>
              <th className="px-2 py-2.5 text-center font-semibold">HSN/SAC</th>
              <th className="px-2 py-2.5 text-right font-semibold">Qty</th>
              <th className="px-2 py-2.5 text-right font-semibold">Rate</th>
              <th className="px-2 py-2.5 text-right font-semibold">Disc.</th>
              <th className="px-2 py-2.5 text-right font-semibold">Taxable</th>
              {invoice.gstEnabled && (
                <th className="px-2 py-2.5 text-center font-semibold">GST</th>
              )}
              <th className="px-3 py-2.5 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {invoice.totals.items.map((item, idx) => (
              <tr key={item.id}>
                <td className="px-2 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                  {idx + 1}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-slate-900">{item.name}</div>
                  {item.description && (
                    <div className="mt-0.5 text-[11px] text-slate-500">{item.description}</div>
                  )}
                </td>
                <td className="px-2 py-2.5 text-center font-mono text-slate-600 tabular-nums">
                  {item.hsnSac || '—'}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  {item.quantity} {item.unit}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  {formatPlainDecimal(item.ratePaise)}
                </td>
                <td className="px-2 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                  {item.discountPaise > 0
                    ? item.discountType === 'percent'
                      ? `${item.discountValue}%`
                      : formatPlainDecimal(item.discountPaise)
                    : '—'}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                  {formatPlainDecimal(item.taxablePaise)}
                </td>
                {invoice.gstEnabled && (
                  <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                    {item.exempt ? 'Exempt' : `${item.taxRate}%`}
                  </td>
                )}
                <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {formatPlainDecimal(item.lineTotalPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Words + Bank + Totals */}
      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-12">
        <div className="space-y-4 sm:col-span-7">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">Amount in Words</div>
            <div className="mt-1 text-xs font-semibold text-slate-900">
              {amountInWords(invoice.totals.grandTotalPaise, invoice.currency)}
            </div>
          </div>
          {(invoice.business.bankName ||
            invoice.business.bankAccountNumber ||
            invoice.business.upiId) && (
            <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-700">
              <div className="mb-1 font-semibold text-emerald-800">Bank & Payment Details</div>
              {invoice.business.bankAccountName && (
                <div>Account Name: {invoice.business.bankAccountName}</div>
              )}
              {invoice.business.bankName && (
                <div>
                  Bank: {invoice.business.bankName}
                  {invoice.business.bankBranch ? `, ${invoice.business.bankBranch}` : ''}
                </div>
              )}
              {invoice.business.bankAccountNumber && (
                <div className="font-mono tabular-nums">
                  A/C: {invoice.business.bankAccountNumber} · IFSC:{' '}
                  {invoice.business.bankIfsc || '—'}
                </div>
              )}
              {invoice.business.upiId && <div className="font-mono">UPI: {invoice.business.upiId}</div>}
            </div>
          )}
        </div>

        <div className="space-y-1.5 text-xs sm:col-span-5">
          <div className="flex justify-between text-slate-600">
            <span>Gross Subtotal</span>
            <span className="font-mono tabular-nums">
              {formatMoney(invoice.totals.grossSubtotalPaise, invoice.currency)}
            </span>
          </div>
          {invoice.totals.totalDiscountPaise > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-mono text-rose-700 tabular-nums">
                -{formatMoney(invoice.totals.totalDiscountPaise, invoice.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Taxable Amount</span>
            <span className="font-mono tabular-nums">
              {formatMoney(
                invoice.totals.taxableSubtotalPaise + invoice.totals.exemptSubtotalPaise,
                invoice.currency
              )}
            </span>
          </div>
          {invoice.gstEnabled && isIntra && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.totals.cgstTotalPaise, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.totals.sgstTotalPaise, invoice.currency)}
                </span>
              </div>
            </>
          )}
          {invoice.gstEnabled && !isIntra && (
            <div className="flex justify-between text-slate-600">
              <span>IGST</span>
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.totals.igstTotalPaise, invoice.currency)}
              </span>
            </div>
          )}
          {invoice.totals.roundOffPaise !== 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Round Off</span>
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.totals.roundOffPaise, invoice.currency)}
              </span>
            </div>
          )}
          <div className="mt-2 flex justify-between rounded-md bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-900">
            <span>Grand Total</span>
            <span className="font-mono tabular-nums">
              {formatMoney(invoice.totals.grandTotalPaise, invoice.currency)}
            </span>
          </div>
          {paidPaise > 0 && (
            <>
              <div className="flex justify-between pt-1 text-emerald-700">
                <span>Paid</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatMoney(paidPaise, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(balancePaise, invoice.currency)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* HSN / SAC Tax Summary Table */}
      {invoice.gstEnabled && invoice.totals.hsnSummary.length > 0 && (
        <div className="mt-6">
          <div className="mb-1.5 text-[11px] font-semibold text-emerald-800">
            GST Tax Breakdown (HSN / SAC Summary)
          </div>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="px-2.5 py-1.5 text-left font-semibold">HSN/SAC</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">Taxable Value</th>
                  {isIntra ? (
                    <>
                      <th className="px-2 py-1.5 text-center font-semibold">CGST %</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">CGST Amt</th>
                      <th className="px-2 py-1.5 text-center font-semibold">SGST %</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">SGST Amt</th>
                    </>
                  ) : (
                    <>
                      <th className="px-2 py-1.5 text-center font-semibold">IGST %</th>
                      <th className="px-2.5 py-1.5 text-right font-semibold">IGST Amt</th>
                    </>
                  )}
                  <th className="px-2.5 py-1.5 text-right font-semibold">Total Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                {invoice.totals.hsnSummary.map((row) => (
                  <tr key={`${row.hsnSac}-${row.taxRate}-${row.exempt}`}>
                    <td className="px-2.5 py-1.5">{row.hsnSac}</td>
                    <td className="px-2.5 py-1.5 text-right">
                      {formatPlainDecimal(row.taxablePaise)}
                    </td>
                    {isIntra ? (
                      <>
                        <td className="px-2 py-1.5 text-center">
                          {row.exempt ? 'Exempt' : `${row.cgstRate}%`}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          {formatPlainDecimal(row.cgstPaise)}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {row.exempt ? 'Exempt' : `${row.sgstRate}%`}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          {formatPlainDecimal(row.sgstPaise)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-1.5 text-center">
                          {row.exempt ? 'Exempt' : `${row.igstRate}%`}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          {formatPlainDecimal(row.igstPaise)}
                        </td>
                      </>
                    )}
                    <td className="px-2.5 py-1.5 text-right font-semibold">
                      {formatPlainDecimal(row.totalTaxPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Notes, Terms & Signature */}
      <div className="mt-7 flex flex-wrap items-end justify-between gap-6 border-t border-slate-200 pt-5">
        <div className="max-w-md space-y-2 text-xs text-slate-600">
          {invoice.notes && (
            <div>
              <span className="font-semibold text-slate-800">Notes: </span>
              {invoice.notes}
            </div>
          )}
          {invoice.terms && (
            <div className="whitespace-pre-line leading-relaxed">
              <div className="font-semibold text-slate-800">Terms & Conditions</div>
              {invoice.terms}
            </div>
          )}
        </div>
        <div className="min-w-[180px] text-center">
          <div className="text-xs font-semibold text-slate-900">
            For, {invoice.business.name || 'Authorized Signatory'}
          </div>
          <div className="mt-12 border-t border-slate-300 pt-1.5 text-[11px] text-slate-500">
            Authorised Signatory
          </div>
        </div>
      </div>
    </div>
  );
}
