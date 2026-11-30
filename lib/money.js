// Amounts arrive from MySQL as decimal strings. Convert to integer cents before adding, and only
// turn them back into a string for display. C7: grouped thousands, two decimals.
export const toCents = (amount) => Math.round(Number(amount) * 100);
export const money = (cents) =>
  `₱${(cents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
