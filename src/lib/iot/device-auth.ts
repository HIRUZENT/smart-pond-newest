import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function createDeviceApiToken() {
  return randomBytes(32).toString("base64url");
}

export function hashDeviceApiToken(token: string) {
  return `sha256:${createHash("sha256").update(token).digest("hex")}`;
}

export function verifyDeviceApiToken(
  request: Request,
  storedTokenHash: string | null | undefined
) {
  if (!storedTokenHash?.startsWith("sha256:")) return false;

  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim();

  if (!supplied) return false;

  const actual = Buffer.from(hashDeviceApiToken(supplied));
  const expected = Buffer.from(storedTokenHash);

  return actual.length === expected.length &&
    timingSafeEqual(actual, expected);
}

export function verifyRegistrationSecret(request: Request) {
  const expected = process.env.IOT_REGISTRATION_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim();

  if (!expected || !supplied) return false;

  const actual = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);

  return actual.length === expectedBuffer.length &&
    timingSafeEqual(actual, expectedBuffer);
}

export function isValidDeviceCode(value: string) {
  // RTDB keys cannot contain ".", "#", "$", "[", "]", or "/".
  return /^[A-Za-z0-9_-]{3,64}$/.test(value);
}
