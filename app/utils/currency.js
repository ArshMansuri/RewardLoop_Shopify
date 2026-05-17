export function formatMoney(value, currencyCode = "USD", locale = "en") {
  const number = Number(value || 0);

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 2,
  }).format(number);
}

export function getCurrencyLabel(currencyCode = "USD", currencySymbol = "$") {
  return `${currencyCode} (${currencySymbol})`;
}

export function rewardValueLabel(type, value, currencyCode = "USD") {
  if (type === "free_shipping") return "Free shipping";
  if (type === "fixed") return `${formatMoney(value, currencyCode)} off`;
  return `${value || 0}% off`;
}
