import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import type {
  DecisionsFile,
  GroundTruth,
  QuizEvidenceRun,
} from "../../../scripts/quiz-evidence/contracts.ts"
import { evaluateRun } from "../../../scripts/quiz-evidence/evaluation.ts"
import {
  compareWithPrevious,
  initializeReportStore,
  persistRun,
  reviewFinding,
  writeDecisions,
} from "../../../scripts/quiz-evidence/history.ts"
import {
  calculateDecisionMetrics,
  calculateRunMetrics,
} from "../../../scripts/quiz-evidence/metrics.ts"
import { renderReportViewer } from "../../../scripts/quiz-evidence/report.ts"

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

function run(
  id = "run-1",
  status: "supported" | "unsupported" = "unsupported"
) {
  const result: QuizEvidenceRun = {
    version: 1,
    id,
    createdAt: "2026-01-01T00:00:00.000Z",
    scope: { type: "scene", sceneIds: ["sample"] },
    provider: "fake",
    model: "fake-v1",
    promptVersion: "v1",
    analyses: [
      {
        sceneId: "sample",
        latencyMs: 12,
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        quizzes: [
          {
            index: 0,
            question: "Q",
            answer: "Answer",
            file: "content/scenes/sample/quiz.ko.yaml",
            questionLine: 1,
            answerLine: 2,
            claims: [
              {
                id: "finding-1",
                quizIndex: 0,
                sourceStart: 0,
                sourceEnd: 6,
                text: "Answer",
                status,
                reason: "reason",
                evidence: [
                  { file: "content/topic.md", quote: "Evidence", line: 2 },
                ],
              },
            ],
          },
        ],
      },
    ],
    findingStates: status === "unsupported" ? { "finding-1": "new" } : {},
    metrics: {
      totalQuizzes: 1,
      quizzesWithFindings: status === "unsupported" ? 1 : 0,
      totalClaims: 1,
      supported: status === "supported" ? 1 : 0,
      partiallySupported: 0,
      unsupported: status === "unsupported" ? 1 : 0,
      contradicted: 0,
      latencyMs: 12,
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    },
  }
  return result
}

describe("Quiz evidence operations", () => {
  it("검토할 Quiz 수와 작성자 비율을 정의대로 계산한다", () => {
    const metrics = calculateRunMetrics(run().analyses)
    expect(metrics).toMatchObject({
      totalQuizzes: 1,
      quizzesWithFindings: 1,
      totalClaims: 1,
      unsupported: 1,
    })
    expect(metrics).not.toHaveProperty("supported")
    const decisions: DecisionsFile = {
      version: 1,
      findings: {
        a: { decision: "accepted", resolved: true },
        b: { decision: "rejected", resolved: false },
        c: { decision: "deferred", resolved: false },
      },
    }
    expect(calculateDecisionMetrics(decisions)).toMatchObject({
      acceptanceRate: 0.5,
      rejectionRate: 0.5,
      resolutionRate: 1,
    })
  })

  it("판정과 해결을 분리하고 채택된 Finding만 해결한다", () => {
    const decisions: DecisionsFile = { version: 1, findings: {} }
    reviewFinding(decisions, "finding-1", {
      decision: "accepted",
      note: "real issue",
      now: "2026-01-01T00:00:00.000Z",
    })
    expect(
      reviewFinding(decisions, "finding-1", { resolve: true }).resolved
    ).toBe(true)
    expect(() =>
      reviewFinding(decisions, "finding-2", {
        decision: "rejected",
        resolve: true,
      })
    ).toThrow("accepted")
  })

  it("작성자 판정을 decisions.json에 영구 저장한다", async () => {
    const repositoryRoot = await mkdtemp(
      path.join(os.tmpdir(), "quiz-evidence-decisions-")
    )
    temporaryDirectories.push(repositoryRoot)
    const { paths, decisions } = await initializeReportStore(repositoryRoot)
    reviewFinding(decisions, "finding-1", {
      decision: "deferred",
      note: "revisit",
      now: "2026-01-01T00:00:00.000Z",
    })
    await writeDecisions(paths, decisions)

    expect(JSON.parse(await readFile(paths.decisions, "utf8"))).toMatchObject({
      findings: {
        "finding-1": { decision: "deferred", note: "revisit" },
      },
    })
  })

  it("재검사에서 사라진 채택 Finding을 자동 해결하지 않고 후보로 둔다", async () => {
    const repositoryRoot = await mkdtemp(
      path.join(os.tmpdir(), "quiz-evidence-history-")
    )
    temporaryDirectories.push(repositoryRoot)
    const { paths, index, decisions } =
      await initializeReportStore(repositoryRoot)
    const previous = run()
    await persistRun(paths, index, previous)
    decisions.findings["finding-1"] = { decision: "accepted", resolved: false }
    const current = run("run-2", "supported")

    expect(await compareWithPrevious(paths, index, current, decisions)).toEqual(
      {
        "finding-1": "resolutionCandidate",
      }
    )
  })

  it("HTML 뷰어 데이터에 Claim, 근거, 작성자 상태를 포함한다", async () => {
    const decisions: DecisionsFile = {
      version: 1,
      findings: {
        "finding-1": { decision: "accepted", resolved: false },
      },
    }
    const previous = run()
    const html = await renderReportViewer([previous], previous.id, decisions)
    expect(html).toContain("Quiz Evidence Report")
    expect(html).toContain('"file":"content/topic.md","quote":"Evidence","line":2')
    expect(html).toContain("accepted")
    expect(html).toContain("unsupported")
  })

  it("고정 Ground Truth와 상태·범위가 겹치는 Finding을 채점한다", () => {
    const truth: GroundTruth = {
      version: 1,
      fixtureVersion: "fixture-v1",
      role: "development",
      verification: "unverified",
      findings: [
        {
          id: "truth-1",
          sceneId: "sample",
          quizIndex: 0,
          expectedStatus: "unsupported",
          sourceStart: 0,
          sourceEnd: 6,
          evidenceFiles: ["content/topic.md"],
          mutationType: "missing-evidence",
        },
      ],
    }
    expect(evaluateRun(run(), truth)).toMatchObject({
      truePositive: 1,
      falsePositive: 0,
      falseNegative: 0,
      precision: 1,
      recall: 1,
      f1: 1,
      evidenceTop1Accuracy: 1,
    })
  })
})
