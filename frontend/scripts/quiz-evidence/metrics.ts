import type {
  DecisionsFile,
  ProviderUsage,
  RunMetrics,
  SceneAnalysis,
} from "./contracts.ts"

/**
 * 두 분석 결과의 토큰 사용량을 합산한다.
 * 양쪽 모두 사용량 정보가 없으면 undefined를 유지하고,
 * 한쪽에만 정보가 없으면 해당 값을 0으로 처리한다.
 */
function addUsage(left: ProviderUsage, right: ProviderUsage): ProviderUsage {
  const sum = (a?: number, b?: number) =>
    a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0)

  return {
    inputTokens: sum(left.inputTokens, right.inputTokens),
    outputTokens: sum(left.outputTokens, right.outputTokens),
    totalTokens: sum(left.totalTokens, right.totalTokens),
  }
}

/**
 * 전체 Scene의 분석 결과를 기반으로 실행 지표를 계산한다.
 * 검토가 필요한 Quiz 수, 주장별 판정 수, 누적 분석 시간 및 토큰 사용량을 반환한다.
 */
export function calculateRunMetrics(
  analyses: readonly SceneAnalysis[]
): RunMetrics {
  const quizzes = analyses.flatMap((scene) => scene.quizzes)

  // 전체 Scene에 포함된 퀴즈의 주장 목록을 하나의 배열로 구성
  const claims = quizzes.flatMap((quiz) => quiz.claims)

  // 지정된 판정 상태에 해당하는 주장 수 계산
  const count = (status: string) =>
    claims.filter((claim) => claim.status === status).length

  return {
    // 전체 퀴즈와 하나 이상의 Finding이 있어 검토가 필요한 퀴즈 수
    totalQuizzes: quizzes.length,
    quizzesWithFindings: quizzes.filter((quiz) =>
      quiz.claims.some((claim) => claim.status !== "supported")
    ).length,

    // 전체 주장 수
    totalClaims: claims.length,

    // 근거가 충분한 주장 수
    supported: count("supported"),

    // 근거가 부분적으로 충족된 주장 수
    partiallySupported: count("partially-supported"),

    // 뒷받침하는 근거가 없는 주장 수
    unsupported: count("unsupported"),

    // 근거 문서와 상충하는 주장 수
    contradicted: count("contradicted"),

    // 각 Scene의 분석 소요 시간 합계
    latencyMs: analyses.reduce((sum, analysis) => sum + analysis.latencyMs, 0),

    // 전체 Scene 분석에 사용된 토큰 사용량 합계
    usage: analyses.reduce(
      (usage, analysis) => addUsage(usage, analysis.usage),
      {} as ProviderUsage
    ),
  }
}

/**
 * AI가 발견한 문제에 대한 검토 및 해결 현황을 계산한다.
 * 검토 상태별 건수와 수용률, 거절률, 해결률을 반환한다.
 */
export function calculateDecisionMetrics(decisions: DecisionsFile) {
  // 기록된 전체 발견 사항의 검토 결과 조회
  const values = Object.values(decisions.findings)

  // AI가 발견한 문제를 유효한 것으로 수용한 건수
  const accepted = values.filter((item) => item.decision === "accepted").length

  // AI가 발견한 문제를 유효하지 않은 것으로 거절한 건수
  const rejected = values.filter((item) => item.decision === "rejected").length

  // 수용 또는 거절로 판단이 완료된 건수
  const reviewed = accepted + rejected

  // 수용된 문제 중 해결이 완료된 건수
  const resolved = values.filter(
    (item) => item.decision === "accepted" && item.resolved
  ).length

  return {
    // 검토 대기 건수
    pending: values.filter((item) => item.decision === "pending").length,

    // 수용 건수
    accepted,

    // 거절 건수
    rejected,

    // 판단이 보류된 건수
    deferred: values.filter((item) => item.decision === "deferred").length,

    // 해결 완료 건수
    resolved,

    // 판단이 완료된 문제 중 수용된 문제의 비율
    acceptanceRate: reviewed === 0 ? null : accepted / reviewed,

    // 판단이 완료된 문제 중 거절된 문제의 비율
    rejectionRate: reviewed === 0 ? null : rejected / reviewed,

    // 수용된 문제 중 해결이 완료된 문제의 비율
    resolutionRate: accepted === 0 ? null : resolved / accepted,
  }
}
