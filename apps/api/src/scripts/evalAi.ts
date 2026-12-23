import { runAiGoldenEval } from "../modules/ai/evalRunner";

async function main() {
  const report = await runAiGoldenEval(100);

  console.log(
    `\nEduSphere AI Golden Evaluation (${report.promptId}@${report.promptVersion})`,
  );
  console.log("=".repeat(92));
  for (const row of report.results) {
    const status = row.passed ? "PASS" : "FAIL";
    console.log(
      `[${status}] ${row.id.padEnd(16)} | ${row.category.padEnd(18)} | ${String(row.latencyMs).padStart(5)}ms | ~${String(row.estimatedTokens).padStart(3)} tok | ${row.details}`,
    );
  }
  console.log("-".repeat(92));
  console.log(
    `Score: ${report.passedCases}/${report.totalCases} (${report.passRatePercent}%) | Threshold: ${report.thresholdPercent}% | Total: ${report.totalLatencyMs}ms, ~${report.totalEstimatedTokens} tokens | Result: ${report.passedThreshold ? "PASSED" : "FAILED"}\n`,
  );

  if (!report.passedThreshold) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[eval:ai] unexpected failure:", err instanceof Error ? err.message : err);
  process.exit(1);
});
