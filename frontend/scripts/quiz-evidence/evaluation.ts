import {
  reportedFindings,
  type EvaluationMetrics,
  type GroundTruth,
  type GroundTruthFinding,
  type QuizEvidenceRun,
  type ValidatedFinding,
} from "./contracts.ts"

type Prediction = ValidatedFinding & { sceneId: string }

function quizKey({ sceneId, quizIndex }: Pick<Prediction, "sceneId" | "quizIndex">) {
  return JSON.stringify([sceneId, quizIndex])
}

function overlaps(
  prediction: Pick<ValidatedFinding, "sourceStart" | "sourceEnd">,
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
      reportedFindings(quiz).map((finding) => ({ ...finding, sceneId: scene.sceneId }))
    )
  )
  const expected = groundTruth.findings.filter((item) => item.expectedStatus !== "supported")
  const matchedPredictions = new Set<string>()
  const matchedTruth = new Map<string, Prediction>()
  for (const truth of expected) {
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

  // 문항마다 같은 문제를 여러 구간으로 지적해도 한 번만 센다.
  const predictedQuizzes = new Set(predictions.map(quizKey)).size
  const expectedQuizzes = new Set(expected.map(quizKey)).size
  const truePositive = new Set(Array.from(matchedTruth.values(), quizKey)).size
  const falsePositive = predictedQuizzes - truePositive
  const falseNegative = expectedQuizzes - truePositive
  const precision =
    predictedQuizzes === 0 ? null : truePositive / predictedQuizzes
  const recall =
    expectedQuizzes === 0 ? null : truePositive / expectedQuizzes
  const f1 =
    predictedQuizzes + expectedQuizzes === 0
      ? null
      : (2 * truePositive) / (predictedQuizzes + expectedQuizzes)
  const contradictions = expected.filter(
    (truth) => truth.expectedStatus === "contradicted"
  )
  const located = expected.filter(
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
