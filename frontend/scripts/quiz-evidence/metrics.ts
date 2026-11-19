import type {
  DecisionsFile,
  ProviderUsage,
  RunMetrics,
  SceneAnalysis,
} from "./contracts.ts"

function addUsage(left: ProviderUsage, right: ProviderUsage): ProviderUsage {
  const sum = (a?: number, b?: number) =>
    a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0)
  return {
    inputTokens: sum(left.inputTokens, right.inputTokens),
    outputTokens: sum(left.outputTokens, right.outputTokens),
    totalTokens: sum(left.totalTokens, right.totalTokens),
  }
}

export function calculateRunMetrics(
  analyses: readonly SceneAnalysis[]
): RunMetrics {
  const claims = analyses.flatMap((scene) =>
    scene.quizzes.flatMap((quiz) => quiz.claims)
  )
  const count = (status: string) =>
    claims.filter((claim) => claim.status === status).length
  const supported = count("supported")
  return {
    totalClaims: claims.length,
    supported,
    partiallySupported: count("partially-supported"),
    unsupported: count("unsupported"),
    contradicted: count("contradicted"),
    evidenceCoverage: claims.length === 0 ? 0 : supported / claims.length,
    latencyMs: analyses.reduce((sum, analysis) => sum + analysis.latencyMs, 0),
    usage: analyses.reduce(
      (usage, analysis) => addUsage(usage, analysis.usage),
      {} as ProviderUsage
    ),
  }
}

export function calculateDecisionMetrics(decisions: DecisionsFile) {
  const values = Object.values(decisions.findings)
  const accepted = values.filter((item) => item.decision === "accepted").length
  const rejected = values.filter((item) => item.decision === "rejected").length
  const reviewed = accepted + rejected
  const resolved = values.filter(
    (item) => item.decision === "accepted" && item.resolved
  ).length
  return {
    pending: values.filter((item) => item.decision === "pending").length,
    accepted,
    rejected,
    deferred: values.filter((item) => item.decision === "deferred").length,
    resolved,
    acceptanceRate: reviewed === 0 ? null : accepted / reviewed,
    rejectionRate: reviewed === 0 ? null : rejected / reviewed,
    resolutionRate: accepted === 0 ? null : resolved / accepted,
  }
}
