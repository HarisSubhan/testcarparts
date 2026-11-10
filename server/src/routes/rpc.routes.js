import express from "express";
import * as rpc from "../controllers/rpc.controller.js";
import { requireAuth } from "../middlewares/require-auth.js";

const router = express.Router();

router.use(requireAuth);
router.post("/:name", rpc.call);

export default router;
