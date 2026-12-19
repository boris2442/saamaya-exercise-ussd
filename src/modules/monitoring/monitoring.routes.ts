import { Router } from "express";
import {
  getProductsHealthReport,
  setProductActiveStatus,
} from "../products/products.service.js";

const router = Router();

router.get("/sante", async (_req, res, next) => {
  try {
    const report = await getProductsHealthReport();
    return res.status(200).json(report);
  } catch (error) {
    return next(error);
  }
});

router.patch("/products/:code/status", async (req, res, next) => {
  try {
    const { isActive, operatorUsername } = req.body ?? {};
    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        error: "Le champ booléen isActive est obligatoire.",
      });
    }

    const result = await setProductActiveStatus({
      code: req.params.code,
      isActive,
      operatorUsername,
    });

    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({ error: "Produit introuvable." });
    }
    if (error instanceof Error && error.message === "OPERATOR_NOT_FOUND") {
      return res.status(404).json({ error: "Opérateur introuvable." });
    }
    return next(error);
  }
});

export default router;
