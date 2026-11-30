import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import { GENERATED_CONTENT_HEADER } from "../../../scripts/content-build/generated-content.ts"
import { syncGeneratedContent } from "../../../scripts/content-build/generated-file.ts"

const temporaryRoots: string[] = []

/** 생성 파일 lifecycle 테스트용 애플리케이션 루트를 만든다. */
async function createAppRoot() {
  const appRoot = await mkdtemp(path.join(tmpdir(), "cs-map-generated-"))
  temporaryRoots.push(appRoot)
  await mkdir(path.join(appRoot, "shared/content/generated"), { recursive: true })
  return appRoot
}

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true })
    )
  )
})

describe("Generated file lifecycle", () => {
  it("생성 디렉터리가 없는 새 환경에서도 build가 index와 Scene 파일을 만든다", async () => {
    const buildRoot = await mkdtemp(path.join(tmpdir(), "cs-map-generated-"))
    temporaryRoots.push(buildRoot)

    const output = {
      index: "generated index",
      scenes: { sample: "generated scene" },
      quizEvidence: "{}\n",
    }
    await syncGeneratedContent(buildRoot, output, false)

    await expect(
      readFile(path.join(buildRoot, "shared/content/generated/index.ts"), "utf8")
    ).resolves.toBe("generated index")
    await expect(
      readFile(
        path.join(buildRoot, "shared/content/generated/scenes/sample.ts"),
        "utf8"
      )
    ).resolves.toBe("generated scene")

    const checkRoot = await mkdtemp(path.join(tmpdir(), "cs-map-generated-"))
    temporaryRoots.push(checkRoot)
    await expect(syncGeneratedContent(checkRoot, output, true)).rejects.toThrow(
      "shared/content/generated/scenes/sample.ts is stale; run npm run content:build"
    )
    await expect(
      access(path.join(checkRoot, "shared/content/generated"))
    ).rejects.toMatchObject({ code: "ENOENT" })
  })

  it("check에서는 stale과 첫 obsolete 파일을 순서대로 보고하고 build에서는 동기화한다", async () => {
    const staleRoot = await createAppRoot()
    const output = { index: "new index", scenes: {}, quizEvidence: "{}\n" }
    await expect(
      syncGeneratedContent(staleRoot, output, true)
    ).rejects.toThrow(
      "shared/content/generated/index.ts is stale; run npm run content:build"
    )

    const obsoleteRoot = await createAppRoot()
    const generatedRoot = path.join(obsoleteRoot, "shared/content/generated")
    const oldScene = path.join(generatedRoot, "scenes/removed.ts")
    const nonGenerated = path.join(generatedRoot, "scenes/manual.ts")
    await mkdir(path.dirname(oldScene), { recursive: true })
    await writeFile(oldScene, `${GENERATED_CONTENT_HEADER}\n`)
    await writeFile(nonGenerated, "manual file")
    await writeFile(path.join(generatedRoot, "index.ts"), output.index)
    await writeFile(path.join(generatedRoot, "quiz-evidence.json"), output.quizEvidence)
    await writeFile(path.join(generatedRoot, "content-data.ts"), "obsolete")
    await writeFile(path.join(generatedRoot, "content-index.ts"), "obsolete")
    await writeFile(path.join(generatedRoot, "route-index.ts"), "obsolete")
    await expect(
      syncGeneratedContent(obsoleteRoot, output, true)
    ).rejects.toThrow(
      "shared/content/generated/content-index.ts is obsolete; run npm run content:build"
    )
    await expect(access(path.join(generatedRoot, "route-index.ts"))).resolves.toBe(
      undefined
    )

    await syncGeneratedContent(
      obsoleteRoot,
      { ...output, index: "updated index" },
      false
    )
    expect(await readFile(path.join(generatedRoot, "index.ts"), "utf8")).toBe(
      "updated index"
    )
    await expect(access(oldScene)).rejects.toMatchObject({ code: "ENOENT" })
    await expect(readFile(nonGenerated, "utf8")).resolves.toBe("manual file")
    for (const fileName of [
      "content-data.ts",
      "content-index.ts",
      "route-index.ts",
      "scene-layout-index.ts",
    ]) {
      await expect(access(path.join(generatedRoot, fileName))).rejects.toMatchObject(
        { code: "ENOENT" }
      )
    }
  })

  it("Markdown 이미지 asset을 public에 동기화하고 오래된 asset을 찾는다", async () => {
    const appRoot = await createAppRoot()
    const asset = {
      outputRelativePath: path.join("sample", "diagram.png"),
      contents: Buffer.from("image bytes"),
    }
    const output = { index: "content", scenes: {}, quizEvidence: "{}\n" }
    await syncGeneratedContent(appRoot, output, false, [asset])

    const outputPath = path.join(
      appRoot,
      "public/content/generated/sample/diagram.png"
    )
    expect(await readFile(outputPath, "utf8")).toBe("image bytes")
    await expect(
      syncGeneratedContent(appRoot, output, true, [asset])
    ).resolves.toBeUndefined()

    await writeFile(outputPath, "stale")
    await expect(
      syncGeneratedContent(appRoot, output, true, [asset])
    ).rejects.toThrow(
      "public/content/generated/sample/diagram.png is stale; run npm run content:build"
    )
  })
})
