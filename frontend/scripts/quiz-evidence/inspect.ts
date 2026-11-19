import { createHash } from "node:crypto"
import path from "node:path"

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
import { collectQuizSceneIds, collectSceneEvidence } from "./source.ts"
import { validateAnalysis } from "./validation.ts"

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

function runId(createdAt: string, sceneIds: readonly string[]) {
  const stamp = createdAt.replaceAll(/[-:.TZ]/g, "").slice(0, 14)
  const suffix = createHash("sha256")
    .update(`${createdAt}\u0000${sceneIds.join("\u0000")}`)
    .digest("hex")
    .slice(0, 8)
  return `${stamp}-${suffix}`
}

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
  const args = argumentValues(process.argv.slice(2))
  const scene = args.get("scene")
  const all = args.get("all") === true
  if ((typeof scene === "string") === all) {
    throw new Error("Choose exactly one of --scene <scene-id> or --all")
  }
  const appRoot = process.cwd()
  loadQuizEvidenceEnvironment(appRoot)
  const repositoryRoot =
    typeof args.get("report-root") === "string"
      ? path.resolve(args.get("report-root") as string)
      : path.resolve(appRoot, "..")
  const sceneIds =
    typeof scene === "string" ? [scene] : await collectQuizSceneIds(appRoot)
  const providerName =
    typeof args.get("provider") === "string"
      ? (args.get("provider") as string)
      : (process.env.QUIZ_EVIDENCE_PROVIDER ?? "openai")
  const provider = providerFromEnvironment(providerName)
  const analyses = []
  let providerLabel = providerName
  let model = "unknown"
  for (const sceneId of sceneIds) {
    const evidence = await collectSceneEvidence(appRoot, sceneId)
    const result = await provider.analyze(evidence)
    providerLabel = result.provider
    model = result.model
    analyses.push(
      validateAnalysis(
        evidence,
        result.analysis,
        result.latencyMs,
        result.usage
      )
    )
  }
  const createdAt = new Date().toISOString()
  const metrics = calculateRunMetrics(analyses)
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
  const { paths, index, decisions } =
    await initializeReportStore(repositoryRoot)
  run.findingStates = await compareWithPrevious(paths, index, run, decisions)
  const stored = await persistRun(
    paths,
    index,
    run,
    markdownReport(run, decisions),
    htmlReport(run, decisions)
  )
  process.stdout.write(`${terminalSummary(run, stored)}\n`)
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
