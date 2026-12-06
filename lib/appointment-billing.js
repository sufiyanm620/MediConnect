export function summarizeBilling(appointments) {
  const billed = new Map();
  const collected = new Map();
  function add(total, currency, cents) {
    total.set(currency, (total.get(currency) || 0) + cents);
  }
  for (const item of appointments) {
    if (item.status !== "completed") continue;
    const match = String(item.fees || "").trim().match(/^([^\d,.-]*?)\s*(\d+(?:,\d{2,3})*)(?:\.(\d{1,2}))?\s*([^\d,.-]*?)$/);
    if (!match) continue;
    const currency = (match[1] || match[4]).trim();
    const cents = Number(match[2].replace(/,/g, "")) * 100 + Number((match[3] || "").padEnd(2, "0"));
    if (!Number.isSafeInteger(cents)) continue;
    add(billed, currency, cents * (item.count ?? 1));
    if (item.paymentStatus === "paid") add(collected, currency, cents * (item.count ?? 1));
  }
  const format = (totals) => [...totals].map(([currency, cents]) =>
    `${currency}${/^[a-zA-Z]{3}$/.test(currency) ? " " : ""}${(cents / 100).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })}`).join(" / ") || "0";
  return { billed: format(billed), collected: format(collected) };
}
