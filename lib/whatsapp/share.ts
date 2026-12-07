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
  const lines = [
    `*${data.companyName}*`,
    `Bill No: *${data.billNumber}*`,
    `Date: ${data.billedAt}`,
    `Branch: ${data.branchName}`,
    `Customer: *${data.customerName}*`,
    `----------------------------`,
    `Total Birds: ${data.totalBirds}`,
    `Net Weight: ${data.totalWeightKg.toFixed(2)} kg`,
    `Avg Weight: ${data.averageWeightKg.toFixed(2)} kg`,
  ];

  if (data.billingPrice !== null && data.billingPrice > 0) {
    lines.push(
      `Rate / kg: ${formatIndianCurrency(data.billingPrice)}`,
      `Bird Amount: ${formatIndianCurrency(data.birdAmount)}`,
      `Labour Charge: ${formatIndianCurrency(data.labourCharge)}`,
      `*Current Bill Total: ${formatIndianCurrency(data.totalBillAmount)}*`,
      `----------------------------`,
      `Previous Balance: ${formatIndianCurrency(data.previousBalance)}`,
      `Paid Now: ${formatIndianCurrency(data.amountPaidNow)}`,
      `*Closing Total Due: ${formatIndianCurrency(data.closingTotalDue)}*`
    );
  } else {
    lines.push(
      `Status: *WEIGHED (Rate Pending)*`,
      `----------------------------`,
      `Previous Balance: ${formatIndianCurrency(data.previousBalance)}`,
      `Paid Now: ${formatIndianCurrency(data.amountPaidNow)}`
    );
  }

  lines.push(`----------------------------`, `Thank you for your business.`);
  return lines.join("\n");
}

export function buildWhatsAppShareUrl(mobile10Digit: string, message: string): string {
  const cleanDigits = mobile10Digit.replace(/\D/g, "").slice(-10);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/91${cleanDigits}?text=${encodedText}`;
}