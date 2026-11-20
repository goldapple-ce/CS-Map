import { access, readFile, readdir } from "node:fs/promises"
import path from "node:path"

import { isMap, isSeq, LineCounter, parse, parseDocument } from "yaml"

import {
  sceneDocumentSchema,
  sceneQuizSchema,
} from "../content-build/schemas.ts"
import { ROOT_SCENE_ID } from "../content-build/source-content.ts"
import type { EvidenceDocument, SceneEvidencePackage } from "./contracts.ts"

/**
 * 지정된 경로에 접근할 수 있는지 확인한다.
 */
async function exists(filePath: string) {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

/**
 * 하위 디렉터리를 재귀적으로 탐색하여 scene.yaml이 존재하는 디렉터리 목록을 중복 없이 반환한다.
 */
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

// Scene 디렉터리의 중복 탐색을 방지하기 위한 캐시
const sceneDirectoryCache = new Map<string, Promise<string[]>>()

/**
 * 프로젝트 내 Scene 디렉터리 목록을 반환한다.
 * 탐색 중인 Promise를 캐싱하여 중복 탐색을 방지하고, 탐색에 실패하면 캐시를 제거하여 재시도를 허용한다.
 */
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

/**
 * Scene 디렉터리의 상대 경로를 Scene ID로 변환한다.
 * 하위 경로는 하이픈으로 연결하며, 루트 경로는 ROOT_SCENE_ID를 반환한다.
 */
export function sceneIdFromDirectory(appRoot: string, directory: string) {
  const scenesRoot = path.join(appRoot, "content", "scenes")
  const relative = path.relative(scenesRoot, directory)
  return relative ? relative.split(path.sep).join("-") : ROOT_SCENE_ID
}

/**
 * 파일 경로를 프로젝트 루트 기준의 상대 경로로 변환한다.
 * 운영체제와 관계없이 경로 구분자를 슬래시로 통일한다.
 */
function relativeFile(appRoot: string, filePath: string) {
  return path.relative(appRoot, filePath).split(path.sep).join("/")
}

/**
 * Markdown 파일을 읽어 파일 경로, 본문, 문서 유형을 포함하는 근거 문서 객체로 변환한다.
 */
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

/**
 * 지정된 Scene의 퀴즈와 평가에 필요한 근거 문서를 수집한다.
 * 퀴즈의 질문과 답변에 대한 원본 파일 위치를 추적하고, Scene, Topic, Area의 본문 및 Node의 설명을 근거 문서로 구성한다.
 */
export async function collectSceneEvidence(
  appRoot: string,
  sceneId: string
): Promise<SceneEvidencePackage> {
  // Scene ID에 해당하는 디렉터리 조회
  const directories = await sceneDirectories(appRoot)
  const sceneDirectory = directories.find(
    (directory) => sceneIdFromDirectory(appRoot, directory) === sceneId
  )
  if (!sceneDirectory) throw new Error(`Unknown Scene: ${sceneId}`)

  // Scene 설정 파일을 읽고 스키마 검증
  const scenePath = path.join(sceneDirectory, "scene.yaml")
  const scene = sceneDocumentSchema.parse(
    parse(await readFile(scenePath, "utf8"))
  )

  // 퀴즈 파일의 존재 여부 확인
  const quizPath = path.join(sceneDirectory, "quiz.ko.yaml")
  if (!(await exists(quizPath)))
    throw new Error(`Scene has no Quiz: ${sceneId}`)

  // 원본 파일의 줄 번호를 추적할 수 있도록 YAML 파싱
  const quizSource = await readFile(quizPath, "utf8")
  const lineCounter = new LineCounter()
  const quizDocument = parseDocument(quizSource, { lineCounter })
  const quizzes = sceneQuizSchema.parse(quizDocument.toJS())

  // 퀴즈 문서가 배열 형태인지 검증
  if (!isSeq(quizDocument.contents)) {
    throw new Error(
      `Quiz document must be a sequence: ${relativeFile(appRoot, quizPath)}`
    )
  }

  // 각 퀴즈의 질문과 답변이 위치한 원본 파일의 줄 번호 추출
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

  // Scene 본문 수집
  if (await exists(path.join(sceneDirectory, "content.ko.md"))) {
    documents.push(
      await markdownDocument(appRoot, sceneDirectory, "content.ko.md", "scene")
    )
  }

  // Node와 Area가 참조하는 문서의 경로 및 유형 수집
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

  // 참조 문서를 중복 없이 수집하고 파일명 기준으로 정렬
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

/**
 * 퀴즈 파일이 존재하는 모든 Scene의 ID를 수집하고 정렬하여 반환한다.
 */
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
