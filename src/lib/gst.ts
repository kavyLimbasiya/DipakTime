import {
  ComputedInvoiceItem,
  ComputedTotals,
  HsnSummaryRow,
  InvoiceItemInput,
  SupplyType,
} from '../types';
import { divRoundHalfUp, toMilliQty, toPaise } from './money';

export interface IndianState {
  code: string;
  name: string;
}

export const INDIAN_STATES: IndianState[] = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export const VALID_GST_RATES = [0, 5, 12, 18, 28] as const;

export const COMMON_UNITS = ['Nos', 'Pcs', 'Set', 'Box', 'Pair', 'Hrs', 'Day', 'Kg', 'Mtr', 'Service'];

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function isValidGstin(gstin: string): boolean {
  const cleaned = gstin.trim().toUpperCase();
  if (!cleaned) return true; // optional for unregistered customers / cash memos
  return GSTIN_REGEX.test(cleaned);
}

export function getStateName(code: string): string {
  return INDIAN_STATES.find((s) => s.code === code)?.name ?? 'Gujarat';
}

export function determineSupplyType(
  businessStateCode: string,
  placeOfSupplyCode: string
): SupplyType {
  if (!businessStateCode || !placeOfSupplyCode) return 'intra';
  return businessStateCode.trim() === placeOfSupplyCode.trim() ? 'intra' : 'inter';
}

/**
 * Pure decimal-safe GST invoice calculation using integer paise and milli-units.
 * Intra-state supply -> CGST (rate/2) + SGST (rate/2).
 * Inter-state supply -> IGST (full rate).
 * Exempt items or gstEnabled=false -> 0% tax.
 */
export function calculateInvoiceTotals(
  items: InvoiceItemInput[],
  businessStateCode: string,
  placeOfSupplyCode: string,
  gstEnabled: boolean
): ComputedTotals {
  const supplyType = determineSupplyType(businessStateCode, placeOfSupplyCode);

  let grossSubtotalPaise = 0;
  let totalDiscountPaise = 0;
  let taxableSubtotalPaise = 0;
  let exemptSubtotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;

  const hsnMap = new Map<string, HsnSummaryRow>();

  const computedItems: ComputedInvoiceItem[] = items.map((item) => {
    const milliQty = Math.max(0, toMilliQty(item.quantity));
    const quantity = milliQty / 1000;
    const ratePaise = Math.max(0, toPaise(item.rate));

    // gross = round((ratePaise * milliQty) / 1000)
    const grossPaise = divRoundHalfUp(ratePaise * milliQty, 1000);

    const rawDiscount = Math.max(0, Number(item.discountValue) || 0);
    let discountPaise = 0;
    if (item.discountType === 'percent') {
      // Scale percentage by 100 (basis points) to stay in integer math
      const pctBps = Math.min(10000, Math.round(rawDiscount * 100));
      discountPaise = divRoundHalfUp(grossPaise * pctBps, 10000);
    } else {
      discountPaise = toPaise(rawDiscount);
    }
    if (discountPaise > grossPaise) {
      discountPaise = grossPaise;
    }

    const taxablePaise = grossPaise - discountPaise;
    const sanitizedRate = VALID_GST_RATES.includes(
      item.taxRate as (typeof VALID_GST_RATES)[number]
    )
      ? item.taxRate
      : 0;
    const isExempt = !gstEnabled || item.exempt || sanitizedRate === 0;
    const effectiveRate = isExempt ? 0 : sanitizedRate;

    let cgstRate = 0;
    let sgstRate = 0;
    let igstRate = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (!isExempt && effectiveRate > 0) {
      // Calculate tax using integer basis points (1% = 100 bps)
      if (supplyType === 'intra') {
        cgstRate = effectiveRate / 2;
        sgstRate = effectiveRate / 2;
        const halfRateBps = Math.round(cgstRate * 100);
        cgstPaise = divRoundHalfUp(taxablePaise * halfRateBps, 10000);
        sgstPaise = divRoundHalfUp(taxablePaise * halfRateBps, 10000);
      } else {
        igstRate = effectiveRate;
        const rateBps = Math.round(igstRate * 100);
        igstPaise = divRoundHalfUp(taxablePaise * rateBps, 10000);
      }
    }

    const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
    const lineTotalPaise = taxablePaise + totalTaxPaise;

    grossSubtotalPaise += grossPaise;
    totalDiscountPaise += discountPaise;
    if (isExempt) {
      exemptSubtotalPaise += taxablePaise;
    } else {
      taxableSubtotalPaise += taxablePaise;
    }
    cgstTotalPaise += cgstPaise;
    sgstTotalPaise += sgstPaise;
    igstTotalPaise += igstPaise;

    const hsnKey = `${(item.hsnSac || 'NA').trim()}|${effectiveRate}|${isExempt ? 'E' : 'T'}`;
    const existing = hsnMap.get(hsnKey);
    if (existing) {
      existing.taxablePaise += taxablePaise;
      existing.cgstPaise += cgstPaise;
      existing.sgstPaise += sgstPaise;
      existing.igstPaise += igstPaise;
      existing.totalTaxPaise += totalTaxPaise;
    } else {
      hsnMap.set(hsnKey, {
        hsnSac: (item.hsnSac || '—').trim(),
        taxRate: effectiveRate,
        exempt: isExempt,
        taxablePaise,
        cgstRate,
        cgstPaise,
        sgstRate,
        sgstPaise,
        igstRate,
        igstPaise,
        totalTaxPaise,
      });
    }

    return {
      id: item.id,
      name: item.name,
      description: item.description,
      hsnSac: item.hsnSac,
      quantity,
      unit: item.unit,
      ratePaise,
      grossPaise,
      discountType: item.discountType,
      discountValue: rawDiscount,
      discountPaise,
      taxablePaise,
      taxRate: effectiveRate,
      exempt: isExempt,
      cgstRate,
      sgstRate,
      igstRate,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalTaxPaise,
      lineTotalPaise,
    };
  });

  const totalTaxPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const beforeRoundOffPaise =
    taxableSubtotalPaise + exemptSubtotalPaise + totalTaxPaise;

  // Standard Indian GST invoice round-off to nearest whole rupee
  const grandTotalPaise = divRoundHalfUp(beforeRoundOffPaise, 100) * 100;
  const roundOffPaise = grandTotalPaise - beforeRoundOffPaise;

  return {
    items: computedItems,
    supplyType,
    gstEnabled,
    grossSubtotalPaise,
    totalDiscountPaise,
    taxableSubtotalPaise,
    exemptSubtotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalTaxPaise,
    beforeRoundOffPaise,
    roundOffPaise,
    grandTotalPaise,
    hsnSummary: Array.from(hsnMap.values()),
  };
}
