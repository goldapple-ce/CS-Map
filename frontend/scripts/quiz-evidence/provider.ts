import type {
  AnalysisProvider,
  ProviderAnalysis,
  ProviderResult,
  SceneEvidencePackage,
} from "./contracts.ts"

export const PROMPT_VERSION = "quiz-evidence-v1"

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
        required: ["quizIndex", "scopeAligned", "scopeReason", "claims"],
        properties: {
          quizIndex: { type: "integer" },
          scopeAligned: { type: "boolean" },
          scopeReason: { type: "string" },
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
                "confidence",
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
                confidence: { type: "number", minimum: 0, maximum: 1 },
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

function prompt(input: SceneEvidencePackage) {
  return [
    "You audit whether Korean quiz answers are supported by the supplied current-Scene evidence.",
    "Split each answer into the smallest meaningful claims using exact sourceStart/sourceEnd offsets.",
    "The text field must equal answer.slice(sourceStart, sourceEnd) exactly.",
    "Use only supplied evidence files. Evidence quote must be an exact substring of that file.",
    "supported means direct support; partially-supported means a material condition is missing; unsupported means no support; contradicted means incompatible evidence.",
    "Do not judge whether the claim is globally true. Judge support inside this Scene only.",
    "Analyze every quiz exactly once and return JSON matching the schema.",
    JSON.stringify(input),
  ].join("\n\n")
}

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

export class OpenAiAnalysisProvider implements AnalysisProvider {
  private readonly apiKey: string
  private readonly model: string

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey
    this.model = model
  }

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
    if (!response.ok) {
      throw new Error(
        `OpenAI request failed (${response.status}): ${await response.text()}`
      )
    }
    const body = (await response.json()) as Record<string, unknown>
    const usage =
      body.usage && typeof body.usage === "object"
        ? (body.usage as Record<string, unknown>)
        : {}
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
        scopeAligned: true,
        scopeReason: "Exact-match baseline does not infer semantic scope.",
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
            confidence: 1,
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
