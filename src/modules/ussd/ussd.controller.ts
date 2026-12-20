import type { Request, Response, NextFunction } from "express";
import { processUssd } from "./ussd.service.js";

const MAX_USSD_LENGTH = 160;

export async function handleUssd(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { sessionId, msisdn, saisie } = req.body ?? {};

    if (
      typeof sessionId !== "string" ||
      typeof msisdn !== "string" ||
      typeof saisie !== "string" ||
      sessionId.trim().length === 0 ||
      msisdn.trim().length === 0
    ) {
      return res.status(400).json({
        error: "Les champs sessionId, msisdn et saisie sont obligatoires.",
      });
    }

    const result = await processUssd({
      sessionId: sessionId.trim(),
      msisdn: msisdn.trim(),
      saisie,
    });

    const safeMessage =
      result.message.length > MAX_USSD_LENGTH
        ? result.message.slice(0, MAX_USSD_LENGTH)
        : result.message;

    return res.status(200).json({
      ...result,
      message: safeMessage,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "CLIENT_NOT_FOUND") {
        return res.status(200).json({
          action: "TERMINER",
          message: "Numero inconnu.",
        });
      }

      if (error.message === "SESSION_EXPIRED") {
        return res.status(200).json({
          action: "TERMINER",
          message: "Session expiree. Composez *000#.",
        });
      }


      if (error.message === "SESSION_TERMINATED") {
  return res.status(200).json({
    action: "TERMINER",
    message: "Cette session est déjà terminée. Composez *000#.",
  });
}

      if (error.message === "SESSION_CLIENT_MISMATCH") {
        return res.status(400).json({
          error: "Session invalide pour ce numero.",
        });
      }
    }

    return next(error);
  }
}
