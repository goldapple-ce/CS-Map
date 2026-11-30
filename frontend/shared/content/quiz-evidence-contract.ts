import type { GeneratedSceneContent } from "./generated-contract.ts"

export const GENERATED_QUIZ_EVIDENCE_FILE = "quiz-evidence.json"

export type GeneratedEvidenceDocument = {
  file: string
  original?: string
} & ({ kind: "scene" } | { kind: "topic" | "area" | "inline"; id: string })

export type GeneratedQuizSourceLocation = {
  file: string
  questionLine: number
  answerLine: number
}

export type GeneratedSceneEvidence = {
  sceneDirectory: string
  quizzes: readonly GeneratedQuizSourceLocation[]
  documents: readonly GeneratedEvidenceDocument[]
  draftContent?: GeneratedSceneContent
}

export type GeneratedQuizEvidenceIndex = Readonly<
  Record<string, GeneratedSceneEvidence | null>
>
