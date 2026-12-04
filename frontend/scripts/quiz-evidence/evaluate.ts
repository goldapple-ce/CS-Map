import { readFile } from "node:fs/promises"
import path from "node:path"

import type { GroundTruth, QuizEvidenceRun } from "./contracts.ts"
import { argumentValues, requiredArgument } from "./cli.ts"
import { evaluateRun } from "./evaluation.ts"
import { initializeReportStore, readRun } from "./history.ts"

async function main() {
  const args = argumentValues(process.argv.slice(2))
  const runValue = requiredArgument(args, "run")
  const truthPath = path.resolve(requiredArgument(args, "ground-truth"))
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths } = await initializeReportStore(repositoryRoot)
  const run = runValue.endsWith(".json")
    ? (JSON.parse(
        await readFile(path.resolve(runValue), "utf8")
      ) as QuizEvidenceRun)
    : await readRun(paths, runValue)
  if (!run) throw new Error(`Unknown Run: ${runValue}`)
  const groundTruth = JSON.parse(
    await readFile(truthPath, "utf8")
  ) as GroundTruth
  const metrics = evaluateRun(run, groundTruth)
  process.stdout.write(
    `${JSON.stringify(
      {
        fixtureVersion: groundTruth.fixtureVersion,
        unit: "quiz",
        verification: groundTruth.verification,
        claimableAsHumanGroundTruth:
          groundTruth.verification === "human-verified" &&
          groundTruth.findings.length > 0,
        metrics,
      },
      null,
      2
    )}\n`
  )
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
