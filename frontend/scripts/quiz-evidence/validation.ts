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

/**
 * 원본 문자열에서 지정된 문자열과 정확히 일치하는 모든 시작 위치를 반환한다.
 */
function exactOccurrences(content: string, value: string) {
  const offsets: number[] = []
  let from = 0
  while (from <= content.length - value.length) {
    const offset = content.indexOf(value, from)
    if (offset < 0) break
    offsets.push(offset)
    from = offset + 1
  }
  return offsets
}

/**
 * AI가 반환한 주장의 문자열 위치가 원본 답변과 일치하는지 검증한다.
 * 위치가 잘못된 경우 원본에서 일치하는 문자열을 찾아 보정하며, 일치하는 위치를 하나로 특정할 수 없으면 예외를 발생시킨다.
 */
function validatedClaimSpan(
  answer: string,
  claim: { sourceStart: number; sourceEnd: number; text: string },
  quizIndex: number
) {
  const isInBounds =
    claim.sourceStart >= 0 &&
    claim.sourceStart < claim.sourceEnd &&
    claim.sourceEnd <= answer.length

  if (
    isInBounds &&
    answer.slice(claim.sourceStart, claim.sourceEnd) === claim.text
  ) {
    return { sourceStart: claim.sourceStart, sourceEnd: claim.sourceEnd }
  }
  const occurrences = exactOccurrences(answer, claim.text)
  if (occurrences.length !== 1) {
    throw new Error(
      `Claim text does not uniquely match Answer source span for Quiz ${quizIndex + 1}`
    )
  }
  return {
    sourceStart: occurrences[0],
    sourceEnd: occurrences[0] + claim.text.length,
  }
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
 * 퀴즈의 누락 및 중복, 주장의 위치와 범위, 근거의 존재 여부를 확인하고, 검증된 분석 결과를 SceneAnalysis 객체로 반환한다.
 */
export function validateAnalysis(
  input: SceneEvidencePackage,
  raw: unknown,
  latencyMs: number,
  usage: SceneAnalysis["usage"]
): SceneAnalysis {
  // 분석 결과가 정의된 Schema를 충족하는지 검증
  const parsed: ProviderAnalysis = providerAnalysisSchema.parse(raw)

  // 퀴즈 인덱스를 기준으로 분석 결과를 조회할 수 있도록 Map 구성
  const byIndex = new Map(parsed.quizzes.map((quiz) => [quiz.quizIndex, quiz]))
  console.log(parsed)
  // 동일한 퀴즈가 중복 분석되었는지 검증
  if (byIndex.size !== parsed.quizzes.length) {
    throw new Error(`AI returned duplicate quiz indexes for ${input.sceneId}`)
  }

  // 전체 퀴즈의 분석 결과 개수가 원본 퀴즈 개수와 일치하는지 검증
  if (byIndex.size !== input.quizzes.length) {
    throw new Error(`AI must analyze every Quiz in ${input.sceneId}`)
  }

  // 원본 퀴즈를 기준으로 분석 결과 검증
  const quizzes = input.quizzes.map((source) => {
    const quiz = byIndex.get(source.index)

    // 원본 퀴즈에 대응하는 분석 결과가 누락되었는지 확인
    if (!quiz)
      throw new Error(`AI omitted Quiz ${source.index + 1} in ${input.sceneId}`)

    // 동일한 주장 범위의 중복을 확인하기 위한 Set
    const spans = new Set<string>()

    const claims = quiz.claims.map((claim) => {
      // 주장의 위치가 원본 답변과 일치하는지 검증 및 보정
      const { sourceStart, sourceEnd } = validatedClaimSpan(
        source.answer,
        claim,
        source.index
      )

      // 동일한 문자열 범위가 중복 분석되었는지 검증
      const span = `${sourceStart}:${sourceEnd}`
      if (spans.has(span))
        throw new Error(
          `Duplicate Claim span for Quiz ${source.index + 1}: ${span}`
        )
      spans.add(span)

      // unsupported를 제외한 판정에는 반드시 근거가 존재해야 함
      if (claim.status !== "unsupported" && claim.evidence.length === 0) {
        throw new Error(
          `${claim.status} Claim must include current-Scene evidence for Quiz ${source.index + 1}`
        )
      }

      // Scene, 질문, 판정 상태, 주장 위치 및 내용을 기반으로 식별자 생성
      const id = fingerprint(
        [
          input.sceneId,
          source.question.trim(),
          claim.status,
          sourceStart,
          sourceEnd,
          claim.text.trim(),
        ].join("\u0000")
      )

      // 주장 정보와 검증된 근거 문서를 포함하는 분석 결과 구성

      return {
        id,
        quizIndex: source.index,
        sourceStart,
        sourceEnd,
        text: claim.text,
        status: claim.status,
        reason: claim.reason,
        evidence: claim.evidence.map((item) =>
          validateEvidence(input, item.file, item.quote)
        ),
      }
    })

    // 주장 범위의 중복과 누락을 검증하기 위해 시작 위치 기준으로 정렬
    const orderedClaims = [...claims].sort(
      (left, right) => left.sourceStart - right.sourceStart
    )

    // 서로 다른 주장의 문자열 범위가 겹치는지 검증
    for (let index = 1; index < orderedClaims.length; index += 1) {
      if (
        orderedClaims[index].sourceStart < orderedClaims[index - 1].sourceEnd
      ) {
        throw new Error(
          `Claim source spans overlap for Quiz ${source.index + 1}`
        )
      }
    }

    // 주장 사이에 분석되지 않은 문자열이 존재하는지 검증
    // 공백 문자의 누락은 허용한다.
    let cursor = 0
    for (const claim of orderedClaims) {
      if (source.answer.slice(cursor, claim.sourceStart).trim()) {
        throw new Error(
          `Claim source spans omit Answer text for Quiz ${source.index + 1}`
        )
      }
      cursor = claim.sourceEnd
    }

    // 마지막 주장 이후 분석되지 않은 문자열이 존재하는지 검증
    if (source.answer.slice(cursor).trim()) {
      throw new Error(
        `Claim source spans omit Answer text for Quiz ${source.index + 1}`
      )
    }

    // 원본 퀴즈 정보와 검증된 분석 결과를 결합
    return {
      index: source.index,
      question: source.question,
      answer: source.answer,
      file: source.file,
      questionLine: source.questionLine,
      answerLine: source.answerLine,
      claims,
    }
  })

  return { sceneId: input.sceneId, quizzes, latencyMs, usage }
}
