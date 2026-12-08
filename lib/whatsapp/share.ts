export interface WhatsAppBillReceiptData {
  companyName: string;
  billNumber: string;
  billedAt: string;
  customerName: string;
  branchName: string;
  totalBirds: number;
  totalWeightKg: number;
  averageWeightKg: number;
  billingPrice: number | null;
  birdAmount: number;
  labourCharge: number;
  totalBillAmount: number;
  previousBalance: number;
  amountPaidNow: number;
  closingTotalDue: number;
}

export function formatIndianCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function buildWhatsAppBillMessage(data: WhatsAppBillReceiptData): string {
  return `${data.customerName} garu - Bill ${data.billNumber} (${data.billedAt})`;
}

export function buildWhatsAppShareUrl(mobile10Digit: string, _message?: string): string {
  const cleanDigits = mobile10Digit.replace(/\D/g, "").slice(-10);
  return `https://wa.me/91${cleanDigits}`;
}