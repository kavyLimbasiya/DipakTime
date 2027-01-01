import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  BusinessProfile,
  Customer,
  Invoice,
  InvoiceItemInput,
  InvoiceTemplate,
} from '../types';
import {
  calculateInvoiceTotals,
  getStateName,
  VALID_GST_RATES,
} from '../lib/gst';
import {
  addDaysISO,
  formatMoney,
  todayISO,
} from '../lib/money';
import {
  downloadElementAsA4Pdf,
  downloadMinimalInvoicePdf,
  PaperTone,
  triggerBlobDownload,
} from '../lib/pdf';
import {
  buildWhatsAppUrl,
  canSharePdfFile,
  sharePdfFileViaSystem,
} from '../lib/whatsapp';
import {
  createId,
  generateUniqueInvoiceNumber,
  loadBuilderDraft,
  saveBuilderDraft,
} from '../lib/storage';
import { DipakCashMemoSheet } from './InvoiceSheets';
import { MinimalInvoiceSheet } from './MinimalInvoiceSheet';

interface SplitInvoiceBuilderProps {
  userId: string;
  profile: BusinessProfile;
  customers: Customer[];
  existingInvoices: Invoice[];
  editingInvoice: Invoice | null;
  paperTone: PaperTone;
  onSaveInvoice: (
    invoice: Invoice,
    newCustomer?: Customer,
    nextNum?: number,
    profilePatch?: Partial<BusinessProfile>
  ) => void;
  onResetEditing: () => void;
  triggerDownloadRef: React.MutableRefObject<(() => Promise<void>) | null>;
}

const PERMANENT_SHOP_NAME = 'Dipak Time';
const PERMANENT_GUJARATI_NAME = 'દિપક ટાઈમ';

function makeBlankItem(defaultTaxRate: number): InvoiceItemInput {
  return {
    id: createId('itm'),
    name: '',
    description: '',
    hsnSac: '',
    quantity: '1',
    unit: 'Nos',
    rate: '',
    discountType: 'percent',
    discountValue: '0',
    taxRate: defaultTaxRate,
    exempt: defaultTaxRate === 0,
  };
}

/**
 * Steps the trailing numeric sequence of an invoice number by delta (+1 / -1),
 * preserving any prefix and zero-padding (e.g. "0001" + 1 -> "0002").
 */
function stepInvoiceNumber(raw: string, delta: number): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) {
    const fallback = Math.max(1, 1 + delta);
    return String(fallback).padStart(4, '0');
  }
  const [, prefix, digits] = match;
  const width = Math.max(digits.length, 4);
  const nextVal = Math.max(1, parseInt(digits, 10) + delta);
  return `${prefix}${String(nextVal).padStart(width, '0')}`;
}

export function SplitInvoiceBuilder({
  userId,
  profile,
  customers,
  existingInvoices,
  editingInvoice,
  paperTone,
  onSaveInvoice,
  onResetEditing,
  triggerDownloadRef,
}: SplitInvoiceBuilderProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  const initialDraft = useMemo(
    () => (editingInvoice ? null : loadBuilderDraft(userId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, editingInvoice?.id]
  );

  const initialAuto = useMemo(
    () => generateUniqueInvoiceNumber(profile, existingInvoices),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, editingInvoice?.id]
  );

  const [draftId, setDraftId] = useState<string>(
    () => editingInvoice?.id ?? initialDraft?.draftId ?? createId('inv')
  );
  const [invoiceNumber, setInvoiceNumber] = useState(
    editingInvoice?.invoiceNumber ?? initialDraft?.invoiceNumber ?? initialAuto.invoiceNumber
  );
  const [invoiceDate, setInvoiceDate] = useState(
    editingInvoice?.invoiceDate ?? initialDraft?.invoiceDate ?? todayISO()
  );
  const [dueDate, setDueDate] = useState(
    editingInvoice?.dueDate ?? initialDraft?.dueDate ?? addDaysISO(todayISO(), 0)
  );
  const [customerId, setCustomerId] = useState(
    editingInvoice?.customer.customerId ?? initialDraft?.customerId ?? ''
  );
  const [customerName, setCustomerName] = useState(
    editingInvoice?.customer.name ?? initialDraft?.customerName ?? ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    editingInvoice?.customer.phone ?? initialDraft?.customerPhone ?? ''
  );
  const [customerGstin, setCustomerGstin] = useState(
    editingInvoice?.customer.gstin ?? initialDraft?.customerGstin ?? ''
  );
  const [items, setItems] = useState<InvoiceItemInput[]>(
    editingInvoice?.items.length
      ? editingInvoice.items
      : initialDraft?.items.length
        ? initialDraft.items
        : [makeBlankItem(profile.defaultTaxRate)]
  );
  const [globalTaxPct, setGlobalTaxPct] = useState<string>(() => {
    if (editingInvoice?.items.length) {
      return String(editingInvoice.items[0].exempt ? 0 : editingInvoice.items[0].taxRate);
    }
    if (initialDraft?.globalTaxPct !== undefined) {
      return initialDraft.globalTaxPct;
    }
    return String(profile.defaultTaxRate || 0);
  });
  const [note, setNote] = useState(
    editingInvoice?.notes ??
      (initialDraft?.note !== undefined
        ? initialDraft.note
        : profile.notes || 'No waterproof guarantee')
  );
  // Default right-side live preview directly to the Dipak Time Cash Memo
  const template: InvoiceTemplate = editingInvoice?.template ?? 'dipak_cash_memo';
  const bizStateCode = editingInvoice?.business.stateCode ?? profile.stateCode ?? '24';
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState(
    editingInvoice?.placeOfSupplyCode ??
      initialDraft?.placeOfSupplyCode ??
      profile.stateCode ??
      '24'
  );
  const [warrantyMonths, setWarrantyMonths] = useState(
    editingInvoice?.warrantyMonths ??
      initialDraft?.warrantyMonths ??
      profile.warrantyMonths ??
      '12'
  );

  const [fileNameInput, setFileNameInput] = useState(
    editingInvoice ? '' : initialDraft?.fileNameInput ?? ''
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [completedExport, setCompletedExport] = useState<{
    invoice: Invoice;
    fileName: string;
    blob: Blob | null;
  } | null>(null);

  // Auto-save active new-invoice draft so edits survive refresh, tab switches, and logout/login
  useEffect(() => {
    if (editingInvoice) return;
    saveBuilderDraft(userId, {
      draftId,
      invoiceNumber,
      invoiceDate,
      dueDate,
      customerId,
      customerName,
      customerPhone,
      customerGstin,
      items,
      globalTaxPct,
      note,
      placeOfSupplyCode,
      warrantyMonths,
      fileNameInput,
    });
  }, [
    userId,
    editingInvoice,
    draftId,
    invoiceNumber,
    invoiceDate,
    dueDate,
    customerId,
    customerName,
    customerPhone,
    customerGstin,
    items,
    globalTaxPct,
    note,
    placeOfSupplyCode,
    warrantyMonths,
    fileNameInput,
  ]);

  const defaultFileBase = useMemo(() => {
    const cleanNo = (invoiceNumber || '0001').trim().replace(/[^a-zA-Z0-9]+/g, '_');
    return `Dipak_Time_${cleanNo}`;
  }, [invoiceNumber]);

  const effectiveFileName = (fileNameInput.trim() || defaultFileBase).replace(/\.pdf$/i, '');

  const parsedTaxRate = useMemo(() => {
    const n = Number(globalTaxPct);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return VALID_GST_RATES.includes(n as (typeof VALID_GST_RATES)[number]) ? n : n;
  }, [globalTaxPct]);

  const totals = useMemo(() => {
    const mapped = items.map((it) => ({
      ...it,
      taxRate: parsedTaxRate,
      exempt: parsedTaxRate === 0 || it.exempt,
    }));
    return calculateInvoiceTotals(
      mapped,
      bizStateCode,
      placeOfSupplyCode,
      parsedTaxRate > 0
    );
  }, [items, parsedTaxRate, bizStateCode, placeOfSupplyCode]);

  const liveInvoice: Invoice = useMemo(
    () => ({
      id: draftId,
      invoiceNumber: invoiceNumber.trim() || '0001',
      invoiceDate,
      dueDate: dueDate || invoiceDate,
      placeOfSupplyCode,
      placeOfSupplyName: getStateName(placeOfSupplyCode),
      paymentTerms: 'Due on Receipt',
      template,
      gstEnabled: parsedTaxRate > 0,
      currency: 'INR',
      warrantyMonths,
      business: {
        name: PERMANENT_SHOP_NAME,
        gujaratiName: PERMANENT_GUJARATI_NAME,
        dealerBrands: profile.dealerBrands,
        dealerBrandsGujarati: profile.dealerBrandsGujarati || 'અજન્તા • ઓરપેટ • સોનાટા • ટાઈટન',
        jurisdiction: profile.jurisdiction || 'Subject to Rajkot Jurisdiction',
        logoDataUrl: '',
        address: (editingInvoice?.business.address ?? profile.address).trim(),
        gujaratiAddress: profile.gujaratiAddress,
        phone: (editingInvoice?.business.phone ?? profile.phone).trim(),
        email: (editingInvoice?.business.email ?? profile.email).trim(),
        gstin: (editingInvoice?.business.gstin ?? profile.gstin).trim().toUpperCase(),
        stateCode: bizStateCode,
        stateName: getStateName(bizStateCode),
        bankName: '',
        bankAccountName: PERMANENT_SHOP_NAME,
        bankAccountNumber: '',
        bankIfsc: '',
        bankBranch: '',
        upiId: '',
      },
      customer: {
        customerId,
        name: customerName.trim(),
        billingAddress: '',
        phone: customerPhone.trim(),
        email: '',
        gstin: customerGstin.trim().toUpperCase(),
        stateCode: placeOfSupplyCode,
        stateName: getStateName(placeOfSupplyCode),
      },
      items: items.map((it) => ({
        ...it,
        taxRate: parsedTaxRate,
        exempt: parsedTaxRate === 0,
      })),
      totals,
      notes: note.trim(),
      terms: profile.terms || 'Thank you for your business.',
      gujaratiTerms: profile.gujaratiTerms,
      createdAt: editingInvoice?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      draftId,
      invoiceNumber,
      invoiceDate,
      dueDate,
      placeOfSupplyCode,
      template,
      parsedTaxRate,
      warrantyMonths,
      profile,
      bizStateCode,
      customerId,
      customerName,
      customerPhone,
      customerGstin,
      items,
      totals,
      note,
      editingInvoice,
    ]
  );

  function updateItem(index: number, patch: Partial<InvoiceItemInput>) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  }

  function removeItem(index: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  function handleCustomerPick(id: string) {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
      setCustomerGstin(found.gstin);
      if (found.stateCode) setPlaceOfSupplyCode(found.stateCode);
    }
  }

  function advanceToNextDraft(currentNo: string) {
    onResetEditing();
    const nextNo = stepInvoiceNumber(currentNo, 1);
    setDraftId(createId('inv'));
    setInvoiceNumber(nextNo);
    setInvoiceDate(todayISO());
    setDueDate(todayISO());
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerGstin('');
    setItems([makeBlankItem(profile.defaultTaxRate)]);
    setFileNameInput('');
    return nextNo;
  }

  function handleNewInvoice() {
    onResetEditing();
    const next = generateUniqueInvoiceNumber(profile, existingInvoices);
    setDraftId(createId('inv'));
    setInvoiceNumber(next.invoiceNumber);
    setInvoiceDate(todayISO());
    setDueDate(todayISO());
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerGstin('');
    setItems([makeBlankItem(profile.defaultTaxRate)]);
    setFileNameInput('');
    setFeedback(null);
  }

  function persistCurrentInvoice(): { ok: boolean; savedNo: string; nextNo?: number } {
    const trimmedNo = invoiceNumber.trim() || '0001';
    const sanitizedInvoice: Invoice = {
      ...liveInvoice,
      invoiceNumber: trimmedNo,
      customer: {
        ...liveInvoice.customer,
        name: liveInvoice.customer.name || 'Walk-in Customer',
      },
      items: liveInvoice.items.map((it) => ({
        ...it,
        name: it.name.trim() || 'Item',
        rate: it.rate || '0',
      })),
    };

    const match = trimmedNo.match(/(\d+)$/);
    const numericSeq = match ? parseInt(match[1], 10) : NaN;
    const nextNum = Number.isFinite(numericSeq) && numericSeq > 0 ? numericSeq + 1 : undefined;

    let newCustomer: Customer | undefined;
    if (
      !customerId &&
      customerName.trim() &&
      !customers.some((c) => c.name.trim().toLowerCase() === customerName.trim().toLowerCase())
    ) {
      newCustomer = {
        id: createId('cust'),
        name: customerName.trim(),
        billingAddress: '',
        phone: customerPhone.trim(),
        email: '',
        gstin: customerGstin.trim().toUpperCase(),
        stateCode: placeOfSupplyCode,
        stateName: getStateName(placeOfSupplyCode),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setCustomerId(newCustomer.id);
      sanitizedInvoice.customer.customerId = newCustomer.id;
    }

    onSaveInvoice(sanitizedInvoice, newCustomer, nextNum, {
      warrantyMonths,
      notes: note.trim(),
      defaultTaxRate: parsedTaxRate,
    });
    return { ok: true, savedNo: trimmedNo, nextNo: nextNum };
  }

  async function handleDownloadPdf() {
    setFeedback(null);
    const saved = persistCurrentInvoice();
    if (!saved.ok) return;

    const currentFileName = effectiveFileName;
    const currentInvoiceSnapshot = { ...liveInvoice, invoiceNumber: saved.savedNo };

    setDownloading(true);
    try {
      let blob: Blob;
      if (template === 'dipak_cash_memo' && sheetRef.current) {
        blob = await downloadElementAsA4Pdf(sheetRef.current, `${currentFileName}.pdf`);
      } else {
        blob = downloadMinimalInvoicePdf(currentInvoiceSnapshot, 'white', currentFileName);
      }
      setCompletedExport({
        invoice: currentInvoiceSnapshot,
        fileName: currentFileName,
        blob,
      });
      const nextNo = advanceToNextDraft(saved.savedNo);
      setFeedback({
        type: 'ok',
        text: `Saved #${saved.savedNo} (${currentFileName}.pdf) · Next invoice: #${nextNo}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF export failed.',
      });
    } finally {
      setDownloading(false);
    }
  }

  // Expose download action to the top header button
  triggerDownloadRef.current = handleDownloadPdf;

  async function handleShareCompletedPdf() {
    if (!completedExport?.blob) return;
    try {
      await sharePdfFileViaSystem(
        completedExport.blob,
        completedExport.fileName,
        completedExport.invoice
      );
    } catch {
      // User dismissed share sheet
    }
  }

  function handlePrint() {
    setFeedback(null);
    const saved = persistCurrentInvoice();
    if (!saved.ok) return;
    const currentSnapshot = { ...liveInvoice, invoiceNumber: saved.savedNo };
    const currentFileName = effectiveFileName;
    window.print();
    setCompletedExport({
      invoice: currentSnapshot,
      fileName: currentFileName,
      blob: null,
    });
    const nextNo = advanceToNextDraft(saved.savedNo);
    setFeedback({
      type: 'ok',
      text: `Saved #${saved.savedNo} · Next invoice: #${nextNo}`,
    });
  }

  async function handleDoneSharePdf() {
    setFeedback(null);
    const saved = persistCurrentInvoice();
    if (!saved.ok) return;

    const currentFileName = effectiveFileName;
    const currentInvoiceSnapshot = { ...liveInvoice, invoiceNumber: saved.savedNo };

    setSharing(true);
    try {
      let blob: Blob;
      if (template === 'dipak_cash_memo' && sheetRef.current) {
        blob = await downloadElementAsA4Pdf(sheetRef.current, `${currentFileName}.pdf`, false);
      } else {
        blob = downloadMinimalInvoicePdf(currentInvoiceSnapshot, 'white', currentFileName, false);
      }

      setCompletedExport({
        invoice: currentInvoiceSnapshot,
        fileName: currentFileName,
        blob,
      });

      const canDirectShare = canSharePdfFile(blob, currentFileName);
      if (canDirectShare) {
        try {
          await sharePdfFileViaSystem(blob, currentFileName, currentInvoiceSnapshot);
          const nextNo = advanceToNextDraft(saved.savedNo);
          setFeedback({
            type: 'ok',
            text: `Shared #${saved.savedNo} (${currentFileName}.pdf) · Next invoice: #${nextNo}`,
          });
        } catch (shareErr) {
          const isAbort =
            shareErr instanceof DOMException && shareErr.name === 'AbortError';
          if (isAbort) {
            setFeedback({
              type: 'ok',
              text: `Saved #${saved.savedNo}. Tap below whenever you're ready to share ${currentFileName}.pdf.`,
            });
          } else {
            // Fall back to downloading the PDF if native share failed unexpectedly
            triggerBlobDownload(blob, currentFileName);
            const nextNo = advanceToNextDraft(saved.savedNo);
            setFeedback({
              type: 'ok',
              text: `Saved & downloaded #${saved.savedNo} (${currentFileName}.pdf) · Next invoice: #${nextNo}`,
            });
          }
        }
      } else {
        // Desktop browsers typically do not support direct PDF file sharing; download and offer WhatsApp link
        triggerBlobDownload(blob, currentFileName);
        const nextNo = advanceToNextDraft(saved.savedNo);
        setFeedback({
          type: 'ok',
          text: `Saved #${saved.savedNo} (${currentFileName}.pdf) · Ready to share · Next invoice: #${nextNo}`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not prepare PDF for sharing.',
      });
    } finally {
      setSharing(false);
    }
  }

  const inputCls =
    'w-full rounded-lg border border-[#e3dfd6] bg-white px-3 py-2 text-[13px] text-[#141414] placeholder:text-[#9c9991] transition-colors focus:border-[#141414] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
  const labelCls = 'mb-1 block text-[11px] font-medium text-[#5f5d57] dark:text-slate-400';

  return (
    <div className="mx-auto w-full max-w-[1190px] px-4 py-7 sm:px-6 sm:py-9">
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[410px_minmax(0,1fr)] lg:gap-8">
        {/* LEFT PANEL: Invoice Details Card */}
        <section className="rounded-xl border border-[#e5e1d8] bg-white p-5 shadow-[0_2px_12px_rgba(20,20,20,0.03)] dark:border-slate-800 dark:bg-slate-900">
          {/* Card Header */}
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#141414] dark:text-slate-100">
              Invoice Details
            </h2>
            <button
              type="button"
              onClick={handleNewInvoice}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5f5d57] transition-colors hover:text-[#141414] dark:text-slate-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Invoice
            </button>
          </div>

          {feedback && (
            <div
              className={`mb-4 rounded-lg px-3 py-2.5 text-xs ${
                feedback.type === 'err'
                  ? 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                  : 'border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
              }`}
            >
              <div>{feedback.text}</div>
              {feedback.type === 'ok' && completedExport && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {completedExport.blob &&
                  canSharePdfFile(completedExport.blob, completedExport.fileName) ? (
                    <button
                      type="button"
                      onClick={handleShareCompletedPdf}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#15803d]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Share PDF via WhatsApp
                    </button>
                  ) : null}
                  <a
                    href={buildWhatsAppUrl(completedExport.invoice, completedExport.fileName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#15803d]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Share via WhatsApp
                  </a>
                  <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    Attach {completedExport.fileName}.pdf in chat if needed.
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-4">
            {/* Invoice Number (typeable with - 1 + stepper) & Date */}
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-7">
                <label className={labelCls}>Invoice Number</label>
                <div className="flex overflow-hidden rounded-lg border border-[#e3dfd6] bg-white focus-within:border-[#141414] dark:border-slate-700 dark:bg-slate-950">
                  <button
                    type="button"
                    aria-label="Decrease invoice number"
                    onClick={() => setInvoiceNumber((n) => stepInvoiceNumber(n, -1))}
                    className="flex w-9 shrink-0 items-center justify-center border-r border-[#e3dfd6] bg-[#f7f5f0] text-[#141414] transition-colors hover:bg-[#efece4] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="0001"
                    className="w-full bg-transparent px-2 py-2 text-center font-mono text-[13px] font-semibold text-[#141414] tabular-nums focus:outline-none dark:text-slate-100"
                  />
                  <button
                    type="button"
                    aria-label="Increase invoice number"
                    onClick={() => setInvoiceNumber((n) => stepInvoiceNumber(n, 1))}
                    className="flex w-9 shrink-0 items-center justify-center border-l border-[#e3dfd6] bg-[#f7f5f0] text-[#141414] transition-colors hover:bg-[#efece4] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="col-span-5">
                <label className={labelCls}>Date</label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className={`${inputCls} px-2.5 tabular-nums`}
                />
              </div>
            </div>

            {/* Customer (Optional) — Name & Phone only */}
            <div className="border-t border-[#efece4] pt-4 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#141414] dark:text-slate-200">
                  Customer (Optional)
                </span>
                {customers.length > 0 && (
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerPick(e.target.value)}
                    className="rounded border border-[#e3dfd6] bg-[#f8f7f3] px-1.5 py-0.5 text-[11px] text-[#5f5d57] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <option value="">Saved...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name"
                  className={inputCls}
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone number"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Items */}
            <div className="border-t border-[#efece4] pt-4 dark:border-slate-800">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#141414] dark:text-slate-200">
                  Items
                </span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, makeBlankItem(parsedTaxRate)])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#141414] hover:opacity-70 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </button>
              </div>

              <div className="space-y-2.5">
                {items.map((item, idx) => {
                  const computed = totals.items[idx];
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-[#e5e1d8] bg-[#fcfbf9] p-3 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          placeholder="Item name (e.g. Wall Clock)"
                          className={inputCls}
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          disabled={items.length <= 1}
                          aria-label="Remove item"
                          className="rounded-md p-2 text-[#b0ada5] transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                        <div>
                          <label className="mb-1 block text-[10px] font-medium text-[#75726b] dark:text-slate-400">
                            Quantity
                          </label>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={item.quantity}
                            onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-medium text-[#75726b] dark:text-slate-400">
                            Unit Price (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.rate}
                            placeholder="0"
                            onChange={(e) => updateItem(idx, { rate: e.target.value })}
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-medium text-[#75726b] dark:text-slate-400">
                            Total
                          </label>
                          <div className="flex h-[37px] items-center justify-end rounded-lg border border-[#e3dfd6] bg-[#f4f2ec] px-3 font-mono text-[13px] font-semibold text-[#141414] tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                            {formatMoney(computed?.taxablePaise ?? 0, 'INR', false)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tax (%) & Warranty Months */}
            <div className="grid grid-cols-2 gap-3 border-t border-[#efece4] pt-4 dark:border-slate-800">
              <div>
                <label className={labelCls}>Tax (%)</label>
                <input
                  type="number"
                  min="0"
                  max="28"
                  step="1"
                  value={globalTaxPct}
                  onChange={(e) => setGlobalTaxPct(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Warranty (Months)</label>
                <input
                  type="text"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  placeholder="12"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Note / Guarantee */}
            <div>
              <label className={labelCls}>Note / Guarantee</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="No waterproof guarantee"
                className={inputCls}
              />
            </div>

            {/* PDF File Name */}
            <div className="border-t border-[#efece4] pt-4 dark:border-slate-800">
              <label className={labelCls}>PDF File Name</label>
              <div className="flex overflow-hidden rounded-lg border border-[#e3dfd6] focus-within:border-[#141414] dark:border-slate-700">
                <input
                  type="text"
                  value={fileNameInput}
                  onChange={(e) => setFileNameInput(e.target.value)}
                  placeholder={defaultFileBase}
                  className="w-full bg-white px-3 py-2 font-mono text-[12px] text-[#141414] placeholder:text-[#9c9991] focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                />
                <span className="flex items-center border-l border-[#e3dfd6] bg-[#f4f2ec] px-3 font-mono text-xs text-[#6b6862] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  .pdf
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[10px] text-[#8a867e]">
                Saves as: {effectiveFileName}.pdf
              </div>
            </div>

            {/* Bottom action buttons */}
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloading || sharing}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#141414] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <Download className="h-4 w-4" />
                  {downloading ? 'Saving...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={downloading || sharing}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#e3dfd6] bg-white px-4 py-2.5 text-[13px] font-medium text-[#141414] transition-colors hover:bg-[#f7f5f0] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Printer className="h-4 w-4" />
                  Print
                </button>
              </div>
              <button
                type="button"
                onClick={handleDoneSharePdf}
                disabled={downloading || sharing}
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#16a34a] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#15803d] disabled:opacity-60"
              >
                <Share2 className="h-4 w-4" />
                {sharing ? 'Preparing PDF...' : 'Done'}
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Live Dipak Time Cash Memo (from attached photo) */}
        <div className="min-w-0 lg:sticky lg:top-[84px]">
          <div id="invoice-print-area" ref={sheetRef}>
            {template === 'dipak_cash_memo' ? (
              <DipakCashMemoSheet
                invoice={liveInvoice}
                payments={[]}
                paperTone={paperTone}
              />
            ) : (
              <MinimalInvoiceSheet
                invoice={liveInvoice}
                paperTone={paperTone}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
