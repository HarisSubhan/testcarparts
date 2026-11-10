import express from "express";
import * as admin from "../controllers/admin-users.controller.js";
import { requireAuth } from "../middlewares/require-auth.js";

const router = express.Router();

router.use(requireAuth);
router.get("/users", admin.listUsers);
router.post("/users", admin.createUser);
router.put("/users/:id", admin.updateUser);
router.delete("/users/:id", admin.deleteUser);

export default router;
