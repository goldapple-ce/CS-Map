import type {
  DecisionsFile,
  FindingDecision,
  QuizEvidenceRun,
  ValidatedClaim,
} from "./contracts.ts"
import { calculateDecisionMetrics } from "./metrics.ts"

function percent(value: number | null) {
  return value === null ? "N/A" : `${(value * 100).toFixed(1)}%`
}

function decisionFor(decisions: DecisionsFile, id: string): FindingDecision {
  return decisions.findings[id] ?? { decision: "pending", resolved: false }
}

/** 과거 Run에도 새 Quiz 지표를 표시할 수 있도록 분석 결과에서 보완한다. */
function quizReviewMetrics(run: QuizEvidenceRun) {
  const quizzes = run.analyses.flatMap((scene) => scene.quizzes)
  return {
    total:
      typeof run.metrics.totalQuizzes === "number"
        ? run.metrics.totalQuizzes
        : quizzes.length,
    requiringReview:
      typeof run.metrics.quizzesWithFindings === "number"
        ? run.metrics.quizzesWithFindings
        : quizzes.filter((quiz) =>
            quiz.claims.some((claim) => claim.status !== "supported")
          ).length,
  }
}

export function markdownReport(run: QuizEvidenceRun, decisions: DecisionsFile) {
  const decisionMetrics = calculateDecisionMetrics(decisions)
  const quizMetrics = quizReviewMetrics(run)
  const lines = [
    `# Quiz Evidence Run ${run.id}`,
    "",
    `- Scope: ${run.scope.type} (${run.scope.sceneIds.join(", ")})`,
    `- Provider / Model: ${run.provider} / ${run.model}`,
    `- Prompt: ${run.promptVersion}`,
    `- Quizzes requiring review: ${quizMetrics.requiringReview} / ${quizMetrics.total}`,
    `- Claims: ${run.metrics.totalClaims} (supported ${run.metrics.supported}, partial ${run.metrics.partiallySupported}, unsupported ${run.metrics.unsupported}, contradicted ${run.metrics.contradicted})`,
    `- Latency: ${run.metrics.latencyMs}ms`,
    `- Finding acceptance / rejection / resolution: ${percent(decisionMetrics.acceptanceRate)} / ${percent(decisionMetrics.rejectionRate)} / ${percent(decisionMetrics.resolutionRate)}`,
    "",
  ]
  for (const scene of run.analyses) {
    lines.push(`## ${scene.sceneId}`, "")
    for (const quiz of scene.quizzes) {
      lines.push(
        `### Quiz ${quiz.index + 1}`,
        "",
        `Source: \`${quiz.file}:${quiz.questionLine}\``,
        "",
        quiz.question,
        ""
      )
      for (const claim of quiz.claims) {
        const author = decisionFor(decisions, claim.id)
        lines.push(
          `- **${claim.status}** ${claim.text}`,
          `  - Finding: \`${claim.id}\` (${run.findingStates[claim.id] ?? "not-a-finding"})`,
          `  - Reason: ${claim.reason}`,
          `  - Author: ${author.decision}${author.resolved ? " / resolved" : ""}`
        )
        for (const evidence of claim.evidence) {
          lines.push(
            `  - Evidence: \`${evidence.file}:${evidence.line}\`${evidence.heading ? ` (${evidence.heading})` : ""} — “${evidence.quote}”`
          )
        }
      }
      lines.push("")
    }
  }
  const candidates = Object.entries(run.findingStates)
    .filter(([, state]) => state === "resolutionCandidate")
    .map(([id]) => id)
  if (candidates.length > 0) {
    lines.push(
      "## Resolution candidates",
      "",
      ...candidates.map((id) => `- \`${id}\``),
      ""
    )
  }
  return `${lines.join("\n")}\n`
}

function escapeHtml(value: string | number | undefined) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function claimHtml(
  claim: ValidatedClaim,
  run: QuizEvidenceRun,
  decisions: DecisionsFile
) {
  const author = decisionFor(decisions, claim.id)
  const evidence = claim.evidence.length
    ? claim.evidence
        .map(
          (item) =>
            `<li><code>${escapeHtml(item.file)}:${item.line}</code>${item.heading ? ` · ${escapeHtml(item.heading)}` : ""}<blockquote>${escapeHtml(item.quote)}</blockquote></li>`
        )
        .join("")
    : "<li>근거 없음</li>"
  return `<details class="claim ${escapeHtml(claim.status)}">
    <summary><span class="badge">${escapeHtml(claim.status)}</span> ${escapeHtml(claim.text)}</summary>
    <dl><dt>Finding</dt><dd><code>${escapeHtml(claim.id)}</code> · ${escapeHtml(run.findingStates[claim.id] ?? "not-a-finding")}</dd>
    <dt>AI reason</dt><dd>${escapeHtml(claim.reason)}</dd>
    <dt>Author</dt><dd>${escapeHtml(author.decision)}${author.resolved ? " · resolved" : ""}${author.note ? ` · ${escapeHtml(author.note)}` : ""}</dd></dl><ul>${evidence}</ul></details>`
}

export function htmlReport(run: QuizEvidenceRun, decisions: DecisionsFile) {
  const decisionsMetrics = calculateDecisionMetrics(decisions)
  const quizMetrics = quizReviewMetrics(run)
  const scenes = run.analyses
    .map(
      (scene) =>
        `<details open class="scene"><summary>${escapeHtml(scene.sceneId)}</summary>${scene.quizzes
          .map(
            (quiz) =>
              `<details class="quiz"><summary>Quiz ${quiz.index + 1}: ${escapeHtml(quiz.question)}</summary><p><strong>Source:</strong> <code>${escapeHtml(quiz.file)}:${quiz.questionLine}</code> · answer line ${quiz.answerLine}</p><p><strong>Answer:</strong> ${escapeHtml(quiz.answer)}</p>${quiz.claims.map((claim) => claimHtml(claim, run, decisions)).join("")}</details>`
          )
          .join("")}</details>`
    )
    .join("")
  const candidates = Object.entries(run.findingStates)
    .filter(([, state]) => state === "resolutionCandidate")
    .map(([id]) => `<li><code>${escapeHtml(id)}</code></li>`)
    .join("")
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Quiz Evidence ${escapeHtml(run.id)}</title><style>
  :root{font-family:system-ui,sans-serif;color:#202124;background:#f5f5f5}body{max-width:1200px;margin:auto;padding:24px}header,.scene,.quiz,.claim{background:#fff;border:1px solid #ddd;border-radius:8px;margin:12px 0;padding:16px}summary{cursor:pointer;font-weight:700}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px}.metric{background:#f8f9fa;padding:12px;border-radius:6px}.badge{border-radius:999px;padding:2px 8px;font-size:.8rem}.supported>.badge,.supported .badge{background:#d9ead3}.partially-supported>.badge,.partially-supported .badge{background:#fff2cc}.unsupported>.badge,.unsupported .badge{background:#fce5cd}.contradicted>.badge,.contradicted .badge{background:#f4cccc}dt{font-weight:700}dd{margin:0 0 8px}blockquote{border-left:3px solid #bbb;margin:6px 0;padding-left:10px}code{overflow-wrap:anywhere}</style></head><body>
  <header><h1>Quiz Evidence Report</h1><p>${escapeHtml(run.id)} · ${escapeHtml(run.provider)} / ${escapeHtml(run.model)}</p><div class="metrics">
  <div class="metric"><strong>Quizzes requiring review</strong><br>${quizMetrics.requiringReview} / ${quizMetrics.total}</div><div class="metric"><strong>Claims</strong><br>${run.metrics.totalClaims}</div><div class="metric"><strong>Partial</strong><br>${run.metrics.partiallySupported}</div><div class="metric"><strong>Unsupported</strong><br>${run.metrics.unsupported}</div><div class="metric"><strong>Contradicted</strong><br>${run.metrics.contradicted}</div><div class="metric"><strong>Acceptance</strong><br>${percent(decisionsMetrics.acceptanceRate)}</div><div class="metric"><strong>Rejection</strong><br>${percent(decisionsMetrics.rejectionRate)}</div><div class="metric"><strong>Resolution</strong><br>${percent(decisionsMetrics.resolutionRate)}</div></div></header>
  <main>${scenes}${candidates ? `<section><h2>Resolution candidates</h2><ul>${candidates}</ul></section>` : ""}</main></body></html>`
}

export function terminalSummary(
  run: QuizEvidenceRun,
  paths: { htmlPath: string }
) {
  const metrics = run.metrics
  const quizMetrics = quizReviewMetrics(run)
  return [
    `Quiz evidence inspection completed: ${run.id}`,
    `Scenes: ${run.scope.sceneIds.length}`,
    `Quizzes requiring review: ${quizMetrics.requiringReview} / ${quizMetrics.total}`,
    `Claims: ${metrics.totalClaims} (supported ${metrics.supported}, partial ${metrics.partiallySupported}, unsupported ${metrics.unsupported}, contradicted ${metrics.contradicted})`,
    `Latency: ${metrics.latencyMs}ms`,
    `Usage: input ${metrics.usage.inputTokens ?? "N/A"}, output ${metrics.usage.outputTokens ?? "N/A"}, total ${metrics.usage.totalTokens ?? "N/A"}`,
    `Estimated cost: ${run.cost ? `$${run.cost.estimatedUsd.toFixed(6)}` : "N/A (pricing not configured)"}`,
    `HTML: ${paths.htmlPath}`,
  ].join("\n")
}
