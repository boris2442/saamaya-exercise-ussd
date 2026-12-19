// pour tester,,  executer npx tsx --env-file=.env --test tests/rules-4-5-6.test.ts
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/config/database.js";
import { processUssd } from "../src/modules/ussd/ussd.service.js";
import { processMerchantPayment } from "../src/modules/payments/payments.service.js";

describe("Règles USSD 4, 5 et 6", () => {
  const msisdn = "237600000001";
  let merchantId = "";
  let merchantCode = "4839";

  before(async () => {
    const merchant = await prisma.merchants.findFirst({
      where: { is_active: true },
      select: { id: true, code: true },
    });
    assert.ok(merchant, "Aucun marchand actif trouvé en base pour les tests.");
    merchantId = merchant.id;
    merchantCode = merchant.code;
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("Règle 4 : une session coupée avant confirmation ne crée aucun paiement", async () => {
    const sessionId = `rule4-cut-${Date.now()}`;

    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: merchantCode });
    await processUssd({ sessionId, msisdn, saisie: "1000" });

    const session = await prisma.ussd_sessions.findUnique({
      where: { session_id: sessionId },
      select: { id: true, current_step: true },
    });

    assert.ok(session);
    assert.equal(session.current_step, "SUMMARY");

    const paymentsCount = await prisma.payments.count({
      where: { session_id: session.id },
    });
    assert.equal(paymentsCount, 0);
  });

  it("Règle 5 : la même confirmation reçue deux fois ne débite qu'une seule fois", async () => {
    const sessionId = `rule5-idem-${Date.now()}`;

    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: merchantCode });
    await processUssd({ sessionId, msisdn, saisie: "1000" });
    await processUssd({ sessionId, msisdn, saisie: "1" });
    const firstResult = await processUssd({ sessionId, msisdn, saisie: "1234" });

    assert.equal(firstResult.action, "TERMINER");
    assert.match(firstResult.message, /reussi|successful/i);

    const session = await prisma.ussd_sessions.findUnique({
      where: { session_id: sessionId },
      select: { id: true },
    });
    assert.ok(session);

    await processMerchantPayment({
      sessionDbId: session.id,
      merchantId,
      amount: 1000,
    });

    const payments = await prisma.payments.findMany({
      where: { session_id: session.id },
    });

    assert.equal(payments.length, 1, "Un seul paiement doit exister en base.");
    const firstPayment = payments[0];
    assert.ok(firstPayment);
    assert.equal(Number(firstPayment.amount), 1000);
    assert.equal(firstPayment.status, "SUCCESS");
  });

  it("Règle 6 : sans réponse immédiate (3000 FCFA), pas de 'réussi' ni 'échoué' immédiat, puis mise à jour", async () => {
    const sessionId = `rule6-pending-${Date.now()}`;

    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: "1" });
    await processUssd({ sessionId, msisdn, saisie: merchantCode });
    await processUssd({ sessionId, msisdn, saisie: "3000" });
    await processUssd({ sessionId, msisdn, saisie: "1" });
    const immediateResponse = await processUssd({ sessionId, msisdn, saisie: "1234" });

    assert.equal(immediateResponse.action, "TERMINER");
    assert.doesNotMatch(immediateResponse.message, /reussi|successful|refuse|declined|echoue|failed/i);
    assert.match(immediateResponse.message, /cours|progress|notification/i);

    const session = await prisma.ussd_sessions.findUnique({
      where: { session_id: sessionId },
      select: { id: true },
    });
    assert.ok(session);

    const paymentBefore = await prisma.payments.findFirst({
      where: { session_id: session.id },
    });
    assert.ok(paymentBefore);
    assert.equal(paymentBefore.status, "PENDING");

    await new Promise((resolve) => setTimeout(resolve, 16000));

    const paymentAfter = await prisma.payments.findUnique({
      where: { id: paymentBefore.id },
    });
    assert.ok(paymentAfter);
    assert.equal(paymentAfter.status, "SUCCESS");
  });
});

