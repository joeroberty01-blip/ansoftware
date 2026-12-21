// What a client receives for an invoice: email, SMS and the WhatsApp text the
// Admin sends. Pure functions (no sending), usable on server and browser.

export interface InvoiceMessageInput {
  documentNumber: string;
  clientName: string;
  items: { description: string; total: string }[];
  totalAmount: string;
  dueDate: string | null; // "7 Jan 2027"
  windowLabel: string | null; // "1 – 31 Dec 2026"
  paymentInstructions: string | null;
}

/** "1500000.00" → "1,500,000"; keeps cents when there are any. String maths only. */
export function tzs(amount: string): string {
  const [whole, cents = ""] = amount.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cents && /[1-9]/.test(cents) ? `${grouped}.${cents.padEnd(2, "0").slice(0, 2)}` : grouped;
}

/** A wa.me link with the message ready; Tanzanian numbers get the 255 prefix. */
export function whatsappLink(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `255${digits.slice(1)}`;
  else if (digits.length === 9) digits = `255${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function sentence(s: string) {
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function invoiceSms(m: InvoiceMessageInput): string {
  const parts = [
    `Afya Nyumbani: Habari ${firstName(m.clientName)}, ankara ${m.documentNumber}`,
    m.windowLabel ? ` ya ${m.windowLabel}` : "",
    `: TZS ${tzs(m.totalAmount)}`,
    m.dueDate ? `, lipa kabla ya ${m.dueDate}` : "",
    ".",
    m.paymentInstructions ? ` ${sentence(m.paymentInstructions.replace(/\s+/g, " ").trim())}` : "",
    " Asante.",
  ];
  return parts.join("");
}

export function invoiceWhatsApp(m: InvoiceMessageInput): string {
  const lines = [
    `Habari ${firstName(m.clientName)},`,
    ``,
    `Hii ni ankara yako kutoka Afya Nyumbani Home Care.`,
    `Ankara: ${m.documentNumber}`,
    m.windowLabel ? `Kipindi: ${m.windowLabel}` : null,
    ...m.items.map((i) => `• ${i.description}: TZS ${tzs(i.total)}`),
    `Jumla: TZS ${tzs(m.totalAmount)}`,
    m.dueDate ? `Lipa kabla ya: ${m.dueDate}` : null,
    m.paymentInstructions ? `` : null,
    m.paymentInstructions ? `Jinsi ya kulipa:\n${m.paymentInstructions.trim()}` : null,
    ``,
    `Asante kwa kutuamini.`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function invoiceEmail(m: InvoiceMessageInput): { subject: string; text: string; html: string } {
  const subject = `Ankara ${m.documentNumber} – Afya Nyumbani Home Care${m.windowLabel ? ` (${m.windowLabel})` : ""}`;
  const text = invoiceWhatsApp(m);
  const rows = m.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #e4e4e7">${esc(i.description)}</td>` +
        `<td style="padding:6px 0;border-bottom:1px solid #e4e4e7;text-align:right">TZS ${tzs(i.total)}</td></tr>`
    )
    .join("");
  const html = `<div style="font-family:Arial,sans-serif;color:#18181b;max-width:560px">
<p style="font-size:18px;font-weight:bold;color:#0d4ea6;margin:0 0 4px">Afya Nyumbani Home Care</p>
<p style="margin:0 0 16px;color:#52525b">Ankara ${esc(m.documentNumber)}${m.windowLabel ? ` · ${esc(m.windowLabel)}` : ""}</p>
<p>Habari ${esc(firstName(m.clientName))},</p>
<p>Hii ni ankara yako ya huduma.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
<tr><td style="padding:8px 0;font-weight:bold">Jumla</td><td style="padding:8px 0;text-align:right;font-weight:bold">TZS ${tzs(m.totalAmount)}</td></tr></table>
${m.dueDate ? `<p><b>Lipa kabla ya:</b> ${esc(m.dueDate)}</p>` : ""}
${m.paymentInstructions ? `<p><b>Jinsi ya kulipa:</b><br>${esc(m.paymentInstructions.trim()).replace(/\n/g, "<br>")}</p>` : ""}
<p>Asante kwa kutuamini.</p></div>`;
  return { subject, text, html };
}
