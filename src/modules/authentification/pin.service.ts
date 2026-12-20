// import { scrypt, timingSafeEqual } from "node:crypto";
// import { prisma } from "../../config/database.js";

// export const MAX_PIN_ATTEMPTS = 3;
// const PIN_REGEX = /^\d{4}$/;
// const SCRYPT_KEY_LEN = 64;

// export type PinFailureReason = "FORMAT" | "NOT_FOUND" | "MISMATCH";

// export interface PinVerificationResult {
//   valid: boolean;
// reason?: PinFailureReason | undefined;
// }

// export interface PinAttemptResult {
//   valid: boolean;
//   locked: boolean;
//   attempts: number;
//   remaining: number;
// reason?: PinFailureReason | undefined;
// }

// function derivePinKeyHex(pin: string, salt: string): Promise<string> {
//   return new Promise((resolve, reject) => {
//     scrypt(pin, salt, SCRYPT_KEY_LEN, (err, key) => {
//       if (err) {
//         reject(err);
//         return;
//       }
//       resolve(key.toString("hex"));
//     });
//   });
// }

// function compareHexBuffers(expectedHex: string, actualHex: string): boolean {
//   const expectedBuf = Buffer.from(expectedHex, "hex");
//   const actualBuf = Buffer.from(actualHex, "hex");

//   if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
//     return false;
//   }

//   return timingSafeEqual(expectedBuf, actualBuf);
// }

// export async function verifyClientPin(
//   msisdn: string,
//   pinInput: string
// ): Promise<PinVerificationResult> {
//   if (!PIN_REGEX.test(pinInput)) {
//     return { valid: false, reason: "FORMAT" };
//   }

//   const client = await prisma.clients.findUnique({
//     where: { msisdn },
//     select: {
//       pin_credentials: {
//         select: { pin_hash: true },
//       },
//     },
//   });

//   const stored = client?.pin_credentials?.pin_hash;
//   if (!stored) {
//     return { valid: false, reason: "NOT_FOUND" };
//   }

//   const [salt, expectedHex] = stored.split(":");
//   if (!salt || !expectedHex) {
//     return { valid: false, reason: "NOT_FOUND" };
//   }

//   const actualHex = await derivePinKeyHex(pinInput, salt);
//   const valid = compareHexBuffers(expectedHex, actualHex);

//   return valid ? { valid: true } : { valid: false, reason: "MISMATCH" };
// }

// export async function evaluatePinAttempt(
//   msisdn: string,
//   pinInput: string,
//   currentAttempts = 0
// ): Promise<PinAttemptResult> {
//   const check = await verifyClientPin(msisdn, pinInput);

//   if (check.valid) {
//     return {
//       valid: true,
//       locked: false,
//       attempts: 0,
//       remaining: MAX_PIN_ATTEMPTS,
//     };
//   }

//   const attempts = currentAttempts + 1;
//   const locked = attempts >= MAX_PIN_ATTEMPTS;
//   const remaining = Math.max(0, MAX_PIN_ATTEMPTS - attempts);

//   return {
//     valid: false,
//     locked,
//     attempts,
//     remaining,
//     reason: check.reason,
//   };
// }













import { scrypt, timingSafeEqual } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/database.js";

export const MAX_PIN_ATTEMPTS = 3;

// Durée initiale proposée : 15 minutes.
export const PIN_LOCK_DURATION_MS = 15 * 60 * 1000;

const PIN_REGEX = /^\d{4}$/;
const SCRYPT_KEY_LEN = 64;

export type PinFailureReason =
  | "FORMAT"
  | "NOT_FOUND"
  | "MISMATCH"
  | "LOCKED";

export interface PinAttemptResult {
  valid: boolean;
  locked: boolean;
  attempts: number;
  remaining: number;
  reason?: PinFailureReason;
}

interface PinCredentialRow {
  id: string;
  pin_hash: string;
  failed_attempts: number;
  locked_until: Date | null;
}

function derivePinKeyHex(
  pin: string,
  salt: string
): Promise<string> {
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

function compareHexBuffers(
  expectedHex: string,
  actualHex: string
): boolean {
  if (!/^[a-f0-9]{128}$/i.test(expectedHex)) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const actualBuf = Buffer.from(actualHex, "hex");

  return (
    expectedBuf.length === actualBuf.length &&
    timingSafeEqual(expectedBuf, actualBuf)
  );
}

export async function evaluatePinAttempt(
  msisdn: string,
  pinInput: string
): Promise<PinAttemptResult> {

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    // Verrouillage de la ligne du compte pendant
    // toute l'évaluation du PIN.
    const credentials = await tx.$queryRaw<PinCredentialRow[]>(
      Prisma.sql`
        SELECT
          pc.id,
          pc.pin_hash,
          pc.failed_attempts,
          pc.locked_until
        FROM pin_credentials pc
        INNER JOIN clients c
          ON c.id = pc.client_id
        WHERE c.msisdn = ${msisdn}
        FOR UPDATE OF pc
      `
    );

    const credential = credentials[0];

    if (!credential) {
      return {
        valid: false,
        locked: false,
        attempts: 0,
        remaining: MAX_PIN_ATTEMPTS,
        reason: "NOT_FOUND",
      };
    }

    let attempts = credential.failed_attempts;

    // Vérification du blocage en cours.
    if (
      credential.locked_until &&
      credential.locked_until.getTime() > now.getTime()
    ) {
      return {
        valid: false,
        locked: true,
        attempts,
        remaining: 0,
        reason: "LOCKED",
      };
    }

    // Déblocage automatique après expiration du délai.
    if (
      credential.locked_until &&
      credential.locked_until.getTime() <= now.getTime()
    ) {
      await tx.pin_credentials.update({
        where: { id: credential.id },
        data: {
          failed_attempts: 0,
          locked_until: null,
        },
      });

      attempts = 0;
    }

    // Protection contre un compteur arrivé à 3
    // sans date de blocage enregistrée.
    if (attempts >= MAX_PIN_ATTEMPTS) {
      await tx.pin_credentials.update({
        where: { id: credential.id },
        data: {
          locked_until: new Date(now.getTime() + PIN_LOCK_DURATION_MS),
        },
      });

      return {
        valid: false,
        locked: true,
        attempts,
        remaining: 0,
        reason: "LOCKED",
      };
    }

    // Un format incorrect ne consomme pas une tentative
    // d'authentification.
    if (!PIN_REGEX.test(pinInput)) {
      return {
        valid: false,
        locked: false,
        attempts,
        remaining: MAX_PIN_ATTEMPTS - attempts,
        reason: "FORMAT",
      };
    }

    const [salt, expectedHex] = credential.pin_hash.split(":");

    if (!salt || !expectedHex) {
      return {
        valid: false,
        locked: false,
        attempts,
        remaining: MAX_PIN_ATTEMPTS - attempts,
        reason: "NOT_FOUND",
      };
    }

    const actualHex = await derivePinKeyHex(pinInput, salt);

    const valid = compareHexBuffers(expectedHex, actualHex);

    // PIN correct : réinitialisation du compteur.
    if (valid) {
      await tx.pin_credentials.update({
        where: { id: credential.id },
        data: {
          failed_attempts: 0,
          locked_until: null,
        },
      });

      return {
        valid: true,
        locked: false,
        attempts: 0,
        remaining: MAX_PIN_ATTEMPTS,
      };
    }

    // PIN incorrect : incrémentation persistante.
    attempts += 1;

    const locked = attempts >= MAX_PIN_ATTEMPTS;

    const lockedUntil = locked
      ? new Date(now.getTime() + PIN_LOCK_DURATION_MS)
      : null;

    await tx.pin_credentials.update({
      where: { id: credential.id },
      data: {
        failed_attempts: attempts,
        locked_until: lockedUntil,
      },
    });

    return {
      valid: false,
      locked,
      attempts,
      remaining: Math.max(0, MAX_PIN_ATTEMPTS - attempts),
      reason: locked ? "LOCKED" : "MISMATCH",
    };
  });
}
