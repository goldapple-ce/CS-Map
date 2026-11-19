import { mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import { loadQuizEvidenceEnvironment } from "../../../scripts/quiz-evidence/environment.ts"

const variable = "QUIZ_EVIDENCE_ENV_TEST_VALUE"
const original = process.env[variable]
const temporaryDirectories: string[] = []

afterEach(async () => {
  if (original === undefined) delete process.env[variable]
  else process.env[variable] = original
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

async function environmentFile(value: string) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "quiz-evidence-env-"))
  temporaryDirectories.push(directory)
  await writeFile(
    path.join(directory, ".env.quiz-evidence"),
    `${variable}=${value}\n`,
    "utf8"
  )
  return directory
}

describe("Quiz evidence local environment", () => {
  it("로컬 파일이 없으면 기존 Process 환경을 유지한다", () => {
    process.env[variable] = "exported"

    loadQuizEvidenceEnvironment(os.tmpdir())

    expect(process.env[variable]).toBe("exported")
  })

  it("설정되지 않은 값을 로컬 파일에서 읽는다", async () => {
    delete process.env[variable]
    const directory = await environmentFile("local")

    loadQuizEvidenceEnvironment(directory)

    expect(process.env[variable]).toBe("local")
  })

  it("이미 설정된 Process 환경 변수를 로컬 파일보다 우선한다", async () => {
    process.env[variable] = "exported"
    const directory = await environmentFile("local")

    loadQuizEvidenceEnvironment(directory)

    expect(process.env[variable]).toBe("exported")
  })
})
