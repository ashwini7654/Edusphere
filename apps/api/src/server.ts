import { createApp } from "./app";
import { env } from "./config/env";
import { dbPool } from "./db/pool";

export { createApp };

if (require.main === module) {
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      `[api] edusphere-api listening on http://localhost:${env.port} (api=/api/v1, db=${dbPool.isConfigured ? "postgresql" : "in_memory"}, ai=${env.aiEnabled ? env.aiProvider : "disabled"})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[api] received ${signal}, shutting down gracefully`);
    server.close(async () => {
      await dbPool.close().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
