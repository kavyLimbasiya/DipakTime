import { useRef, useState } from 'react';
import {
  Copy,
  CreditCard,
  Download,
  Edit3,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { Invoice, InvoiceTemplate, PaymentRecord } from '../types';
import {
  downloadElementAsA4Pdf,
  downloadMinimalInvoicePdf,
} from '../lib/pdf';
import { getInvoicePaymentSummary } from '../lib/storage';
import { formatMoney } from '../lib/money';
import {
  buildWhatsAppUrl,
  canSharePdfFile,
  sharePdfFileViaSystem,
} from '../lib/whatsapp';
import { DipakCashMemoSheet } from './InvoiceSheets';
import { MinimalInvoiceSheet } from './MinimalInvoiceSheet';

interface InvoicePreviewModalProps {
  invoice: Invoice | null;
  payments: PaymentRecord[];
  onClose: () => void;
  onEdit: (invoice: Invoice) => void;
  onDuplicate: (invoice: Invoice) => void;
  onRecordPayment: (invoice: Invoice) => void;
  onSwitchTemplate: (invoiceId: string, template: InvoiceTemplate) => void;
}

export function InvoicePreviewModal({
  invoice,
  payments,
  onClose,
  onEdit,
  onDuplicate,
  onRecordPayment,
  onSwitchTemplate,
}: InvoicePreviewModalProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [lastPdfBlob, setLastPdfBlob] = useState<{ blob: Blob; fileName: string } | null>(null);
  const [error, setError] = useState('');

  if (!invoice) return null;

  const summary = getInvoicePaymentSummary(invoice, payments);
  const statusLabel =
    summary.status === 'paid'
      ? 'Paid'
      : summary.status === 'partial'
        ? 'Partially Paid'
        : summary.status === 'overdue'
          ? 'Overdue'
          : 'Unpaid';

  const safeNo = invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileBase = invoice.template === 'dipak_cash_memo' ? `CashMemo_${safeNo}` : `Invoice_${safeNo}`;
  const waUrl = buildWhatsAppUrl(invoice, fileBase);

  async function handleDownload() {
    if (!invoice) return;
    setError('');
    setDownloading(true);
    try {
      let blob: Blob;
      if (invoice.template === 'dipak_cash_memo' && sheetRef.current) {
        blob = await downloadElementAsA4Pdf(sheetRef.current, `${fileBase}.pdf`);
      } else {
        blob = downloadMinimalInvoicePdf(invoice, 'white', fileBase);
      }
      setLastPdfBlob({ blob, fileName: fileBase });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setDownloading(false);
    }
  }

  async function handleNativeShare() {
    if (!invoice || !lastPdfBlob) return;
    try {
      await sharePdfFileViaSystem(lastPdfBlob.blob, lastPdfBlob.fileName, invoice);
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#efece4] dark:bg-slate-950"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e1d8] bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#141414] dark:text-slate-100">
            <span className="font-mono tabular-nums">#{invoice.invoiceNumber}</span>
            <span className="text-[#c5c1b8]">·</span>
            <span className="text-[#5f5d57] dark:text-slate-400">{statusLabel}</span>
          </div>
          <div className="truncate text-xs text-[#6b6862] dark:text-slate-400 tabular-nums">
            {invoice.customer.name} · {formatMoney(invoice.totals.grandTotalPaise, 'INR')}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#e5e1d8] bg-[#f4f2ec] p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSwitchTemplate(invoice.id, 'dipak_cash_memo')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                invoice.template === 'dipak_cash_memo'
                  ? 'bg-white text-[#141414] shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-[#6b6862] dark:text-slate-400'
              }`}
            >
              Cash Memo
            </button>
            <button
              type="button"
              onClick={() => onSwitchTemplate(invoice.id, 'gst_tax')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                invoice.template === 'gst_tax'
                  ? 'bg-white text-[#141414] shadow-sm dark:bg-slate-950 dark:text-white'
                  : 'text-[#6b6862] dark:text-slate-400'
              }`}
            >
              Invoice
            </button>
          </div>

          {summary.balancePaise > 0 && (
            <button
              type="button"
              onClick={() => onRecordPayment(invoice)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3dfd6] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f7f5f0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Pay
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(invoice)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3dfd6] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f7f5f0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(invoice)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3dfd6] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f7f5f0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3dfd6] bg-white px-3 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#f7f5f0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#141414] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2a2a2a] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Exporting...' : 'Download PDF'}
          </button>
          {lastPdfBlob && canSharePdfFile(lastPdfBlob.blob, lastPdfBlob.fileName) ? (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Share via WhatsApp
            </button>
          ) : (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-lg p-1.5 text-[#5f5d57] hover:bg-[#f4f2ec] hover:text-[#141414] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 px-6 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div id="invoice-print-area" ref={sheetRef}>
          {invoice.template === 'dipak_cash_memo' ? (
            <DipakCashMemoSheet invoice={invoice} payments={payments} paperTone="white" />
          ) : (
            <MinimalInvoiceSheet
              invoice={invoice}
              payments={payments}
              paperTone="white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
