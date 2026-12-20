import express from "express";
import routes from "./routes/index.js";
import { prisma } from "./config/database.js";

const app = express();

// 1. Lire les corps des requêtes JSON
app.use(express.json());

// 2. Route d'accueil
app.get("/", (_req, res) => {
  res.json({
    message: "Saamaya USSD API opérationnelle",
  });
});

// 3. Vérifier la connexion à PostgreSQL
app.get("/db-check", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ database: "connected" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ database: "disconnected" });
  }
});

// 4. Enregistrer les routes des modules
app.use(routes);

// 5. Route introuvable (404) — après toutes les routes
app.use((_req, res) => {
  res.status(404).json({ error: "Route introuvable." });
});

// 6. Gestionnaire global d'erreurs JSON — en dernier
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error("Unhandled HTTP error:", err);
    res.status(500).json({ error: "Erreur interne du serveur." });
  },
);

export default app;
