import { readFile } from "node:fs/promises"
import path from "node:path"

import type { GeneratedSceneContent } from "@shared/content/generated-contract"
import {
  GENERATED_QUIZ_EVIDENCE_FILE,
  type GeneratedEvidenceDocument,
  type GeneratedQuizEvidenceIndex,
} from "@shared/content/quiz-evidence-contract"

import type { SceneEvidencePackage } from "./contracts.ts"

export async function loadQuizEvidenceIndex(appRoot: string) {
  const file = path.join(appRoot, "shared/content/generated", GENERATED_QUIZ_EVIDENCE_FILE)
  return JSON.parse(await readFile(file, "utf8")) as GeneratedQuizEvidenceIndex
}

/** 변환된 Markdown은 빌드가 보관한 원문을 인용에 사용한다. */
function documentContent(
  document: GeneratedEvidenceDocument,
  scene: GeneratedSceneContent
) {
  if (document.original !== undefined) return document.original
  if (document.kind === "scene") return scene.markdown
  const explanations =
    document.kind === "area" ? scene.areaExplanations : scene.topicExplanations
  const content = explanations[document.id]
  if (typeof content !== "string") {
    throw new Error(`Generated explanation is unavailable for ${scene.scene.id}#${document.id}`)
  }
  return content
}

/** 생성된 출처 정보와 Scene 데이터를 결합한다. 출처 파일명은 표시용이다. */
export function collectSceneEvidence(
  index: GeneratedQuizEvidenceIndex,
  sceneId: string,
  generated?: GeneratedSceneContent
): SceneEvidencePackage {
  if (!Object.hasOwn(index, sceneId)) throw new Error(`Unknown Scene: ${sceneId}`)
  const evidence = index[sceneId]
  if (!evidence) throw new Error(`Scene has no Quiz: ${sceneId}`)

  const scene = generated ?? evidence.draftContent
  if (!scene || scene.scene.id !== sceneId) {
    throw new Error(`Generated content is unavailable for Scene: ${sceneId}`)
  }
  const quizzes = scene.scene.selfCheckQuiz ?? []
  if (quizzes.length !== evidence.quizzes.length) {
    throw new Error(`Generated quiz source locations do not match Scene: ${sceneId}`)
  }

  return {
    sceneId,
    sceneDirectory: evidence.sceneDirectory,
    quizzes: quizzes.map((quiz, index) => ({
      ...quiz,
      index,
      ...evidence.quizzes[index],
    })),
    documents: evidence.documents.map((document) => ({
      file: document.file,
      kind: document.kind,
      content: documentContent(document, scene),
    })),
  }
}
