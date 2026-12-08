export const goalTypes = {
  retirement: 'Retirement',
  home: 'Home purchase',
  education: 'Education',
  emergency: 'Emergency fund',
  relocation: 'Relocation'
};

export const currencies = ['NGN', 'USD', 'GHS', 'KES', 'ZAR'];

function amountFrom(value, minimum) {
  const amount = typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  if (!(amount >= minimum && amount <= 1e12) || Math.round(amount * 100) / 100 !== amount) {
    throw new RangeError('Enter valid amounts with up to two decimal places and a target greater than zero.');
  }
  return amount;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateGoal({ kind, title, currency, target_amount, saved_amount, target_date }) {
  const name = typeof title === 'string' ? title.trim() : '';
  if (!Object.hasOwn(goalTypes, kind) || name.length < 1 || name.length > 80 || !currencies.includes(currency)) {
    throw new RangeError('Choose a goal type and currency, and enter a name of up to 80 characters.');
  }
  if (!validDate(target_date)) throw new RangeError('Enter a valid target date.');
  return {
    kind, title: name, currency, target_date,
    target_amount: amountFrom(target_amount, 0.01),
    saved_amount: amountFrom(saved_amount, 0)
  };
}

function localDate() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function goalProgress({ target_amount, saved_amount, target_date }, today = localDate()) {
  const targetCents = Math.round(Number(target_amount) * 100);
  const savedCents = Math.round(Number(saved_amount) * 100);
  const remainingCents = Math.max(0, targetCents - savedCents);
  const timing = target_date > today ? 'upcoming' : target_date < today ? 'past' : 'today';
  const [targetYear, targetMonth, targetDay] = target_date.split('-').map(Number);
  const [year, month, day] = today.split('-').map(Number);
  const months = timing === 'upcoming'
    ? (targetYear - year) * 12 + targetMonth - month + Number(targetDay > day)
    : 0;
  const monthlyAmount = months > 0 ? Math.ceil(remainingCents / months) / 100 : remainingCents === 0 ? 0 : null;

  return {
    remaining: remainingCents / 100,
    months,
    monthlyAmount,
    percent: Math.min(100, Math.floor(savedCents / targetCents * 100)),
    timing
  };
}

export function illustrateInflation({ amount, years, annualRate }) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12 ||
      !Number.isInteger(years) || years < 1 || years > 50 ||
      !Number.isFinite(annualRate) || annualRate < -25 || annualRate > 100) {
    throw new RangeError('Enter a positive amount, 1–50 years, and annual inflation between −25% and 100%.');
  }

  const priceFactor = (1 + annualRate / 100) ** years;
  return { futureCost: amount * priceFactor, purchasingPower: amount / priceFactor };
}
