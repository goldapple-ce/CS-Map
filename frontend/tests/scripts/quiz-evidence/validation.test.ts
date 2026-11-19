import { describe, expect, it } from "vitest"

import type { SceneEvidencePackage } from "../../../scripts/quiz-evidence/contracts.ts"
import { validateAnalysis } from "../../../scripts/quiz-evidence/validation.ts"

const source: SceneEvidencePackage = {
  sceneId: "sample",
  sceneDirectory: "content/scenes/sample",
  quizzes: [
    {
      index: 0,
      question: "Q",
      answer: "Alpha",
      file: "content/scenes/sample/quiz.ko.yaml",
      questionLine: 1,
      answerLine: 2,
    },
  ],
  documents: [
    {
      file: "content/scenes/sample/topic.ko.md",
      content: "# Heading\nAlpha evidence",
      kind: "topic",
    },
  ],
}

function analysis(overrides: Record<string, unknown> = {}) {
  return {
    quizzes: [
      {
        quizIndex: 0,
        scopeAligned: true,
        scopeReason: "same scope",
        claims: [
          {
            sourceStart: 0,
            sourceEnd: 5,
            text: "Alpha",
            status: "supported",
            reason: "present",
            confidence: 0.8,
            evidence: [
              {
                file: "content/scenes/sample/topic.ko.md",
                quote: "Alpha evidence",
              },
            ],
            ...overrides,
          },
        ],
      },
    ],
  }
}

describe("AI output business validation", () => {
  it("근거 위치와 Heading을 원문에서 직접 계산한다", () => {
    const result = validateAnalysis(source, analysis(), 10, {})
    expect(result.quizzes[0].claims[0].evidence[0]).toMatchObject({
      line: 2,
      heading: "Heading",
    })
  })

  it("Answer와 맞지 않는 Source Span을 거부한다", () => {
    expect(() =>
      validateAnalysis(source, analysis({ text: "Beta" }), 0, {})
    ).toThrow("source span")
  })

  it("허용되지 않은 파일과 존재하지 않는 인용을 거부한다", () => {
    expect(() =>
      validateAnalysis(
        source,
        analysis({ evidence: [{ file: "invented.md", quote: "Alpha" }] }),
        0,
        {}
      )
    ).toThrow("unavailable evidence file")
    expect(() =>
      validateAnalysis(
        source,
        analysis({
          evidence: [
            {
              file: "content/scenes/sample/topic.ko.md",
              quote: "Invented quote",
            },
          ],
        }),
        0,
        {}
      )
    ).toThrow("does not exist")
  })
})
