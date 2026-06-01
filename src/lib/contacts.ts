// Web Contact Picker API helper. Only available in some browsers (Android Chrome / Edge).
// Returns null when unavailable; component falls back to manual entry.

type PickedContact = { name?: string; tel?: string; email?: string };

export type PickerUnavailableReason =
  | "ok"
  | "no-navigator"
  | "no-api"
  | "insecure"
  | "iframe";

export function contactPickerStatus(): PickerUnavailableReason {
  if (typeof navigator === "undefined" || typeof window === "undefined") return "no-navigator";
  if (!("contacts" in navigator) || !("ContactsManager" in window)) return "no-api";
  if (!window.isSecureContext) return "insecure";
  // Contact Picker requires a top-level browsing context.
  try {
    if (window.top !== window.self) return "iframe";
  } catch {
    return "iframe";
  }
  return "ok";
}

export function isContactPickerSupported(): boolean {
  return contactPickerStatus() === "ok";
}

export async function pickContact(): Promise<PickedContact | null> {
  if (!isContactPickerSupported()) return null;
  // @ts-expect-error experimental API
  const props: string[] = await navigator.contacts.getProperties();
  const want: string[] = [];
  if (props.includes("name")) want.push("name");
  if (props.includes("tel")) want.push("tel");
  if (props.includes("email")) want.push("email");
  // The browser shows its own native permission/picker UI here.
  // If the user denies or dismisses, this either throws or returns [].
  // @ts-expect-error experimental API
  const result = await navigator.contacts.select(want, { multiple: false });
  if (!result || result.length === 0) return null;
  const c = result[0];
  return {
    name: Array.isArray(c.name) ? c.name[0] : c.name,
    tel: Array.isArray(c.tel) ? c.tel[0] : c.tel,
    email: Array.isArray(c.email) ? c.email[0] : c.email,
  };
}

// Normalize a phone for tel:/wa.me links: strip non-digits, keep leading +.
export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/[^\d]/g, "");
}

export function whatsappLink(phone: string, text?: string): string {
  const p = normalizePhone(phone).replace(/^\+/, "");
  return `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function smsLink(phone: string, text?: string): string {
  const p = normalizePhone(phone);
  return `sms:${p}${text ? `?body=${encodeURIComponent(text)}` : ""}`;
}
