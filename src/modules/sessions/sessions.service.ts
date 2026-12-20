// import { prisma } from "../../config/database.js";
// import { Prisma } from "../../generated/prisma/client.js";

// const SESSION_DURATION = 60 * 1000;

// export async function findOrCreateSession(
//   sessionId: string,
//   msisdn: string
// ) {
//   const now = new Date();

//   const client = await prisma.clients.findUnique({
//     where: { msisdn },
//     select: { id: true },
//   });

//   if (!client) {
//     throw new Error("CLIENT_NOT_FOUND");
//   }

//   const existingSession = await prisma.ussd_sessions.findUnique({
//     where: { session_id: sessionId },
//   });

//   if (existingSession) {
//     if (existingSession.client_id !== client.id) {
//       throw new Error("SESSION_CLIENT_MISMATCH");
//     }

//     if (
//       existingSession.status !== "ACTIVE" ||
//       existingSession.expires_at.getTime() <= now.getTime()
//     ) {
//       if (existingSession.status === "ACTIVE") {
//         await prisma.ussd_sessions.update({
//           where: { session_id: sessionId },
//           data: { status: "EXPIRED" },
//         });
//       }

//       throw new Error("SESSION_EXPIRED");
//     }

//     return prisma.ussd_sessions.update({
//       where: { session_id: sessionId },
//       data: {
//         last_activity_at: now,
//         expires_at: new Date(now.getTime() + SESSION_DURATION),
//       },
//     });
//   }

//   return prisma.ussd_sessions.create({
//     data: {
//       session_id: sessionId,
//       client_id: client.id,
//       language: "FR",
//       current_step: "LANGUAGE",
//       context: {},
//       status: "ACTIVE",
//       last_activity_at: now,
//       expires_at: new Date(now.getTime() + SESSION_DURATION),
//     },
//   });
// }

// export async function updateSessionStep(
//   sessionId: string,
//   currentStep: string,
//   language?: "FR" | "EN",
//   context?: Record<string, unknown>
// ) {
//   const now = new Date();

//   return prisma.ussd_sessions.update({
//     where: {
//       session_id: sessionId,
//     },
//     data: {
//       current_step: currentStep,
//       last_activity_at: now,
//       expires_at: new Date(now.getTime() + SESSION_DURATION),
//       ...(language ? { language } : {}),
//       ...(context !== undefined
//         ? { context: context as Prisma.InputJsonValue }
//         : {}),
//     },
//   });
// }

// import { prisma } from "../../config/database.js";
// import { Prisma } from "../../generated/prisma/client.js";

// const SESSION_DURATION = 60 * 1000;

// export async function findOrCreateSession(sessionId: string, msisdn: string) {
//   const now = new Date();

//   const client = await prisma.clients.findUnique({
//     where: { msisdn },
//     select: { id: true },
//   });

//   if (!client) {
//     throw new Error("CLIENT_NOT_FOUND");
//   }

//   const existingSession = await prisma.ussd_sessions.findUnique({
//     where: { session_id: sessionId },
//   });

//   if (existingSession) {
//     if (existingSession.client_id !== client.id) {
//       throw new Error("SESSION_CLIENT_MISMATCH");
//     }

//     // Une session terminée ne peut pas être réutilisée.
//     if (existingSession.status === "COMPLETED") {
//       throw new Error("SESSION_COMPLETED");
//     }

//     // Une session expirée ne peut pas être réutilisée.
//     if (existingSession.status === "EXPIRED") {
//       throw new Error("SESSION_EXPIRED");
//     }

//     // Une session annulée ne peut pas être réutilisée.
//     if (existingSession.status === "CANCELLED") {
//       throw new Error("SESSION_CANCELLED");
//     }

//     if (existingSession.status !== "ACTIVE") {
//       throw new Error("SESSION_INVALID_STATUS");
//     }

//     // Vérification du délai d'inactivité.
//     if (existingSession.expires_at.getTime() <= now.getTime()) {
//       await prisma.ussd_sessions.update({
//         where: { session_id: sessionId },
//         data: { status: "EXPIRED" },
//       });

//       throw new Error("SESSION_EXPIRED");
//     }

//     // Session active : prolongation de 60 secondes.
//     return prisma.ussd_sessions.update({
//       where: { session_id: sessionId },
//       data: {
//         last_activity_at: now,
//         expires_at: new Date(now.getTime() + SESSION_DURATION),
//       },
//     });
//   }

//   // Création d'une nouvelle session.
//   return prisma.ussd_sessions.create({
//     data: {
//       session_id: sessionId,
//       client_id: client.id,
//       language: "FR",
//       current_step: "LANGUAGE",
//       context: {},
//       status: "ACTIVE",
//       last_activity_at: now,
//       expires_at: new Date(now.getTime() + SESSION_DURATION),
//     },
//   });
// }

// export async function updateSessionStep(
//   sessionId: string,
//   currentStep: string,
//   language?: "FR" | "EN",
//   context?: Record<string, unknown>,
// ) {
//   const now = new Date();

//   const session = await prisma.ussd_sessions.findUnique({
//     where: { session_id: sessionId },
//   });

//   if (!session) {
//     throw new Error("SESSION_NOT_FOUND");
//   }

//   // Seule une session active peut être modifiée.
//   if (session.status !== "ACTIVE") {
//     throw new Error("SESSION_NOT_ACTIVE");
//   }

//   // Vérification de l'expiration avant modification.
//   if (session.expires_at.getTime() <= now.getTime()) {
//     await prisma.ussd_sessions.update({
//       where: { session_id: sessionId },
//       data: { status: "EXPIRED" },
//     });

//     throw new Error("SESSION_EXPIRED");
//   }

//   // TERMINATED représente la fin du parcours USSD.
//   const isTerminated = currentStep === "TERMINATED";

//   return prisma.ussd_sessions.update({
//     where: { session_id: sessionId },
//     data: {
//       current_step: currentStep,

//       // Le statut en base doit respecter les valeurs SQL autorisées.
//       status: isTerminated ? "COMPLETED" : "ACTIVE",

//       last_activity_at: now,

//       // Pas de prolongation après la fin du parcours.
//       ...(!isTerminated
//         ? { expires_at: new Date(now.getTime() + SESSION_DURATION) }
//         : {}),

//       ...(language ? { language } : {}),

//       ...(context !== undefined
//         ? { context: context as Prisma.InputJsonValue }
//         : {}),
//     },
//   });
// }


















import { prisma } from "../../config/database.js";
import { Prisma } from "../../generated/prisma/client.js";

const SESSION_DURATION = 60 * 1000;

export type SessionTerminalStatus = "COMPLETED" | "CANCELLED";

function throwForInactiveStatus(status: string): never {
  switch (status) {
    case "COMPLETED":
      throw new Error("SESSION_COMPLETED");

    case "EXPIRED":
      throw new Error("SESSION_EXPIRED");

    case "CANCELLED":
      throw new Error("SESSION_CANCELLED");

    case "ACTIVE":
      throw new Error("SESSION_CONFLICT");

    default:
      throw new Error("SESSION_INVALID_STATUS");
  }
}

/**
 * Marque une session active comme expirée si son délai est dépassé.
 * Ne modifie jamais une session déjà terminée ou annulée.
 */
async function markSessionExpired(
  sessionId: string
): Promise<never> {
  const now = new Date();

  await prisma.ussd_sessions.updateMany({
    where: {
      session_id: sessionId,
      status: "ACTIVE",
      expires_at: {
        lte: now,
      },
    },
    data: {
      status: "EXPIRED",
    },
  });

  const session = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
    select: {
      status: true,
    },
  });

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (session.status !== "EXPIRED") {
    throwForInactiveStatus(session.status);
  }

  throw new Error("SESSION_EXPIRED");
}

/**
 * Vérifie qu'une session peut encore être utilisée.
 */
async function ensureSessionActive(
  sessionId: string
): Promise<void> {
  const session = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
    select: {
      status: true,
      expires_at: true,
    },
  });

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (session.status !== "ACTIVE") {
    throwForInactiveStatus(session.status);
  }

  if (session.expires_at.getTime() <= Date.now()) {
    await markSessionExpired(sessionId);
  }
}

/**
 * Recherche une session existante ou en crée une nouvelle.
 *
 * Une session terminée, annulée ou expirée ne peut jamais
 * être réutilisée avec le même sessionId.
 */
export async function findOrCreateSession(
  sessionId: string,
  msisdn: string
) {
  const now = new Date();

  const client = await prisma.clients.findUnique({
    where: { msisdn },
    select: { id: true },
  });

  if (!client) {
    throw new Error("CLIENT_NOT_FOUND");
  }

  let existingSession = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
  });

  // Aucune session existante : tentative de création.
  if (!existingSession) {
    try {
      return await prisma.ussd_sessions.create({
        data: {
          session_id: sessionId,
          client_id: client.id,
          language: "FR",
          current_step: "LANGUAGE",
          context: {},
          status: "ACTIVE",
          last_activity_at: now,
          expires_at: new Date(now.getTime() + SESSION_DURATION),
        },
      });
    } catch (error) {
      // Une autre requête a éventuellement créé
      // la même session simultanément.
      if (
        !(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
      ) {
        throw error;
      }

      existingSession = await prisma.ussd_sessions.findUnique({
        where: { session_id: sessionId },
      });

      if (!existingSession) {
        throw error;
      }
    }
  }

  // Vérification de l'appartenance au client.
  if (existingSession.client_id !== client.id) {
    throw new Error("SESSION_CLIENT_MISMATCH");
  }

  // Une session déjà terminée ne peut pas être réutilisée.
  if (existingSession.status !== "ACTIVE") {
    throwForInactiveStatus(existingSession.status);
  }

  // Vérification du délai d'inactivité.
  if (existingSession.expires_at.getTime() <= now.getTime()) {
    await markSessionExpired(sessionId);
  }

  // Prolongation atomique de la session active.
  const refreshed = await prisma.ussd_sessions.updateMany({
    where: {
      session_id: sessionId,
      status: "ACTIVE",
      expires_at: {
        gt: now,
      },
    },
    data: {
      last_activity_at: now,
      expires_at: new Date(now.getTime() + SESSION_DURATION),
    },
  });

  if (refreshed.count !== 1) {
    await ensureSessionActive(sessionId);
    throw new Error("SESSION_CONFLICT");
  }

  const updatedSession = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
  });

  if (!updatedSession) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (updatedSession.status !== "ACTIVE") {
    throwForInactiveStatus(updatedSession.status);
  }

  return updatedSession;
}

/**
 * Modifie l'étape d'une session active.
 *
 * Chaque modification prolonge le délai d'inactivité
 * de 60 secondes.
 *
 * Les clôtures doivent passer par finishSession().
 */
export async function updateSessionStep(
  sessionId: string,
  currentStep: string,
  language?: "FR" | "EN",
  context?: Record<string, unknown>
) {
  if (currentStep === "TERMINATED") {
    throw new Error("USE_FINISH_SESSION");
  }

  const now = new Date();

  // Modification atomique uniquement si la session
  // est encore active et non expirée.
  const result = await prisma.ussd_sessions.updateMany({
    where: {
      session_id: sessionId,
      status: "ACTIVE",
      expires_at: {
        gt: now,
      },
    },
    data: {
      current_step: currentStep,
      last_activity_at: now,
      expires_at: new Date(now.getTime() + SESSION_DURATION),

      ...(language ? { language } : {}),

      ...(context !== undefined
        ? {
            context: context as Prisma.InputJsonValue,
          }
        : {}),
    },
  });

  if (result.count !== 1) {
    await ensureSessionActive(sessionId);
    throw new Error("SESSION_CONFLICT");
  }

  const updatedSession = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
  });

  if (!updatedSession) {
    throw new Error("SESSION_NOT_FOUND");
  }

  if (updatedSession.status !== "ACTIVE") {
    throwForInactiveStatus(updatedSession.status);
  }

  return updatedSession;
}

/**
 * Termine ou annule une session.
 *
 * Seule une session active et non expirée peut être clôturée.
 */
export async function finishSession(
  sessionId: string,
  status: SessionTerminalStatus,
  language: "FR" | "EN",
  context?: Record<string, unknown>
): Promise<void> {
  const now = new Date();

  const result = await prisma.ussd_sessions.updateMany({
    where: {
      session_id: sessionId,
      status: "ACTIVE",
      expires_at: {
        gt: now,
      },
    },
    data: {
      current_step: "TERMINATED",
      status,
      language,
      last_activity_at: now,

      ...(context !== undefined
        ? {
            context: context as Prisma.InputJsonValue,
          }
        : {}),
    },
  });

  if (result.count !== 1) {
    await ensureSessionActive(sessionId);
    throw new Error("SESSION_CONFLICT");
  }
}
