import { z } from "zod"

import {
  providerAnalysisSchema,
  type AnalysisProvider,
  type ProviderAnalysis,
  type ProviderResult,
  type SceneEvidencePackage,
} from "./contracts.ts"

// 분석 프롬프트의 변경 이력을 관리하기 위한 버전
export const PROMPT_VERSION = "quiz-evidence-v9"

// API에는 공통 계약의 응답 구조만 전달하고 길이·범위는 코드에서 검사한다.
const analysisJsonSchema = z.toJSONSchema(providerAnalysisSchema, {
  target: "openapi-3.0",
  override: ({ jsonSchema }) => {
    delete jsonSchema.minLength
    delete jsonSchema.minimum
    delete jsonSchema.maximum
    delete jsonSchema.minItems
  },
})

/** 입력의 퀴즈와 설명을 대조할 기준을 전달한다. */
function prompt(input: SceneEvidencePackage) {
  return [
    "documents만 근거로 quizzes의 모든 answer가 실제로 주장하는 사실을 확인하세요. 설명에 직접 나오거나 자연스럽게 도출되는 주장은 근거가 있는 것으로 보세요.",
    "설명에 있는 추가 내용이 답변에 없다는 이유만으로 문제를 보고하지 마세요. 단, 생략 때문에 답변이 실제로 더 강하거나 넓은 주장을 하면 그 주장에 근거가 있는지 확인하세요.",
    "핵심 결론은 뒷받침되지만 답변이 밝히거나 함축하는 중요한 원인·조건·비교·수치·보장에 근거가 없으면 partially-supported, 주장에 근거가 없으면 unsupported, 설명과 직접 충돌하면 contradicted로 판정하세요. ‘목표’라는 표현만으로 보장 여부를 단정하지 마세요.",
    "답변 전체를 먼저 읽고, 검토할 문제가 있는 문항만 quizzes에 넣으세요. quizIndex마다 항목을 하나만 만드세요. 답변을 주장별로 쪼개지 말고, 독립적으로 고쳐야 하는 문제만 같은 문항의 findings에 하나씩 넣으세요. 보고할 문항이 없으면 quizzes를 빈 배열로 반환하세요.",
    "quizIndex에는 해당 퀴즈의 index를 넣으세요. 각 finding의 text에는 answer에서 문제를 특정할 수 있는 연속된 구간을 그대로 복사하세요. 한 곳에만 일치하도록 필요한 앞뒤 문구를 포함하세요.",
    "evidence의 file은 입력에 있는 문서, quote는 그 문서의 원문을 사용하세요. partially-supported와 contradicted는 근거를 한 건 이상 인용하고, unsupported는 근거가 없으면 빈 배열을 반환하세요.",
    "reason에는 무엇이 문제인지, suggestion에는 어디를 어떻게 고치면 좋을지 각각 한국어 한 문장으로 쓰세요. 본문 보강은 입력에서 확인할 수 있는 문서명과 소제목 또는 기준 문장을, 답변 수정은 바꿀 부분을 짚으세요. 정확한 위치를 확인할 수 없으면 문서나 답변 수준까지만 제안하고, 없는 제목이나 확인되지 않은 사실은 지어내지 마세요.",
    JSON.stringify(input),
  ].join("\n\n")
}

/**
 * OpenAI API 응답에서 첫 번째 output_text의 텍스트를 추출한다.
 * 해당 응답이 존재하지 않으면 예외를 발생시킨다.
 */
function outputText(response: Record<string, unknown>) {
  const output = Array.isArray(response.output) ? response.output : []
  for (const item of output) {
    if (!item || typeof item !== "object") continue
    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : []
    for (const part of content) {
      if (
        part &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "output_text" &&
        typeof (part as { text?: unknown }).text === "string"
      ) {
        return (part as { text: string }).text
      }
    }
  }
  throw new Error("OpenAI response did not contain output_text")
}

/**
 * OpenAI API를 사용하여 퀴즈 답변과 근거 문서 사이의
 * 의미적 연관성 및 근거 충족 여부를 분석하는 Provider.
 */
export class OpenAiAnalysisProvider implements AnalysisProvider {
  private readonly apiKey: string
  private readonly model: string

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey
    this.model = model
  }

  /**
   * Scene의 퀴즈와 근거 문서를 OpenAI API에 전달하여 분석한다.
   * 분석 결과와 함께 사용 모델, 응답 시간, 토큰 사용량을 반환한다.
   */
  async analyze(input: SceneEvidencePackage): Promise<ProviderResult> {
    const started = performance.now()
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        store: false,
        input: prompt(input),
        text: {
          format: {
            type: "json_schema",
            name: "quiz_evidence_findings",
            strict: true,
            schema: analysisJsonSchema,
          },
        },
      }),
    })

    // API 요청 실패 시 응답 상태 코드와 오류 메시지를 포함한 예외 발생
    if (!response.ok) {
      throw new Error(
        `OpenAI request failed (${response.status}): ${await response.text()}`
      )
    }

    // API 응답 본문 및 토큰 사용량 추출
    const body = (await response.json()) as Record<string, unknown>
    const usage =
      body.usage && typeof body.usage === "object"
        ? (body.usage as Record<string, unknown>)
        : {}
    // 분석 결과, 응답 시간 및 토큰 사용량을 공통 응답 형식으로 변환
    return {
      analysis: JSON.parse(outputText(body)),
      provider: "openai",
      model: this.model,
      latencyMs: Math.round(performance.now() - started),
      usage: {
        inputTokens:
          typeof usage.input_tokens === "number"
            ? usage.input_tokens
            : undefined,
        outputTokens:
          typeof usage.output_tokens === "number"
            ? usage.output_tokens
            : undefined,
        totalTokens:
          typeof usage.total_tokens === "number"
            ? usage.total_tokens
            : undefined,
      },
    }
  }
}

/** 비용 없는 구조 검증과 Report 개발에 쓰는 결정적 기준 Provider다. */
export class ExactMatchProvider implements AnalysisProvider {
  async analyze(input: SceneEvidencePackage): Promise<ProviderResult> {
    const started = performance.now()
    const quizzes: ProviderAnalysis["quizzes"] = input.quizzes
      .filter(
        (quiz) =>
          !input.documents.some((document) =>
            document.content.includes(quiz.answer)
          )
      )
      .map((quiz) => ({
        quizIndex: quiz.index,
        findings: [
          {
            text: quiz.answer,
            status: "unsupported",
            reason: "제공된 설명에 답변 전체와 그대로 일치하는 구간이 없습니다.",
            evidence: [],
            suggestion: "답변이 설명으로 뒷받침되는지 원문을 직접 대조해 보세요.",
          },
        ],
      }))
    return {
      analysis: { quizzes },
      provider: "exact-match",
      model: "deterministic-v2",
      latencyMs: Math.round(performance.now() - started),
      usage: {},
    }
  }
}
