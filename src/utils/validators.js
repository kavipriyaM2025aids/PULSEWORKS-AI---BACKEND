import { z } from "zod";

const STATUS_ALIASES = {
  Pending: "To do",
  "In Progress": "Doing",
  Completed: "Done"
};

export function normalizeStatus(value) {
  if (!value) return value;
  return STATUS_ALIASES[value] || value;
}

export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60, "Name must be at most 60 characters"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100)
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required")
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60).optional(),
  department: z.string().trim().max(60).optional(),
  jobTitle: z.string().trim().max(60).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(100).optional()
});

export const userRoleStatusSchema = z.object({
  role: z.enum(["admin", "member"]).optional(),
  isActive: z.boolean().optional()
}).refine((data) => data.role !== undefined || data.isActive !== undefined, {
  message: "Provide role or isActive to update"
});

const statusField = z.preprocess(
  (v) => (typeof v === "string" ? normalizeStatus(v.trim()) : v),
  z.enum(["To do", "Doing", "Done"])
);

const dueDateField = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.union([z.string().refine((d) => !Number.isNaN(Date.parse(d)), "Invalid due date"), z.null()])
);

const assignedToField = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.union([z.string().regex(objectIdRegex, "Invalid assignee ID"), z.null()])
);

export const taskCreateSchema = z.object({
  title: z.string().trim().min(3, "Title must be 3-120 characters").max(120, "Title must be 3-120 characters"),
  description: z.string().max(5000, "Description cannot exceed 5000 characters").optional().default(""),
  status: statusField.optional().default("To do"),
  priority: z.enum(["Low", "Medium", "High"]).optional().default("Medium"),
  dueDate: dueDateField.optional().default(null),
  assignedTo: assignedToField.optional().default(null)
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(3, "Title must be 3-120 characters").max(120, "Title must be 3-120 characters").optional(),
  description: z.string().max(5000, "Description cannot exceed 5000 characters").optional(),
  status: statusField.optional(),
  priority: z.enum(["Low", "Medium", "High"]).optional(),
  dueDate: dueDateField.optional(),
  assignedTo: assignedToField.optional()
});

export const assignTaskSchema = z.object({
  assignedTo: assignedToField
});

export const summarizeSchema = z.object({
  taskId: z.string().regex(objectIdRegex, "Invalid task ID").optional(),
  title: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().min(1, "Task description is required").max(5000)
});

export const askDocumentSchema = z.object({
  taskId: z.string().regex(objectIdRegex, "Valid task ID is required"),
  question: z.string().trim().min(2, "Enter a question (at least 2 characters)").max(500)
});

export const chatMessageSchema = z.object({
  channel: z.enum(["workspace", "direct"]).optional().default("workspace"),
  recipientId: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.union([z.string().regex(objectIdRegex, "Invalid recipient ID"), z.null()])
  ).optional().default(null),
  content: z.string().trim().min(1, "Message cannot be empty").max(2000, "Message is too long")
});
