import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import path from "node:path"

import { z } from "zod"

import { authorDecisionSchema } from "./contracts.ts"
import {
  readReportStore,
  readRun,
  reviewQuiz,
  writeDecisions,
} from "./history.ts"
import { calculateDecisionMetrics } from "./metrics.ts"
import { renderReportViewer } from "./report.ts"

const hostname = "127.0.0.1"
const port = 4174
const host = `${hostname}:${port}`
const origin = `http://${host}`
const repositoryRoot = path.resolve(process.cwd(), "..")
const reviewSchema = z.strictObject({
  runId: z.string().regex(/^[A-Za-z0-9_-]+$/u),
  sceneId: z.string().min(1),
  quizIndex: z.number().int().min(0),
  decision: authorDecisionSchema,
  note: z.string().trim().max(1000).optional(),
})

function json(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" })
  response.end(JSON.stringify(body))
}

async function renderPage() {
  const { paths, index, decisions } = await readReportStore(repositoryRoot)
  const runs = []
  for (const { id } of [...index.runs].reverse()) {
    const run = await readRun(paths, id)
    if (run) runs.push(run)
  }
  return renderReportViewer(runs, index.latestRunId, decisions)
}

// 여러 탭에서 동시에 보내도 앞선 검토를 덮어쓰지 않도록 순서대로 저장한다.
let pendingReview = Promise.resolve()

async function saveReview(request: IncomingMessage, response: ServerResponse) {
  if (
    request.headers.origin !== origin ||
    request.headers["content-type"] !== "application/json"
  ) {
    json(response, 403, { error: "리포트에서 보낸 저장 요청만 받을 수 있어요." })
    return
  }

  let body = ""
  for await (const chunk of request.setEncoding("utf8")) {
    body += chunk
    if (body.length > 8192) {
      json(response, 413, { error: "저장할 내용이 너무 길어요." })
      return
    }
  }

  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    json(response, 400, { error: "저장 요청을 읽을 수 없어요." })
    return
  }
  const parsed = reviewSchema.safeParse(payload)
  if (!parsed.success) {
    json(response, 400, { error: "판단과 메모를 확인해 주세요." })
    return
  }

  const { runId, sceneId, quizIndex, decision, note } = parsed.data
  const save = pendingReview.then(async () => {
    const { paths, index, decisions } = await readReportStore(repositoryRoot)
    const run = index.runs.some(({ id }) => id === runId)
      ? await readRun(paths, runId)
      : undefined
    if (!run) {
      json(response, 404, { error: "해당 검사 실행을 찾을 수 없어요." })
      return
    }

    const review = reviewQuiz(decisions, run, { sceneId, quizIndex }, {
      decision,
      note,
    })
    if (!review) {
      json(response, 404, { error: "이 실행에서 검토할 문항을 찾을 수 없어요." })
      return
    }
    await writeDecisions(paths, decisions)
    json(response, 200, { review, decisionMetrics: calculateDecisionMetrics(run, decisions) })
  })
  pendingReview = save.catch(() => {})
  await save
}

const server = createServer(async (request, response) => {
  response.setHeader("cache-control", "no-store")
  if (request.headers.host !== host) {
    json(response, 403, { error: "출력된 로컬 주소로 리포트를 열어 주세요." })
    return
  }

  try {
    if (request.method === "GET" && request.url === "/") {
      const html = await renderPage()
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html)
    } else if (request.method === "POST" && request.url === "/review") {
      await saveReview(request, response)
    } else {
      json(response, 404, { error: "페이지를 찾을 수 없어요." })
    }
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    if (!response.headersSent) {
      json(response, 500, { error: "리포트를 읽거나 저장하지 못했어요. 터미널을 확인해 주세요." })
    } else {
      response.end()
    }
  }
})

server.on("error", (error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
server.listen(port, hostname, () => {
  process.stdout.write(`Open the local report: ${origin}/ (Ctrl+C to stop)\n`)
})
