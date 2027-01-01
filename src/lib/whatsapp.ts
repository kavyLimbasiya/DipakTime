import { Invoice } from '../types';
import { formatDateIN, formatMoney } from './money';

/** Normalize Indian phone numbers to E.164 digits without leading '+' for wa.me links. */
export function normalizeWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length < 7 || digits.length > 15) return '';
  return digits;
}

export function buildInvoiceWhatsAppText(invoice: Invoice, pdfFileName?: string): string {
  const lines: string[] = [
    `*Dipak Time (દિપક ટાઈમ)*`,
    `Invoice #${invoice.invoiceNumber} · Date: ${formatDateIN(invoice.invoiceDate)}`,
  ];

  if (invoice.customer.name && invoice.customer.name !== 'Walk-in Customer') {
    lines.push(`Customer: ${invoice.customer.name}`);
  }

  const validItems = invoice.totals.items.filter((it) => it.name.trim() || it.taxablePaise > 0);
  if (validItems.length > 0) {
    lines.push('');
    lines.push('*Items:*');
    for (const it of validItems) {
      const label = it.name.trim() || 'Item';
      lines.push(`- ${label} (${it.quantity} × ${formatMoney(it.ratePaise, 'INR', false)}) = ${formatMoney(it.taxablePaise, 'INR', false)}`);
    }
  }

  lines.push('');
  if (invoice.gstEnabled && invoice.totals.totalTaxPaise > 0) {
    lines.push(`Tax (GST): ${formatMoney(invoice.totals.totalTaxPaise, 'INR')}`);
  }
  lines.push(`*Total: ${formatMoney(invoice.totals.grandTotalPaise, 'INR', false)}*`);

  if (invoice.notes) {
    lines.push(`Note: ${invoice.notes}`);
  }
  if (pdfFileName) {
    lines.push(`(PDF saved: ${pdfFileName}.pdf)`);
  }
  lines.push('Thank you for shopping with Dipak Time!');
  return lines.join('\n');
}

export function buildWhatsAppUrl(invoice: Invoice, pdfFileName?: string): string {
  const phoneDigits = normalizeWhatsAppPhone(invoice.customer.phone);
  const encoded = encodeURIComponent(buildInvoiceWhatsAppText(invoice, pdfFileName));
  return phoneDigits ? `https://wa.me/${phoneDigits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function canSharePdfFile(blob: Blob, fileName: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;
  try {
    const file = new File([blob], `${fileName.replace(/\.pdf$/i, '')}.pdf`, {
      type: 'application/pdf',
    });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function sharePdfFileViaSystem(
  blob: Blob,
  fileName: string,
  invoice: Invoice
): Promise<boolean> {
  if (!canSharePdfFile(blob, fileName)) return false;
  const file = new File([blob], `${fileName.replace(/\.pdf$/i, '')}.pdf`, {
    type: 'application/pdf',
  });
  await navigator.share({
    title: `Dipak Time Invoice #${invoice.invoiceNumber}`,
    text: buildInvoiceWhatsAppText(invoice, fileName),
    files: [file],
  });
  return true;
}
