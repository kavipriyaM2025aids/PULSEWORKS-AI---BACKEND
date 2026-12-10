import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import env from "../config/env.js";
import { recordActivity } from "../utils/activityTracker.js";

const cookieOptions = {
  httpOnly: true,
  sameSite: env.nodeEnv === "production" ? "none" : "lax",
  secure: env.nodeEnv === "production",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

function sanitizeUser(user) {
  return {
    id: user._id,
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive !== false,
    department: user.department || "Engineering",
    jobTitle: user.jobTitle || "Team Member",
    createdAt: user.createdAt
  };
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    if (await User.findOne({ email: normalizedEmail })) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "member",
      isActive: true
    });

    const token = jwt.sign({ id: user._id }, env.jwtSecret, { expiresIn: "7d" });

    await recordActivity({
      req,
      actorId: user._id,
      actorName: user.name,
      actorEmail: user.email,
      action: "user_register",
      entityType: "auth",
      entityId: user._id,
      description: `${user.name} created a workspace account`
    });

    res.cookie("token", token, cookieOptions).status(201).json({
      user: sanitizeUser(user)
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isActive === false) {
      return res.status(403).json({ message: "Your account has been deactivated by an admin" });
    }

    user.lastSeenAt = new Date();
    await user.save();

    const token = jwt.sign({ id: user._id }, env.jwtSecret, { expiresIn: "7d" });

    await recordActivity({
      req,
      actorId: user._id,
      actorName: user.name,
      actorEmail: user.email,
      action: "user_login",
      entityType: "auth",
      entityId: user._id,
      description: `${user.name} signed in`
    });

    res.cookie("token", token, cookieOptions).json({
      user: sanitizeUser(user)
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({ user: sanitizeUser(req.user) });
}

export async function updateProfile(req, res, next) {
  try {
    const { name, department, jobTitle, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (name) user.name = name;
    if (department !== undefined) user.department = department;
    if (jobTitle !== undefined) user.jobTitle = jobTitle;

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ message: "Current password is required to set a new password" });
      }
      const ok = await bcrypt.compare(currentPassword, user.password);
      if (!ok) {
        return res.status(401).json({ message: "Current password is incorrect" });
      }
      user.password = await bcrypt.hash(newPassword, 10);
    }

    await user.save();

    await recordActivity({
      req,
      action: "profile_updated",
      entityType: "user",
      entityId: user._id,
      description: `${user.name} updated their profile`
    });

    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  if (req.user) {
    await recordActivity({
      req,
      action: "user_logout",
      entityType: "auth",
      entityId: req.user._id,
      description: `${req.user.name} logged out`
    });
  }
  res.clearCookie("token", cookieOptions).json({ message: "Logged out successfully" });
}
