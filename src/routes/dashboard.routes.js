import express from "express";
import {
  getOverview,
  getFinancialSummary,
  getOccupancyRate,
} from "../controllers/dashboard.controller.js";

const router = express.Router();

router.get("/overview", getOverview);
router.get("/financial-summary", getFinancialSummary);
router.get("/occupancy-rate", getOccupancyRate);

export default router;

