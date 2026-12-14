import type { IconName } from '@/components/ui';
import type { Tone } from './theme';

export type Product = {
  id: string; name: string; line: string; tone: Tone; status: 'soon' | 'later' | 'free';
  icon?: IconName; letters?: string; route?: string; exchange?: string;
};

export const products: Product[] = [
  { id: 'ng', name: 'Nigerian stocks', line: 'Own shares in companies on NGX', tone: 'green', status: 'soon', letters: 'NG', route: '/markets', exchange: 'NGX' },
  { id: 'africa', name: 'African stocks', line: 'Kenya, South Africa, Ghana and 8 more', tone: 'teal', status: 'soon', icon: 'globe-outline', route: '/markets' },
  { id: 'us', name: 'US stocks', line: 'Big US companies and funds', tone: 'blue', status: 'later', letters: 'US' },
  { id: 'bonds', name: 'Bonds', line: 'Fixed returns, paid on a schedule', tone: 'amber', status: 'later', icon: 'business-outline' },
  { id: 'bills', name: 'Treasury bills', line: 'Short-term government savings', tone: 'coral', status: 'later', icon: 'receipt-outline' },
  { id: 'practice', name: 'Practice', line: 'Learn with practice money', tone: 'amber', status: 'free', icon: 'school-outline', route: '/practice' }
];

export const tools: { name: string; line: string; tone: Tone; icon: IconName; route?: string }[] = [
  { name: 'Basket health', line: 'How spread out your shares are', tone: 'green', icon: 'heart-outline', route: '/mykete' },
  { name: 'Goal plans', line: 'What to put away each month', tone: 'purple', icon: 'flag-outline', route: '/plan' },
  { name: 'Practice first', line: 'Trade with practice money, risk free', tone: 'amber', icon: 'school-outline', route: '/practice' },
  { name: 'True cost check', line: 'All fees side by side, before you buy', tone: 'teal', icon: 'scale-outline' }
];

export const lessons = [
  { id: 'stocks', name: 'Stocks', tone: 'green' as Tone, icon: 'stats-chart-outline' as IconName,
    summary: 'A stock gives you a small ownership stake in a company.',
    details: 'Your return can come from a higher share price or dividends the company chooses to pay. The share price can fall and dividends can change.',
    check: 'Read how the company earns money, its latest financial statements and the price you are paying.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/save-and-invest/learn-about-investment-options' },
  { id: 'etfs', name: 'ETFs', tone: 'teal' as Tone, icon: 'layers-outline' as IconName,
    summary: 'An ETF lets you buy a share of a fund that holds a group of investments.',
    details: 'An ETF trades on an exchange. Some follow a broad index, while others focus on one market, industry or strategy. Its price can move above or below the value of its holdings.',
    check: 'Open the fund fact sheet and check its holdings, annual fund expenses and trading spread.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/exchange-traded-fund-etf' },
  { id: 'corporate-bonds', name: 'Corporate bonds', tone: 'blue' as Tone, icon: 'briefcase-outline' as IconName,
    summary: 'Buying a corporate bond is like lending money to a company.',
    details: 'The company agrees to repay the principal on a set date. Many bonds pay interest along the way. Your return depends on the price you pay and whether the company makes those payments.',
    check: 'Read the issuer’s credit information, maturity date, payment schedule and early repayment terms.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/bonds-corporate' },
  { id: 'government-bonds', name: 'Government bonds', tone: 'navy' as Tone, icon: 'business-outline' as IconName,
    summary: 'A government bond is money lent to a government under agreed terms.',
    details: 'Many government bonds pay interest and return the principal on a set date. If you sell before that date, changes in interest rates can affect what you receive. Currency movements can affect your return on a foreign bond.',
    check: 'Review the issuing government, currency, maturity, yield and available resale market.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/bonds-or-fixed-income-products/bonds' },
  { id: 'debentures', name: 'Debentures', tone: 'purple' as Tone, icon: 'document-text-outline' as IconName,
    summary: 'A debenture is a debt instrument issued under legal terms that spell out repayment.',
    details: 'The term varies by market. Some debentures rely on the issuer’s ability to pay, while others have collateral. The offer document explains what backs it and who gets paid first if the issuer defaults.',
    check: 'Check collateral, repayment priority, maturity and the issuer’s ability to meet payments.',
    source: 'https://www.investor.gov/glossary-term-categories/bond?gid=1&page=0' },
  { id: 'mutual-funds', name: 'Mutual funds', tone: 'coral' as Tone, icon: 'people-outline' as IconName,
    summary: 'A mutual fund pools money from many investors to buy a collection of investments.',
    details: 'A fund manager follows the stated investment objective. Purchases and withdrawals typically use the fund’s next calculated share value, subject to its dealing terms.',
    check: 'Check the offer document for the minimum contribution, ongoing expenses and how long a withdrawal takes.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-funds-etfs/mutual-funds' },
  { id: 'treasury-bills', name: 'Treasury bills', tone: 'amber' as Tone, icon: 'receipt-outline' as IconName,
    summary: 'Treasury bills are short-term loans to a government.',
    details: 'Nigerian Treasury bills are issued at a discount. If you hold to maturity and the issuer pays as agreed, your return is the difference between the purchase price and the maturity payment.',
    check: 'Check the purchase price, maturity payment, term and how the provider quotes the yield.',
    source: 'https://www.cbn.gov.ng/FAQS/index.html' }
];

export function growthProjection({ start, monthly, years, rate }: { start: number; monthly: number; years: number; rate: number }) {
  const clean = (value: number) => Math.max(0, Number(value) || 0);
  const months = Math.round(Math.min(clean(years), 40) * 12);
  const monthlyRate = Math.min(clean(rate), 50) / 100 / 12;
  const growth = monthlyRate ? (1 + monthlyRate) ** months : 1;
  const total = clean(start) * growth + (monthlyRate ? clean(monthly) * (growth - 1) / monthlyRate : clean(monthly) * months);
  return { paidIn: clean(start) + clean(monthly) * months, total };
}
