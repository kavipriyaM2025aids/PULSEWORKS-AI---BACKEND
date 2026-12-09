import { Router } from "express";
import {
  listTasks,
  listAssignedTasks,
  createTask,
  getTaskById,
  updateTask,
  assignTask,
  deleteTask
} from "../controllers/taskController.js";
import {
  uploadTaskAttachment,
  downloadTaskAttachment,
  deleteTaskAttachment
} from "../controllers/uploadController.js";
import { protect } from "../middleware/auth.js";
import { authorize } from "../middleware/rbac.js";
import { validateBody } from "../middleware/validate.js";
import { uploadAttachmentMiddleware } from "../middleware/upload.js";
import { taskCreateSchema, taskUpdateSchema, assignTaskSchema } from "../utils/validators.js";

const router = Router();

router.use(protect);

router.get("/", listTasks);
router.get("/assigned", listAssignedTasks);
router.post("/", validateBody(taskCreateSchema), createTask);
router.get("/:id", getTaskById);
router.put("/:id", validateBody(taskUpdateSchema), updateTask);
router.patch("/:id/assign", authorize("admin"), validateBody(assignTaskSchema), assignTask);
router.delete("/:id", authorize("admin"), deleteTask);

router.post("/:id/attachment", uploadAttachmentMiddleware.single("file"), uploadTaskAttachment);
router.get("/:id/attachments/:attachmentId/download", downloadTaskAttachment);
router.delete("/:id/attachments/:attachmentId", deleteTaskAttachment);

export default router;
