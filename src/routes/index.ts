
import { Router } from "express";
import ussdRoutes from "../modules/ussd/ussd.routes.js";

const router = Router();

router.use("/ussd", ussdRoutes);

export default router;
