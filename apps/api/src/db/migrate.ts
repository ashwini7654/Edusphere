import fs from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import { DatabasePool } from "./pool";

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

export function getMigrationsDir(): string {
  return path.resolve(__dirname, "../../db/migrations");
}

export function listMigrationFiles(dir = getMigrationsDir()): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((file) => /^\d+_.*\.sql$/i.test(file))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Lightweight transactional PostgreSQL migration runner.
 * Records applied filenames in `schema_migrations` so re-runs are idempotent.
 */
export async function runMigrations(
  pool: Pool,
  dir = getMigrationsDir(),
): Promise<MigrationResult> {
  const client = await pool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename    TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existingRows = await client.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations",
    );
    const alreadyApplied = new Set(existingRows.rows.map((r) => r.filename));

    const files = listMigrationFiles(dir);
    for (const file of files) {
      if (alreadyApplied.has(file)) {
        skipped.push(file);
        continue;
      }

      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [file],
        );
        await client.query("COMMIT");
        applied.push(file);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    return { applied, skipped };
  } finally {
    client.release();
  }
}

if (require.main === module) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("[migrate] DATABASE_URL is not set. Aborting.");
    process.exit(1);
  }

  const db = new DatabasePool(connectionString);
  runMigrations(db.getPool())
    .then((result) => {
      console.log(
        `[migrate] complete: applied=${result.applied.length}, skipped=${result.skipped.length}`,
      );
      if (result.applied.length > 0) {
        console.log("[migrate] applied:", result.applied.join(", "));
      }
      return db.close();
    })
    .catch(async (err) => {
      console.error(
        "[migrate] failed:",
        err instanceof Error ? err.message : err,
      );
      await db.close();
      process.exit(1);
    });
}
