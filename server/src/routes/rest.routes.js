import express from "express";
import * as rest from "../controllers/rest.controller.js";
import { requireAuth } from "../middlewares/require-auth.js";

const router = express.Router();

router.use(requireAuth);
router.get("/:table", rest.list);
router.post("/:table", rest.create);
router.patch("/:table", rest.update);
router.delete("/:table", rest.remove);

export default router;
