import NumberFlow from "@number-flow/react"
import { useEffect, useState } from "react"

import { contentData } from "@/content/generated/content-data"
import { buildQuizBank } from "@/features/quiz/quiz-bank"

const knowledgeCount = Object.values(contentData.scenes).reduce(
  (count, { topicExplanations }) =>
    count + Object.keys(topicExplanations).length,
  0
)
const questionCount = buildQuizBank(contentData).length

export function Hero() {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setMounted(true), 0)

    return () => window.clearTimeout(timeoutId)
  }, [])

  return (
    <div className="flex flex-col items-center space-y-3 text-center">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
        흩어진 <span className="text-primary">CS</span> 지식을 연결하세요.
      </h1>
      <div className="text-base text-muted-foreground sm:text-lg lg:text-xl">
        <p>하나의 질문에서 시작해, 연결된 개념을 카드로 탐색할 수 있어요.</p>
        <p>
          <span className="font-semibold text-foreground tabular-nums">
            <NumberFlow
              value={mounted ? knowledgeCount : 0}
              spinTiming={{ duration: 1000, easing: "ease-out" }}
            />
          </span>
          개의 카드 <span aria-hidden="true">·</span>{" "}
          <span className="font-semibold text-foreground tabular-nums">
            <NumberFlow
              value={mounted ? questionCount : 0}
              spinTiming={{ duration: 1000, easing: "ease-out" }}
            />
          </span>
          개의 질문이 있어요.
        </p>
      </div>
    </div>
  )
}
