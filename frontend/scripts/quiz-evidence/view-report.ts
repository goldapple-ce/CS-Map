import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"

import { readReportStore, readRun } from "./history.ts"
import { renderReportViewer } from "./report.ts"

async function main() {
  const repositoryRoot = path.resolve(process.cwd(), "..")
  const { paths, index, decisions } = await readReportStore(repositoryRoot)
  const runs = []
  for (const { id } of [...index.runs].reverse()) {
    const run = await readRun(paths, id)
    if (run) runs.push(run)
  }
  const html = await renderReportViewer(runs, index.latestRunId, decisions)
  await mkdir(paths.directory, { recursive: true })
  await writeFile(paths.reportHtml, html, "utf8")
  process.stdout.write(`Open the local report: ${paths.reportHtml}\n`)
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
