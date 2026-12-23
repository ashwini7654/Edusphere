import type { NextFunction, Request, Response } from "express";

export interface MetricsSnapshot {
  http: {
    requestsTotal: number;
    errors4xx: number;
    errors5xx: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    latencyBucketsMs: {
      le_10: number;
      le_50: number;
      le_200: number;
      le_1000: number;
      gt_1000: number;
    };
  };
  ai: {
    requestsTotal: number;
    fallbacksTotal: number;
    rateLimitedTotal: number;
    estimatedTokensTotal: number;
  };
  uptimeSeconds: number;
}

/**
 * Lightweight, zero-dependency observability collector.
 * Stores aggregate counters and latency samples only — never raw prompts, PII, or tokens.
 */
export class ObservabilityMetrics {
  private readonly startedAtMs = Date.now();
  private requestsTotal = 0;
  private errors4xx = 0;
  private errors5xx = 0;
  private totalLatencyMs = 0;
  private readonly recentLatenciesMs: number[] = [];
  private readonly buckets = {
    le_10: 0,
    le_50: 0,
    le_200: 0,
    le_1000: 0,
    gt_1000: 0,
  };

  private aiRequestsTotal = 0;
  private aiFallbacksTotal = 0;
  private aiRateLimitedTotal = 0;
  private aiEstimatedTokensTotal = 0;

  recordHttpRequest(path: string, statusCode: number, durationMs: number): void {
    this.requestsTotal += 1;
    this.totalLatencyMs += durationMs;

    if (this.recentLatenciesMs.length >= 500) {
      this.recentLatenciesMs.shift();
    }
    this.recentLatenciesMs.push(durationMs);

    if (durationMs <= 10) this.buckets.le_10 += 1;
    else if (durationMs <= 50) this.buckets.le_50 += 1;
    else if (durationMs <= 200) this.buckets.le_200 += 1;
    else if (durationMs <= 1000) this.buckets.le_1000 += 1;
    else this.buckets.gt_1000 += 1;

    if (statusCode >= 400 && statusCode < 500) {
      this.errors4xx += 1;
    } else if (statusCode >= 500) {
      this.errors5xx += 1;
    }

    if (path.startsWith("/api/v1/ai/")) {
      this.aiRequestsTotal += 1;
      if (statusCode === 429) {
        this.aiRateLimitedTotal += 1;
      } else if (statusCode === 503) {
        this.aiFallbacksTotal += 1;
      } else if (statusCode >= 200 && statusCode < 300 && path === "/api/v1/ai/assist") {
        // Conservative deterministic token estimate when body isn't retained
        this.aiEstimatedTokensTotal += 48;
      }
    }
  }

  private computeP95(): number {
    if (this.recentLatenciesMs.length === 0) return 0;
    const sorted = [...this.recentLatenciesMs].sort((a, b) => a - b);
    const idx = Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil(sorted.length * 0.95) - 1),
    );
    return Number(sorted[idx].toFixed(2));
  }

  snapshot(): MetricsSnapshot {
    const avg =
      this.requestsTotal === 0
        ? 0
        : Number((this.totalLatencyMs / this.requestsTotal).toFixed(2));

    return {
      http: {
        requestsTotal: this.requestsTotal,
        errors4xx: this.errors4xx,
        errors5xx: this.errors5xx,
        avgLatencyMs: avg,
        p95LatencyMs: this.computeP95(),
        latencyBucketsMs: { ...this.buckets },
      },
      ai: {
        requestsTotal: this.aiRequestsTotal,
        fallbacksTotal: this.aiFallbacksTotal,
        rateLimitedTotal: this.aiRateLimitedTotal,
        estimatedTokensTotal: this.aiEstimatedTokensTotal,
      },
      uptimeSeconds: Math.floor((Date.now() - this.startedAtMs) / 1000),
    };
  }

  toPrometheusText(): string {
    const s = this.snapshot();
    return [
      "# HELP edusphere_http_requests_total Total HTTP requests processed",
      "# TYPE edusphere_http_requests_total counter",
      `edusphere_http_requests_total ${s.http.requestsTotal}`,
      "# HELP edusphere_http_errors_4xx_total Total 4xx HTTP responses",
      "# TYPE edusphere_http_errors_4xx_total counter",
      `edusphere_http_errors_4xx_total ${s.http.errors4xx}`,
      "# HELP edusphere_http_errors_5xx_total Total 5xx HTTP responses",
      "# TYPE edusphere_http_errors_5xx_total counter",
      `edusphere_http_errors_5xx_total ${s.http.errors5xx}`,
      "# HELP edusphere_http_request_duration_ms_avg Average HTTP request latency in milliseconds",
      "# TYPE edusphere_http_request_duration_ms_avg gauge",
      `edusphere_http_request_duration_ms_avg ${s.http.avgLatencyMs}`,
      "# HELP edusphere_http_request_duration_ms_p95 Estimated p95 HTTP request latency in milliseconds",
      "# TYPE edusphere_http_request_duration_ms_p95 gauge",
      `edusphere_http_request_duration_ms_p95 ${s.http.p95LatencyMs}`,
      "# HELP edusphere_ai_requests_total Total AI endpoint requests",
      "# TYPE edusphere_ai_requests_total counter",
      `edusphere_ai_requests_total ${s.ai.requestsTotal}`,
      "# HELP edusphere_ai_fallbacks_total Total AI fallback/disabled responses",
      "# TYPE edusphere_ai_fallbacks_total counter",
      `edusphere_ai_fallbacks_total ${s.ai.fallbacksTotal}`,
      "# HELP edusphere_ai_rate_limited_total Total AI 429 rate-limited responses",
      "# TYPE edusphere_ai_rate_limited_total counter",
      `edusphere_ai_rate_limited_total ${s.ai.rateLimitedTotal}`,
      "# HELP edusphere_ai_estimated_tokens_total Estimated AI tokens processed",
      "# TYPE edusphere_ai_estimated_tokens_total counter",
      `edusphere_ai_estimated_tokens_total ${s.ai.estimatedTokensTotal}`,
    ].join("\n") + "\n";
  }
}

export function createObservabilityMiddleware(metrics: ObservabilityMetrics) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      metrics.recordHttpRequest(req.originalUrl.split("?")[0], res.statusCode, durationMs);
    });
    next();
  };
}
