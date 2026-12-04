import { z } from "zod"

export const findingStatusSchema = z.enum([
  "partially-supported",
  "unsupported",
  "contradicted",
])

export const authorDecisionSchema = z.enum(["accepted", "rejected"])

const evidenceReferenceSchema = z
  .object({
    file: z.string().min(1),
    quote: z.string().min(1),
  })
  .strict()

const providerFindingSchema = z
  .object({
    text: z.string().min(1),
    status: findingStatusSchema,
    reason: z.string().min(1),
    evidence: z.array(evidenceReferenceSchema),
    suggestion: z.string().min(1),
  })
  .strict()

export const providerAnalysisSchema = z
  .object({
    quizzes: z.array(
      z.strictObject({
        quizIndex: z.number().int().min(0),
        findings: z.array(providerFindingSchema).min(1),
      })
    ),
  })
  .strict()

// 저장된 Run과 평가 Fixture는 이전의 supported 판정도 읽을 수 있다.
export type ClaimStatus = "supported" | z.infer<typeof findingStatusSchema>
export type ProviderAnalysis = z.infer<typeof providerAnalysisSchema>
export type AuthorDecision = z.infer<typeof authorDecisionSchema>

export type EvidenceDocument = {
  file: string
  content: string
  kind: "scene" | "topic" | "area" | "inline"
}

export type QuizSource = {
  index: number
  question: string
  answer: string
  file: string
  questionLine: number
  answerLine: number
}

export type SceneEvidencePackage = {
  sceneId: string
  sceneDirectory: string
  quizzes: QuizSource[]
  documents: EvidenceDocument[]
}

export type ValidatedEvidence = {
  file: string
  quote: string
  line: number
  heading?: string
}

export type ValidatedFinding = {
  id: string
  quizIndex: number
  sourceStart: number
  sourceEnd: number
  text: string
  status: ClaimStatus
  reason?: string
  suggestion?: string
  evidence: ValidatedEvidence[]
}

export type ValidatedQuiz = {
  index: number
  question: string
  answer: string
  file: string
  questionLine: number
  answerLine: number
  findings?: ValidatedFinding[]
  /** 이전 버전의 Run에서만 사용하는 필드. */
  claims?: ValidatedFinding[]
}

export function reportedFindings(quiz: ValidatedQuiz) {
  return (quiz.findings ?? quiz.claims ?? []).filter(
    (finding) => finding.status !== "supported"
  )
}

export type ProviderUsage = {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
}

export type SceneAnalysis = {
  sceneId: string
  quizzes: ValidatedQuiz[]
  usage: ProviderUsage
  latencyMs: number
}

export type QuizEvidenceRun = {
  version: 1 | 2
  id: string
  createdAt: string
  commitSha?: string
  scope:
    { type: "scene"; sceneIds: string[] } | { type: "all"; sceneIds: string[] }
  provider: string
  model: string
  promptVersion: string
  analyses: SceneAnalysis[]
  metrics: RunMetrics
  cost?: {
    currency: "USD"
    inputUsdPerMillion: number
    outputUsdPerMillion: number
    estimatedUsd: number
  }
}

export type RunMetrics = {
  totalQuizzes: number
  quizzesWithFindings: number
  totalFindings?: number
  /** 이전 Run에서 지적 건수를 저장한 이름. */
  totalClaims?: number
  supported?: number
  partiallySupported: number
  unsupported: number
  contradicted: number
  latencyMs: number
  usage: ProviderUsage
}

export type AuthorReview = {
  decision: AuthorDecision
  note?: string
  decidedAt?: string
  sourceRunId?: string
}

export type DecisionsFile = {
  version: 1
  /** 기존 지적별 검토 기록. */
  findings: Record<string, AuthorReview>
  /** Run ID → Scene 및 문항 번호 → 검토 기록. */
  quizReviews?: Record<string, Record<string, AuthorReview>>
}

export type QuizReviewTarget = { sceneId: string; quizIndex: number }

export function quizReviewKey({ sceneId, quizIndex }: QuizReviewTarget) {
  return `${sceneId}:${quizIndex}`
}

export type ReportIndex = {
  version: 1
  latestRunId?: string
  latestByScene: Record<string, string>
  runs: Array<{
    id: string
    createdAt: string
    sceneIds: string[]
    provider: string
    model: string
  }>
}

export type GroundTruthVerification =
  "unverified" | "author-reviewed" | "human-verified"

export type GroundTruthFinding = {
  id: string
  sceneId: string
  quizIndex: number
  expectedStatus: ClaimStatus
  sourceStart: number
  sourceEnd: number
  evidenceFiles: string[]
  mutationType: string
}

export type GroundTruth = {
  version: 1
  fixtureVersion: string
  role: "development" | "validation" | "holdout"
  verification: GroundTruthVerification
  findings: GroundTruthFinding[]
}

export type EvaluationMetrics = {
  truePositive: number
  falsePositive: number
  falseNegative: number
  precision: number | null
  recall: number | null
  f1: number | null
  contradictionDetectionRate: number | null
  evidenceTop1Accuracy: number | null
  evidenceTop3Accuracy: number | null
}

export type ProviderResult = {
  analysis: unknown
  provider: string
  model: string
  latencyMs: number
  usage: ProviderUsage
}

export type AnalysisProvider = {
  analyze(input: SceneEvidencePackage): Promise<ProviderResult>
}
