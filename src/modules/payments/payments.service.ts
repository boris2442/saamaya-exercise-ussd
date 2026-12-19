import { createHash } from "node:crypto";
import { prisma } from "../../config/database.js";

export type PaymentStatus = "SUCCESS" | "FAILED" | "PENDING";

export interface ProcessMerchantPaymentInput {
  sessionDbId: string;
  merchantId: string;
  amount: number;
}

export interface ProcessMerchantPaymentResult {
  paymentId: string;
  reference: string;
  status: PaymentStatus;
  amount: number;
  idempotentReplay: boolean;
}

function toDeterministicUuid(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

function generateReference(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PAY-${stamp}-${rand}`;
}

// export async function confirmPendingPaymentByNotification(
//   paymentId: string,
//   externalEventId: string,
//   source = "MOCK_PROVIDER",
// ): Promise<void> {
//   await prisma.$transaction(async (tx) => {
//     await tx.payment_notifications.upsert({
//       where: {
//         source_external_event_id: {
//           source,
//           external_event_id: externalEventId,
//         },
//       },
//       update: {},
//       create: {
//         payment_id: paymentId,
//         external_event_id: externalEventId,
//         source,
//         status: "SUCCESS",
//         message: "Confirmation recue apres delai de 15s",
//       },
//     });

//     await tx.payments.update({
//       where: { id: paymentId },
//       data: { status: "SUCCESS" },
//     });
//   });
// }








export async function confirmPendingPaymentByNotification(
  paymentId: string,
  externalEventId: string,
  source = "MOCK_PROVIDER"
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.payment_notifications.upsert({
      where: {
        source_external_event_id: {
          source,
          external_event_id: externalEventId,
        },
      },
      update: {},
      create: {
        payment_id: paymentId,
        external_event_id: externalEventId,
        source,
        status: "SUCCESS",
        message: "Confirmation recue apres delai de 15s",
      },
    });

    await tx.payment_attempts.updateMany({
      where: {
        payment_id: paymentId,
        attempt_number: 1,
        result: "IN_PROGRESS",
      },
      data: {
        result: "LATE_SUCCESS",
      },
    });

    await tx.payments.update({
      where: { id: paymentId },
      data: { status: "SUCCESS" },
    });
  });
}






function scheduleDelayedConfirmation(
  paymentId: string,
  reference: string,
): void {
  const timer = setTimeout(() => {
    void confirmPendingPaymentByNotification(
      paymentId,
      `EVT-${reference}`,
      "SIMULATOR_15S",
    ).catch((err) => {
      console.error("Erreur notification differee:", err);
    });
  }, 15_000);

  timer.unref();
}

export async function processMerchantPayment(
  input: ProcessMerchantPaymentInput,
): Promise<ProcessMerchantPaymentResult> {
  const idempotencyKey = toDeterministicUuid(`payment:${input.sessionDbId}`);

  const existing = await prisma.payments.findFirst({
    where: {
      OR: [
        { session_id: input.sessionDbId },
        { idempotency_key: idempotencyKey },
      ],
    },
    select: {
      id: true,
      reference: true,
      status: true,
      amount: true,
    },
  });

  if (existing) {
    const status: PaymentStatus =
      existing.status === "FAILED" || existing.status === "PENDING"
        ? existing.status
        : "SUCCESS";

    return {
      paymentId: existing.id,
      reference: existing.reference,
      status,
      amount: existing.amount,
      idempotentReplay: true,
    };
  }

  const initialStatus: PaymentStatus =
    input.amount === 2000
      ? "FAILED"
      : input.amount === 3000
        ? "PENDING"
        : "SUCCESS";

  const reference = generateReference();
  const now = new Date();

  const created = await prisma.$transaction(async (tx) => {
    const payment = await tx.payments.create({
      data: {
        reference,
        session_id: input.sessionDbId,
        merchant_id: input.merchantId,
        amount: input.amount,
        status: initialStatus,
        idempotency_key: idempotencyKey,
      },
      select: {
        id: true,
        reference: true,
        status: true,
        amount: true,
      },
    });

    await tx.payment_attempts.create({
      data: {
        payment_id: payment.id,
        attempt_number: 1,
        attempted_at: now,
        // result: initialStatus,
        result: initialStatus === "PENDING" ? "IN_PROGRESS" : initialStatus,
        error_message:
          initialStatus === "FAILED" ? "INSUFFICIENT_BALANCE" : null,
      },
    });

    return payment;
  });

  if (initialStatus === "PENDING") {
    scheduleDelayedConfirmation(created.id, created.reference);
  }

  return {
    paymentId: created.id,
    reference: created.reference,
    status: created.status as PaymentStatus,
    amount: created.amount,
    idempotentReplay: false,
  };
}
