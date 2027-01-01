import { Invoice, PaymentRecord } from '../types';
import { formatDateShort, formatMoney } from '../lib/money';
import { PaperTone } from '../lib/pdf';

interface MinimalInvoiceSheetProps {
  invoice: Invoice;
  payments?: PaymentRecord[];
  paperTone: PaperTone;
  taxPctOverride?: number;
}

/**
 * Monochrome editorial A4 invoice sheet matching the Dipak Time reference design,
 * supporting both crisp White and warm Cream paper tones.
 */
export function MinimalInvoiceSheet({
  invoice,
  payments = [],
  paperTone,
}: MinimalInvoiceSheetProps) {
  const paidPaise = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = Math.max(0, invoice.totals.grandTotalPaise - paidPaise);
  const isIntra = invoice.totals.supplyType === 'intra';
  const showGstBreakdown = invoice.gstEnabled && invoice.totals.totalTaxPaise > 0;
  const paperBg = paperTone === 'cream' ? 'bg-[#fbf7ee]' : 'bg-[#ffffff]';

  return (
    <div
      className={`mx-auto flex min-h-[680px] w-full max-w-[600px] flex-col rounded-[2px] px-9 py-10 text-[#141414] shadow-[0_8px_32px_rgba(20,20,20,0.08)] transition-colors duration-200 sm:px-11 sm:py-12 print:min-h-0 print:max-w-none print:shadow-none ${paperBg}`}
    >
      {/* Top Row: Invoice Number + INVOICE Display Word */}
      <div className="flex items-end justify-between gap-4 pb-3.5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#141414]">
            Invoice Number:
          </div>
          <div className="mt-0.5 font-mono text-[15px] font-medium tracking-tight text-[#141414] tabular-nums">
            #{invoice.invoiceNumber || '0001'}
          </div>
        </div>
        <div className="font-display text-[32px] font-extrabold leading-none tracking-[0.02em] text-[#111111] sm:text-[38px]">
          {showGstBreakdown ? 'TAX INVOICE' : 'INVOICE'}
        </div>
      </div>

      {/* Crisp black rule */}
      <div className="h-[1.5px] w-full bg-[#111111]" />

      {/* Business Name & Invoice Date */}
      <div className="mt-6 flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="font-display text-[15px] font-bold text-[#141414]">
            {invoice.business.name || 'Dipak Time'}
          </div>
          {invoice.business.address && (
            <div className="max-w-[260px] text-xs leading-relaxed text-[#6b6862]">
              {invoice.business.address}
            </div>
          )}
          {(invoice.business.phone || invoice.business.email) && (
            <div className="text-xs text-[#6b6862]">
              {[invoice.business.phone, invoice.business.email].filter(Boolean).join(' · ')}
            </div>
          )}
          {invoice.business.gstin && (
            <div className="font-mono text-[11px] text-[#52504b]">
              GSTIN: {invoice.business.gstin}
            </div>
          )}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#141414]">
            Invoice Date:
          </div>
          <div className="mt-0.5 text-[13px] font-medium text-[#6b6862] tabular-nums">
            {formatDateShort(invoice.invoiceDate)}
          </div>
        </div>
      </div>

      {/* Optional Customer Block */}
      {(invoice.customer.name ||
        invoice.customer.phone ||
        invoice.customer.billingAddress ||
        invoice.customer.gstin) && (
        <div className="mt-5 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6b6862]">
            Bill To:
          </div>
          {invoice.customer.name && (
            <div className="text-[13px] font-semibold text-[#141414]">
              {invoice.customer.name}
            </div>
          )}
          {invoice.customer.phone && (
            <div className="font-mono text-xs text-[#6b6862] tabular-nums">
              {invoice.customer.phone}
            </div>
          )}
          {invoice.customer.billingAddress && (
            <div className="max-w-[300px] text-xs text-[#6b6862]">
              {invoice.customer.billingAddress}
            </div>
          )}
          {invoice.customer.gstin && (
            <div className="font-mono text-[11px] text-[#52504b]">
              GSTIN: {invoice.customer.gstin}
            </div>
          )}
        </div>
      )}

      {/* Items Table */}
      <div className="mt-9">
        <div className="grid grid-cols-12 border-b-[1.5px] border-[#111111] pb-2 text-[10px] font-bold uppercase tracking-[0.06em] text-[#141414]">
          <div className="col-span-6">Item</div>
          <div className="col-span-2 text-right">Qty</div>
          <div className="col-span-2 text-right">Unit Price</div>
          <div className="col-span-2 text-right">Total</div>
        </div>

        <div className="divide-y divide-[#efece4] border-b-[1.5px] border-[#111111]">
          {invoice.totals.items.map((item) => {
            const isPlaceholder = !item.name.trim();
            return (
              <div
                key={item.id}
                className="grid grid-cols-12 items-baseline py-3 text-[13px] leading-snug"
              >
                <div className="col-span-6 pr-2">
                  <div className={isPlaceholder ? 'text-[#9e9b93]' : 'font-medium text-[#141414]'}>
                    {item.name.trim() || 'Item name'}
                  </div>
                  {item.description && (
                    <div className="mt-0.5 text-[11px] text-[#6b6862]">{item.description}</div>
                  )}
                  {item.hsnSac && (
                    <div className="mt-0.5 font-mono text-[10px] text-[#6b6862]">
                      HSN: {item.hsnSac}
                    </div>
                  )}
                </div>
                <div className="col-span-2 text-right font-mono text-[#141414] tabular-nums">
                  {item.quantity}
                </div>
                <div className="col-span-2 text-right font-mono text-[#141414] tabular-nums">
                  {formatMoney(item.ratePaise, invoice.currency, false)}
                </div>
                <div className="col-span-2 text-right font-mono font-medium text-[#141414] tabular-nums">
                  {formatMoney(item.taxablePaise, invoice.currency, false)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right-aligned Totals */}
      <div className="mt-4 flex justify-end">
        <div className="w-[215px] space-y-2 text-[12px]">
          <div className="flex items-center justify-between border-b border-[#111111] pb-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#141414]">
              Subtotal
            </span>
            <span className="font-mono font-semibold text-[#141414] tabular-nums">
              {formatMoney(invoice.totals.grossSubtotalPaise, invoice.currency, false)}
            </span>
          </div>

          {invoice.totals.totalDiscountPaise > 0 && (
            <div className="flex items-center justify-between text-[#6b6862]">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">
                Discount
              </span>
              <span className="font-mono tabular-nums">
                -{formatMoney(invoice.totals.totalDiscountPaise, invoice.currency, false)}
              </span>
            </div>
          )}

          {showGstBreakdown && isIntra && (
            <>
              <div className="flex items-center justify-between text-[#6b6862]">
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">CGST</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.totals.cgstTotalPaise, invoice.currency, true)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#6b6862]">
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">SGST</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(invoice.totals.sgstTotalPaise, invoice.currency, true)}
                </span>
              </div>
            </>
          )}

          {showGstBreakdown && !isIntra && (
            <div className="flex items-center justify-between text-[#6b6862]">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">IGST</span>
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.totals.igstTotalPaise, invoice.currency, true)}
              </span>
            </div>
          )}

          {invoice.totals.roundOffPaise !== 0 && (
            <div className="flex items-center justify-between text-[#6b6862]">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em]">
                Round Off
              </span>
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.totals.roundOffPaise, invoice.currency, true)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-0.5 text-[15px] font-bold text-[#141414]">
            <span>Total</span>
            <span className="font-mono tabular-nums">
              {formatMoney(
                invoice.totals.grandTotalPaise,
                invoice.currency,
                showGstBreakdown && invoice.totals.roundOffPaise === 0
              )}
            </span>
          </div>

          {paidPaise > 0 && (
            <div className="space-y-1 border-t border-[#e5e1d8] pt-2 text-[11px] text-[#52504b]">
              <div className="flex justify-between">
                <span>Paid</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(paidPaise, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[#141414]">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(balancePaise, invoice.currency)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Note / Guarantee */}
      {invoice.notes && (
        <div className="mt-8 whitespace-pre-line text-[13px] font-semibold text-[#141414]">
          {invoice.notes}
        </div>
      )}

      {/* Footer pushed cleanly to bottom of A4 sheet */}
      <div className="mt-auto pt-12">
        {(invoice.business.bankAccountNumber || invoice.business.upiId) && (
          <div className="mb-3 text-[11px] text-[#6b6862]">
            {[
              invoice.business.bankName ? `Bank: ${invoice.business.bankName}` : '',
              invoice.business.bankAccountNumber ? `A/C: ${invoice.business.bankAccountNumber}` : '',
              invoice.business.bankIfsc ? `IFSC: ${invoice.business.bankIfsc}` : '',
              invoice.business.upiId ? `UPI: ${invoice.business.upiId}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        <div className="border-t border-[#e5e1d8] pt-4 text-[12px] text-[#6b6862]">
          {invoice.terms?.trim() || 'Thank you for your business.'}
        </div>
      </div>
    </div>
  );
}
