import { execFile } from "node:child_process"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"

import type {
  DecisionsFile,
  FindingDecision,
  QuizEvidenceRun,
  ReportIndex,
} from "./contracts.ts"

const execFileAsync = promisify(execFile)

export type ReportPaths = ReturnType<typeof reportPaths>

export function reportPaths(repositoryRoot: string) {
  const directory = path.join(repositoryRoot, "reports", "quiz-evidence")
  return {
    directory,
    runs: path.join(directory, "runs"),
    index: path.join(directory, "index.json"),
    decisions: path.join(directory, "decisions.json"),
    latestHtml: path.join(directory, "latest.html"),
  }
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback
    throw error
  }
}

async function atomicJson(filePath: string, value: unknown) {
  const temporary = `${filePath}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8")
  await rename(temporary, filePath)
}

export async function initializeReportStore(repositoryRoot: string) {
  const paths = reportPaths(repositoryRoot)
  await mkdir(paths.runs, { recursive: true })
  const index = await readJson<ReportIndex>(paths.index, {
    version: 1,
    latestByScene: {},
    runs: [],
  })
  const decisions = await readJson<DecisionsFile>(paths.decisions, {
    version: 1,
    findings: {},
  })
  await atomicJson(paths.index, index)
  await atomicJson(paths.decisions, decisions)
  return { paths, index, decisions }
}

export async function readRun(paths: ReportPaths, runId: string) {
  return readJson<QuizEvidenceRun | undefined>(
    path.join(paths.runs, `${runId}.json`),
    undefined
  )
}

export function issueFindingIds(run: QuizEvidenceRun) {
  return new Set(
    run.analyses.flatMap((scene) =>
      scene.quizzes.flatMap((quiz) =>
        quiz.claims
          .filter((claim) => claim.status !== "supported")
          .map((claim) => claim.id)
      )
    )
  )
}

export async function compareWithPrevious(
  paths: ReportPaths,
  index: ReportIndex,
  run: QuizEvidenceRun,
  decisions: DecisionsFile
) {
  const previousIds = new Set<string>()
  for (const sceneId of run.scope.sceneIds) {
    const previousRunId = index.latestByScene[sceneId]
    if (!previousRunId) continue
    const previous = await readRun(paths, previousRunId)
    if (!previous) continue
    for (const findingId of issueFindingIds(previous))
      previousIds.add(findingId)
  }
  const currentIds = issueFindingIds(run)
  const states: QuizEvidenceRun["findingStates"] = {}
  for (const findingId of currentIds) {
    states[findingId] = previousIds.has(findingId) ? "unresolved" : "new"
  }
  for (const findingId of previousIds) {
    if (
      !currentIds.has(findingId) &&
      decisions.findings[findingId]?.decision === "accepted" &&
      !decisions.findings[findingId]?.resolved
    ) {
      states[findingId] = "resolutionCandidate"
    }
  }
  return states
}

export async function commitSha(repositoryRoot: string) {
  try {
    const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], {
      cwd: repositoryRoot,
    })
    return stdout.trim() || undefined
  } catch {
    return undefined
  }
}

export async function persistRun(
  paths: ReportPaths,
  index: ReportIndex,
  run: QuizEvidenceRun,
  markdown: string,
  html: string
) {
  const jsonPath = path.join(paths.runs, `${run.id}.json`)
  const markdownPath = path.join(paths.runs, `${run.id}.md`)
  await writeFile(jsonPath, `${JSON.stringify(run, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  })
  await writeFile(markdownPath, markdown, { encoding: "utf8", flag: "wx" })
  for (const sceneId of run.scope.sceneIds)
    index.latestByScene[sceneId] = run.id
  index.latestRunId = run.id
  index.runs.push({
    id: run.id,
    createdAt: run.createdAt,
    sceneIds: run.scope.sceneIds,
    provider: run.provider,
    model: run.model,
  })
  await atomicJson(paths.index, index)
  await writeFile(paths.latestHtml, html, "utf8")
  return { jsonPath, markdownPath, htmlPath: paths.latestHtml }
}

export async function writeDecisions(
  paths: ReportPaths,
  decisions: DecisionsFile
) {
  await atomicJson(paths.decisions, decisions)
}

export function reviewFinding(
  decisions: DecisionsFile,
  findingId: string,
  update: {
    decision?: Exclude<FindingDecision["decision"], "pending">
    note?: string
    resolve?: boolean
    sourceRunId?: string
    now?: string
  }
) {
  const previous = decisions.findings[findingId] ?? {
    decision: "pending" as const,
    resolved: false,
  }
  const now = update.now ?? new Date().toISOString()
  const next: FindingDecision = {
    ...previous,
    note: update.note ?? previous.note,
    sourceRunId: update.sourceRunId ?? previous.sourceRunId,
  }
  if (update.decision) {
    next.decision = update.decision
    next.decidedAt = now
  }
  if (update.resolve) {
    if (next.decision !== "accepted") {
      throw new Error("Only an accepted Finding can be marked resolved")
    }
    next.resolved = true
    next.resolvedAt = now
  }
  decisions.findings[findingId] = next
  return next
}
