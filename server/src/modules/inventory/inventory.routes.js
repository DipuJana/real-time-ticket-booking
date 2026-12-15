import express from "express";

import {
  getShowSeats,
  holdSeats,
  releaseSeats,
} from "./inventory.controller.js";

import {
  validateShowId,
  validateHoldRequest,
  validateReleaseRequest,
} from "./inventory.validation.js";

const router = express.Router();

router.get(
  "/shows/:showId/seats",
  validateShowId,
  getShowSeats
);

import { authenticate } from "../auth/middleware/auth.middleware.js";

router.post(
  "/inventory/hold",
  authenticate,
  validateHoldRequest,
  holdSeats
);

router.post(
  "/inventory/release",
  authenticate,
  validateReleaseRequest,
  releaseSeats
);

export default router;