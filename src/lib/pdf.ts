import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { Invoice, PaymentRecord } from '../types';
import { amountInWords, formatDateIN, formatDateShort, formatPlainDecimal } from './money';

export type PaperTone = 'white' | 'cream';

export function sanitizePdfFilename(raw: string): string {
  const base = raw
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9_\- ]/g, '_')
    .replace(/\s+/g, '_');
  return `${base || 'Invoice'}.pdf`;
}

export function triggerBlobDownload(blob: Blob, rawFileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizePdfFilename(rawFileName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates the minimalist editorial A4 Invoice PDF matching the Dipak Time UI,
 * with White or Cream paper tone, crisp black hairline dividers, optional GST breakdown,
 * note/guarantee line, and custom PDF filename.
 */
export function downloadMinimalInvoicePdf(
  invoice: Invoice,
  paperTone: PaperTone = 'white',
  customFileName?: string,
  autoDownload = true
): Blob {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  const ink: [number, number, number] = [20, 20, 20];
  const muted: [number, number, number] = [100, 100, 96];
  const softLine: [number, number, number] = [228, 226, 220];

  if (paperTone === 'cream') {
    doc.setFillColor(251, 247, 238);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  }

  let y = 22;

  // Top Header Row: INVOICE NUMBER | INVOICE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text('INVOICE NUMBER:', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...ink);
  doc.text(`#${invoice.invoiceNumber}`, margin, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...ink);
  doc.text(invoice.gstEnabled && invoice.totals.totalTaxPaise > 0 ? 'TAX INVOICE' : 'INVOICE', pageWidth - margin, y + 6, {
    align: 'right',
  });

  y += 12;
  doc.setDrawColor(...ink);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 11;

  // Business Name & Invoice Date
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...ink);
  doc.text(invoice.business.name || 'Dipak Time', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text('INVOICE DATE:', pageWidth - margin, y - 3, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...muted);
  doc.text(formatDateShort(invoice.invoiceDate), pageWidth - margin, y + 2.5, { align: 'right' });

  let leftY = y + 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...muted);
  if (invoice.business.address) {
    const aLines = doc.splitTextToSize(invoice.business.address, 95);
    doc.text(aLines, margin, leftY);
    leftY += aLines.length * 4;
  }
  const bizContact = [invoice.business.phone, invoice.business.email].filter(Boolean).join('  ·  ');
  if (bizContact) {
    doc.text(bizContact, margin, leftY);
    leftY += 4;
  }
  if (invoice.business.gstin) {
    doc.text(`GSTIN: ${invoice.business.gstin}`, margin, leftY);
    leftY += 4;
  }

  // Optional customer block
  if (invoice.customer.name) {
    leftY += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...muted);
    doc.text('BILL TO:', margin, leftY);
    leftY += 4.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...ink);
    doc.text(invoice.customer.name, margin, leftY);
    leftY += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...muted);
    if (invoice.customer.phone) {
      doc.text(invoice.customer.phone, margin, leftY);
      leftY += 4;
    }
    if (invoice.customer.billingAddress) {
      const cLines = doc.splitTextToSize(invoice.customer.billingAddress, 95);
      doc.text(cLines, margin, leftY);
      leftY += cLines.length * 4;
    }
    if (invoice.customer.gstin) {
      doc.text(`GSTIN: ${invoice.customer.gstin}`, margin, leftY);
      leftY += 4;
    }
  }

  y = Math.max(leftY + 10, y + 20);

  // Minimalist Items Table
  const itemRows = invoice.totals.items.map((item) => {
    const label = item.name?.trim() || 'Item name';
    const sub = item.description ? `\n${item.description}` : '';
    const extra = item.hsnSac ? ` (HSN: ${item.hsnSac})` : '';
    return [
      `${label}${extra}${sub}`,
      String(item.quantity),
      pdfMoney(item.ratePaise, invoice.currency),
      pdfMoney(item.taxablePaise, invoice.currency),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['ITEM', 'QTY', 'UNIT PRICE', 'TOTAL']],
    body: itemRows,
    theme: 'plain',
    headStyles: {
      fontSize: 8.5,
      fontStyle: 'bold',
      textColor: ink,
      cellPadding: { top: 2.5, bottom: 3.5, left: 0, right: 0 },
    },
    bodyStyles: {
      fontSize: 9.5,
      textColor: ink,
      cellPadding: { top: 4, bottom: 4, left: 0, right: 0 },
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.52 },
      1: { cellWidth: contentWidth * 0.14, halign: 'right' },
      2: { cellWidth: contentWidth * 0.17, halign: 'right' },
      3: { cellWidth: contentWidth * 0.17, halign: 'right' },
    },
    didDrawCell(hookData) {
      if (hookData.section === 'head') {
        doc.setDrawColor(...ink);
        doc.setLineWidth(0.35);
        doc.line(
          hookData.cell.x,
          hookData.cell.y + hookData.cell.height,
          hookData.cell.x + hookData.cell.width,
          hookData.cell.y + hookData.cell.height
        );
      }
      if (hookData.section === 'body' && hookData.row.index === itemRows.length - 1) {
        doc.setDrawColor(...ink);
        doc.setLineWidth(0.35);
        doc.line(
          hookData.cell.x,
          hookData.cell.y + hookData.cell.height,
          hookData.cell.x + hookData.cell.width,
          hookData.cell.y + hookData.cell.height
        );
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 25) + 6;

  // Totals right aligned
  const totX = pageWidth - margin - 68;
  const drawTotRow = (label: string, val: string, bold = false, size = 9) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...ink);
    doc.text(label, totX, y);
    doc.text(val, pageWidth - margin, y, { align: 'right' });
    y += 5.5;
  };

  drawTotRow('SUBTOTAL', pdfMoney(invoice.totals.grossSubtotalPaise, invoice.currency), true, 8);
  if (invoice.totals.totalDiscountPaise > 0) {
    drawTotRow('DISCOUNT', `-${pdfMoney(invoice.totals.totalDiscountPaise, invoice.currency)}`, false, 8);
  }
  if (invoice.gstEnabled && invoice.totals.totalTaxPaise > 0) {
    if (invoice.totals.supplyType === 'intra') {
      drawTotRow('CGST', pdfMoney(invoice.totals.cgstTotalPaise, invoice.currency), false, 8);
      drawTotRow('SGST', pdfMoney(invoice.totals.sgstTotalPaise, invoice.currency), false, 8);
    } else {
      drawTotRow('IGST', pdfMoney(invoice.totals.igstTotalPaise, invoice.currency), false, 8);
    }
  }
  if (invoice.totals.roundOffPaise !== 0) {
    drawTotRow('ROUND OFF', pdfMoney(invoice.totals.roundOffPaise, invoice.currency), false, 8);
  }
  doc.setDrawColor(...ink);
  doc.setLineWidth(0.35);
  doc.line(totX, y - 3.2, pageWidth - margin, y - 3.2);
  y += 2;
  drawTotRow('Total', pdfMoney(invoice.totals.grandTotalPaise, invoice.currency), true, 11.5);

  // Guarantee / Note
  if (invoice.notes) {
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...ink);
    const nLines = doc.splitTextToSize(invoice.notes, contentWidth);
    doc.text(nLines, margin, y);
  }

  // Optional Bank details near bottom
  const footerLineY = pageHeight - 28;
  if (invoice.business.bankAccountNumber || invoice.business.upiId) {
    let bankY = footerLineY - 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    const bits = [
      invoice.business.bankName ? `Bank: ${invoice.business.bankName}` : '',
      invoice.business.bankAccountNumber ? `A/C: ${invoice.business.bankAccountNumber}` : '',
      invoice.business.bankIfsc ? `IFSC: ${invoice.business.bankIfsc}` : '',
      invoice.business.upiId ? `UPI: ${invoice.business.upiId}` : '',
    ].filter(Boolean);
    doc.text(bits.join('  ·  '), margin, bankY);
  }

  // Bottom hairline & thank you
  doc.setDrawColor(...softLine);
  doc.setLineWidth(0.3);
  doc.line(margin, footerLineY, pageWidth - margin, footerLineY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  doc.text('Thank you for your business.', margin, footerLineY + 7);

  const filename = sanitizePdfFilename(
    customFileName || `${invoice.business.name || 'Dipak_Time'}_${invoice.invoiceNumber}`
  );
  const blob = doc.output('blob');
  if (autoDownload) {
    doc.save(filename);
  }
  return blob;
}

function currencyPrefix(code: Invoice['currency']): string {
  // jsPDF standard Helvetica lacks the Unicode ₹ glyph; use ASCII "Rs." for clean vector PDFs
  switch (code) {
    case 'INR':
      return 'Rs. ';
    case 'USD':
      return '$';
    case 'EUR':
      return 'EUR ';
    case 'GBP':
      return 'GBP ';
  }
}

function pdfMoney(paise: number, code: Invoice['currency']): string {
  const negative = paise < 0;
  const val = Math.abs(Math.round(paise)) / 100;
  const formatted = new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
  return `${negative ? '-' : ''}${currencyPrefix(code)}${formatted}`;
}

/**
 * Generates a crisp A4 vector GST Tax Invoice PDF using jsPDF + jspdf-autotable.
 */
export function downloadGstInvoicePdf(
  invoice: Invoice,
  payments: PaymentRecord[] = []
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const brandGreen: [number, number, number] = [21, 101, 61];
  const slateDark: [number, number, number] = [15, 23, 42];
  const slateMuted: [number, number, number] = [71, 85, 105];
  const lineGray: [number, number, number] = [203, 213, 225];

  // Outer border accent bar
  doc.setFillColor(...brandGreen);
  doc.rect(margin, margin, contentWidth, 1.8, 'F');

  let y = margin + 8;

  // Business Logo (if uploaded as safe PNG/JPEG/WebP data URL)
  let textStartX = margin;
  if (
    invoice.business.logoDataUrl &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(invoice.business.logoDataUrl)
  ) {
    try {
      const format = invoice.business.logoDataUrl.includes('image/png')
        ? 'PNG'
        : invoice.business.logoDataUrl.includes('image/webp')
          ? 'WEBP'
          : 'JPEG';
      doc.addImage(invoice.business.logoDataUrl, format, margin, y - 3, 20, 20);
      textStartX = margin + 24;
    } catch {
      textStartX = margin;
    }
  }

  // Left: Business Info
  doc.setTextColor(...slateDark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(invoice.business.name || 'Business Name', textStartX, y + 2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slateMuted);
  let leftY = y + 7;
  if (invoice.business.address) {
    const addrLines = doc.splitTextToSize(invoice.business.address, 90);
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 3.8;
  }
  const contactBits = [
    invoice.business.phone ? `Ph: ${invoice.business.phone}` : '',
    invoice.business.email ? invoice.business.email : '',
  ].filter(Boolean);
  if (contactBits.length) {
    doc.text(contactBits.join('  |  '), textStartX, leftY);
    leftY += 4;
  }
  if (invoice.business.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...slateDark);
    doc.text(`GSTIN: ${invoice.business.gstin}`, textStartX, leftY);
    leftY += 4;
  }
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...slateMuted);
  doc.text(
    `State: ${invoice.business.stateName} (${invoice.business.stateCode})`,
    textStartX,
    leftY
  );

  // Right: Document Title & Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...brandGreen);
  doc.text(invoice.gstEnabled ? 'TAX INVOICE' : 'INVOICE', pageWidth - margin, y + 2, {
    align: 'right',
  });

  doc.setFontSize(9);
  doc.setTextColor(...slateDark);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: ${invoice.invoiceNumber}`, pageWidth - margin, y + 8.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...slateMuted);
  doc.text(`Date: ${formatDateIN(invoice.invoiceDate)}`, pageWidth - margin, y + 13.5, {
    align: 'right',
  });
  doc.text(`Due Date: ${formatDateIN(invoice.dueDate)}`, pageWidth - margin, y + 18.5, {
    align: 'right',
  });
  doc.text(
    `Terms: ${invoice.paymentTerms || 'Due on Receipt'}`,
    pageWidth - margin,
    y + 23.5,
    { align: 'right' }
  );

  y = Math.max(leftY + 6, y + 29);

  // Divider
  doc.setDrawColor(...lineGray);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  // Bill To & Place of Supply two-column box
  const halfW = (contentWidth - 6) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...brandGreen);
  doc.text('BILL TO', margin, y);
  doc.text('SUPPLY DETAILS', margin + halfW + 6, y);

  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...slateDark);
  doc.text(invoice.customer.name || 'Customer', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slateMuted);
  let custY = y + 4.5;
  if (invoice.customer.billingAddress) {
    const cLines = doc.splitTextToSize(invoice.customer.billingAddress, halfW);
    doc.text(cLines, margin, custY);
    custY += cLines.length * 3.8;
  }
  const cContact = [
    invoice.customer.phone ? `Ph: ${invoice.customer.phone}` : '',
    invoice.customer.email || '',
  ].filter(Boolean);
  if (cContact.length) {
    doc.text(cContact.join('  |  '), margin, custY);
    custY += 4;
  }
  if (invoice.customer.gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...slateDark);
    doc.text(`GSTIN: ${invoice.customer.gstin}`, margin, custY);
    custY += 4;
  }

  // Right supply column
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...slateDark);
  const supplyLabel =
    invoice.totals.supplyType === 'intra'
      ? 'Intra-State (CGST + SGST)'
      : 'Inter-State (IGST)';
  doc.text(
    `Place of Supply: ${invoice.placeOfSupplyName} (${invoice.placeOfSupplyCode})`,
    margin + halfW + 6,
    y
  );
  doc.setTextColor(...slateMuted);
  if (invoice.gstEnabled) {
    doc.text(`Tax Regime: ${supplyLabel}`, margin + halfW + 6, y + 4.5);
  }
  if (invoice.business.jurisdiction) {
    doc.text(invoice.business.jurisdiction, margin + halfW + 6, y + 9);
  }

  y = Math.max(custY + 4, y + 16);

  // Items Table
  const itemRows = invoice.totals.items.map((item, idx) => {
    const title = item.description ? `${item.name}\n${item.description}` : item.name;
    const discLabel =
      item.discountPaise > 0
        ? item.discountType === 'percent'
          ? `${item.discountValue}%`
          : formatPlainDecimal(item.discountPaise)
        : '-';
    return [
      String(idx + 1),
      title,
      item.hsnSac || '-',
      `${item.quantity} ${item.unit}`,
      formatPlainDecimal(item.ratePaise),
      discLabel,
      formatPlainDecimal(item.taxablePaise),
      invoice.gstEnabled ? (item.exempt ? 'Exempt' : `${item.taxRate}%`) : '-',
      formatPlainDecimal(item.lineTotalPaise),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [
      [
        '#',
        'Item & Description',
        'HSN/SAC',
        'Qty',
        'Rate',
        'Disc.',
        'Taxable',
        invoice.gstEnabled ? 'GST' : 'Tax',
        'Total',
      ],
    ],
    body: itemRows,
    theme: 'grid',
    headStyles: {
      fillColor: brandGreen,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: slateDark,
      cellPadding: 2.5,
      lineColor: lineGray,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 52 },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 17, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 14, halign: 'right' },
      6: { cellWidth: 21, halign: 'right' },
      7: { cellWidth: 14, halign: 'center' },
      8: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 30) + 6;

  // Totals & Amount in words block
  const leftColW = 104;
  const rightColX = margin + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  // Left: Amount in words & Payment summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...slateMuted);
  doc.text('AMOUNT IN WORDS', margin, y + 3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...slateDark);
  const wordLines = doc.splitTextToSize(
    amountInWords(invoice.totals.grandTotalPaise, invoice.currency),
    leftColW
  );
  doc.text(wordLines, margin, y + 8);

  const paidPaise = payments
    .filter((p) => p.invoiceId === invoice.id)
    .reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = Math.max(0, invoice.totals.grandTotalPaise - paidPaise);

  let bankY = y + 10 + wordLines.length * 4 + 3;
  if (
    invoice.business.bankName ||
    invoice.business.bankAccountNumber ||
    invoice.business.upiId
  ) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...brandGreen);
    doc.text('BANK & PAYMENT DETAILS', margin, bankY);
    bankY += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...slateMuted);
    if (invoice.business.bankAccountName) {
      doc.text(`Account Name: ${invoice.business.bankAccountName}`, margin, bankY);
      bankY += 3.8;
    }
    if (invoice.business.bankName) {
      doc.text(
        `Bank: ${invoice.business.bankName}${invoice.business.bankBranch ? `, ${invoice.business.bankBranch}` : ''}`,
        margin,
        bankY
      );
      bankY += 3.8;
    }
    if (invoice.business.bankAccountNumber) {
      doc.text(
        `A/C No: ${invoice.business.bankAccountNumber}   IFSC: ${invoice.business.bankIfsc || '-'}`,
        margin,
        bankY
      );
      bankY += 3.8;
    }
    if (invoice.business.upiId) {
      doc.text(`UPI ID: ${invoice.business.upiId}`, margin, bankY);
      bankY += 3.8;
    }
  }

  // Right: Totals summary table
  const summaryRows: [string, string][] = [
    ['Gross Subtotal', pdfMoney(invoice.totals.grossSubtotalPaise, invoice.currency)],
  ];
  if (invoice.totals.totalDiscountPaise > 0) {
    summaryRows.push([
      'Discount',
      `-${pdfMoney(invoice.totals.totalDiscountPaise, invoice.currency)}`,
    ]);
  }
  summaryRows.push([
    'Taxable Amount',
    pdfMoney(
      invoice.totals.taxableSubtotalPaise + invoice.totals.exemptSubtotalPaise,
      invoice.currency
    ),
  ]);
  if (invoice.gstEnabled) {
    if (invoice.totals.supplyType === 'intra') {
      summaryRows.push([
        'CGST Total',
        pdfMoney(invoice.totals.cgstTotalPaise, invoice.currency),
      ]);
      summaryRows.push([
        'SGST Total',
        pdfMoney(invoice.totals.sgstTotalPaise, invoice.currency),
      ]);
    } else {
      summaryRows.push([
        'IGST Total',
        pdfMoney(invoice.totals.igstTotalPaise, invoice.currency),
      ]);
    }
  }
  if (invoice.totals.roundOffPaise !== 0) {
    summaryRows.push([
      'Round Off',
      pdfMoney(invoice.totals.roundOffPaise, invoice.currency),
    ]);
  }
  summaryRows.push([
    'GRAND TOTAL',
    pdfMoney(invoice.totals.grandTotalPaise, invoice.currency),
  ]);
  if (paidPaise > 0) {
    summaryRows.push(['Amount Paid', pdfMoney(paidPaise, invoice.currency)]);
    summaryRows.push(['Balance Due', pdfMoney(balancePaise, invoice.currency)]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: rightColX, right: margin },
    tableWidth: rightColW,
    body: summaryRows,
    theme: 'plain',
    styles: {
      fontSize: 8.5,
      cellPadding: 1.8,
      textColor: slateDark,
    },
    columnStyles: {
      0: { halign: 'left', textColor: slateMuted },
      1: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(hookData) {
      if (hookData.row.raw && Array.isArray(hookData.row.raw)) {
        if (hookData.row.raw[0] === 'GRAND TOTAL') {
          hookData.cell.styles.fillColor = [240, 249, 244];
          hookData.cell.styles.textColor = brandGreen;
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fontSize = 9.5;
          hookData.cell.styles.cellPadding = 2.6;
        }
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rightFinalY = (doc as any).lastAutoTable?.finalY ?? y + 40;
  y = Math.max(bankY, rightFinalY) + 6;

  // Detailed HSN / Tax Breakdown Table (when GST enabled)
  if (invoice.gstEnabled && invoice.totals.hsnSummary.length > 0) {
    if (y > 235) {
      doc.addPage();
      y = margin + 4;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...brandGreen);
    doc.text('GST TAX BREAKDOWN (HSN / SAC SUMMARY)', margin, y);
    y += 2;

    const isIntra = invoice.totals.supplyType === 'intra';
    const taxHead = isIntra
      ? [['HSN/SAC', 'Taxable Value', 'CGST %', 'CGST Amt', 'SGST %', 'SGST Amt', 'Total Tax']]
      : [['HSN/SAC', 'Taxable Value', 'IGST %', 'IGST Amt', 'Total Tax']];

    const taxBody = invoice.totals.hsnSummary.map((row) =>
      isIntra
        ? [
            row.hsnSac,
            formatPlainDecimal(row.taxablePaise),
            row.exempt ? 'Exempt' : `${row.cgstRate}%`,
            formatPlainDecimal(row.cgstPaise),
            row.exempt ? 'Exempt' : `${row.sgstRate}%`,
            formatPlainDecimal(row.sgstPaise),
            formatPlainDecimal(row.totalTaxPaise),
          ]
        : [
            row.hsnSac,
            formatPlainDecimal(row.taxablePaise),
            row.exempt ? 'Exempt' : `${row.igstRate}%`,
            formatPlainDecimal(row.igstPaise),
            formatPlainDecimal(row.totalTaxPaise),
          ]
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: taxHead,
      body: taxBody,
      theme: 'grid',
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: slateDark,
        fontSize: 7.5,
        fontStyle: 'bold',
        cellPadding: 2,
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: slateMuted,
        cellPadding: 2,
        lineColor: lineGray,
        lineWidth: 0.2,
      },
      columnStyles: isIntra
        ? {
            1: { halign: 'right' },
            2: { halign: 'center' },
            3: { halign: 'right' },
            4: { halign: 'center' },
            5: { halign: 'right' },
            6: { halign: 'right', fontStyle: 'bold' },
          }
        : {
            1: { halign: 'right' },
            2: { halign: 'center' },
            3: { halign: 'right' },
            4: { halign: 'right', fontStyle: 'bold' },
          },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = ((doc as any).lastAutoTable?.finalY ?? y + 18) + 8;
  }

  // Notes, Terms & Signature Footer
  if (y > 245) {
    doc.addPage();
    y = margin + 4;
  }
  doc.setDrawColor(...lineGray);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...slateDark);
  doc.text('NOTES & TERMS AND CONDITIONS', margin, y);
  let termY = y + 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...slateMuted);
  if (invoice.notes) {
    const nLines = doc.splitTextToSize(invoice.notes, 118);
    doc.text(nLines, margin, termY);
    termY += nLines.length * 3.6 + 2;
  }
  if (invoice.terms) {
    const tLines = doc.splitTextToSize(invoice.terms, 118);
    doc.text(tLines, margin, termY);
  }

  // Signature Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...slateDark);
  doc.text(`For, ${invoice.business.name || 'Authorized Signatory'}`, pageWidth - margin, y, {
    align: 'right',
  });
  doc.setDrawColor(...lineGray);
  doc.line(pageWidth - margin - 52, y + 18, pageWidth - margin, y + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...slateMuted);
  doc.text('Authorised Signatory', pageWidth - margin - 26, y + 22, {
    align: 'center',
  });

  // Footer note
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('This is a computer-generated invoice.', pageWidth / 2, 289, {
    align: 'center',
  });

  const safeNo = invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Invoice_${safeNo}.pdf`);
}

const UNSUPPORTED_COLOR_FN_TEST = /\b(?:oklch|oklab|lch|lab|color-mix)\s*\(/i;
const UNSUPPORTED_COLOR_FN_RE = /\b(?:oklch|oklab|lch|lab|color-mix)\s*\(/gi;

function createCanvasColorConverter(): (expr: string) => string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return () => null;

  return (expr: string): string | null => {
    const trimmed = expr.trim();
    if (!trimmed) return null;
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
      if (!CSS.supports('color', trimmed)) return null;
    }
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillStyle = trimmed;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a === 0) return 'transparent';
    if (a === 255) return `rgb(${r}, ${g}, ${b})`;
    return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  };
}

/**
 * Replaces every balanced occurrence of oklch(...), oklab(...), lch(...), lab(...),
 * and color-mix(...) in a CSS string using the provided replacer callback.
 */
function replaceColorFunctions(
  cssText: string,
  replacer: (fullExpr: string, fnName: string) => string
): string {
  if (!UNSUPPORTED_COLOR_FN_TEST.test(cssText)) return cssText;

  let out = '';
  let lastIndex = 0;
  UNSUPPORTED_COLOR_FN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = UNSUPPORTED_COLOR_FN_RE.exec(cssText)) !== null) {
    const start = match.index;
    const parenOpen = start + match[0].length - 1;
    let depth = 0;
    let end = parenOpen;
    while (end < cssText.length) {
      const ch = cssText[end];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) break;
      }
      end++;
    }
    if (depth !== 0) {
      // Unbalanced parens; leave remaining text as-is
      continue;
    }
    const fullExpr = cssText.slice(start, end + 1);
    const fnName = match[0].slice(0, -1).trim().toLowerCase();
    out += cssText.slice(lastIndex, start) + replacer(fullExpr, fnName);
    lastIndex = end + 1;
    UNSUPPORTED_COLOR_FN_RE.lastIndex = lastIndex;
  }

  out += cssText.slice(lastIndex);
  return out;
}

/**
 * Converts Tailwind v4 modern CSS color functions (oklch, oklab, lch, lab, color-mix)
 * into rgb()/rgba()/transparent so html2canvas 1.4.1 can parse stylesheets without throwing.
 */
function sanitizeCssColors(
  cssText: string,
  toSafeColor: (expr: string) => string | null,
  customProps: Map<string, string>
): string {
  if (!UNSUPPORTED_COLOR_FN_TEST.test(cssText)) return cssText;

  // Pass 1: convert simple color functions (oklch, oklab, lch, lab)
  let pass1 = replaceColorFunctions(cssText, (fullExpr, fnName) => {
    if (fnName === 'color-mix') return fullExpr;
    return toSafeColor(fullExpr) ?? '#334155';
  });

  // Collect resolved custom property values (e.g. --color-slate-900: rgb(...))
  const propRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+)/g;
  let propMatch: RegExpExecArray | null;
  while ((propMatch = propRe.exec(pass1)) !== null) {
    const name = propMatch[1];
    const value = propMatch[2].trim();
    if (!UNSUPPORTED_COLOR_FN_TEST.test(value)) {
      customProps.set(name, value);
    }
  }

  // Pass 2: resolve var(--...) inside remaining color-mix(...) and convert to rgb/rgba
  pass1 = replaceColorFunctions(pass1, (fullExpr, fnName) => {
    if (fnName !== 'color-mix') {
      return toSafeColor(fullExpr) ?? '#334155';
    }
    const resolved = fullExpr.replace(
      /var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g,
      (_m, varName: string, fallback?: string) =>
        customProps.get(varName) ?? fallback?.trim() ?? ''
    );
    const converted = toSafeColor(resolved);
    if (converted) return converted;
    return /transparent/i.test(resolved) ? 'transparent' : '#334155';
  });

  return pass1;
}

function readStylesheetText(sheet: CSSStyleSheet): string | null {
  try {
    return Array.from(sheet.cssRules)
      .map((rule) => rule.cssText)
      .join('\n');
  } catch {
    // Cross-origin stylesheet (e.g. Google Fonts) cannot be read; leave untouched
    return null;
  }
}

/**
 * Exports a rendered DOM node (e.g. Dipak Time Gujarati Cash Memo sheet)
 * directly to a sharp A4 PDF, preserving Gujarati Unicode fonts & green border styling.
 */
export async function downloadElementAsA4Pdf(
  element: HTMLElement,
  filename: string,
  autoDownload = true
): Promise<Blob> {
  const toSafeColor = createCanvasColorConverter();
  const customProps = new Map<string, string>();
  const sanitizedLinks = new Map<string, string>();

  // Pre-read & sanitize same-origin external stylesheets (e.g. Vite production CSS bundle)
  for (const sheet of Array.from(document.styleSheets)) {
    const owner = sheet.ownerNode;
    if (!(owner instanceof HTMLLinkElement)) continue;
    const rawCss = readStylesheetText(sheet);
    if (!rawCss || !UNSUPPORTED_COLOR_FN_TEST.test(rawCss)) continue;
    const sanitized = sanitizeCssColors(rawCss, toSafeColor, customProps);
    if (owner.href) sanitizedLinks.set(owner.href, sanitized);
    const rawHref = owner.getAttribute('href');
    if (rawHref) sanitizedLinks.set(rawHref, sanitized);
  }

  // Also seed custom props from inline <style> tags before sanitizing (vite dev mode)
  for (const styleTag of Array.from(document.querySelectorAll('style'))) {
    const text = styleTag.textContent ?? '';
    if (text && UNSUPPORTED_COLOR_FN_TEST.test(text)) {
      sanitizeCssColors(text, toSafeColor, customProps);
    }
  }

  const canvas = await html2canvas(element, {
    scale: 2.5,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    onclone: (clonedDoc) => {
      // Remove dark class so light bill colors stay faithful during capture
      clonedDoc.documentElement.classList.remove('dark');

      // Replace external same-origin stylesheets containing oklch/color-mix with sanitized inline CSS
      const links = clonedDoc.querySelectorAll('link[rel="stylesheet"]');
      links.forEach((link) => {
        const href = (link as HTMLLinkElement).href;
        const rawHref = link.getAttribute('href') ?? '';
        const sanitized = sanitizedLinks.get(href) ?? sanitizedLinks.get(rawHref);
        if (sanitized !== undefined) {
          const styleEl = clonedDoc.createElement('style');
          styleEl.textContent = sanitized;
          link.replaceWith(styleEl);
        }
      });

      // Sanitize inline <style> tags (e.g. during vite dev)
      const styleTags = clonedDoc.querySelectorAll('style');
      styleTags.forEach((tag) => {
        if (tag.textContent && UNSUPPORTED_COLOR_FN_TEST.test(tag.textContent)) {
          tag.textContent = sanitizeCssColors(tag.textContent, toSafeColor, customProps);
        }
      });

      // Sanitize any inline style attributes with unsupported color functions
      const styledNodes = clonedDoc.querySelectorAll('[style]');
      styledNodes.forEach((node) => {
        const styleAttr = node.getAttribute('style');
        if (styleAttr && UNSUPPORTED_COLOR_FN_TEST.test(styleAttr)) {
          node.setAttribute(
            'style',
            sanitizeCssColors(styleAttr, toSafeColor, customProps)
          );
        }
      });
    },
  });
  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 8;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2;

  const imgRatio = canvas.width / canvas.height;
  let drawW = usableW;
  let drawH = drawW / imgRatio;
  if (drawH > usableH) {
    drawH = usableH;
    drawW = drawH * imgRatio;
  }
  const offsetX = (pageWidth - drawW) / 2;
  const offsetY = margin;

  pdf.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  const blob = pdf.output('blob');
  if (autoDownload) {
    pdf.save(sanitizePdfFilename(filename));
  }
  return blob;
}
