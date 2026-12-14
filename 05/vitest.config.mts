import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // .env.test.local(커밋 안 됨)의 TEST_ 변수만 읽는다. TEST_MONGODB_URI가 없으면 메모리 MongoDB를 쓴다.
    env: loadEnv("test", process.cwd(), "TEST_"),
    hookTimeout: 180_000, // 첫 실행 때 mongodb-memory-server가 mongod를 내려받는다
  },
});
