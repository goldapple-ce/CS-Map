import { loadEnvFile } from "node:process"
import path from "node:path"

const LOCAL_ENV_FILE = ".env.quiz-evidence"

/** 로컬 작성자 설정을 읽되 이미 export된 Process 환경 변수를 덮어쓰지 않는다. */
export function loadQuizEvidenceEnvironment(appRoot: string) {
  const existing = new Map(Object.entries(process.env))
  try {
    loadEnvFile(path.join(appRoot, LOCAL_ENV_FILE))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return
    throw error
  }
  for (const [key, value] of existing) process.env[key] = value
}
