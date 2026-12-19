
import { Router } from "express";
import { handleUssd } from "./ussd.controller.js";

const router = Router();

router.post("/", handleUssd);

export default router;



