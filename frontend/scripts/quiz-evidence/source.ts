import { access, readFile, readdir } from "node:fs/promises"
import path from "node:path"

import { isMap, isSeq, LineCounter, parse, parseDocument } from "yaml"

import {
  sceneDocumentSchema,
  sceneQuizSchema,
} from "../content-build/schemas.ts"
import { ROOT_SCENE_ID } from "../content-build/source-content.ts"
import type { EvidenceDocument, SceneEvidencePackage } from "./contracts.ts"

async function exists(filePath: string) {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function findSceneDirectories(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name)
      if (entry.isDirectory()) return findSceneDirectories(entryPath)
      return entry.name === "scene.yaml" ? [directory] : []
    })
  )
  return [...new Set(nested.flat())].sort()
}

const sceneDirectoryCache = new Map<string, Promise<string[]>>()

function sceneDirectories(appRoot: string) {
  const scenesRoot = path.join(appRoot, "content", "scenes")
  const cached = sceneDirectoryCache.get(scenesRoot)
  if (cached) return cached
  const pending = findSceneDirectories(scenesRoot).catch((error: unknown) => {
    sceneDirectoryCache.delete(scenesRoot)
    throw error
  })
  sceneDirectoryCache.set(scenesRoot, pending)
  return pending
}

export function sceneIdFromDirectory(appRoot: string, directory: string) {
  const scenesRoot = path.join(appRoot, "content", "scenes")
  const relative = path.relative(scenesRoot, directory)
  return relative ? relative.split(path.sep).join("-") : ROOT_SCENE_ID
}

function relativeFile(appRoot: string, filePath: string) {
  return path.relative(appRoot, filePath).split(path.sep).join("/")
}

async function markdownDocument(
  appRoot: string,
  sceneDirectory: string,
  fileName: string,
  kind: EvidenceDocument["kind"]
): Promise<EvidenceDocument> {
  const filePath = path.join(sceneDirectory, fileName)
  return {
    file: relativeFile(appRoot, filePath),
    content: await readFile(filePath, "utf8"),
    kind,
  }
}

export async function collectSceneEvidence(
  appRoot: string,
  sceneId: string
): Promise<SceneEvidencePackage> {
  const directories = await sceneDirectories(appRoot)
  const sceneDirectory = directories.find(
    (directory) => sceneIdFromDirectory(appRoot, directory) === sceneId
  )
  if (!sceneDirectory) throw new Error(`Unknown Scene: ${sceneId}`)

  const scenePath = path.join(sceneDirectory, "scene.yaml")
  const scene = sceneDocumentSchema.parse(
    parse(await readFile(scenePath, "utf8"))
  )
  const quizPath = path.join(sceneDirectory, "quiz.ko.yaml")
  if (!(await exists(quizPath)))
    throw new Error(`Scene has no Quiz: ${sceneId}`)
  const quizSource = await readFile(quizPath, "utf8")
  const lineCounter = new LineCounter()
  const quizDocument = parseDocument(quizSource, { lineCounter })
  const quizzes = sceneQuizSchema.parse(quizDocument.toJS())
  if (!isSeq(quizDocument.contents)) {
    throw new Error(
      `Quiz document must be a sequence: ${relativeFile(appRoot, quizPath)}`
    )
  }
  const quizLocations = quizDocument.contents.items.map((item, index) => {
    if (!isMap(item)) throw new Error(`Invalid Quiz mapping at index ${index}`)
    const question = item.get("question", true)
    const answer = item.get("answer", true)
    if (!question?.range || !answer?.range) {
      throw new Error(`Quiz source location is unavailable at index ${index}`)
    }
    return {
      questionLine: lineCounter.linePos(question.range[0]).line,
      answerLine: lineCounter.linePos(answer.range[0]).line,
    }
  })

  const documents: EvidenceDocument[] = []
  if (await exists(path.join(sceneDirectory, "content.ko.md"))) {
    documents.push(
      await markdownDocument(appRoot, sceneDirectory, "content.ko.md", "scene")
    )
  }

  const referenced = new Map<string, EvidenceDocument["kind"]>()
  for (const node of Object.values(scene.nodes)) {
    if (node.contentRef) referenced.set(node.contentRef, "topic")
  }
  for (const area of Object.values(scene.areas)) {
    if (area.contentRef) referenced.set(area.contentRef, "area")
  }
  for (const [fileName, kind] of [...referenced].sort(([left], [right]) =>
    left.localeCompare(right)
  )) {
    documents.push(
      await markdownDocument(appRoot, sceneDirectory, fileName, kind)
    )
  }

  for (const [nodeId, node] of Object.entries(scene.nodes)) {
    if (!node.description) continue
    documents.push({
      file: `${relativeFile(appRoot, scenePath)}#nodes.${nodeId}.description`,
      content: node.description,
      kind: "inline",
    })
  }

  return {
    sceneId,
    sceneDirectory: relativeFile(appRoot, sceneDirectory),
    quizzes: quizzes.map((quiz, index) => ({
      index,
      ...quiz,
      file: relativeFile(appRoot, quizPath),
      ...quizLocations[index],
    })),
    documents,
  }
}

export async function collectQuizSceneIds(appRoot: string) {
  const directories = await sceneDirectories(appRoot)
  const sceneIds: string[] = []
  for (const directory of directories) {
    if (await exists(path.join(directory, "quiz.ko.yaml"))) {
      sceneIds.push(sceneIdFromDirectory(appRoot, directory))
    }
  }
  return sceneIds.sort()
}
