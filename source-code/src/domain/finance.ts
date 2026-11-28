export interface FinanceInput {
  marginPerUnit: number;
  fixedCostPerHour: number;
  variableCostPerUnit: number;
  investment: number;
  hoursPerMonth: number;
  months: number;
}
export function finance(
  input: FinanceInput,
  baseline: {
    good: number;
    minutes: number;
    affectedMinutes: number;
    total: number;
  },
  alternative: {
    good: number;
    minutes: number;
    affectedMinutes: number;
    total: number;
  },
) {
  if (
    Object.values(input).some((v) => !Number.isFinite(v) || v < 0) ||
    input.months <= 0 ||
    input.hoursPerMonth <= 0
  )
    throw Error(
      "Въведете неотрицателни крайни стойности; периодът и работните часове трябва да са положителни.",
    );
  for (const result of [baseline, alternative])
    if (
      !Object.values(result).every((v) => Number.isFinite(v) && v >= 0) ||
      result.minutes <= 0 ||
      result.good > result.total ||
      result.affectedMinutes > result.minutes
    )
      throw Error("Невалидни резултати за финансово сравнение.");
  const cost = (r: typeof baseline) =>
    (r.minutes / 60) * input.fixedCostPerHour +
    r.total * input.variableCostPerUnit;
  const profitPerHour = (r: typeof baseline) =>
    (r.good * input.marginPerUnit - (r.minutes / 60) * input.fixedCostPerHour) /
    (r.minutes / 60);
  // Margin is contribution after variable production costs. Never subtract variable costs twice.
  const monthlySavings =
    (profitPerHour(alternative) - profitPerHour(baseline)) *
    input.hoursPerMonth;
  const grossBenefit = monthlySavings * input.months,
    netBenefit = grossBenefit - input.investment;
  return {
    monthlySavings,
    grossBenefit,
    netBenefit,
    roi: input.investment > 0 ? netBenefit / input.investment : null,
    paybackMonths:
      monthlySavings > 0 && input.investment > 0
        ? input.investment / monthlySavings
        : null,
    costPerGood:
      alternative.good > 0 ? cost(alternative) / alternative.good : null,
    downtimeOpportunity:
      (((baseline.affectedMinutes / 60) * baseline.good) /
        (baseline.minutes / 60)) *
      input.marginPerUnit,
  };
}
