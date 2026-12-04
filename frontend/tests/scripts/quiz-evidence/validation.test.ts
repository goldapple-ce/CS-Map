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
        findings: [
          {
            text: "Alpha",
            status: "partially-supported",
            reason: "설명은 일부 근거만 제공합니다.",
            suggestion: "빠진 조건을 설명에 추가하세요.",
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
    expect(result.quizzes[0].findings?.[0].evidence[0]).toMatchObject({
      line: 2,
      heading: "Heading",
    })
  })

  it("Answer 전체를 분할하지 않고 보고된 구간의 정확한 위치를 계산한다", () => {
    const contextualSource: SceneEvidencePackage = {
      ...source,
      quizzes: [{ ...source.quizzes[0], answer: "Before Alpha after" }],
    }
    const { findings } = validateAnalysis(contextualSource, analysis(), 0, {})
      .quizzes[0]
    expect(findings).toHaveLength(1)
    expect(findings?.[0]).toMatchObject({
      sourceStart: 7,
      sourceEnd: 12,
      suggestion: "빠진 조건을 설명에 추가하세요.",
    })
  })

  it("보고된 구간이 Answer에 여러 번 있으면 위치를 임의로 선택하지 않는다", () => {
    const duplicateSource: SceneEvidencePackage = {
      ...source,
      quizzes: [{ ...source.quizzes[0], answer: "Alpha Alpha" }],
    }

    expect(() =>
      validateAnalysis(duplicateSource, analysis(), 0, {})
    ).toThrow("does not uniquely match")
  })

  it("보고된 구간이 Answer에 없으면 사용자 기준 Quiz 번호로 거부한다", () => {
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
