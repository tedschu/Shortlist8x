import { createHmac } from "crypto";

function secret(): string {
  const s = process.env.UNSUBSCRIBE_SECRET;
  if (!s) throw new Error("UNSUBSCRIBE_SECRET env var is not set");
  return s;
}

export function generateUnsubscribeToken(userId: string): string {
  return createHmac("sha256", secret()).update(userId).digest("hex");
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const expected = generateUnsubscribeToken(userId);
  // Constant-time comparison
  if (expected.length !== token.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  }
  return mismatch === 0;
}

export function buildUnsubscribeUrl(userId: string): string {
  const base = process.env.NEXTAUTH_URL ?? "";
  const token = generateUnsubscribeToken(userId);
  return `${base}/api/unsubscribe?userId=${encodeURIComponent(userId)}&token=${token}`;
}
