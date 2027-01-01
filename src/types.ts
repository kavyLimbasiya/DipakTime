export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type PaymentStatus = 'paid' | 'unpaid' | 'partial' | 'overdue';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Card' | 'Cheque';

export type InvoiceTemplate = 'gst_tax' | 'dipak_cash_memo';

export type DiscountType = 'percent' | 'flat';

export type SupplyType = 'intra' | 'inter';

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface BusinessProfile {
  name: string;
  gujaratiName: string;
  tagline: string;
  dealerBrands: string;
  dealerBrandsGujarati: string;
  jurisdiction: string;
  logoDataUrl: string;
  address: string;
  gujaratiAddress: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultTaxRate: number;
  defaultGstEnabled: boolean;
  defaultPaymentTerms: string;
  defaultTemplate: InvoiceTemplate;
  warrantyMonths: string;
  notes: string;
  terms: string;
  gujaratiTerms: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
  currency: CurrencyCode;
  theme: 'light' | 'dark';
}

export interface Customer {
  id: string;
  name: string;
  billingAddress: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceItemInput {
  id: string;
  name: string;
  description: string;
  hsnSac: string;
  quantity: string; // string for exact decimal entry
  unit: string;
  rate: string; // string in rupees/currency units
  discountType: DiscountType;
  discountValue: string;
  taxRate: number; // 0, 5, 12, 18, 28
  exempt: boolean;
}

export interface ComputedInvoiceItem {
  id: string;
  name: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  ratePaise: number;
  grossPaise: number;
  discountType: DiscountType;
  discountValue: number;
  discountPaise: number;
  taxablePaise: number;
  taxRate: number;
  exempt: boolean;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  lineTotalPaise: number;
}

export interface HsnSummaryRow {
  hsnSac: string;
  taxRate: number;
  exempt: boolean;
  taxablePaise: number;
  cgstRate: number;
  cgstPaise: number;
  sgstRate: number;
  sgstPaise: number;
  igstRate: number;
  igstPaise: number;
  totalTaxPaise: number;
}

export interface ComputedTotals {
  items: ComputedInvoiceItem[];
  supplyType: SupplyType;
  gstEnabled: boolean;
  grossSubtotalPaise: number;
  totalDiscountPaise: number;
  taxableSubtotalPaise: number;
  exemptSubtotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  beforeRoundOffPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  hsnSummary: HsnSummaryRow[];
}

export interface InvoiceBusinessSnapshot {
  name: string;
  gujaratiName: string;
  dealerBrands: string;
  dealerBrandsGujarati: string;
  jurisdiction: string;
  logoDataUrl: string;
  address: string;
  gujaratiAddress: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
}

export interface InvoiceCustomerSnapshot {
  customerId: string;
  name: string;
  billingAddress: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  stateName: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  placeOfSupplyCode: string;
  placeOfSupplyName: string;
  paymentTerms: string;
  template: InvoiceTemplate;
  gstEnabled: boolean;
  currency: CurrencyCode;
  warrantyMonths: string;
  business: InvoiceBusinessSnapshot;
  customer: InvoiceCustomerSnapshot;
  items: InvoiceItemInput[];
  totals: ComputedTotals;
  notes: string;
  terms: string;
  gujaratiTerms: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  amountPaise: number;
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  reference: string;
  notes: string;
  createdAt: string;
}

export interface WorkspaceData {
  profile: BusinessProfile;
  customers: Customer[];
  invoices: Invoice[];
  payments: PaymentRecord[];
}

export type AppRoute =
  | 'dashboard'
  | 'invoices'
  | 'customers'
  | 'payments'
  | 'reports'
  | 'settings';
