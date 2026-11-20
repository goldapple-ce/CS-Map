import path from "node:path"

import { authorDecisionSchema } from "./contracts.ts"
import { argumentValues, requiredArgument } from "./cli.ts"
import {
  initializeReportStore,
  issueFindingIds,
  readRun,
  reviewFinding,
  writeDecisions,
} from "./history.ts"
import { htmlReport } from "./report.ts"
import { writeFile } from "node:fs/promises"

/**
 * AI가 발견한 문제에 대한 검토 결과 및 해결 상태를 관리한다.
 * CLI 인자를 검증하고 대상 발견 사항을 조회한 뒤, 검토 이력을 저장하고 최신 HTML 보고서를 갱신한다.
 */
async function main() {
  // CLI 인자 파싱 및 검토 대상 발견 사항의 식별자 조회
  const args = argumentValues(process.argv.slice(2))
  const findingId = requiredArgument(args, "finding")

  // 저장소 루트 경로 설정 및 보고서 저장소 초기화
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths, index, decisions } =
    await initializeReportStore(repositoryRoot)

  // 해결 상태 변경 요청 검증
  // resolution 인자는 resolved 값만 허용
  const resolution = args.get("resolution")
  if (resolution !== undefined && resolution !== "resolved") {
    throw new Error("--resolution only accepts resolved")
  }

  // 검토 상태 변경 요청 조회
  const decisionValue = args.get("decision")
  let decision: "accepted" | "rejected" | "deferred" | undefined

  // 검토 상태가 Schema에 정의된 값인지 검증
  // 기존 검토 결과를 pending 상태로 되돌리는 것은 허용하지 않음
  if (decisionValue !== undefined) {
    const parsed = authorDecisionSchema.parse(decisionValue)
    if (parsed === "pending")
      throw new Error("Review cannot set a Finding back to pending")
    decision = parsed
  }

  // 검토 상태 변경, 메모 작성, 해결 완료 중 하나 이상의 요청이 있는지 확인
  if (
    !decision &&
    resolution !== "resolved" &&
    args.get("note") === undefined
  ) {
    throw new Error("Provide --decision, --note, or --resolution resolved")
  }

  // 대상 발견 사항이 포함된 최신 실행 식별자 조회
  let sourceRunId: string | undefined

  // 최신에 등록된 분석 이력부터 역순으로 탐색
  for (const runItem of [...index.runs].reverse()) {
    const run = await readRun(paths, runItem.id)
    if (!run) continue

    // 분석 결과 또는 발견 사항의 상태 기록에 대상 식별자가 존재하는지 확인
    if (issueFindingIds(run).has(findingId) || run.findingStates[findingId]) {
      sourceRunId = run.id
      break
    }
  }

  // 분석 이력에 존재하지 않는 발견 사항은 검토할 수 없음
  if (!sourceRunId) throw new Error(`Unknown Finding: ${findingId}`)

  // 검토 상태, 메모, 해결 여부 및 관련 실행 식별자 갱신
  const updated = reviewFinding(decisions, findingId, {
    decision,
    note:
      typeof args.get("note") === "string"
        ? (args.get("note") as string)
        : undefined,
    resolve: resolution === "resolved",
    sourceRunId,
  })

  // 변경된 검토 및 해결 이력을 JSON 파일에 저장
  await writeDecisions(paths, decisions)

  // 최신 분석 결과에 변경된 검토 이력을 반영하여 HTML 보고서 갱신
  if (index.latestRunId) {
    const latest = await readRun(paths, index.latestRunId)
    if (latest)
      await writeFile(paths.latestHtml, htmlReport(latest, decisions), "utf8")
  }

  // 변경된 검토 상태와 해결 여부를 터미널에 출력
  process.stdout.write(
    `Finding ${findingId}: ${updated.decision}${updated.resolved ? " / resolved" : ""}\n`
  )
}

// 검토 과정에서 발생한 오류를 표준 오류로 출력하고 실패 종료 코드 설정
main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
