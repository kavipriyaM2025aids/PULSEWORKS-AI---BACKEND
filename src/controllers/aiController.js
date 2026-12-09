import fs from "fs";
import path from "path";
import Task from "../models/Task.js";
import env from "../config/env.js";
import { canAccessTask } from "../middleware/rbac.js";
import { recordActivity } from "../utils/activityTracker.js";

async function callGemini(prompt) {
  if (!env.geminiApiKey) {
    const err = new Error("Add GEMINI_API_KEY to backend/.env to enable AI features");
    err.status = 503;
    throw err;
  }

  const candidateModels = [env.geminiModel, "gemini-2.5-flash", "gemini-2.0-flash"].filter(Boolean);
  let lastError = null;

  for (const model of [...new Set(candidateModels)]) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 500 }
        })
      }
    );

    const data = await response.json();
    if (response.ok) {
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("")?.trim();
      return text || "No summary generated.";
    }

    lastError = data.error?.message || "AI service request failed";
    // Retry fallback model only if model not found / unsupported
    if (response.status !== 404 && response.status !== 400) {
      break;
    }
  }

  const err = new Error(lastError || "AI service request failed");
  err.status = 502;
  throw err;
}

async function extractPdfTextFromLocal(filename) {
  try {
    const filePath = path.resolve("uploads", path.basename(filename));
    if (!fs.existsSync(filePath)) return "";
    const buffer = fs.readFileSync(filePath);
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = pdfParseModule.default || pdfParseModule;
    if (typeof pdfParse === "function") {
      const parsed = await pdfParse(buffer);
      return (parsed.text || "").slice(0, 6000);
    }
    return "";
  } catch {
    return "";
  }
}

export async function summarizeTask(req, res, next) {
  try {
    const { taskId, title, description } = req.body;
    let task = null;

    if (taskId) {
      task = await Task.findById(taskId);
      if (!task) return res.status(404).json({ message: "Task not found" });
      if (!canAccessTask(task, req.user)) {
        return res.status(403).json({ message: "Not authorized to summarize this task" });
      }
    }

    const prompt = [
      "Summarize the following workspace task in 3 concise, actionable bullet points.",
      "Do not include markdown code blocks or HTML.",
      `Title: ${title || task?.title || "Untitled"}`,
      `Description: ${description}`
    ].join("\n");

    const summary = await callGemini(prompt);

    if (task) {
      task.aiSummary = summary;
      await task.save();
    }

    await recordActivity({
      req,
      action: "ai_summarize",
      entityType: "ai",
      entityId: task?._id || null,
      description: `${req.user.name} generated an AI summary${task ? ` for "${task.title}"` : ""}`
    });

    res.json({ summary });
  } catch (err) {
    next(err);
  }
}

export async function askTaskDocuments(req, res, next) {
  try {
    const { taskId, question } = req.body;
    const task = await Task.findById(taskId)
      .populate("createdBy", "name")
      .populate("assignedTo", "name");

    if (!task) return res.status(404).json({ message: "Task not found" });
    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: "You are not authorized to query this task" });
    }

    const sources = ["Task details"];
    const docSnippets = [];

    // Check attachments (both structured attachments and legacy attachment field)
    const filesToInspect = [...(task.attachments || [])];
    if (filesToInspect.length === 0 && task.attachment && task.attachment.startsWith("/uploads/")) {
      const legacyName = task.attachment.replace("/uploads/", "");
      filesToInspect.push({
        filename: legacyName,
        originalName: legacyName,
        mimetype: legacyName.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/unknown",
        storageType: "local"
      });
    }

    for (const att of filesToInspect) {
      sources.push(att.originalName || att.filename);
      if (att.mimetype === "application/pdf" && att.storageType === "local") {
        const extracted = await extractPdfTextFromLocal(att.filename);
        if (extracted) {
          docSnippets.push(`[File: ${att.originalName}]\n${extracted}`);
        }
      }
    }

    const prompt = [
      "You are PulseWorks AI assistant. Answer the user's question concisely using ONLY the provided task context and document excerpts.",
      "If the answer is not in the provided context, state what is missing clearly.",
      `Task Title: ${task.title}`,
      `Status: ${task.status} | Priority: ${task.priority}`,
      `Description: ${task.description || "None"}`,
      docSnippets.length ? `Document Contents:\n${docSnippets.join("\n\n")}` : "Attached Documents: " + (filesToInspect.map((f) => f.originalName).join(", ") || "None"),
      `Question: ${question}`
    ].join("\n\n");

    const answer = await callGemini(prompt);

    await recordActivity({
      req,
      action: "ai_document_qa",
      entityType: "ai",
      entityId: task._id,
      description: `${req.user.name} asked AI about "${task.title}"`
    });

    res.json({ answer, sources });
  } catch (err) {
    next(err);
  }
}
