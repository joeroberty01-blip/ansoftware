import "server-only";

/**
 * Text messages through Beem Africa (https://beem.africa), common in
 * Tanzania. Needs BEEM_API_KEY, BEEM_SECRET_KEY and BEEM_SENDER_ID (the
 * sender name Beem approved for the account). Without them nothing is sent
 * and callers record the SMS as skipped.
 */
export function smsConfigured(): boolean {
  return Boolean(process.env.BEEM_API_KEY && process.env.BEEM_SECRET_KEY && process.env.BEEM_SENDER_ID);
}

/** "0712 345 678", "+255 712 345 678", "712345678" → "255712345678"; null if it isn't a Tanzanian mobile. */
export function tanzaniaMobile(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `255${digits.slice(1)}`;
  else if (digits.length === 9) digits = `255${digits}`;
  return /^255[67]\d{8}$/.test(digits) ? digits : null;
}

export async function sendSms(to: string, message: string): Promise<void> {
  if (!smsConfigured()) throw new Error("SMS is not set up (BEEM_API_KEY, BEEM_SECRET_KEY, BEEM_SENDER_ID)");
  const number = tanzaniaMobile(to);
  if (!number) throw new Error(`Not a Tanzanian mobile number: ${to}`);
  const auth = Buffer.from(`${process.env.BEEM_API_KEY}:${process.env.BEEM_SECRET_KEY}`).toString("base64");
  const res = await fetch("https://apisms.beem.africa/v1/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
    body: JSON.stringify({
      source_addr: process.env.BEEM_SENDER_ID,
      encoding: 0,
      message,
      recipients: [{ recipient_id: 1, dest_addr: number }],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Beem answered ${res.status}: ${body.slice(0, 200)}`);
}
