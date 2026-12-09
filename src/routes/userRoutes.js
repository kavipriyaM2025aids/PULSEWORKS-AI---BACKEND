import { Router } from "express";
import {
  listUsers,
  listDirectory,
  getUserById,
  updateUserRoleStatus
} from "../controllers/userController.js";
import { protect } from "../middleware/auth.js";
import { authorize } from "../middleware/rbac.js";
import { validateBody } from "../middleware/validate.js";
import { userRoleStatusSchema } from "../utils/validators.js";

const router = Router();

router.use(protect);

router.get("/directory", listDirectory);
router.get("/", authorize("admin"), listUsers);
router.get("/:id", getUserById);
router.patch("/:id", authorize("admin"), validateBody(userRoleStatusSchema), updateUserRoleStatus);
router.put("/:id/role-status", authorize("admin"), validateBody(userRoleStatusSchema), updateUserRoleStatus);

export default router;
