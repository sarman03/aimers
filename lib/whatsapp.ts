export function normalizeIndianNumber(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return "";
}

export function buildWhatsAppLink(number: string, message: string): string {
  return `https://wa.me/${normalizeIndianNumber(number)}?text=${encodeURIComponent(message)}`;
}
