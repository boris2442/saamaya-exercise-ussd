
import "dotenv/config";

// import { PrismaClient } from "@prisma/client";

import { PrismaPg } from "@prisma/adapter-pg";
import { randomBytes, scrypt } from "node:crypto";
import process from "node:process";
import { PrismaClient } from "../src/generated/prisma/client.js";
// --------------------------------------------------
// 1. Initialisation de Prisma avec PostgreSQL
// --------------------------------------------------

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("La variable DATABASE_URL est absente.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

// --------------------------------------------------
// 2. Fonction de hachage des PIN
// --------------------------------------------------

function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");

  return new Promise((resolve, reject) => {
    scrypt(pin, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

// --------------------------------------------------
// 3. Données initiales
// --------------------------------------------------

async function seedClients() {
  const clientsData = [
    { msisdn: "237600000001", pin: "1234" },
    { msisdn: "237600000002", pin: "2468" },
    { msisdn: "237600000003", pin: "1357" },
  ];

  for (const data of clientsData) {
    const client = await prisma.clients.upsert({
      where: { msisdn: data.msisdn },

      update: {},

      create: {
        msisdn: data.msisdn,
      },
    });

    await prisma.pin_credentials.upsert({
      where: { client_id: client.id },

      update: {},

      create: {
        client_id: client.id,
        pin_hash: await hashPin(data.pin),
      },
    });
  }

  console.log("Clients et identifiants initialisés.");
}

// --------------------------------------------------
// 4. Initialisation des marchands
// --------------------------------------------------

async function seedMerchants() {
  const merchantsData = [
    {
      code: "4839",
      name: "Marchand Demo 4839",
      is_active: true,
    },
    {
      code: "1001",
      name: "Librairie Demo",
      is_active: true,
    },
    {
      code: "1002",
      name: "Marchand Inactif",
      is_active: false,
    },
  ];

  for (const merchant of merchantsData) {
    await prisma.merchants.upsert({
      where: { code: merchant.code },

      update: {
        name: merchant.name,
        is_active: merchant.is_active,
      },

      create: merchant,
    });
  }

  console.log("Marchands initialisés.");
}

// --------------------------------------------------
// 5. Initialisation des produits
// --------------------------------------------------

async function seedProducts() {
  const productsData = [
    {
      code: "PAYMENT",
      name_fr: "Paiement marchand",
      name_en: "Merchant payment",
      service_address: "mock://payment",
      is_active: true,
      display_order: 1,
    },
    {
      code: "SHOP",
      name_fr: "Boutique",
      name_en: "Shop",
      service_address: "mock://shop",
      is_active: true,
      display_order: 2,
    },
    {
      code: "TRANSPORT",
      name_fr: "Transport",
      name_en: "Transport",
      service_address: "mock://transport",
      is_active: true,
      display_order: 3,
    },
  ];

  for (const productData of productsData) {
    const product = await prisma.products.upsert({
      where: { code: productData.code },

      update: {
        name_fr: productData.name_fr,
        name_en: productData.name_en,
        service_address: productData.service_address,
        is_active: productData.is_active,
        display_order: productData.display_order,
      },

      create: productData,
    });

    // Initialisation de l'état de santé du produit
    await prisma.product_health.upsert({
      where: { product_id: product.id },

      update: {},

      create: {
        product_id: product.id,
        consecutive_failures: 0,
      },
    });
  }

  console.log("Produits et états de santé initialisés.");
}

// --------------------------------------------------
// 6. Initialisation des opérateurs
// --------------------------------------------------

async function seedOperators() {
  const operatorsData = [
    {
      username: "admin.demo",
      display_name: "Administrateur de démonstration",
      is_active: true,
    },
    {
      username: "ops.demo",
      display_name: "Opérateur de démonstration",
      is_active: true,
    },
  ];

  for (const operator of operatorsData) {
    await prisma.operators.upsert({
      where: { username: operator.username },

      update: {
        display_name: operator.display_name,
        is_active: operator.is_active,
      },

      create: operator,
    });
  }

  console.log("Opérateurs initialisés.");
}

// --------------------------------------------------
// 7. Exécution générale du Seed
// --------------------------------------------------

async function main() {
  console.log("Début de l'initialisation des données...");

  await seedClients();
  await seedMerchants();
  await seedProducts();
  await seedOperators();

  console.log("Initialisation terminée avec succès.");
}

// --------------------------------------------------
// 8. Gestion des erreurs et déconnexion
// --------------------------------------------------

async function run() {
  try {
    await main();
  } catch (error) {
    console.error("Erreur pendant le Seed :", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void run();
