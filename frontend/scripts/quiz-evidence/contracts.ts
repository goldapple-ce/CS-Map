import { z } from "zod"

export const claimStatusSchema = z.enum([
  "supported",
  "partially-supported",
  "unsupported",
  "contradicted",
])

export const authorDecisionSchema = z.enum([
  "pending",
  "accepted",
  "rejected",
  "deferred",
])

const evidenceReferenceSchema = z
  .object({
    file: z.string().min(1),
    quote: z.string().min(1),
  })
  .strict()

const providerClaimSchema = z
  .object({
    sourceStart: z.number().int().min(0),
    sourceEnd: z.number().int().min(1),
    text: z.string().min(1),
    status: claimStatusSchema,
    reason: z.string().min(1),
    confidence: z.number().min(0).max(1),
    evidence: z.array(evidenceReferenceSchema),
  })
  .strict()

const providerQuizSchema = z
  .object({
    quizIndex: z.number().int().min(0),
    scopeAligned: z.boolean(),
    scopeReason: z.string().min(1),
    claims: z.array(providerClaimSchema).min(1),
  })
  .strict()

export const providerAnalysisSchema = z
  .object({ quizzes: z.array(providerQuizSchema) })
  .strict()

export type ClaimStatus = z.infer<typeof claimStatusSchema>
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

export type ValidatedClaim = {
  id: string
  quizIndex: number
  sourceStart: number
  sourceEnd: number
  text: string
  status: ClaimStatus
  reason: string
  confidence: number
  evidence: ValidatedEvidence[]
}

export type ValidatedQuiz = {
  index: number
  question: string
  answer: string
  file: string
  questionLine: number
  answerLine: number
  scopeAligned: boolean
  scopeReason: string
  claims: ValidatedClaim[]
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

export type FindingState = "new" | "unresolved" | "resolutionCandidate"

export type QuizEvidenceRun = {
  version: 1
  id: string
  createdAt: string
  commitSha?: string
  scope:
    { type: "scene"; sceneIds: string[] } | { type: "all"; sceneIds: string[] }
  provider: string
  model: string
  promptVersion: string
  analyses: SceneAnalysis[]
  findingStates: Record<string, FindingState>
  metrics: RunMetrics
  cost?: {
    currency: "USD"
    inputUsdPerMillion: number
    outputUsdPerMillion: number
    estimatedUsd: number
  }
}

export type RunMetrics = {
  totalClaims: number
  supported: number
  partiallySupported: number
  unsupported: number
  contradicted: number
  evidenceCoverage: number
  latencyMs: number
  usage: ProviderUsage
}

export type FindingDecision = {
  decision: AuthorDecision
  note?: string
  decidedAt?: string
  sourceRunId?: string
  resolved: boolean
  resolvedAt?: string
}

export type DecisionsFile = {
  version: 1
  findings: Record<string, FindingDecision>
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
