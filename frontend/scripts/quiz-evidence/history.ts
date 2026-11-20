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

// 콜백 기반의 execFile을 Promise 기반으로 변환
const execFileAsync = promisify(execFile)

// reportPaths 함수의 반환 타입을 보고서 경로 타입으로 사용
export type ReportPaths = ReturnType<typeof reportPaths>

/**
 * 저장소 루트를 기준으로 보고서 및 분석 이력의 저장 경로를 구성한다.
 */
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

/**
 * JSON 파일을 읽어 지정된 타입으로 반환한다.
 * 파일이 존재하지 않으면 기본값을 반환하고,
 * 그 외의 오류는 그대로 전파한다.
 */
async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback
    throw error
  }
}

/**
 * 임시 파일에 JSON 데이터를 작성한 뒤 대상 파일로 교체한다.
 * 파일 작성 도중 불완전한 데이터가 노출되는 것을 방지한다.
 */
async function atomicJson(filePath: string, value: unknown) {
  const temporary = `${filePath}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8")
  await rename(temporary, filePath)
}

/**
 * 보고서 저장소를 초기화하고 기존 분석 및 검토 이력을 불러온다.
 * 이력 파일이 존재하지 않으면 초기 데이터로 생성한다.
 */
export async function initializeReportStore(repositoryRoot: string) {
  const paths = reportPaths(repositoryRoot)

  // 분석 결과 저장 디렉터리 생성
  await mkdir(paths.runs, { recursive: true })

  // 전체 분석 이력 및 Scene별 최신 실행 정보 조회
  const index = await readJson<ReportIndex>(paths.index, {
    version: 1,
    latestByScene: {},
    runs: [],
  })

  // 발견 사항에 대한 검토 및 해결 이력 조회
  const decisions = await readJson<DecisionsFile>(paths.decisions, {
    version: 1,
    findings: {},
  })

  // 분석 이력 및 검토 이력 파일 저장
  await atomicJson(paths.index, index)
  await atomicJson(paths.decisions, decisions)

  return { paths, index, decisions }
}

/**
 * 실행 식별자를 기준으로 저장된 분석 결과를 조회한다.
 * 해당 실행 결과가 존재하지 않으면 undefined를 반환한다.
 */
export async function readRun(paths: ReportPaths, runId: string) {
  return readJson<QuizEvidenceRun | undefined>(
    path.join(paths.runs, `${runId}.json`),
    undefined
  )
}

/**
 * 분석 결과에서 근거를 충분히 충족하지 못한 주장들의 식별자를 수집한다.
 * supported를 제외한 모든 판정 상태를 발견 사항으로 취급한다.
 */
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

/**
 * 현재 분석 결과를 이전 분석 결과와 비교하여 발견 사항의 상태를 결정한다.
 * 신규 발견 사항, 이전부터 남아 있는 발견 사항, 해결 가능성이 있는 발견 사항을 구분한다.
 */
export async function compareWithPrevious(
  paths: ReportPaths,
  index: ReportIndex,
  run: QuizEvidenceRun,
  decisions: DecisionsFile
) {
  const previousIds = new Set<string>()

  // 현재 분석 대상 Scene별로 이전 최신 분석 결과 조회
  for (const sceneId of run.scope.sceneIds) {
    const previousRunId = index.latestByScene[sceneId]
    if (!previousRunId) continue

    const previous = await readRun(paths, previousRunId)
    if (!previous) continue

    // 이전 실행에 포함된 발견 사항의 식별자 수집
    for (const findingId of issueFindingIds(previous))
      previousIds.add(findingId)
  }

  // 현재 분석에서 발견된 문제의 식별자 수집
  const currentIds = issueFindingIds(run)
  const states: QuizEvidenceRun["findingStates"] = {}

  // 이전에도 존재했던 문제는 unresolved, 새로 발견된 문제는 new로 분류
  for (const findingId of currentIds) {
    states[findingId] = previousIds.has(findingId) ? "unresolved" : "new"
  }

  // 이전에 수용했지만 해결되지 않은 문제가 현재 분석에서 사라졌는지 확인
  for (const findingId of previousIds) {
    if (
      !currentIds.has(findingId) &&
      decisions.findings[findingId]?.decision === "accepted" &&
      !decisions.findings[findingId]?.resolved
    ) {
      // 실제 해결 여부를 추가로 검토해야 하는 해결 후보로 분류
      states[findingId] = "resolutionCandidate"
    }
  }

  return states
}

/**
 * 현재 Git 저장소의 HEAD 커밋 SHA를 조회한다.
 * Git 명령 실행에 실패하거나 결과가 비어 있으면 undefined를 반환한다.
 */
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

/**
 * 분석 결과와 보고서를 파일로 저장하고 분석 이력을 갱신한다.
 * 개별 실행 결과는 보존하며 최신 실행 정보와 HTML 보고서를 갱신한다.
 */
export async function persistRun(
  paths: ReportPaths,
  index: ReportIndex,
  run: QuizEvidenceRun,
  markdown: string,
  html: string
) {
  // 실행 식별자를 기준으로 분석 결과 및 Markdown 보고서 경로 생성
  const jsonPath = path.join(paths.runs, `${run.id}.json`)
  const markdownPath = path.join(paths.runs, `${run.id}.md`)

  // 기존 실행 결과를 덮어쓰지 않도록 wx 옵션으로 저장
  await writeFile(jsonPath, `${JSON.stringify(run, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  })
  await writeFile(markdownPath, markdown, { encoding: "utf8", flag: "wx" })

  // 분석 대상 Scene별 최신 실행 식별자 갱신
  for (const sceneId of run.scope.sceneIds)
    index.latestByScene[sceneId] = run.id

  // 전체 분석의 최신 실행 식별자 갱신
  index.latestRunId = run.id

  // 전체 실행 이력에 현재 실행 정보 추가
  index.runs.push({
    id: run.id,
    createdAt: run.createdAt,
    sceneIds: run.scope.sceneIds,
    provider: run.provider,
    model: run.model,
  })

  // 갱신된 분석 이력 저장
  await atomicJson(paths.index, index)

  // 최신 HTML 보고서 갱신
  await writeFile(paths.latestHtml, html, "utf8")

  // 저장된 분석 결과 및 보고서 경로 반환
  return { jsonPath, markdownPath, htmlPath: paths.latestHtml }
}

/**
 * 발견 사항에 대한 검토 및 해결 이력을 JSON 파일로 저장한다.
 */
export async function writeDecisions(
  paths: ReportPaths,
  decisions: DecisionsFile
) {
  await atomicJson(paths.decisions, decisions)
}

/**
 * 지정된 발견 사항의 검토 결과 및 해결 상태를 갱신한다.
 * 기존 검토 기록이 없다면 pending 상태로 초기화하며, 수용된 발견 사항만 해결 완료 상태로 변경할 수 있다.
 */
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
  // 기존 검토 기록 조회 또는 초기 상태 구성
  const previous = decisions.findings[findingId] ?? {
    decision: "pending" as const,
    resolved: false,
  }

  // 검토 및 해결 시각 설정
  const now = update.now ?? new Date().toISOString()

  // 변경 요청이 없는 필드는 기존 값 유지
  const next: FindingDecision = {
    ...previous,
    note: update.note ?? previous.note,
    sourceRunId: update.sourceRunId ?? previous.sourceRunId,
  }

  // 검토 결과와 판단 시각 갱신
  if (update.decision) {
    next.decision = update.decision
    next.decidedAt = now
  }

  // 해결 완료 요청 처리
  if (update.resolve) {
    // 수용되지 않은 발견 사항은 해결 완료 처리할 수 없음
    if (next.decision !== "accepted") {
      throw new Error("Only an accepted Finding can be marked resolved")
    }

    next.resolved = true
    next.resolvedAt = now
  }

  // 메모리상의 검토 이력을 갱신하고 변경된 결과 반환
  decisions.findings[findingId] = next
  return next
}
