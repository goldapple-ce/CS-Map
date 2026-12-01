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

/** 보고서 조회는 기존 이력 파일을 수정하지 않는다. */
export async function readReportStore(repositoryRoot: string) {
  const paths = reportPaths(repositoryRoot)

  // 전체 분석 이력 및 Scene별 최신 실행 정보 조회
  const index = await readJson<ReportIndex>(paths.index, {
    version: 1,
    latestByScene: {},
    runs: [],
  })

  // 발견 사항에 대한 작성자 판단 조회
  const decisions = await readJson<DecisionsFile>(paths.decisions, {
    version: 1,
    findings: {},
  })

  return { paths, index, decisions }
}

/** 분석과 검토에 필요한 이력 저장소를 준비한다. */
export async function initializeReportStore(repositoryRoot: string) {
  const store = await readReportStore(repositoryRoot)
  await mkdir(store.paths.runs, { recursive: true })
  return store
}

/**
 * 실행 식별자를 기준으로 저장된 분석 결과를 조회한다.
 * 해당 실행 결과가 존재하지 않으면 undefined를 반환한다.
 */
export async function readRun(paths: ReportPaths, runId: string) {
  if (!/^[A-Za-z0-9_-]+$/u.test(runId)) {
    throw new Error(`Invalid Run ID: ${runId}`)
  }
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

/** 분석 결과 JSON을 새 파일로 저장하고 실행 인덱스를 갱신한다. */
export async function persistRun(
  paths: ReportPaths,
  index: ReportIndex,
  run: QuizEvidenceRun
) {
  const jsonPath = path.join(paths.runs, `${run.id}.json`)

  // 기존 실행 결과를 덮어쓰지 않도록 wx 옵션으로 저장
  await writeFile(jsonPath, `${JSON.stringify(run, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  })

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

  return { jsonPath }
}

/**
 * 발견 사항에 대한 작성자 판단을 JSON 파일로 저장한다.
 */
export async function writeDecisions(
  paths: ReportPaths,
  decisions: DecisionsFile
) {
  await atomicJson(paths.decisions, decisions)
}

/** 지정된 발견 사항에 대한 작성자 판단을 기록한다. */
export function reviewFinding(
  decisions: DecisionsFile,
  findingId: string,
  update: {
    decision: FindingDecision["decision"]
    note?: string
    sourceRunId?: string
    now?: string
  }
) {
  const previous = decisions.findings[findingId]
  const next: FindingDecision = {
    decision: update.decision,
    note: (update.note ?? previous?.note) || undefined,
    sourceRunId: update.sourceRunId ?? previous?.sourceRunId,
    decidedAt: update.now ?? new Date().toISOString(),
  }

  decisions.findings[findingId] = next
  return next
}
