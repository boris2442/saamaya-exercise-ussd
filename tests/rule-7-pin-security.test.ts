//permette de tester la règle 7 : le PIN n'est jamais lisible en base ni dans les journaux
//commande a executer pour tester : npx tsx --env-file=.env --test tests/rule-7-pin-security.test.ts

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/config/database.js";
import { processUssd } from "../src/modules/ussd/ussd.service.js";

// Fonction utilitaire pour collecter tous les fichiers .log dans un répertoire et ses sous-répertoires

function collectLogFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectLogFiles(fullPath, acc);
    } else if (entry.name.endsWith(".log")) {
      acc.push(fullPath);
    }
  }
  return acc;
}

describe("Règle 7 : le PIN n'est jamais lisible en base ni dans les journaux", () => {
  const msisdn = "237600000001";
  const validPin = "1234";
  const wrongPin = "9999";
  let merchantCode = "4839";

  before(async () => {
    const merchant = await prisma.merchants.findFirst({
      where: { is_active: true },
      select: { code: true },
    });
    assert.ok(merchant, "Aucun marchand actif trouvé en base.");
    merchantCode = merchant.code;
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("Le PIN n'est jamais stocké en clair dans pin_credentials", async () => {
    const credentials = await prisma.pin_credentials.findMany({
      select: { id: true, pin_hash: true },
    });

    assert.ok(credentials.length > 0, "Aucune entrée pin_credentials trouvée.");

    for (const cred of credentials) {
      assert.ok(cred.pin_hash, "pin_hash ne doit pas être vide.");
      assert.notEqual(
        cred.pin_hash.trim(),
        validPin,
        "Le PIN ne doit jamais être stocké en clair."
      );
      assert.ok(
        !/^\d{4}$/.test(cred.pin_hash.trim()),
        `pin_hash (${cred.id}) ressemble à un PIN à 4 chiffres en clair.`
      );
      assert.ok(
        cred.pin_hash.includes(":"),
        `pin_hash (${cred.id}) doit suivre le format hashé sel:empreinte.`
      );
    }
  });

  it("Le PIN n'apparaît jamais en clair dans les sorties console ni dans les fichiers .log", async () => {
    const capturedChunks: string[] = [];

    const origStdoutWrite = process.stdout.write.bind(process.stdout);
    const origStderrWrite = process.stderr.write.bind(process.stderr);

    process.stdout.write = ((chunk: unknown, ...args: unknown[]) => {
      capturedChunks.push(String(chunk));
      return (origStdoutWrite as (...a: unknown[]) => boolean)(chunk, ...args);
    }) as typeof process.stdout.write;

    process.stderr.write = ((chunk: unknown, ...args: unknown[]) => {
      capturedChunks.push(String(chunk));
      return (origStderrWrite as (...a: unknown[]) => boolean)(chunk, ...args);
    }) as typeof process.stderr.write;

    try {
      const sessionId = `rule7-pin-${Date.now()}`;

      await processUssd({ sessionId, msisdn, saisie: "1" });
      await processUssd({ sessionId, msisdn, saisie: "1" });
      await processUssd({ sessionId, msisdn, saisie: merchantCode });
      await processUssd({ sessionId, msisdn, saisie: "1000" });
      await processUssd({ sessionId, msisdn, saisie: "1" });

      // Tentative erronée puis tentative valide
      await processUssd({ sessionId, msisdn, saisie: wrongPin });
      const res = await processUssd({ sessionId, msisdn, saisie: validPin });
      assert.equal(res.action, "TERMINER");
    } finally {
      process.stdout.write = origStdoutWrite;
      process.stderr.write = origStderrWrite;
    }

    const combinedOutput = capturedChunks.join("\n");
    assert.ok(
      !combinedOutput.includes(validPin),
      "Le PIN valide est apparu en clair dans les sorties/journaux."
    );
    assert.ok(
      !combinedOutput.includes(wrongPin),
      "Le mauvais PIN est apparu en clair dans les sorties/journaux."
    );

    const logFiles = collectLogFiles(process.cwd());
    for (const file of logFiles) {
      const content = fs.readFileSync(file, "utf8");
      assert.ok(
        !content.includes(validPin) && !content.includes(wrongPin),
        `Un PIN est apparu en clair dans le fichier journal ${file}.`
      );
    }
  });
});
