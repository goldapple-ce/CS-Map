import path from "node:path"

import { authorDecisionSchema } from "./contracts.ts"
import { argumentValues, requiredArgument } from "./cli.ts"
import {
  issueFindingIds,
  readReportStore,
  readRun,
  reviewFinding,
  writeDecisions,
} from "./history.ts"

/** AI가 발견한 문제에 대한 작성자의 채택·기각을 저장한다. */
async function main() {
  const args = argumentValues(process.argv.slice(2))
  for (const key of args.keys()) {
    if (!["finding", "decision", "note"].includes(key)) {
      throw new Error(`Unknown option: --${key}`)
    }
  }

  const findingId = requiredArgument(args, "finding")
  const decision = authorDecisionSchema.parse(requiredArgument(args, "decision"))
  const note = args.has("note") ? requiredArgument(args, "note") : undefined
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths, index, decisions } = await readReportStore(repositoryRoot)

  // 대상 Finding을 실제로 보고한 최신 Run을 찾는다.
  let sourceRunId: string | undefined
  for (const runItem of [...index.runs].reverse()) {
    const run = await readRun(paths, runItem.id)
    if (run && issueFindingIds(run).has(findingId)) {
      sourceRunId = run.id
      break
    }
  }
  if (!sourceRunId) throw new Error(`Unknown Finding: ${findingId}`)

  reviewFinding(decisions, findingId, { decision, note, sourceRunId })
  await writeDecisions(paths, decisions)
  process.stdout.write(`Finding ${findingId}: ${decision}\n`)
}

// 검토 과정에서 발생한 오류를 표준 오류로 출력하고 실패 종료 코드 설정
main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
