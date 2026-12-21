import assert from "node:assert/strict";
import { prisma } from "../src/config/database.js";
import { processUssd } from "../src/modules/ussd/ussd.service.js";
import { processMerchantPayment } from "../src/modules/payments/payments.service.js";

const MSISDN = "237600000001";
const MERCHANT_CODE = "4839";
const PIN = "1234";
//function to run the payment flow for a given amount
async function runPaymentFlow(amount: "1000" | "2000" | "3000") {
  const sessionId = `e2e-${amount}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const steps = ["1", "1", MERCHANT_CODE, amount, "1", PIN];

  let lastResponse;
  for (const saisie of steps) {
    lastResponse = await processUssd({ sessionId, msisdn: MSISDN, saisie });
  }

  const session = await prisma.ussd_sessions.findUnique({
    where: { session_id: sessionId },
    select: { id: true, session_id: true, status: true, current_step: true },
  });

  assert.ok(session, `Session ${sessionId} introuvable en base`);

  const payment = await prisma.payments.findUnique({
    where: { session_id: session.id },
    include: {
      attempts: { orderBy: { attempt_number: "asc" } },
      notifications: { orderBy: { received_at: "asc" } },
    },
  });

  assert.ok(payment, `Paiement introuvable pour la session ${sessionId}`);

  return { session, payment, lastResponse };
}
// function to run the main test flow
async function main() {
  console.log("--- 1. Test 1000 FCFA (succès immédiat) ---");
  const res1000 = await runPaymentFlow("1000");
  console.log("Réponse USSD:", res1000.lastResponse);
  console.log("DB payment:", {
    reference: res1000.payment.reference,
    status: res1000.payment.status,
    amount: res1000.payment.amount,
    attemptsCount: res1000.payment.attempts.length,
  });
  assert.equal(res1000.lastResponse?.action, "TERMINER");
  assert.equal(res1000.payment.status, "SUCCESS");
  assert.equal(res1000.payment.amount, 1000);
  assert.equal(res1000.payment.attempts.length, 1);
  console.log("[PASS] 1000 FCFA");

  console.log("\n--- 2. Test 2000 FCFA (refus / solde insuffisant) ---");
  const res2000 = await runPaymentFlow("2000");
  console.log("Réponse USSD:", res2000.lastResponse);
  console.log("DB payment:", {
    reference: res2000.payment.reference,
    status: res2000.payment.status,
    amount: res2000.payment.amount,
    errorMessage: res2000.payment.attempts[0]?.error_message,
  });
  assert.equal(res2000.lastResponse?.action, "TERMINER");
  assert.equal(res2000.payment.status, "FAILED");
  assert.equal(res2000.payment.amount, 2000);
  console.log("[PASS] 2000 FCFA");

  console.log("\n--- 3. Test 3000 FCFA (en attente puis notification à 15s) ---");
  const res3000 = await runPaymentFlow("3000");
  console.log("Réponse USSD (t=0s):", res3000.lastResponse);
  console.log("DB payment (t=0s):", {
    reference: res3000.payment.reference,
    status: res3000.payment.status,
    amount: res3000.payment.amount,
    notificationsCount: res3000.payment.notifications.length,
  });
  assert.equal(res3000.lastResponse?.action, "TERMINER");
  assert.equal(res3000.payment.status, "PENDING");
  assert.equal(res3000.payment.amount, 3000);
  console.log("[PASS] 3000 FCFA initialement PENDING");

  console.log("\n--- 4. Test d'idempotence (rejeu même session) ---");
  const replay = await processMerchantPayment({
    sessionDbId: res3000.session.id,
    merchantId: res3000.payment.merchant_id,
    amount: 3000,
  });
  console.log("Résultat rejeu:", replay);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.paymentId, res3000.payment.id);
  assert.equal(replay.reference, res3000.payment.reference);

  const paymentsForSession = await prisma.payments.count({
    where: { session_id: res3000.session.id },
  });
  assert.equal(paymentsForSession, 1);
  console.log("[PASS] Idempotence vérifiée (1 seul paiement en base)");

  console.log("\n--- 5. Attente 16s pour vérifier la confirmation par notification (3000 FCFA) ---");
  await new Promise((resolve) => setTimeout(resolve, 16_000));

  const after16s = await prisma.payments.findUnique({
    where: { id: res3000.payment.id },
    include: {
      notifications: { orderBy: { received_at: "asc" } },
      attempts: { orderBy: { attempt_number: "asc" } },
    },
  });
  console.log("DB payment (t=16s):", {
    reference: after16s?.reference,
    status: after16s?.status,
    notificationsCount: after16s?.notifications.length,
    notificationStatus: after16s?.notifications[0]?.status,
  });
  assert.equal(after16s?.status, "SUCCESS");
  assert.ok((after16s?.notifications.length ?? 0) >= 1);
  assert.equal(after16s?.notifications[0]?.status, "SUCCESS");
  console.log("[PASS] Notification différée reçue et paiement passé à SUCCESS");

  console.log("\n=== TOUS LES TESTS E2E SONT PASSÉS ===");
}

main()
  .catch((err) => {
    console.error("[FAIL] Erreur E2E:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
