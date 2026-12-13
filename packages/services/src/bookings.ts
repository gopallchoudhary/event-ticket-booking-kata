export function totalPrice(unit: string, tickets: number) {
  const [whole, fraction = ""] = unit.split(".");
  const cents = BigInt(whole + fraction.padEnd(2, "0")) * BigInt(tickets);
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}
