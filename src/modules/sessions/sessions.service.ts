import { prisma } from "../../config/database.js";
import { Prisma } from "../../generated/prisma/client.js";

const SESSION_DURATION = 60 * 1000;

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

  const existingSession = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
  });

  if (existingSession) {
    if (existingSession.client_id !== client.id) {
      throw new Error("SESSION_CLIENT_MISMATCH");
    }

    if (
      existingSession.status !== "ACTIVE" ||
      existingSession.expires_at.getTime() <= now.getTime()
    ) {
      if (existingSession.status === "ACTIVE") {
        await prisma.ussd_sessions.update({
          where: { session_id: sessionId },
          data: { status: "EXPIRED" },
        });
      }

      throw new Error("SESSION_EXPIRED");
    }

    return prisma.ussd_sessions.update({
      where: { session_id: sessionId },
      data: {
        last_activity_at: now,
        expires_at: new Date(now.getTime() + SESSION_DURATION),
      },
    });
  }

  return prisma.ussd_sessions.create({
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
}

export async function updateSessionStep(
  sessionId: string,
  currentStep: string,
  language?: "FR" | "EN",
  context?: Record<string, unknown>
) {
  const now = new Date();

  return prisma.ussd_sessions.update({
    where: {
      session_id: sessionId,
    },
    data: {
      current_step: currentStep,
      last_activity_at: now,
      expires_at: new Date(now.getTime() + SESSION_DURATION),
      ...(language ? { language } : {}),
      ...(context !== undefined
        ? { context: context as Prisma.InputJsonValue }
        : {}),
    },
  });
}
