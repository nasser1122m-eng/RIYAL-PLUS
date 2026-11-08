const nonNegativeFinite = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

const finiteRate = (value: number, minimum = 0): number =>
  Number.isFinite(value) ? Math.max(minimum, value) : 0;

export function calculateCashback(
  monthlySpend: number,
  ratePercent: number,
  monthlyCap?: number | null,
) {
  const spend = nonNegativeFinite(monthlySpend);
  const rate = nonNegativeFinite(ratePercent);
  const rawCashback = (spend * rate) / 100;
  const cap =
    monthlyCap != null && Number.isFinite(monthlyCap) && monthlyCap > 0
      ? monthlyCap
      : null;
  const actualCashback = cap == null ? rawCashback : Math.min(rawCashback, cap);
  return {
    monthly: actualCashback,
    yearly: actualCashback * 12,
  };
}

export function calculatePointsValue(
  pointsOrSpend: number,
  isSpend: boolean,
  pointsPerRiyal: number,
  pointValueSar: number,
) {
  const amount = nonNegativeFinite(pointsOrSpend);
  const points = isSpend
    ? amount * nonNegativeFinite(pointsPerRiyal)
    : amount;
  return points * nonNegativeFinite(pointValueSar);
}

export function calculateMilesValue(
  spend: number,
  milesPerRiyal: number,
  mileValueSar: number,
) {
  const miles = nonNegativeFinite(spend) * nonNegativeFinite(milesPerRiyal);
  return miles * nonNegativeFinite(mileValueSar);
}

export function calculateInvestmentReturn(
  principal: number,
  annualRatePercent: number,
  years: number,
) {
  const startingPrincipal = nonNegativeFinite(principal);
  const rate = finiteRate(annualRatePercent, -100) / 100;
  const duration = nonNegativeFinite(years);
  const finalValue = startingPrincipal * Math.pow(1 + rate, duration);
  return {
    totalProfit: finalValue - startingPrincipal,
    finalValue,
  };
}

export function calculateCompoundInterest(
  principal: number,
  monthlyContribution: number,
  annualRatePercent: number,
  years: number,
) {
  const startingPrincipal = nonNegativeFinite(principal);
  const contribution = nonNegativeFinite(monthlyContribution);
  const monthlyRate = finiteRate(annualRatePercent, -100) / 100 / 12;
  const durationMonths = nonNegativeFinite(years) * 12;
  const fullMonths = Math.floor(durationMonths);
  const partialMonth = durationMonths - fullMonths;
  const growthFactor = 1 + monthlyRate;
  const balanceAfterFullMonths = (months: number) => {
    const principalGrowth = Math.pow(growthFactor, months);
    const contributionsGrowth =
      monthlyRate === 0
        ? months
        : (principalGrowth - 1) / monthlyRate;
    return (
      startingPrincipal * principalGrowth +
      contribution * contributionsGrowth
    );
  };
  let balance = balanceAfterFullMonths(fullMonths);
  if (partialMonth > 0) {
    balance *= Math.pow(growthFactor, partialMonth);
  }
  const totalContributions = startingPrincipal + contribution * fullMonths;
  const timeline = Array.from(
    { length: Math.min(Math.floor(fullMonths / 12), 30) },
    (_, index) => {
      const year = index + 1;
      const contributions = startingPrincipal + contribution * year * 12;
      const yearBalance = balanceAfterFullMonths(year * 12);
      return {
        year,
        balance: yearBalance,
        contributions,
        profit: yearBalance - contributions,
      };
    },
  );

  return {
    finalBalance: balance,
    totalContributions,
    totalProfit: balance - totalContributions,
    timeline,
  };
}
