import path from "node:path"

import { authorDecisionSchema } from "./contracts.ts"
import { argumentValues, requiredArgument } from "./cli.ts"
import {
  readReportStore,
  readRun,
  reviewQuiz,
  writeDecisions,
} from "./history.ts"

/** 지정된 검사 실행의 문항에 작성자 채택·기각을 저장한다. */
async function main() {
  const args = argumentValues(process.argv.slice(2))
  for (const key of args.keys()) {
    if (!["run", "scene", "quiz", "decision", "note"].includes(key)) {
      throw new Error(`Unknown option: --${key}`)
    }
  }

  const runId = requiredArgument(args, "run")
  const sceneId = requiredArgument(args, "scene")
  const quiz = Number(requiredArgument(args, "quiz"))
  if (!Number.isSafeInteger(quiz) || quiz < 1) {
    throw new Error("--quiz must be a positive quiz number")
  }
  const decision = authorDecisionSchema.parse(requiredArgument(args, "decision"))
  const note = args.has("note") ? requiredArgument(args, "note") : undefined
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths, index, decisions } = await readReportStore(repositoryRoot)

  const run = index.runs.some(({ id }) => id === runId)
    ? await readRun(paths, runId)
    : undefined
  if (!run) throw new Error(`Unknown Run: ${runId}`)

  const review = reviewQuiz(decisions, run, { sceneId, quizIndex: quiz - 1 }, { decision, note })
  if (!review) throw new Error(`No quiz to review in ${sceneId}: ${quiz}`)
  await writeDecisions(paths, decisions)
  process.stdout.write(`Quiz ${quiz} in ${sceneId}: ${decision}\n`)
}

// 검토 과정에서 발생한 오류를 표준 오류로 출력하고 실패 종료 코드 설정
main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
