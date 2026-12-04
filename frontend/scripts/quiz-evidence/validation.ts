import { createHash } from "node:crypto"

import {
  providerAnalysisSchema,
  type ProviderAnalysis,
  type SceneAnalysis,
  type SceneEvidencePackage,
  type ValidatedEvidence,
} from "./contracts.ts"

/**
 * 문자열을 SHA-256으로 해싱하여 20자리 식별자를 생성한다.
 */
function fingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 20)
}

/** AI가 복사한 문제가 되는 구간의 위치를 원본 답변에서 하나로 특정한다. */
function findingSpan(answer: string, text: string, quizIndex: number) {
  const sourceStart = answer.indexOf(text)
  if (sourceStart < 0 || answer.indexOf(text, sourceStart + 1) !== -1) {
    throw new Error(
      `Finding text does not uniquely match the Answer for Quiz ${quizIndex + 1}`
    )
  }
  return { sourceStart, sourceEnd: sourceStart + text.length }
}

/**
 * 지정된 문자열 위치 이전에 등장하는 가장 가까운 Markdown 제목을 반환한다.
 * 제목이 존재하지 않으면 undefined를 반환한다.
 */
function headingBefore(content: string, offset: number) {
  const before = content.slice(0, offset).split("\n")
  for (let index = before.length - 1; index >= 0; index -= 1) {
    const match = /^(#{1,6})\s+(.+)$/.exec(before[index] ?? "")
    if (match) return match[2]
  }
  return undefined
}

/**
 * AI가 인용한 근거 문서와 인용문이 실제로 존재하는지 검증한다.
 * 검증된 근거에 원본 문서의 줄 번호와 제목 정보를 추가하여 반환한다.
 */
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

/**
 * 분석 Provider가 반환한 결과의 구조와 원본 데이터 일치 여부를 검증한다.
 * 보고된 문제의 퀴즈 번호, 원본 위치, 중복과 근거를 검증한다.
 */
export function validateAnalysis(
  input: SceneEvidencePackage,
  raw: unknown,
  latencyMs: number,
  usage: SceneAnalysis["usage"]
): SceneAnalysis {
  const parsed: ProviderAnalysis = providerAnalysisSchema.parse(raw)
  const quizIndexes = new Set(input.quizzes.map((quiz) => quiz.index))
  const byIndex = new Map<number, ProviderAnalysis["quizzes"][number]["findings"]>()
  for (const { quizIndex, findings } of parsed.quizzes) {
    if (!quizIndexes.has(quizIndex)) {
      throw new Error(
        `Unknown Quiz ${quizIndex + 1} in ${input.sceneId}`
      )
    }
    if (byIndex.has(quizIndex)) {
      throw new Error(`Duplicate Quiz ${quizIndex + 1} in ${input.sceneId}`)
    }
    byIndex.set(quizIndex, findings)
  }

  // 보고된 문제가 없는 문항도 전체 검사 대상 문항 수에 포함한다.
  const quizzes = input.quizzes.map((source) => {
    const spans = new Set<string>()
    const findings = (byIndex.get(source.index) ?? []).map((finding) => {
      const { sourceStart, sourceEnd } = findingSpan(
        source.answer,
        finding.text,
        source.index
      )

      const span = `${sourceStart}:${sourceEnd}`
      if (spans.has(span))
        throw new Error(
          `Duplicate Finding span for Quiz ${source.index + 1}: ${span}`
        )
      spans.add(span)

      if (finding.status !== "unsupported" && finding.evidence.length === 0) {
        throw new Error(
          `${finding.status} Finding must include current-Scene evidence for Quiz ${source.index + 1}`
        )
      }

      // Scene, 질문, 판정 상태, 주장 위치 및 내용을 기반으로 식별자 생성
      const id = fingerprint(
        [
          input.sceneId,
          source.question.trim(),
          finding.status,
          sourceStart,
          sourceEnd,
          finding.text.trim(),
        ].join("\u0000")
      )

      return {
        id,
        quizIndex: source.index,
        sourceStart,
        sourceEnd,
        text: finding.text,
        status: finding.status,
        reason: finding.reason,
        suggestion: finding.suggestion,
        evidence: finding.evidence.map((item) =>
          validateEvidence(input, item.file, item.quote)
        ),
      }
    })

    return {
      index: source.index,
      question: source.question,
      answer: source.answer,
      file: source.file,
      questionLine: source.questionLine,
      answerLine: source.answerLine,
      findings: findings.sort((left, right) => left.sourceStart - right.sourceStart),
    }
  })

  return { sceneId: input.sceneId, quizzes, latencyMs, usage }
}
