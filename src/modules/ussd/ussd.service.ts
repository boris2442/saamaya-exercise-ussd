// import { prisma } from "../../config/database.js";
// // import { verifyClientPin } from "../authentification/pin.service.js";

// import { evaluatePinAttempt } from "../authentification/pin.service.js";
// import { processMerchantPayment } from "../payments/payments.service.js";
// import {
//   getActiveMenuProducts,
//   recordProductFailure,
//   recordProductSuccess,
// } from "../products/products.service.js";
// import {
//   findOrCreateSession,
//   updateSessionStep,
// } from "../sessions/sessions.service.js";

// export interface UssdInput {
//   sessionId: string;
//   msisdn: string;
//   saisie: string;
// }

// export interface UssdResponse {
//   action: "CONTINUER" | "TERMINER";
//   message: string;
// }

// type Lang = "FR" | "EN";

// // interface SessionContext {
// //   merchantId?: string;
// //   merchantCode?: string;
// //   merchantName?: string;
// //   amount?: number;
// //   pinAttempts?: number;
// // }

// interface SessionContext {
//   merchantId?: string;
//   merchantCode?: string;
//   merchantName?: string;
//   amount?: number;
// }

// function formatLanguageScreen(invalidChoice = false): string {
//   const prefix = invalidChoice ? "Choix invalide.\n" : "Bienvenue.\n";
//   return `${prefix}1. Francais\n2. English`;
// }

// function formatMerchantScreen(lang: Lang, errorMsg?: string): string {
//   const head = errorMsg ? `${errorMsg}\n` : "";
//   return lang === "FR"
//     ? `${head}Code marchand:\n0. Retour\n00. Menu`
//     : `${head}Merchant code:\n0. Back\n00. Menu`;
// }

// function formatAmountScreen(lang: Lang, errorMsg?: string): string {
//   const head = errorMsg ? `${errorMsg}\n` : "";
//   return lang === "FR"
//     ? `${head}Montant (500-100000 FCFA):\n0. Retour\n00. Menu`
//     : `${head}Amount (500-100000 FCFA):\n0. Back\n00. Menu`;
// }

// function formatPinScreen(lang: Lang, errorMsg?: string): string {
//   const head = errorMsg ? `${errorMsg}\n` : "";
//   return lang === "FR"
//     ? `${head}Code PIN (4 chiffres):\n0. Retour\n00. Menu`
//     : `${head}PIN code (4 digits):\n0. Back\n00. Menu`;
// }

// function parseValidAmount(raw: string): number | null {
//   if (!/^\d+$/.test(raw)) {
//     return null;
//   }
//   const value = Number(raw);
//   if (!Number.isInteger(value) || value < 500 || value > 100000) {
//     return null;
//   }
//   return value;
// }

// async function buildMenuMessage(lang: Lang): Promise<string> {
//   const activeProducts = await getActiveMenuProducts();

//   if (activeProducts.length === 0) {
//     return lang === "FR"
//       ? "Menu:\nAucun service disponible."
//       : "Menu:\nNo service available.";
//   }

//   const lines = activeProducts.map((product, index) => {
//     const label = lang === "FR" ? product.name_fr : product.name_en;
//     return `${index + 1}. ${label}`;
//   });

//   return `Menu:\n${lines.join("\n")}`;
// }

// export async function processUssd(input: UssdInput): Promise<UssdResponse> {
//   const saisie = input.saisie.trim();
//   const session = await findOrCreateSession(input.sessionId, input.msisdn);
//   const currentLang: Lang = session.language === "EN" ? "EN" : "FR";
//   const ctx = (session.context ?? {}) as SessionContext;

//   // ÉTAPE 1 : CHOIX DE LA LANGUE
//   if (session.current_step === "LANGUAGE") {
//     if (saisie === "1" || saisie === "2") {
//       const language: Lang = saisie === "1" ? "FR" : "EN";
//       await updateSessionStep(session.session_id, "MENU", language, {});

//       return {
//         action: "CONTINUER",
//         message: await buildMenuMessage(language),
//       };
//     }

//     return {
//       action: "CONTINUER",
//       message: formatLanguageScreen(saisie.length > 0),
//     };
//   }

//   // ÉTAPE 2 : MENU PRINCIPAL DYNAMIQUE
//   if (session.current_step === "MENU") {
//     const activeProducts = await getActiveMenuProducts();
//     const index = /^\d+$/.test(saisie) ? Number(saisie) - 1 : -1;
//     const selectedProduct = index >= 0 ? activeProducts[index] : undefined;

//     if (!selectedProduct) {
//       const prefix =
//         currentLang === "FR" ? "Choix invalide.\n" : "Invalid choice.\n";
//       return {
//         action: "CONTINUER",
//         message: `${prefix}${await buildMenuMessage(currentLang)}`,
//       };
//     }

//     if (selectedProduct.code === "PAYMENT") {
//       await recordProductSuccess("PAYMENT");
//       await updateSessionStep(
//         session.session_id,
//         "MERCHANT_CODE",
//         currentLang,
//         {},
//       );
//       return {
//         action: "CONTINUER",
//         message: formatMerchantScreen(currentLang),
//       };
//     }

//     const label =
//       currentLang === "FR" ? selectedProduct.name_fr : selectedProduct.name_en;

//     // Simulation simple d'indisponibilité si l'adresse commence par "down://"
//     if (selectedProduct.service_address.startsWith("down://")) {
//       await recordProductFailure(
//         selectedProduct.code,
//         `Service indisponible (${selectedProduct.service_address})`,
//       );
//       return {
//         action: "TERMINER",
//         message:
//           currentLang === "FR"
//             ? `${label}: service indisponible.`
//             : `${label}: service unavailable.`,
//       };
//     }

//     await recordProductSuccess(selectedProduct.code);
//     return {
//       action: "TERMINER",
//       message:
//         currentLang === "FR"
//           ? `${label}: service en attente.`
//           : `${label}: service pending.`,
//     };
//   }

//   // ÉTAPE 3 : SAISIE DU CODE MARCHAND
//   if (session.current_step === "MERCHANT_CODE") {
//     if (saisie === "0" || saisie === "00") {
//       await updateSessionStep(session.session_id, "MENU", currentLang, {});
//       return {
//         action: "CONTINUER",
//         message: await buildMenuMessage(currentLang),
//       };
//     }

//     const merchant = await prisma.merchants.findUnique({
//       where: { code: saisie.toUpperCase() },
//       select: { id: true, code: true, name: true, is_active: true },
//     });

//     if (!merchant || !merchant.is_active) {
//       const err =
//         currentLang === "FR"
//           ? "Marchand inconnu ou inactif."
//           : "Unknown or inactive merchant.";
//       return {
//         action: "CONTINUER",
//         message: formatMerchantScreen(currentLang, err),
//       };
//     }

//     const nextCtx: SessionContext = {
//       merchantId: merchant.id,
//       merchantCode: merchant.code,
//       merchantName: merchant.name,
//     };

//     await updateSessionStep(
//       session.session_id,
//       "AMOUNT",
//       currentLang,
//       nextCtx as Record<string, unknown>,
//     );

//     return {
//       action: "CONTINUER",
//       message: formatAmountScreen(currentLang),
//     };
//   }

//   // ÉTAPE 4 : SAISIE DU MONTANT
//   if (session.current_step === "AMOUNT") {
//     if (saisie === "00") {
//       await updateSessionStep(session.session_id, "MENU", currentLang, {});
//       return {
//         action: "CONTINUER",
//         message: await buildMenuMessage(currentLang),
//       };
//     }

//     if (saisie === "0") {
//       await updateSessionStep(
//         session.session_id,
//         "MERCHANT_CODE",
//         currentLang,
//         {},
//       );
//       return {
//         action: "CONTINUER",
//         message: formatMerchantScreen(currentLang),
//       };
//     }

//     const amount = parseValidAmount(saisie);
//     if (amount === null) {
//       const err =
//         currentLang === "FR"
//           ? "Montant invalide (500-100000)."
//           : "Invalid amount (500-100000).";
//       return {
//         action: "CONTINUER",
//         message: formatAmountScreen(currentLang, err),
//       };
//     }

//     const nextCtx: SessionContext = {
//       ...ctx,
//       amount,
//     };

//     await updateSessionStep(
//       session.session_id,
//       "SUMMARY",
//       currentLang,
//       nextCtx as Record<string, unknown>,
//     );

//     return {
//       action: "CONTINUER",
//       message:
//         currentLang === "FR"
//           ? `Marchand: ${ctx.merchantName}\nMontant: ${amount} FCFA\n1. Confirmer\n2. Annuler`
//           : `Merchant: ${ctx.merchantName}\nAmount: ${amount} FCFA\n1. Confirm\n2. Cancel`,
//     };
//   }

//   // ÉTAPE 5 : RÉCAPITULATIF (CONFIRMER / ANNULER)
//   if (session.current_step === "SUMMARY") {
//     if (saisie === "00") {
//       await updateSessionStep(session.session_id, "MENU", currentLang, {});
//       return {
//         action: "CONTINUER",
//         message: await buildMenuMessage(currentLang),
//       };
//     }

//     if (saisie === "0") {
//       await updateSessionStep(session.session_id, "AMOUNT", currentLang, {
//         merchantId: ctx.merchantId,
//         merchantCode: ctx.merchantCode,
//         merchantName: ctx.merchantName,
//       } as Record<string, unknown>);
//       return {
//         action: "CONTINUER",
//         message: formatAmountScreen(currentLang),
//       };
//     }

//     if (saisie === "2") {
//       await updateSessionStep(
//         session.session_id,
//         "TERMINATED",
//         currentLang,
//         {},
//       );
//       return {
//         action: "TERMINER",
//         message:
//           currentLang === "FR" ? "Paiement annule." : "Payment cancelled.",
//       };
//     }

//     // if (saisie === "1") {
//     //   await updateSessionStep(
//     //     session.session_id,
//     //     "PIN",
//     //     currentLang,
//     //     {
//     //       ...ctx,
//     //       pinAttempts: 0,
//     //     } as Record<string, unknown>
//     //   );
//     if (saisie === "1") {
//       await updateSessionStep(session.session_id, "PIN", currentLang, {
//         ...ctx,
//       } as Record<string, unknown>);
//       return {
//         action: "CONTINUER",
//         message: formatPinScreen(currentLang),
//       };
//     }

//     const prefix =
//       currentLang === "FR"
//         ? "Choix invalide (1, 2, 0 ou 00).\n"
//         : "Invalid choice (1, 2, 0 or 00).\n";
//     return {
//       action: "CONTINUER",
//       message: `${prefix}${
//         currentLang === "FR"
//           ? `Marchand: ${ctx.merchantName}\nMontant: ${ctx.amount} FCFA\n1. Confirmer\n2. Annuler`
//           : `Merchant: ${ctx.merchantName}\nAmount: ${ctx.amount} FCFA\n1. Confirm\n2. Cancel`
//       }`,
//     };
//   }

//   // ÉTAPE 6 : VÉRIFICATION DU CODE PIN (3 ESSAIS MAX, SANS LOGUER LE PIN)
//   if (session.current_step === "PIN") {
//     if (saisie === "00") {
//       await updateSessionStep(session.session_id, "MENU", currentLang, {});
//       return {
//         action: "CONTINUER",
//         message: await buildMenuMessage(currentLang),
//       };
//     }

//     if (saisie === "0") {
//       await updateSessionStep(session.session_id, "SUMMARY", currentLang, {
//         merchantId: ctx.merchantId,
//         merchantCode: ctx.merchantCode,
//         merchantName: ctx.merchantName,
//         amount: ctx.amount,
//       } as Record<string, unknown>);
//       return {
//         action: "CONTINUER",
//         message:
//           currentLang === "FR"
//             ? `Marchand: ${ctx.merchantName}\nMontant: ${ctx.amount} FCFA\n1. Confirmer\n2. Annuler`
//             : `Merchant: ${ctx.merchantName}\nAmount: ${ctx.amount} FCFA\n1. Confirm\n2. Cancel`,
//       };
//     }

//     // const result = await verifyClientPin(input.msisdn, saisie);

//     // if (!result.valid) {
//     //   const attempts = (ctx.pinAttempts ?? 0) + 1;
//     //   const maxAttempts = 3;

//     //   if (attempts >= maxAttempts) {
//     //     await updateSessionStep(session.session_id, "TERMINATED", currentLang, {
//     //       ...ctx,
//     //       pinAttempts: attempts,
//     //     } as Record<string, unknown>);
//     //     return {
//     //       action: "TERMINER",
//     //       message:
//     //         currentLang === "FR"
//     //           ? "PIN incorrect 3 fois. Session bloquee."
//     //           : "3 failed PIN attempts. Session locked.",
//     //     };
//     //   }

//     //   await updateSessionStep(session.session_id, "PIN", currentLang, {
//     //     ...ctx,
//     //     pinAttempts: attempts,
//     //   } as Record<string, unknown>);

//     //   const remaining = maxAttempts - attempts;
//     //   const err =
//     //     result.reason === "FORMAT"
//     //       ? currentLang === "FR"
//     //         ? `PIN a 4 chiffres requis (${remaining} essai(s)).`
//     //         : `4-digit PIN required (${remaining} left).`
//     //       : currentLang === "FR"
//     //         ? `PIN incorrect (${remaining} essai(s)).`
//     //         : `Wrong PIN (${remaining} left).`;

//     //   return {
//     //     action: "CONTINUER",
//     //     message: formatPinScreen(currentLang, err),
//     //   };
//     // }







// const result = await evaluatePinAttempt(
//   input.msisdn,
//   saisie
// );

// // Compte bloqué.
// if (result.locked) {
//   await updateSessionStep(
//     session.session_id,
//     "TERMINATED",
//     currentLang,
//     {}
//   );

//   return {
//     action: "TERMINER",
//     message:
//       currentLang === "FR"
//         ? "Compte temporairement bloque apres 3 tentatives incorrectes."
//         : "Account temporarily locked after 3 incorrect attempts.",
//   };
// }

// // Format incorrect : aucun essai consommé.
// if (result.reason === "FORMAT") {
//   return {
//     action: "CONTINUER",
//     message: formatPinScreen(
//       currentLang,
//       currentLang === "FR"
//         ? "PIN a 4 chiffres requis."
//         : "A 4-digit PIN is required."
//     ),
//   };
// }

// // Aucun PIN configuré.
// if (result.reason === "NOT_FOUND") {
//   await updateSessionStep(
//     session.session_id,
//     "TERMINATED",
//     currentLang,
//     {}
//   );

//   return {
//     action: "TERMINER",
//     message:
//       currentLang === "FR"
//         ? "Aucun code PIN configure pour ce compte."
//         : "No PIN configured for this account.",
//   };
// }

// // PIN incorrect.
// if (!result.valid) {
//   const err =
//     currentLang === "FR"
//       ? `PIN incorrect (${result.remaining} essai(s) restant(s)).`
//       : `Incorrect PIN (${result.remaining} attempt(s) remaining).`;

//   return {
//     action: "CONTINUER",
//     message: formatPinScreen(currentLang, err),
//   };
// }







//     if (!ctx.merchantId || typeof ctx.amount !== "number") {
//       await updateSessionStep(
//         session.session_id,
//         "TERMINATED",
//         currentLang,
//         {},
//       );
//       return {
//         action: "TERMINER",
//         message:
//           currentLang === "FR"
//             ? "Contexte de paiement incomplet."
//             : "Incomplete payment context.",
//       };
//     }

//     const payment = await processMerchantPayment({
//       sessionDbId: session.id,
//       merchantId: ctx.merchantId,
//       amount: ctx.amount,
//     });

//     await updateSessionStep(session.session_id, "TERMINATED", currentLang, {
//       ...ctx,
//       pinAttempts: 0,
//       paymentReference: payment.reference,
//     } as Record<string, unknown>);

//     if (payment.status === "FAILED") {
//       return {
//         action: "TERMINER",
//         message:
//           currentLang === "FR"
//             ? `Paiement refuse (solde insuffisant). Ref: ${payment.reference}`
//             : `Payment declined (insufficient balance). Ref: ${payment.reference}`,
//       };
//     }

//     if (payment.status === "PENDING") {
//       return {
//         action: "TERMINER",
//         message:
//           currentLang === "FR"
//             ? `Paiement de ${payment.amount} FCFA en cours. Confirmation par notification. Ref: ${payment.reference}`
//             : `Payment of ${payment.amount} FCFA in progress. Confirmed via notification. Ref: ${payment.reference}`,
//       };
//     }

//     return {
//       action: "TERMINER",
//       message:
//         currentLang === "FR"
//           ? `Paiement reussi (${payment.amount} FCFA). Ref: ${payment.reference}`
//           : `Payment successful (${payment.amount} FCFA). Ref: ${payment.reference}`,
//     };
//   }

//   return {
//     action: "CONTINUER",
//     message:
//       currentLang === "FR" ? "Une erreur est survenue." : "An error occurred.",
//   };
// }






















import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/database.js";
import { evaluatePinAttempt } from "../authentification/pin.service.js";
import { processMerchantPayment } from "../payments/payments.service.js";
import {
  getActiveMenuProducts,
  recordProductFailure,
  recordProductSuccess,
} from "../products/products.service.js";
import {
  findOrCreateSession,
  updateSessionStep,
  finishSession,
} from "../sessions/sessions.service.js";

export interface UssdInput {
  sessionId: string;
  msisdn: string;
  saisie: string;
}

export interface UssdResponse {
  action: "CONTINUER" | "TERMINER";
  message: string;
}

type Lang = "FR" | "EN";
type TerminalStatus = "COMPLETED" | "CANCELLED";

interface SessionContext extends Record<string, unknown> {
  merchantId?: string;
  merchantCode?: string;
  merchantName?: string;
  amount?: number;
  paymentReference?: string;
}

function formatLanguageScreen(invalidChoice = false): string {
  const prefix = invalidChoice ? "Choix invalide.\n" : "Bienvenue.\n";
  return `${prefix}1. Francais\n2. English`;
}

function formatMerchantScreen(lang: Lang, errorMsg?: string): string {
  const head = errorMsg ? `${errorMsg}\n` : "";

  return lang === "FR"
    ? `${head}Code marchand:\n0. Retour\n00. Menu`
    : `${head}Merchant code:\n0. Back\n00. Menu`;
}

function formatAmountScreen(lang: Lang, errorMsg?: string): string {
  const head = errorMsg ? `${errorMsg}\n` : "";

  return lang === "FR"
    ? `${head}Montant (500-100000 FCFA):\n0. Retour\n00. Menu`
    : `${head}Amount (500-100000 FCFA):\n0. Back\n00. Menu`;
}

function formatPinScreen(lang: Lang, errorMsg?: string): string {
  const head = errorMsg ? `${errorMsg}\n` : "";

  return lang === "FR"
    ? `${head}Code PIN (4 chiffres):\n0. Retour\n00. Menu`
    : `${head}PIN code (4 digits):\n0. Back\n00. Menu`;
}

function formatSummaryScreen(
  lang: Lang,
  context: SessionContext
): string {
  return lang === "FR"
    ? `Marchand: ${context.merchantName}\nMontant: ${context.amount} FCFA\n1. Confirmer\n2. Annuler`
    : `Merchant: ${context.merchantName}\nAmount: ${context.amount} FCFA\n1. Confirm\n2. Cancel`;
}

function parseValidAmount(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < 500 || value > 100000) {
    return null;
  }

  return value;
}

async function buildMenuMessage(lang: Lang): Promise<string> {
  const activeProducts = await getActiveMenuProducts();

  if (activeProducts.length === 0) {
    return lang === "FR"
      ? "Menu:\nAucun service disponible."
      : "Menu:\nNo service available.";
  }

  const lines = activeProducts.map((product, index) => {
    const label = lang === "FR" ? product.name_fr : product.name_en;
    return `${index + 1}. ${label}`;
  });

  return `Menu:\n${lines.join("\n")}`;
}

/**
 * Termine une session en respectant les statuts autorisés
 * par notre modèle PostgreSQL.
 *
 * Cette fonction vérifie également que la session est
 * encore ACTIVE et qu'elle n'a pas expiré.
 */
// async function finishSession(
//   sessionId: string,
//   status: TerminalStatus,
//   language: Lang,
//   context?: SessionContext
// ): Promise<void> {
//   const now = new Date();

//   const result = await prisma.ussd_sessions.updateMany({
//     where: {
//       session_id: sessionId,
//       status: "ACTIVE",
//       expires_at: {
//         gt: now,
//       },
//     },
//     data: {
//       current_step: "TERMINATED",
//       status,
//       language,
//       last_activity_at: now,
//       ...(context !== undefined
//         ? { context: context as Prisma.InputJsonValue }
//         : {}),
//     },
//   });

//   if (result.count !== 1) {
//     throw new Error("SESSION_NOT_ACTIVE");
//   }
// }

export async function processUssd(
  input: UssdInput
): Promise<UssdResponse> {
  const saisie = input.saisie.trim();

  const session = await findOrCreateSession(
    input.sessionId,
    input.msisdn
  );

  const currentLang: Lang = session.language === "EN" ? "EN" : "FR";

  const ctx = (session.context ?? {}) as SessionContext;

  // ÉTAPE 1 : CHOIX DE LA LANGUE
  if (session.current_step === "LANGUAGE") {
    if (saisie === "1" || saisie === "2") {
      const language: Lang = saisie === "1" ? "FR" : "EN";

      await updateSessionStep(
        session.session_id,
        "MENU",
        language,
        {}
      );

      return {
        action: "CONTINUER",
        message: await buildMenuMessage(language),
      };
    }

    return {
      action: "CONTINUER",
      message: formatLanguageScreen(saisie.length > 0),
    };
  }

  // ÉTAPE 2 : MENU PRINCIPAL DYNAMIQUE
  if (session.current_step === "MENU") {
    const activeProducts = await getActiveMenuProducts();

    const index = /^\d+$/.test(saisie)
      ? Number(saisie) - 1
      : -1;

    const selectedProduct =
      index >= 0 ? activeProducts[index] : undefined;

    if (!selectedProduct) {
      const prefix =
        currentLang === "FR"
          ? "Choix invalide.\n"
          : "Invalid choice.\n";

      return {
        action: "CONTINUER",
        message: `${prefix}${await buildMenuMessage(currentLang)}`,
      };
    }

    // Sélection du service de paiement.
    if (selectedProduct.code === "PAYMENT") {
      await recordProductSuccess("PAYMENT");

      await updateSessionStep(
        session.session_id,
        "MERCHANT_CODE",
        currentLang,
        {}
      );

      return {
        action: "CONTINUER",
        message: formatMerchantScreen(currentLang),
      };
    }

    const label =
      currentLang === "FR"
        ? selectedProduct.name_fr
        : selectedProduct.name_en;

    // Simulation d'indisponibilité du service.
    if (selectedProduct.service_address.startsWith("down://")) {
      await recordProductFailure(
        selectedProduct.code,
        `Service indisponible (${selectedProduct.service_address})`
      );

      await finishSession(
        session.session_id,
        "COMPLETED",
        currentLang
      );

      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? `${label}: service indisponible.`
            : `${label}: service unavailable.`,
      };
    }

    await recordProductSuccess(selectedProduct.code);

    await finishSession(
      session.session_id,
      "COMPLETED",
      currentLang
    );

    return {
      action: "TERMINER",
      message:
        currentLang === "FR"
          ? `${label}: service en attente.`
          : `${label}: service pending.`,
    };
  }

  // ÉTAPE 3 : SAISIE DU CODE MARCHAND
  if (session.current_step === "MERCHANT_CODE") {
    if (saisie === "0" || saisie === "00") {
      await updateSessionStep(
        session.session_id,
        "MENU",
        currentLang,
        {}
      );

      return {
        action: "CONTINUER",
        message: await buildMenuMessage(currentLang),
      };
    }

    const merchant = await prisma.merchants.findUnique({
      where: {
        code: saisie.toUpperCase(),
      },
      select: {
        id: true,
        code: true,
        name: true,
        is_active: true,
      },
    });

    if (!merchant || !merchant.is_active) {
      const err =
        currentLang === "FR"
          ? "Marchand inconnu ou inactif."
          : "Unknown or inactive merchant.";

      return {
        action: "CONTINUER",
        message: formatMerchantScreen(currentLang, err),
      };
    }

    const nextCtx: SessionContext = {
      merchantId: merchant.id,
      merchantCode: merchant.code,
      merchantName: merchant.name,
    };

    await updateSessionStep(
      session.session_id,
      "AMOUNT",
      currentLang,
      nextCtx
    );

    return {
      action: "CONTINUER",
      message: formatAmountScreen(currentLang),
    };
  }

  // ÉTAPE 4 : SAISIE DU MONTANT
  if (session.current_step === "AMOUNT") {
    if (saisie === "00") {
      await updateSessionStep(
        session.session_id,
        "MENU",
        currentLang,
        {}
      );

      return {
        action: "CONTINUER",
        message: await buildMenuMessage(currentLang),
      };
    }

    if (saisie === "0") {
      await updateSessionStep(
        session.session_id,
        "MERCHANT_CODE",
        currentLang,
        {
          merchantId: ctx.merchantId,
          merchantCode: ctx.merchantCode,
          merchantName: ctx.merchantName,
        }
      );

      return {
        action: "CONTINUER",
        message: formatMerchantScreen(currentLang),
      };
    }

    const amount = parseValidAmount(saisie);

    if (amount === null) {
      const err =
        currentLang === "FR"
          ? "Montant invalide (500-100000)."
          : "Invalid amount (500-100000).";

      return {
        action: "CONTINUER",
        message: formatAmountScreen(currentLang, err),
      };
    }

    const nextCtx: SessionContext = {
      ...ctx,
      amount,
    };

    await updateSessionStep(
      session.session_id,
      "SUMMARY",
      currentLang,
      nextCtx
    );

    return {
      action: "CONTINUER",
      message: formatSummaryScreen(currentLang, nextCtx),
    };
  }

  // ÉTAPE 5 : RÉCAPITULATIF
  if (session.current_step === "SUMMARY") {
    if (saisie === "00") {
      await updateSessionStep(
        session.session_id,
        "MENU",
        currentLang,
        {}
      );

      return {
        action: "CONTINUER",
        message: await buildMenuMessage(currentLang),
      };
    }

    if (saisie === "0") {
      await updateSessionStep(
        session.session_id,
        "AMOUNT",
        currentLang,
        {
          merchantId: ctx.merchantId,
          merchantCode: ctx.merchantCode,
          merchantName: ctx.merchantName,
        }
      );

      return {
        action: "CONTINUER",
        message: formatAmountScreen(currentLang),
      };
    }

    // Annulation du paiement.
    if (saisie === "2") {
      await finishSession(
        session.session_id,
        "CANCELLED",
        currentLang,
        {}
      );

      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? "Paiement annule."
            : "Payment cancelled.",
      };
    }

    // Confirmation du récapitulatif.
    if (saisie === "1") {
      await updateSessionStep(
        session.session_id,
        "PIN",
        currentLang,
        ctx
      );

      return {
        action: "CONTINUER",
        message: formatPinScreen(currentLang),
      };
    }

    const prefix =
      currentLang === "FR"
        ? "Choix invalide (1, 2, 0 ou 00).\n"
        : "Invalid choice (1, 2, 0 or 00).\n";

    return {
      action: "CONTINUER",
      message: `${prefix}${formatSummaryScreen(currentLang, ctx)}`,
    };
  }

  // ÉTAPE 6 : VÉRIFICATION DU CODE PIN
  if (session.current_step === "PIN") {
    if (saisie === "00") {
      await updateSessionStep(
        session.session_id,
        "MENU",
        currentLang,
        {}
      );

      return {
        action: "CONTINUER",
        message: await buildMenuMessage(currentLang),
      };
    }

    if (saisie === "0") {
      await updateSessionStep(
        session.session_id,
        "SUMMARY",
        currentLang,
        {
          merchantId: ctx.merchantId,
          merchantCode: ctx.merchantCode,
          merchantName: ctx.merchantName,
          amount: ctx.amount,
        }
      );

      return {
        action: "CONTINUER",
        message: formatSummaryScreen(currentLang, ctx),
      };
    }

    // Vérification persistante du PIN au niveau du compte client.
    const result = await evaluatePinAttempt(
      input.msisdn,
      saisie
    );

    // Compte temporairement bloqué.
    if (result.locked) {
      await finishSession(
        session.session_id,
        "COMPLETED",
        currentLang
      );

      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? "Compte temporairement bloque apres 3 tentatives incorrectes."
            : "Account temporarily locked after 3 incorrect attempts.",
      };
    }

    // Format incorrect : aucune tentative consommée.
    if (result.reason === "FORMAT") {
      return {
        action: "CONTINUER",
        message: formatPinScreen(
          currentLang,
          currentLang === "FR"
            ? "PIN a 4 chiffres requis."
            : "A 4-digit PIN is required."
        ),
      };
    }

    // Aucun PIN configuré.
    if (result.reason === "NOT_FOUND") {
      await finishSession(
        session.session_id,
        "COMPLETED",
        currentLang
      );

      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? "Aucun code PIN configure pour ce compte."
            : "No PIN configured for this account.",
      };
    }

    // PIN incorrect.
    if (!result.valid) {
      const err =
        currentLang === "FR"
          ? `PIN incorrect (${result.remaining} essai(s) restant(s)).`
          : `Incorrect PIN (${result.remaining} attempt(s) remaining).`;

      return {
        action: "CONTINUER",
        message: formatPinScreen(currentLang, err),
      };
    }

    // Vérification du contexte avant paiement.
    if (
      !ctx.merchantId ||
      typeof ctx.amount !== "number"
    ) {
      await finishSession(
        session.session_id,
        "COMPLETED",
        currentLang
      );

      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? "Contexte de paiement incomplet."
            : "Incomplete payment context.",
      };
    }

    // Traitement du paiement.
    const payment = await processMerchantPayment({
      sessionDbId: session.id,
      merchantId: ctx.merchantId,
      amount: ctx.amount,
    });

    // Clôture de la session et conservation de la référence.
    await finishSession(
      session.session_id,
      "COMPLETED",
      currentLang,
      {
        ...ctx,
        paymentReference: payment.reference,
      }
    );

    if (payment.status === "FAILED") {
      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? `Paiement refuse (solde insuffisant). Ref: ${payment.reference}`
            : `Payment declined (insufficient balance). Ref: ${payment.reference}`,
      };
    }

    if (payment.status === "PENDING") {
      return {
        action: "TERMINER",
        message:
          currentLang === "FR"
            ? `Paiement de ${payment.amount} FCFA en cours. Confirmation par notification. Ref: ${payment.reference}`
            : `Payment of ${payment.amount} FCFA in progress. Confirmed via notification. Ref: ${payment.reference}`,
      };
    }

    return {
      action: "TERMINER",
      message:
        currentLang === "FR"
          ? `Paiement reussi (${payment.amount} FCFA). Ref: ${payment.reference}`
          : `Payment successful (${payment.amount} FCFA). Ref: ${payment.reference}`,
    };
  }

  // Étape inconnue ou non prise en charge.
  return {
    action: "CONTINUER",
    message:
      currentLang === "FR"
        ? "Une erreur est survenue."
        : "An error occurred.",
  };
}
