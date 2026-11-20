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
        claims: [
          {
            sourceStart: 0,
            sourceEnd: 5,
            text: "Alpha",
            status: "supported",
            reason: "present",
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

  it("잘못된 Span의 Claim 원문이 Answer에 한 번만 있으면 정확한 위치로 보정한다", () => {
    const exact = validateAnalysis(source, analysis(), 0, {}).quizzes[0]
      .claims[0]

    for (const [sourceStart, sourceEnd] of [
      [50, 60],
      [0, 9_999],
      [-1, 5],
      [5, 0],
      [0, 0],
      [1, 5],
    ]) {
      const corrected = validateAnalysis(
        source,
        analysis({ sourceStart, sourceEnd }),
        0,
        {}
      ).quizzes[0].claims[0]

      expect(corrected).toMatchObject({ sourceStart: 0, sourceEnd: 5 })
      expect(corrected.id).toBe(exact.id)
    }
  })

  it("Claim 원문이 Answer에 여러 번 있으면 잘못된 Span을 임의 보정하지 않는다", () => {
    const duplicateSource: SceneEvidencePackage = {
      ...source,
      quizzes: [{ ...source.quizzes[0], answer: "Alpha Alpha" }],
    }

    expect(() =>
      validateAnalysis(
        duplicateSource,
        analysis({ sourceStart: 1, sourceEnd: 6 }),
        0,
        {}
      )
    ).toThrow("does not uniquely match")
  })

  it("Claim 원문이 Answer에 없으면 사용자 기준 Quiz 번호로 거부한다", () => {
    expect(() =>
      validateAnalysis(source, analysis({ text: "Beta" }), 0, {})
    ).toThrow("Quiz 1")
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
