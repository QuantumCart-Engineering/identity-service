import { Router } from "express";

import {
    deleteUser,
    getUser,
    listUsers,
    updateUser,
    updateUserStatus
} from "../controllers/admin-user.controller";

import {
    authenticate,
    requireAdmin
} from "../middlewares/auth.middleware";

const router = Router();

router.use(authenticate, requireAdmin);

router.get("/", listUsers);
router.get("/:id", getUser);
router.patch("/:id/status", updateUserStatus);
router.patch("/:id", updateUser);
router.delete("/:id", deleteUser);

export default router;
