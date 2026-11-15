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
    <div className="shrink-0 space-y-3 text-center lg:text-left">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
        흩어진 CS 지식을 <br className="hidden lg:block" />
        <span className="whitespace-nowrap">
          <span className="text-primary">연결</span>하세요.
        </span>
      </h1>
      <div className="text-base text-muted-foreground sm:text-lg lg:text-xl">
        <p>카드를 클릭하며 연결된 개념을 탐색해보세요.</p>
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
