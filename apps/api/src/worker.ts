import { Worker, type Job } from "bullmq";
import {
  QUEUE_NAMES,
  closeQueues,
  getRedisConnection,
  recordFailedJob,
  type QueueName,
} from "./jobs/queues";

export async function processJob(queueName: QueueName, job: Pick<Job, "id" | "name" | "data">): Promise<{ ok: true; processedAt: string }> {
  const processedAt = new Date().toISOString();
  switch (queueName) {
    case QUEUE_NAMES.CSV_IMPORT:
    case QUEUE_NAMES.AI_REINDEX:
    case QUEUE_NAMES.ANALYTICS_REFRESH:
    case QUEUE_NAMES.NOTIFICATIONS_OUTBOX:
      console.log(`[worker] processed ${queueName}:${job.name} (id=${job.id ?? "unknown"})`);
      return { ok: true, processedAt };
  }
}

export function startWorkers(): Worker[] {
  const connection = getRedisConnection();
  if (!connection) {
    console.warn("[worker] REDIS_URL not set; running in standby mode");
    return [];
  }

  const workers = Object.values(QUEUE_NAMES).map((queueName) => {
    const worker = new Worker(
      queueName,
      async (job) => processJob(queueName, job),
      { connection, concurrency: 4 },
    );

    worker.on("failed", (job, err) => {
      recordFailedJob({
        queue: queueName,
        jobId: String(job?.id ?? "unknown"),
        name: job?.name ?? "unknown",
        error: err.message,
        attemptsMade: job?.attemptsMade ?? 0,
        failedAt: new Date().toISOString(),
      });
      console.error(`[worker] job failed in ${queueName}: ${err.message}`);
    });

    return worker;
  });

  console.log(`[worker] BullMQ workers started for ${workers.length} queues`);
  return workers;
}

if (require.main === module) {
  const workers = startWorkers();
  const standbyTimer = workers.length === 0 ? setInterval(() => {}, 60_000) : null;

  const shutdown = async (signal: string) => {
    console.log(`[worker] received ${signal}, shutting down`);
    if (standbyTimer) clearInterval(standbyTimer);
    await Promise.all(workers.map((w) => w.close()));
    await closeQueues();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}
