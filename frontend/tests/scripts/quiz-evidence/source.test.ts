import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import { collectSceneEvidence } from "../../../scripts/quiz-evidence/source.ts"

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

async function fixture() {
  const appRoot = await mkdtemp(path.join(os.tmpdir(), "quiz-evidence-source-"))
  temporaryDirectories.push(appRoot)
  const scene = path.join(appRoot, "content/scenes/parent")
  const child = path.join(scene, "child")
  await mkdir(child, { recursive: true })
  await writeFile(
    path.join(scene, "scene.yaml"),
    `title: Parent\nsummary: Parent\nnodes:\n  topic:\n    label: Topic\n    row: 1\n    col: 1\n    contentRef: topic.ko.md\n  inline:\n    label: Inline\n    row: 1\n    col: 2\n    description: Inline evidence\nareas:\n  area:\n    label: Area\n    row: 2\n    col: 1\n    rowSpan: 1\n    colSpan: 1\n    contentRef: area.ko.md\n`
  )
  await writeFile(
    path.join(scene, "quiz.ko.yaml"),
    `- question: Question\n  answer: Answer\n`
  )
  await writeFile(path.join(scene, "content.ko.md"), "# Scene\nScene evidence")
  await writeFile(path.join(scene, "topic.ko.md"), "# Topic\nTopic evidence")
  await writeFile(path.join(scene, "area.ko.md"), "# Area\nArea evidence")
  await writeFile(
    path.join(child, "scene.yaml"),
    `title: Child\nsummary: Child\nnodes: {}\n`
  )
  await writeFile(path.join(child, "content.ko.md"), "Child evidence")
  return appRoot
}

describe("Quiz evidence source collection", () => {
  it("현재 Scene의 허용된 설명만 수집하고 Child Scene을 제외한다", async () => {
    const appRoot = await fixture()
    const result = await collectSceneEvidence(appRoot, "parent")

    expect(result.documents.map((document) => document.kind)).toEqual([
      "scene",
      "area",
      "topic",
      "inline",
    ])
    expect(
      result.documents.map((document) => document.content).join("\n")
    ).not.toContain("Child evidence")
    expect(result.documents.at(-1)?.file).toContain("#nodes.inline.description")
    expect(result.quizzes[0]).toMatchObject({
      file: "content/scenes/parent/quiz.ko.yaml",
      questionLine: 1,
      answerLine: 2,
    })
  })
})
