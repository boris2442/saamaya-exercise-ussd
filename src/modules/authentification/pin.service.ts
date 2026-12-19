import { scrypt, timingSafeEqual } from "node:crypto";
import { prisma } from "../../config/database.js";

export const MAX_PIN_ATTEMPTS = 3;
const PIN_REGEX = /^\d{4}$/;
const SCRYPT_KEY_LEN = 64;

export type PinFailureReason = "FORMAT" | "NOT_FOUND" | "MISMATCH";

export interface PinVerificationResult {
  valid: boolean;
reason?: PinFailureReason | undefined;
}

export interface PinAttemptResult {
  valid: boolean;
  locked: boolean;
  attempts: number;
  remaining: number;
reason?: PinFailureReason | undefined;
}

function derivePinKeyHex(pin: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, SCRYPT_KEY_LEN, (err, key) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(key.toString("hex"));
    });
  });
}

function compareHexBuffers(expectedHex: string, actualHex: string): boolean {
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = Buffer.from(actualHex, "hex");

  if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, actualBuf);
}

export async function verifyClientPin(
  msisdn: string,
  pinInput: string
): Promise<PinVerificationResult> {
  if (!PIN_REGEX.test(pinInput)) {
    return { valid: false, reason: "FORMAT" };
  }

  const client = await prisma.clients.findUnique({
    where: { msisdn },
    select: {
      pin_credentials: {
        select: { pin_hash: true },
      },
    },
  });

  const stored = client?.pin_credentials?.pin_hash;
  if (!stored) {
    return { valid: false, reason: "NOT_FOUND" };
  }

  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) {
    return { valid: false, reason: "NOT_FOUND" };
  }

  const actualHex = await derivePinKeyHex(pinInput, salt);
  const valid = compareHexBuffers(expectedHex, actualHex);

  return valid ? { valid: true } : { valid: false, reason: "MISMATCH" };
}

export async function evaluatePinAttempt(
  msisdn: string,
  pinInput: string,
  currentAttempts = 0
): Promise<PinAttemptResult> {
  const check = await verifyClientPin(msisdn, pinInput);

  if (check.valid) {
    return {
      valid: true,
      locked: false,
      attempts: 0,
      remaining: MAX_PIN_ATTEMPTS,
    };
  }

  const attempts = currentAttempts + 1;
  const locked = attempts >= MAX_PIN_ATTEMPTS;
  const remaining = Math.max(0, MAX_PIN_ATTEMPTS - attempts);

  return {
    valid: false,
    locked,
    attempts,
    remaining,
    reason: check.reason,
  };
}
