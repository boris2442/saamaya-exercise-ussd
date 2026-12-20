import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { randomUUID } from "node:crypto";

interface UssdRequest {
  sessionId: string;
  msisdn: string;
  saisie: string;
}

interface UssdResponse {
  action: "CONTINUER" | "TERMINER";
  message: string;
}

const API_URL = process.env.USSD_URL ?? "http://localhost:3000";

// Génération automatique d'un identifiant unique pour chaque appel.
function generateSessionId(): string {
  return `APPEL-${randomUUID()}`;
}

// Demande obligatoire du numéro de téléphone.
async function askPhoneNumber(rl: readline.Interface): Promise<string> {
  while (true) {
    const msisdn = (
      await rl.question("Numéro de téléphone du client : ")
    ).trim();

    if (msisdn.length > 0) {
      return msisdn;
    }

    console.log("Le numéro de téléphone est obligatoire.\n");
  }
}

// Envoi de la saisie au serveur USSD.
async function sendInput(payload: UssdRequest): Promise<UssdResponse> {
  const res = await fetch(`${API_URL}/ussd`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const bodyText = await res.text();

    throw new Error(`Erreur serveur (${res.status}) : ${bodyText}`);
  }

  return (await res.json()) as UssdResponse;
}

// Affichage de l'écran du téléphone.
function showPhoneScreen(res: UssdResponse): void {
  const chars = res.message.length;

  const limitInfo =
    chars > 160
      ? `Dépassement de 160 caractères (${chars})`
      : `${chars}/160 caractères`;

  console.log("\n========================================");
  console.log(`ÉCRAN USSD | ${limitInfo} | ${res.action}`);
  console.log("========================================");
  console.log(res.message);
  console.log("========================================");
}

async function main(): Promise<void> {
  const rl = readline.createInterface({ input, output });

  try {
    console.log("\n========================================");
    console.log("       SIMULATEUR USSD SAAMAYA");
    console.log("========================================\n");

    console.log("Bienvenue dans le simulateur.");
    console.log("Entrez le numéro du client qui souhaite composer *000#.\n");

    const msisdn = await askPhoneNumber(rl);

    let sessionId = generateSessionId();

    console.log("\nAppel initialisé.");
    console.log(`Numéro du client : ${msisdn}`);
    console.log(`Identifiant technique : ${sessionId}`);

    console.log("\nAppuyez sur Entrée pour composer *000#.\n");

    let isFirstInput = true;

    while (true) {
      const promptText = isFirstInput
        ? "Composer *000# (Entrée) : "
        : "Votre réponse : ";

      const rawInput = await rl.question(promptText);

      isFirstInput = false;

      const cleaned = rawInput.trim().toLowerCase();

      if (["quitter", "quit", "exit"].includes(cleaned)) {
        console.log("\nAppel terminé. À bientôt.");
        break;
      }

      if (["nouveau", "new"].includes(cleaned)) {
        sessionId = generateSessionId();
        isFirstInput = true;

        console.log("\n----------------------------------------");
        console.log("Nouvel appel initialisé.");
        console.log(`Numéro du client : ${msisdn}`);
        console.log(`Nouvelle session : ${sessionId}`);
        console.log("----------------------------------------\n");

        continue;
      }

      try {
        const response = await sendInput({
          sessionId,
          msisdn,
          saisie: rawInput.trim(),
        });

        showPhoneScreen(response);

        if (response.action === "TERMINER") {
          const replay = (
            await rl.question(
              "\nLa session est terminée. Voulez-vous effectuer un nouvel appel ? (o/n) : ",
            )
          )
            .trim()
            .toLowerCase();

          if (replay === "o" || replay === "oui") {
            sessionId = generateSessionId();
            isFirstInput = true;

            console.log("\nNouvel appel initialisé.");
            console.log(`Numéro du client : ${msisdn}`);
            console.log(`Nouvelle session : ${sessionId}\n`);
          } else {
            console.log("\nFin du simulateur.");
            break;
          }
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);

        console.error("\nImpossible de joindre le service USSD :", detail);
        console.error("Vérifiez que votre serveur tourne sur :", API_URL);
      }
    }
  } finally {
    rl.close();
  }
}

main();
