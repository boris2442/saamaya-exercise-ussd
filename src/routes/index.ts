
import { Router } from "express";
import ussdRoutes from "../modules/ussd/ussd.routes.js";
import monitoringRoutes from "../modules/monitoring/monitoring.routes.js";
const router = Router();

router.use("/ussd", ussdRoutes);
router.use("/", monitoringRoutes);

export default router;
