import { processMerchantPayment } from "../src/modules/payments/payments.service.js";

const input = {
  sessionDbId: "f6da94a3-3ed7-4ea9-b148-75ebf730537a",
  merchantId: "d3442695-9b69-4118-a777-3c4d8eeed89d",
  amount: 1000,
};

async function main() {
  console.log("PREMIER APPEL");
  const first = await processMerchantPayment(input);
  console.log(first);

  console.log("\nDEUXIEME APPEL");
  const second = await processMerchantPayment(input);
  console.log(second);

  if (
    first.paymentId !== second.paymentId ||
    first.reference !== second.reference
  ) {
    throw new Error("ÉCHEC : les deux appels ne retrouvent pas le même paiement.");
  }

  if (!first.idempotentReplay || !second.idempotentReplay) {
    throw new Error("ÉCHEC : le replay idempotent n'est pas confirmé.");
  }

  console.log("\nTEST RÉUSSI : même paiement retrouvé deux fois.");
}

main().catch((error) => {
  console.error("Erreur pendant le test :", error);
  process.exitCode = 1;
});
