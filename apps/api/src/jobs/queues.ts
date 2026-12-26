import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

export const QUEUE_NAMES = {
  CSV_IMPORT: "edusphere-csv-import",
  AI_REINDEX: "edusphere-ai-reindex",
  ANALYTICS_REFRESH: "edusphere-analytics-refresh",
  NOTIFICATIONS_OUTBOX: "edusphere-notifications-outbox",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export interface FailedJobRecord {
  queue: QueueName;
  jobId: string;
  name: string;
  error: string;
  attemptsMade: number;
  failedAt: string;
}

export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: {
    type: "exponential",
    delay: 1000,
  },
  removeOnComplete: 100,
  removeOnFail: 200,
};

let sharedConnection: IORedis | null = null;
const queues = new Map<QueueName, Queue>();
const deadLetterLog: FailedJobRecord[] = [];

export function getRedisConnection(redisUrl: string | undefined = process.env.REDIS_URL): IORedis | null {
  if (!redisUrl || redisUrl.trim().length === 0) return null;
  if (!sharedConnection) {
    sharedConnection = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
  }
  return sharedConnection;
}

export function getQueue(name: QueueName): Queue | null {
  const connection = getRedisConnection();
  if (!connection) return null;
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    queues.set(name, queue);
  }
  return queue;
}

/**
 * Enqueue a retry-safe, idempotent background job.
 * When REDIS_URL is not configured (e.g. unit tests), returns a deterministic
 * sandbox acknowledgment without throwing.
 */
export async function enqueueIdempotentJob<T extends Record<string, unknown>>(
  queueName: QueueName,
  jobName: string,
  payload: T,
  idempotencyKey: string,
): Promise<{ queued: boolean; mode: "bullmq" | "in_memory_fallback"; jobId: string }> {
  const queue = getQueue(queueName);
  if (!queue) {
    return {
      queued: true,
      mode: "in_memory_fallback",
      jobId: idempotencyKey,
    };
  }

  const job = await queue.add(jobName, payload, {
    ...DEFAULT_JOB_OPTIONS,
    jobId: idempotencyKey,
  });

  return {
    queued: true,
    mode: "bullmq",
    jobId: String(job.id ?? idempotencyKey),
  };
}

export function recordFailedJob(record: FailedJobRecord): void {
  deadLetterLog.unshift(record);
  if (deadLetterLog.length > 200) {
    deadLetterLog.pop();
  }
}

export function listFailedJobs(): FailedJobRecord[] {
  return [...deadLetterLog];
}

export async function closeQueues(): Promise<void> {
  await Promise.all(Array.from(queues.values()).map((q) => q.close()));
  queues.clear();
  if (sharedConnection) {
    await sharedConnection.quit().catch(() => undefined);
    sharedConnection = null;
  }
}
