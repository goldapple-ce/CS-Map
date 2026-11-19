import { createHash } from "node:crypto"

import {
  providerAnalysisSchema,
  type ProviderAnalysis,
  type SceneAnalysis,
  type SceneEvidencePackage,
  type ValidatedEvidence,
} from "./contracts.ts"

function fingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 20)
}

function headingBefore(content: string, offset: number) {
  const before = content.slice(0, offset).split("\n")
  for (let index = before.length - 1; index >= 0; index -= 1) {
    const match = /^(#{1,6})\s+(.+)$/.exec(before[index] ?? "")
    if (match) return match[2]
  }
  return undefined
}

function validateEvidence(
  input: SceneEvidencePackage,
  file: string,
  quote: string
): ValidatedEvidence {
  const document = input.documents.find((candidate) => candidate.file === file)
  if (!document)
    throw new Error(`AI referenced an unavailable evidence file: ${file}`)
  const offset = document.content.indexOf(quote)
  if (offset < 0)
    throw new Error(`AI quote does not exist in ${file}: ${quote}`)
  return {
    file,
    quote,
    line: document.content.slice(0, offset).split("\n").length,
    heading: headingBefore(document.content, offset),
  }
}

export function validateAnalysis(
  input: SceneEvidencePackage,
  raw: unknown,
  latencyMs: number,
  usage: SceneAnalysis["usage"]
): SceneAnalysis {
  const parsed: ProviderAnalysis = providerAnalysisSchema.parse(raw)
  const byIndex = new Map(parsed.quizzes.map((quiz) => [quiz.quizIndex, quiz]))
  if (byIndex.size !== parsed.quizzes.length) {
    throw new Error(`AI returned duplicate quiz indexes for ${input.sceneId}`)
  }
  if (byIndex.size !== input.quizzes.length) {
    throw new Error(`AI must analyze every Quiz in ${input.sceneId}`)
  }

  const quizzes = input.quizzes.map((source) => {
    const quiz = byIndex.get(source.index)
    if (!quiz)
      throw new Error(`AI omitted Quiz ${source.index} in ${input.sceneId}`)
    const spans = new Set<string>()
    const claims = quiz.claims.map((claim) => {
      if (claim.sourceEnd > source.answer.length) {
        throw new Error(`Claim span exceeds Answer for Quiz ${source.index}`)
      }
      if (
        source.answer.slice(claim.sourceStart, claim.sourceEnd) !== claim.text
      ) {
        throw new Error(
          `Claim text does not match Answer source span for Quiz ${source.index}`
        )
      }
      const span = `${claim.sourceStart}:${claim.sourceEnd}`
      if (spans.has(span))
        throw new Error(
          `Duplicate Claim span for Quiz ${source.index}: ${span}`
        )
      spans.add(span)
      if (claim.status !== "unsupported" && claim.evidence.length === 0) {
        throw new Error(
          `${claim.status} Claim must include current-Scene evidence for Quiz ${source.index}`
        )
      }
      const id = fingerprint(
        [
          input.sceneId,
          source.question.trim(),
          claim.status,
          claim.sourceStart,
          claim.sourceEnd,
          claim.text.trim(),
        ].join("\u0000")
      )
      return {
        id,
        quizIndex: source.index,
        sourceStart: claim.sourceStart,
        sourceEnd: claim.sourceEnd,
        text: claim.text,
        status: claim.status,
        reason: claim.reason,
        confidence: claim.confidence,
        evidence: claim.evidence.map((item) =>
          validateEvidence(input, item.file, item.quote)
        ),
      }
    })
    const orderedClaims = [...claims].sort(
      (left, right) => left.sourceStart - right.sourceStart
    )
    for (let index = 1; index < orderedClaims.length; index += 1) {
      if (
        orderedClaims[index].sourceStart < orderedClaims[index - 1].sourceEnd
      ) {
        throw new Error(`Claim source spans overlap for Quiz ${source.index}`)
      }
    }
    let cursor = 0
    for (const claim of orderedClaims) {
      if (source.answer.slice(cursor, claim.sourceStart).trim()) {
        throw new Error(
          `Claim source spans omit Answer text for Quiz ${source.index}`
        )
      }
      cursor = claim.sourceEnd
    }
    if (source.answer.slice(cursor).trim()) {
      throw new Error(
        `Claim source spans omit Answer text for Quiz ${source.index}`
      )
    }
    return {
      index: source.index,
      question: source.question,
      answer: source.answer,
      file: source.file,
      questionLine: source.questionLine,
      answerLine: source.answerLine,
      scopeAligned: quiz.scopeAligned,
      scopeReason: quiz.scopeReason,
      claims,
    }
  })

  return { sceneId: input.sceneId, quizzes, latencyMs, usage }
}
