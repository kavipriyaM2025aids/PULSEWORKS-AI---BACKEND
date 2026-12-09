
import {
  jest,
  describe,
  test,
  expect,
  beforeAll,
  beforeEach
} from "@jest/globals";

import request from "supertest";
import jwt from "jsonwebtoken";
import env from "../src/config/env.js";

// Mock functions
const mockUserFindOne = jest.fn();
const mockUserFindById = jest.fn();
const mockUserCreate = jest.fn();

const mockTaskFind = jest.fn();
const mockTaskCountDocuments = jest.fn();

const mockActivityFind = jest.fn();

// Mock User model
jest.unstable_mockModule("../src/models/User.js", () => ({
  default: {
    findOne: mockUserFindOne,
    findById: mockUserFindById,
    create: mockUserCreate
  }
}));

// Mock Task model
jest.unstable_mockModule("../src/models/Task.js", () => ({
  default: {
    find: mockTaskFind,
    countDocuments: mockTaskCountDocuments
  }
}));

// Mock ActivityLog model
jest.unstable_mockModule("../src/models/ActivityLog.js", () => ({
  default: {
    find: mockActivityFind,
    create: jest.fn().mockResolvedValue({})
  }
}));

// Import Express app
const { default: app } = await import("../src/app.js");

const userId = "507f1f77bcf86cd799439011";
let token;

// Generate JWT token
beforeAll(() => {
  token = jwt.sign(
    { id: userId },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
});

// Clear mocks before each test
beforeEach(() => {
  jest.clearAllMocks();
});

describe("PulseWorks API Testing", () => {

  // REGISTER API
  describe("Register API", () => {

    test("should register a new user", async () => {

      mockUserFindOne.mockResolvedValue(null);

      mockUserCreate.mockResolvedValue({
        _id: userId,
        name: "Test User",
        email: "test@gmail.com",
        role: "member",
        isActive: true
      });

      const res = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Test User",
          email: "test@gmail.com",
          password: "Password123!"
        });

      expect(res.statusCode).toBe(201);
      expect(res.body).toHaveProperty("user");

    });

    test("should reject invalid registration", async () => {

      const res = await request(app)
        .post("/api/auth/register")
        .send({});

      expect(res.statusCode).toBe(400);

    });

  });


  // LOGIN API
  describe("Login API", () => {

    test("should login with valid credentials", async () => {

      mockUserFindOne.mockResolvedValue({
        _id: userId,
        name: "Test User",
        email: "test@gmail.com",
        role: "member",
        isActive: true,
        matchPassword: async () => true,
        save: jest.fn().mockResolvedValue(true)
      });

      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@gmail.com",
          password: "Password123!"
        });

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("user");

    });

    test("should reject invalid login", async () => {

      const res = await request(app)
        .post("/api/auth/login")
        .send({
          email: "",
          password: ""
        });

      expect(res.statusCode).toBe(400);

    });

  });


  // DASHBOARD API
  describe("Dashboard API", () => {

    test("should get dashboard tasks", async () => {

      mockUserFindById.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: userId,
          name: "Test User",
          email: "test@gmail.com",
          role: "member",
          isActive: true
        })
      });

      mockTaskFind.mockReturnValue({
        select: jest.fn().mockResolvedValue([])
      });

      mockTaskCountDocuments.mockResolvedValue(0);

      const res = await request(app)
        .get("/api/tasks")
        .set("Authorization", `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("tasks");

    });

    test("should reject dashboard without token", async () => {

      const res = await request(app)
        .get("/api/tasks");

      expect(res.statusCode).toBe(401);

    });

  });


  // ANALYTICS API
  describe("Analytics API", () => {

    test("should get analytics data", async () => {

      mockUserFindById.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: userId,
          name: "Test User",
          email: "test@gmail.com",
          role: "member",
          isActive: true
        })
      });

      mockActivityFind.mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue([])
      });

      const res = await request(app)
        .get("/api/activity")
        .set("Authorization", `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty("activities");

    });

    test("should reject analytics without token", async () => {

      const res = await request(app)
        .get("/api/activity");

      expect(res.statusCode).toBe(401);

    });

  });

});
