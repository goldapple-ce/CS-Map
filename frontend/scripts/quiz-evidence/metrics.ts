import type {
  DecisionsFile,
  ProviderUsage,
  QuizEvidenceRun,
  RunMetrics,
  SceneAnalysis,
} from "./contracts.ts"
import { quizReviewKey, reportedFindings } from "./contracts.ts"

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
 * 검토가 필요한 Quiz 수, Finding 상태별 건수, 누적 시간 및 토큰 사용량을 반환한다.
 */
export function calculateRunMetrics(
  analyses: readonly SceneAnalysis[]
): RunMetrics {
  const quizFindings = analyses.flatMap((scene) => scene.quizzes.map(reportedFindings))
  const findings = quizFindings.flat()

  const count = (status: string) =>
    findings.filter((finding) => finding.status === status).length

  return {
    // 전체 퀴즈와 하나 이상의 Finding이 있어 검토가 필요한 퀴즈 수
    totalQuizzes: quizFindings.length,
    quizzesWithFindings: quizFindings.filter((list) => list.length > 0).length,

    totalFindings: findings.length,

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

/** 이 Run에서 지적이 나온 문항에 대한 작성자 검토만 집계한다. */
export function calculateDecisionMetrics(run: QuizEvidenceRun, decisions: DecisionsFile) {
  const reviews = decisions.quizReviews?.[run.id]
  const values = run.analyses.flatMap((scene) =>
    scene.quizzes
      .filter((quiz) => reportedFindings(quiz).length > 0)
      .map((quiz) => reviews?.[quizReviewKey({ sceneId: scene.sceneId, quizIndex: quiz.index })])
  )
  const accepted = values.filter((item) => item?.decision === "accepted").length
  const rejected = values.filter((item) => item?.decision === "rejected").length
  const reviewed = accepted + rejected

  return {
    accepted,
    rejected,
    pending: values.length - reviewed,
    acceptanceRate: reviewed === 0 ? null : accepted / reviewed,
    rejectionRate: reviewed === 0 ? null : rejected / reviewed,
  }
}
