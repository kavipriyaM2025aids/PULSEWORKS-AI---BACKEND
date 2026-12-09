import { Router } from "express";
import { summarizeTask, askTaskDocuments } from "../controllers/aiController.js";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { aiLimiter } from "../middleware/rateLimiter.js";
import { summarizeSchema, askDocumentSchema } from "../utils/validators.js";

const router = Router();

router.use(protect);
router.use(aiLimiter);

router.post("/summarize", validateBody(summarizeSchema), summarizeTask);
router.post("/ask", validateBody(askDocumentSchema), askTaskDocuments);

export default router;
