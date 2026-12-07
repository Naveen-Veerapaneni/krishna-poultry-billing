export interface WeighRowInput {
  weightKg: number;
  birdsCount?: number | null;
}

export interface BillCalculationInput {
  weighItems: WeighRowInput[];
  paperPrice?: number | null;
  discountAmount?: number | null;
  labourRatePerBird: number;
  previousBalance?: number | null;
  amountPaidNow?: number | null;
}

export interface BillCalculationOutput {
  totalWeightKg: number;
  totalBirds: number;
  averageWeightKg: number;
  billingPrice: number | null;
  labourCharge: number;
  birdAmount: number;
  totalBillAmount: number;
  previousBalance: number;
  amountPaidNow: number;
  closingTotalDue: number;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateBillTotals(input: BillCalculationInput): BillCalculationOutput {
  const totalWeightKg = round2(
    input.weighItems.reduce((sum, item) => sum + (Number(item.weightKg) || 0), 0)
  );
  const totalBirds = input.weighItems.reduce(
    (sum, item) => sum + (Math.max(0, Math.floor(Number(item.birdsCount) || 0))),
    0
  );

  const averageWeightKg = totalBirds > 0 ? round2(totalWeightKg / totalBirds) : 0;

  const hasPaperPrice =
    input.paperPrice !== undefined &&
    input.paperPrice !== null &&
    !Number.isNaN(Number(input.paperPrice)) &&
    Number(input.paperPrice) > 0;

  const discount = round2(Number(input.discountAmount) || 0);
  const billingPrice = hasPaperPrice ? round2(Math.max(0, Number(input.paperPrice) - discount)) : null;

  const labourRate = round2(Number(input.labourRatePerBird) || 0);
  const labourCharge = round2(totalBirds * labourRate);

  const birdAmount = billingPrice !== null ? round2(totalWeightKg * billingPrice) : 0;
  const totalBillAmount = billingPrice !== null ? round2(birdAmount + labourCharge) : 0;

  const previousBalance = round2(Number(input.previousBalance) || 0);
  const amountPaidNow = round2(Number(input.amountPaidNow) || 0);

  const closingTotalDue =
    billingPrice !== null
      ? round2(previousBalance + totalBillAmount - amountPaidNow)
      : round2(previousBalance - amountPaidNow);

  return {
    totalWeightKg,
    totalBirds,
    averageWeightKg,
    billingPrice,
    labourCharge,
    birdAmount,
    totalBillAmount,
    previousBalance,
    amountPaidNow,
    closingTotalDue,
  };
}