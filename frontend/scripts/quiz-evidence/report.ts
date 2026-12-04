import { readFile } from "node:fs/promises"

import { quizReviewKey, reportedFindings, type DecisionsFile, type QuizEvidenceRun } from "./contracts.ts"
import { calculateDecisionMetrics } from "./metrics.ts"

/** 과거 Run에도 새 Quiz 지표를 표시할 수 있도록 분석 결과에서 보완한다. */
function quizReviewMetrics(run: QuizEvidenceRun) {
  const quizzes = run.analyses.flatMap((scene) => scene.quizzes)
  return {
    total: run.metrics.totalQuizzes ?? quizzes.length,
    requiringReview:
      run.metrics.quizzesWithFindings ??
      quizzes.filter((quiz) => reportedFindings(quiz).length > 0).length,
  }
}

export async function renderReportViewer(
  runs: readonly QuizEvidenceRun[],
  latestRunId: string | undefined,
  decisions: DecisionsFile
) {
  const template = await readFile(
    new URL("./report-viewer.html", import.meta.url),
    "utf8"
  )
  const data = {
    latestRunId,
    runs: runs.map((run) => ({
      run: {
        ...run,
        analyses: run.analyses.map((scene) => ({
          ...scene,
          quizzes: scene.quizzes.map(({ claims, ...quiz }) => ({
            ...quiz,
            findings: reportedFindings({ claims, ...quiz }),
            reviewKey: quizReviewKey({ sceneId: scene.sceneId, quizIndex: quiz.index }),
          })),
        })),
      },
      quizMetrics: quizReviewMetrics(run),
      quizReviews: decisions.quizReviews?.[run.id] ?? {},
      decisionMetrics: calculateDecisionMetrics(run, decisions),
    })),
    legacyDecisions: decisions.findings,
  }
  // JSON 안의 문장이 script 요소를 닫지 못하도록 '<'를 JSON escape한다.
  const json = JSON.stringify(data).replaceAll("<", "\\u003c")
  return template.replace("__QUIZ_EVIDENCE_DATA__", () => json)
}

export function terminalSummary(
  run: QuizEvidenceRun,
  paths: { jsonPath: string }
) {
  const metrics = run.metrics
  const quizMetrics = quizReviewMetrics(run)
  return [
    `Quiz evidence inspection completed: ${run.id}`,
    `Scenes: ${run.scope.sceneIds.length}`,
    `Quizzes requiring review: ${quizMetrics.requiringReview} / ${quizMetrics.total}`,
    `Findings: ${metrics.partiallySupported + metrics.unsupported + metrics.contradicted} (partial ${metrics.partiallySupported}, unsupported ${metrics.unsupported}, contradicted ${metrics.contradicted})`,
    `Latency: ${metrics.latencyMs}ms`,
    `Usage: input ${metrics.usage.inputTokens ?? "N/A"}, output ${metrics.usage.outputTokens ?? "N/A"}, total ${metrics.usage.totalTokens ?? "N/A"}`,
    `Estimated cost: ${run.cost ? `$${run.cost.estimatedUsd.toFixed(6)}` : "N/A (pricing not configured)"}`,
    `JSON: ${paths.jsonPath}`,
    "Open report: npm run quiz:report",
  ].join("\n")
}
