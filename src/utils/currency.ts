const inrZero = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrTwo = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount in Indian Rupees (₹) using Indian number grouping (lakhs/crores).
 */
export function formatINR(amount: number, decimals: 0 | 2 = 0): string {
  if (!Number.isFinite(amount)) return decimals === 2 ? '₹0.00' : '₹0';
  return decimals === 2 ? inrTwo.format(amount) : inrZero.format(amount);
}
