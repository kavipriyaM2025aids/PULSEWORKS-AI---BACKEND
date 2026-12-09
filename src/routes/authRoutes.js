import { Router } from "express";
import { register, login, logout, getMe, updateProfile } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { registerSchema, loginSchema, profileUpdateSchema } from "../utils/validators.js";

const router = Router();

router.post("/register", authLimiter, validateBody(registerSchema), register);
router.post("/login", authLimiter, validateBody(loginSchema), login);
router.post("/logout", (req, res, next) => {
  // Optional auth resolution so logout still works even if token expired
  if (req.cookies?.token) {
    return protect(req, res, () => logout(req, res));
  }
  return logout(req, res);
});
router.get("/me", protect, getMe);
router.put("/profile", protect, validateBody(profileUpdateSchema), updateProfile);

export default router;
