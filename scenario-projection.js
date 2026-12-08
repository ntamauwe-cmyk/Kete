export function projectScenario({ starting, monthly, years, annualRate }) {
  if (![starting, monthly].every(value => Number.isFinite(value) && value >= 0 && value <= 1e12) ||
      !Number.isInteger(years) || years < 1 || years > 50 ||
      !Number.isFinite(annualRate) || annualRate < -50 || annualRate > 50) {
    throw new RangeError('Enter valid amounts, 1–50 years, and a return between −50% and 50%.');
  }

  const monthlyRate = Math.expm1(Math.log1p(annualRate / 100) / 12);
  let value = starting;
  const timeline = [];
  for (let month = 1; month <= years * 12; month++) {
    value = value * (1 + monthlyRate) + monthly;
    if (month % 12 === 0) {
      const contributed = starting + monthly * month;
      timeline.push({ year: month / 12, value, contributed, growth: value - contributed });
    }
  }
  return { ...timeline.at(-1), timeline };
}
