import { Router } from "express";
import { getMessages, sendMessage } from "../controllers/chatController.js";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { chatMessageSchema } from "../utils/validators.js";

const router = Router();

router.use(protect);

router.get("/messages", getMessages);
router.post("/messages", validateBody(chatMessageSchema), sendMessage);

export default router;
