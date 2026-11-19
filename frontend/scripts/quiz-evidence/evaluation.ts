import type {
  EvaluationMetrics,
  GroundTruth,
  GroundTruthFinding,
  QuizEvidenceRun,
  ValidatedClaim,
} from "./contracts.ts"

type Prediction = ValidatedClaim & { sceneId: string }

function overlaps(
  prediction: Pick<ValidatedClaim, "sourceStart" | "sourceEnd">,
  truth: Pick<GroundTruthFinding, "sourceStart" | "sourceEnd">
) {
  return (
    Math.max(prediction.sourceStart, truth.sourceStart) <
    Math.min(prediction.sourceEnd, truth.sourceEnd)
  )
}

export function evaluateRun(
  run: QuizEvidenceRun,
  groundTruth: GroundTruth
): EvaluationMetrics {
  const predictions: Prediction[] = run.analyses.flatMap((scene) =>
    scene.quizzes.flatMap((quiz) =>
      quiz.claims
        .filter((claim) => claim.status !== "supported")
        .map((claim) => ({ ...claim, sceneId: scene.sceneId }))
    )
  )
  const matchedPredictions = new Set<string>()
  const matchedTruth = new Map<string, Prediction>()
  for (const truth of groundTruth.findings) {
    const match = predictions.find(
      (prediction) =>
        !matchedPredictions.has(prediction.id) &&
        prediction.sceneId === truth.sceneId &&
        prediction.quizIndex === truth.quizIndex &&
        prediction.status === truth.expectedStatus &&
        overlaps(prediction, truth)
    )
    if (!match) continue
    matchedPredictions.add(match.id)
    matchedTruth.set(truth.id, match)
  }

  const truePositive = matchedTruth.size
  const falsePositive = predictions.length - truePositive
  const falseNegative = groundTruth.findings.length - truePositive
  const precision =
    predictions.length === 0 ? null : truePositive / predictions.length
  const recall =
    groundTruth.findings.length === 0
      ? null
      : truePositive / groundTruth.findings.length
  const f1 =
    precision === null || recall === null || precision + recall === 0
      ? null
      : (2 * precision * recall) / (precision + recall)
  const contradictions = groundTruth.findings.filter(
    (truth) => truth.expectedStatus === "contradicted"
  )
  const located = groundTruth.findings.filter(
    (truth) => truth.evidenceFiles.length > 0 && matchedTruth.has(truth.id)
  )
  const evidenceAccuracy = (limit: number) =>
    located.length === 0
      ? null
      : located.filter((truth) => {
          const prediction = matchedTruth.get(truth.id)
          return prediction?.evidence
            .slice(0, limit)
            .some((evidence) => truth.evidenceFiles.includes(evidence.file))
        }).length / located.length

  return {
    truePositive,
    falsePositive,
    falseNegative,
    precision,
    recall,
    f1,
    contradictionDetectionRate:
      contradictions.length === 0
        ? null
        : contradictions.filter((truth) => matchedTruth.has(truth.id)).length /
          contradictions.length,
    evidenceTop1Accuracy: evidenceAccuracy(1),
    evidenceTop3Accuracy: evidenceAccuracy(3),
  }
}
