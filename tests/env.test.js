import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const envModule = new URL("../src/config/env.js", import.meta.url).href;

function loadProductionEnv(mongoUri) {
  const script = `import(${JSON.stringify(envModule)}).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });`;

  return spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: tmpdir(),
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      RENDER: "true",
      JWT_SECRET: "test-only-secret",
      MONGO_URI: mongoUri
    },
    encoding: "utf8"
  });
}

describe("production environment validation", () => {
  test("requires a MongoDB URI", () => {
    const result = loadProductionEnv("");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MONGO_URI is required in production");
  });

  test("rejects localhost MongoDB URIs", () => {
    const result = loadProductionEnv("mongodb://127.0.0.1:27017/pulseworks_ai");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("MONGO_URI must point to a hosted MongoDB instance");
  });
});
