import { createHash } from "node:crypto"
import path from "node:path"

import { contentRepository } from "@shared/content/content-repository"

import type { AnalysisProvider, QuizEvidenceRun } from "./contracts.ts"
import { argumentValues } from "./cli.ts"
import { loadQuizEvidenceEnvironment } from "./environment.ts"
import {
  commitSha,
  compareWithPrevious,
  initializeReportStore,
  persistRun,
} from "./history.ts"
import { calculateRunMetrics } from "./metrics.ts"
import {
  ExactMatchProvider,
  OpenAiAnalysisProvider,
  PROMPT_VERSION,
} from "./provider.ts"
import { htmlReport, markdownReport, terminalSummary } from "./report.ts"
import { collectSceneEvidence, loadQuizEvidenceIndex } from "./source.ts"
import { validateAnalysis } from "./validation.ts"

/**
 * 지정된 Provider 이름에 따라 분석 객체를 생성한다.
 * OpenAI Provider의 경우 환경 변수에서 API 키와 모델 정보를 조회한다.
 */
function providerFromEnvironment(name: string): AnalysisProvider {
  if (name === "exact-match") return new ExactMatchProvider()
  if (name !== "openai") throw new Error(`Unknown provider: ${name}`)
  const apiKey = process.env.OPENAI_API_KEY
  const model = process.env.QUIZ_EVIDENCE_MODEL
  if (!apiKey)
    throw new Error("OPENAI_API_KEY is required for the OpenAI provider")
  if (!model)
    throw new Error("QUIZ_EVIDENCE_MODEL is required for the OpenAI provider")
  return new OpenAiAnalysisProvider(apiKey, model)
}

/**
 * 실행 시각과 분석 대상 Scene ID를 기반으로 실행 식별자를 생성한다.
 * 실행 시각과 SHA-256 해시의 일부를 조합하여 식별자를 구성한다.
 */
function runId(createdAt: string, sceneIds: readonly string[]) {
  const stamp = createdAt.replaceAll(/[-:.TZ]/g, "").slice(0, 14)
  const suffix = createHash("sha256")
    .update(`${createdAt}\u0000${sceneIds.join("\u0000")}`)
    .digest("hex")
    .slice(0, 8)
  return `${stamp}-${suffix}`
}

/**
 * 입력 및 출력 토큰 사용량을 기반으로 예상 분석 비용을 계산한다.
 * 토큰당 가격 설정이나 토큰 사용량이 유효하지 않으면 undefined를 반환한다.
 */
function pricing(metrics: QuizEvidenceRun["metrics"]): QuizEvidenceRun["cost"] {
  const input = Number(process.env.QUIZ_EVIDENCE_INPUT_USD_PER_MILLION)
  const output = Number(process.env.QUIZ_EVIDENCE_OUTPUT_USD_PER_MILLION)
  if (!Number.isFinite(input) || !Number.isFinite(output)) return undefined
  if (
    metrics.usage.inputTokens === undefined ||
    metrics.usage.outputTokens === undefined
  ) {
    return undefined
  }
  return {
    currency: "USD",
    inputUsdPerMillion: input,
    outputUsdPerMillion: output,
    estimatedUsd:
      (metrics.usage.inputTokens * input +
        metrics.usage.outputTokens * output) /
      1_000_000,
  }
}

async function main() {
  // CLI 인자 파싱 및 분석 범위 검증
  const args = argumentValues(process.argv.slice(2))
  const scene = args.get("scene")
  const all = args.get("all") === true
  if ((typeof scene === "string") === all) {
    throw new Error("Choose exactly one of --scene <scene-id> or --all")
  }

  // 프로젝트 실행 경로 설정 및 환경 변수 로드
  const appRoot = process.cwd()
  loadQuizEvidenceEnvironment(appRoot)

  // 보고서 저장소의 기준 경로 결정
  const repositoryRoot =
    typeof args.get("report-root") === "string"
      ? path.resolve(args.get("report-root") as string)
      : path.resolve(appRoot, "..")

  // 단일 Scene 또는 퀴즈가 존재하는 전체 Scene을 분석 대상으로 설정
  const evidenceIndex = await loadQuizEvidenceIndex(appRoot)
  const sceneIds =
    typeof scene === "string"
      ? [scene]
      : Object.keys(evidenceIndex).filter((id) => evidenceIndex[id] !== null).sort()

  // CLI 인자, 환경 변수, 기본값 순으로 분석 Provider 결정
  const providerName =
    typeof args.get("provider") === "string"
      ? (args.get("provider") as string)
      : (process.env.QUIZ_EVIDENCE_PROVIDER ?? "openai")
  const provider = providerFromEnvironment(providerName)
  const analyses = []

  let providerLabel = providerName
  let model = "unknown"

  // 각 Scene의 근거 문서 수집 및 분석 수행
  for (const sceneId of sceneIds) {
    const evidence = collectSceneEvidence(
      evidenceIndex,
      sceneId,
      contentRepository.findSceneContent(sceneId)
    )
    console.log(evidence)
    const result = await provider.analyze(evidence)

    // 실제 분석에 사용된 Provider 및 모델 정보 기록
    providerLabel = result.provider
    model = result.model

    // 분석 결과를 원본 근거와 대조하여 검증하고 수집
    analyses.push(
      validateAnalysis(
        evidence,
        result.analysis,
        result.latencyMs,
        result.usage
      )
    )
  }
  // 분석 완료 시각 및 전체 분석 지표 계산
  const createdAt = new Date().toISOString()
  const metrics = calculateRunMetrics(analyses)

  // 실행 정보, 분석 결과, 평가 지표 및 예상 비용을 하나의 객체로 구성
  const run: QuizEvidenceRun = {
    version: 1,
    id: runId(createdAt, sceneIds),
    createdAt,
    commitSha: await commitSha(repositoryRoot),
    scope: all ? { type: "all", sceneIds } : { type: "scene", sceneIds },
    provider: providerLabel,
    model,
    promptVersion: PROMPT_VERSION,
    analyses,
    findingStates: {},
    metrics,
    cost: pricing(metrics),
  }

  // 보고서 저장소 초기화 및 기존 분석 이력 조회
  const { paths, index, decisions } =
    await initializeReportStore(repositoryRoot)
  // 이전 분석 결과 및 판단 이력을 기반으로 현재 발견 사항의 상태 결정
  run.findingStates = await compareWithPrevious(paths, index, run, decisions)

  // 분석 결과와 Markdown, HTML 보고서 생성 및 저장
  const stored = await persistRun(
    paths,
    index,
    run,
    markdownReport(run, decisions),
    htmlReport(run, decisions)
  )

  // 최종 분석 결과 요약을 터미널에 출력
  process.stdout.write(`${terminalSummary(run, stored)}\n`)
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
