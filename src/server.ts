
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const { default: app } = await import("./app.js");

  const PORT = Number(process.env.PORT) || 3000;

  app.listen(PORT, () => {
    console.log(`Saamaya API démarrée sur le port ${PORT}`);
  });
}

startServer();
