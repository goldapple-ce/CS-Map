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

async function main() {
  const args = argumentValues(process.argv.slice(2))
  const findingId = requiredArgument(args, "finding")
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths, index, decisions } =
    await initializeReportStore(repositoryRoot)
  const resolution = args.get("resolution")
  if (resolution !== undefined && resolution !== "resolved") {
    throw new Error("--resolution only accepts resolved")
  }
  const decisionValue = args.get("decision")
  let decision: "accepted" | "rejected" | "deferred" | undefined
  if (decisionValue !== undefined) {
    const parsed = authorDecisionSchema.parse(decisionValue)
    if (parsed === "pending")
      throw new Error("Review cannot set a Finding back to pending")
    decision = parsed
  }
  if (
    !decision &&
    resolution !== "resolved" &&
    args.get("note") === undefined
  ) {
    throw new Error("Provide --decision, --note, or --resolution resolved")
  }

  let sourceRunId: string | undefined
  for (const runItem of [...index.runs].reverse()) {
    const run = await readRun(paths, runItem.id)
    if (!run) continue
    if (issueFindingIds(run).has(findingId) || run.findingStates[findingId]) {
      sourceRunId = run.id
      break
    }
  }
  if (!sourceRunId) throw new Error(`Unknown Finding: ${findingId}`)
  const updated = reviewFinding(decisions, findingId, {
    decision,
    note:
      typeof args.get("note") === "string"
        ? (args.get("note") as string)
        : undefined,
    resolve: resolution === "resolved",
    sourceRunId,
  })
  await writeDecisions(paths, decisions)
  if (index.latestRunId) {
    const latest = await readRun(paths, index.latestRunId)
    if (latest)
      await writeFile(paths.latestHtml, htmlReport(latest, decisions), "utf8")
  }
  process.stdout.write(
    `Finding ${findingId}: ${updated.decision}${updated.resolved ? " / resolved" : ""}\n`
  )
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exitCode = 1
})
