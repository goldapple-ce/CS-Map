import type {
  AnalysisProvider,
  ProviderAnalysis,
  ProviderResult,
  SceneEvidencePackage,
} from "./contracts.ts"

// 분석 프롬프트의 변경 이력을 관리하기 위한 버전
export const PROMPT_VERSION = "quiz-evidence-v5"

/**
 * OpenAI 분석 결과의 응답 구조를 정의하는 JSON Schema.
 * 퀴즈별 주장, 근거 및 판정 결과의 형식을 제한한다.
 */
const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["quizzes"],
  properties: {
    quizzes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["quizIndex", "claims"],
        properties: {
          quizIndex: { type: "integer" },
          claims: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "sourceStart",
                "sourceEnd",
                "text",
                "status",
                "reason",
                "evidence",
              ],
              properties: {
                sourceStart: { type: "integer" },
                sourceEnd: { type: "integer" },
                text: { type: "string" },
                status: {
                  type: "string",
                  enum: [
                    "supported",
                    "partially-supported",
                    "unsupported",
                    "contradicted",
                  ],
                },
                reason: { type: "string" },
                evidence: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["file", "quote"],
                    properties: {
                      file: { type: "string" },
                      quote: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const

/**
 * Scene의 퀴즈와 근거 문서를 기반으로 분석 프롬프트를 생성한다.
 * 주장 분리 기준, 근거 인용 규칙, 판정 기준 및 응답 형식을 명시한다.
 */
function prompt(input: SceneEvidencePackage) {
  return [
    "You audit whether Korean quiz answers are supported by the supplied current-Scene evidence.",
    "A claim is one contiguous Answer span that expresses one coherent educational conclusion.",
    "Split claims only when separate core conclusions can be independently supported or contradicted by different evidence. Do not split merely at every grammatical clause.",
    "Keep a cause and its result together when their relationship is the educational conclusion. Do not create a separate claim for a non-core modifier or example.",
    "The text field must equal answer.slice(sourceStart, sourceEnd) exactly.",
    "Use only supplied evidence files. Evidence quote must be an exact substring of that file.",
    "supported means the core educational conclusion is directly stated or is a conclusion, including a comparison or causal result, that the target beginner audience can naturally derive by combining the relationships and context in the supplied current-Scene evidence, even when the conclusion is not explicitly worded.",
    "Do not create a finding only because an incidental modifier, example, or wording difference is not explicitly stated when its absence does not change the core educational conclusion.",
    "Before assigning a status, check every material qualifier inside the claim separately: causes, conditions, scope, exceptions, comparisons, degrees such as size, speed, frequency, or cost, and guarantees or absolutes.",
    "If the core conclusion is supported but any material qualifier lacks support, do not mark the claim supported; mark it partially-supported. Core support must not hide an unsupported material qualifier.",
    "For example, if a claim says that X is large and contains many live objects, evidence for the live objects alone makes the claim partially-supported. If a claim says request delay or timeout, a natural inference for delay alone still makes the claim partially-supported when timeout lacks support.",
    "partially-supported means the core conclusion has support but one material cause, condition, scope, exception, comparison, or degree needed to answer the Question accurately is missing.",
    "A performance-cost magnitude or another qualifier that changes the Answer's taught tradeoff is material, not incidental, even when the Question does not explicitly ask for that qualifier.",
    "Claims about guarantees, bounds, numeric or performance magnitudes, and absolutes such as always or never require evidence or a concrete example that establishes that qualifier itself.",
    "Do not infer that a value is not guaranteed merely because the evidence calls it a target or goal.",
    "unsupported means the claim depends on a separate technical fact that the current-Scene evidence neither establishes nor naturally implies, or otherwise lacks current-Scene support; contradicted means incompatible evidence.",
    "Do not judge whether the claim is globally true. Judge support inside this Scene only.",
    "Analyze every quiz exactly once and return JSON matching the schema.",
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
            name: "quiz_evidence_analysis",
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
    const quizzes: ProviderAnalysis["quizzes"] = input.quizzes.map((quiz) => {
      const evidence = input.documents.flatMap((document) =>
        document.content.includes(quiz.answer)
          ? [{ file: document.file, quote: quiz.answer }]
          : []
      )
      return {
        quizIndex: quiz.index,
        claims: [
          {
            sourceStart: 0,
            sourceEnd: quiz.answer.length,
            text: quiz.answer,
            status: evidence.length > 0 ? "supported" : "unsupported",
            reason:
              evidence.length > 0
                ? "The complete answer appears verbatim in current Scene evidence."
                : "The complete answer does not appear verbatim in current Scene evidence.",
            evidence,
          },
        ],
      }
    })
    return {
      analysis: { quizzes },
      provider: "exact-match",
      model: "deterministic-v1",
      latencyMs: Math.round(performance.now() - started),
      usage: {},
    }
  }
}
