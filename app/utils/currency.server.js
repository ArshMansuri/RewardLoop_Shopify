const currencySymbols = {
  USD: "$",
  CAD: "$",
  AUD: "$",
  NZD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  CNY: "¥",
  SGD: "$",
  HKD: "$",
  AED: "د.إ",
  SAR: "ر.س",
};

export function getCurrencySymbol(currencyCode) {
  const normalizedCode = String(currencyCode || "USD").toUpperCase();
  return currencySymbols[normalizedCode] || normalizedCode;
}
