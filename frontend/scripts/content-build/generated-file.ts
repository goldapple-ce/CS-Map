import {
  access,
  mkdir,
  readdir,
  readFile,
  unlink,
  writeFile,
} from "node:fs/promises"
import path from "node:path"

import { GENERATED_QUIZ_EVIDENCE_FILE } from "@shared/content/quiz-evidence-contract"

import {
  GENERATED_CONTENT_HEADER,
  type GeneratedContentFiles,
} from "./generated-content.ts"
import type { GeneratedContentAsset } from "./markdown-images.ts"
import { contentIdSchema } from "./schemas.ts"

const obsoleteGeneratedFiles = [
  "content-index.ts",
  "route-index.ts",
  "scene-layout-index.ts",
  "content-data.ts",
]

/** 애플리케이션 루트 기준 경로를 슬래시 형식으로 바꾼다. */
function relativePath(appRoot: string, filePath: string) {
  return path.relative(appRoot, filePath).split(path.sep).join("/")
}

/** 생성 이미지 디렉터리 아래의 파일을 재귀적으로 수집한다. */
async function findFiles(directory: string): Promise<string[]> {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
  const files = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name)
      return entry.isDirectory()
        ? findFiles(entryPath)
        : Promise.resolve([entryPath])
    })
  )
  return files.flat()
}

/** Markdown에서 참조한 이미지와 public 생성 파일을 동기화한다. */
async function syncGeneratedAssets(
  appRoot: string,
  assets: readonly GeneratedContentAsset[],
  checkOnly: boolean
) {
  const generatedRoot = path.join(appRoot, "public", "content", "generated")
  const expected = new Map<string, Uint8Array>()
  for (const asset of assets) {
    const outputPath = path.join(generatedRoot, asset.outputRelativePath)
    const previous = expected.get(outputPath)
    if (previous && !Buffer.from(previous).equals(asset.contents)) {
      throw new Error(
        `Conflicting generated content asset: ${relativePath(appRoot, outputPath)}`
      )
    }
    expected.set(outputPath, asset.contents)
  }

  const existingFiles = await findFiles(generatedRoot)
  if (checkOnly) {
    for (const [outputPath, contents] of expected) {
      const current = await readFile(outputPath).catch(() => undefined)
      if (!current || !current.equals(contents)) {
        throw new Error(
          `${relativePath(appRoot, outputPath)} is stale; run npm run content:build`
        )
      }
    }
    const obsolete = existingFiles.find((filePath) => !expected.has(filePath))
    if (obsolete) {
      throw new Error(
        `${relativePath(appRoot, obsolete)} is obsolete; run npm run content:build`
      )
    }
    return
  }

  for (const [outputPath, contents] of expected) {
    await mkdir(path.dirname(outputPath), { recursive: true })
    await writeFile(outputPath, contents)
  }
  await Promise.all(
    existingFiles
      .filter((filePath) => !expected.has(filePath))
      .map((filePath) => unlink(filePath))
  )
}

async function readGeneratedModule(filePath: string) {
  try {
    return await readFile(filePath, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined
    throw error
  }
}

/** 삭제된 Scene의 모듈만 정리 대상으로 삼고 다른 파일은 남긴다. */
async function obsoleteSceneModules(
  directory: string,
  expectedFiles: ReadonlySet<string>
) {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }

  const obsolete: string[] = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".ts")) continue
    const filePath = path.join(directory, entry.name)
    if (expectedFiles.has(filePath)) continue
    const content = await readGeneratedModule(filePath)
    if (content?.startsWith(`${GENERATED_CONTENT_HEADER}\n`)) {
      obsolete.push(filePath)
    }
  }
  return obsolete.sort()
}

/** Scene 파일을 먼저 동기화하고 참조가 완성된 뒤 index와 이전 생성물을 갱신한다. */
export async function syncGeneratedContent(
  appRoot: string,
  output: GeneratedContentFiles,
  checkOnly: boolean,
  assets: readonly GeneratedContentAsset[] = []
) {
  const generatedRoot = path.join(appRoot, "shared/content/generated")
  const sceneRoot = path.join(generatedRoot, "scenes")
  const sceneFiles = Object.entries(output.scenes).map(([id, content]) => {
    const fileName = `${contentIdSchema.parse(id)}.ts`
    return [path.join(sceneRoot, fileName), content] as const
  })
  const indexFile = path.join(generatedRoot, "index.ts")
  const files: ReadonlyArray<readonly [string, string]> = [
    ...sceneFiles,
    [indexFile, output.index],
    [path.join(generatedRoot, GENERATED_QUIZ_EVIDENCE_FILE), output.quizEvidence],
  ]

  if (!checkOnly) await mkdir(sceneRoot, { recursive: true })
  for (const [filePath, content] of files) {
    if ((await readGeneratedModule(filePath)) === content) continue
    if (checkOnly) {
      throw new Error(
        `${relativePath(appRoot, filePath)} is stale; run npm run content:build`
      )
    }
    await writeFile(filePath, content)
  }

  const obsoleteFiles = [
    ...obsoleteGeneratedFiles.map((fileName) => path.join(generatedRoot, fileName)),
    ...(await obsoleteSceneModules(
      sceneRoot,
      new Set(sceneFiles.map(([filePath]) => filePath))
    )),
  ]
  for (const filePath of obsoleteFiles) {
    try {
      await access(filePath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue
      throw error
    }
    if (checkOnly) {
      throw new Error(
        `${relativePath(appRoot, filePath)} is obsolete; run npm run content:build`
      )
    }
    await unlink(filePath)
  }

  await syncGeneratedAssets(appRoot, assets, checkOnly)
}
