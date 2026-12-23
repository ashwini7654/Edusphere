import { Pool, type PoolConfig } from "pg";

export interface DbHealthResult {
  healthy: boolean;
  latencyMs?: number;
  error?: string;
}

export class DatabasePool {
  private pool: Pool | null = null;

  constructor(private readonly connectionString: string | undefined) {}

  get isConfigured(): boolean {
    return Boolean(this.connectionString && this.connectionString.trim().length > 0);
  }

  getPool(): Pool {
    if (!this.isConfigured) {
      throw new Error("DATABASE_URL is not configured; using in-memory store.");
    }
    if (!this.pool) {
      const config: PoolConfig = {
        connectionString: this.connectionString,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      };
      this.pool = new Pool(config);
    }
    return this.pool;
  }

  async checkHealth(): Promise<DbHealthResult> {
    if (!this.isConfigured) {
      return { healthy: false, error: "not_configured" };
    }
    const start = Date.now();
    try {
      await this.getPool().query("SELECT 1");
      return { healthy: true, latencyMs: Date.now() - start };
    } catch (err) {
      return {
        healthy: false,
        error: err instanceof Error ? err.message : "database_error",
      };
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}

export const dbPool = new DatabasePool(process.env.DATABASE_URL);
