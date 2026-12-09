import http from "http";
import { Server } from "socket.io";
import app from "./src/app.js";
import env from "./src/config/env.js";
import { connectDB } from "./src/config/db.js";
import { registerSocketHandlers } from "./src/sockets/socketHandler.js";
import logger from "./src/utils/logger.js";

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: env.allowedOrigins,
    credentials: true
  }
});

app.set("io", io);
registerSocketHandlers(io);

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    logger.error(`Port ${env.port} is already in use. Stop the existing process or change PORT in .env.`, {
      action: "server_port_in_use",
      endpoint: `port:${env.port}`
    });
  } else {
    logger.error(`Server error: ${err.message}`, {
      action: "server_error",
      endpoint: `port:${env.port}`
    });
  }
  process.exit(1);
});

connectDB()
  .then(() => {
    server.listen(env.port, () => {
      logger.info(`PulseWorks API & Socket.IO running on port ${env.port}`, {
        action: "server_start",
        endpoint: `http://localhost:${env.port}`
      });
    });
  })
  .catch((err) => {
    logger.error(`Startup aborted: ${err.message}`, {
      action: "server_start_failed",
      endpoint: "startup"
    });
    process.exit(1);
  });
