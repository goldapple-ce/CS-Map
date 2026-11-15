import { useState } from "react"
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react"
import { Link } from "react-router-dom"

import { Button, buttonVariants } from "@/components/ui/button"
import { contentData } from "@/content/generated/content-data"
import { QuizMarkdown } from "@/features/quiz/QuizMarkdown"
import { buildQuizBank } from "@/features/quiz/quiz-bank"
import { cn } from "@/lib/utils"

/** 기존 Quiz Bank의 첫 문제로 독립 퀴즈 경험을 짧게 소개한다. */
export function QuizPreview() {
  const [answerRevealed, setAnswerRevealed] = useState(false)
  const representativeQuestion = buildQuizBank(contentData)[0]

  if (!representativeQuestion) return null

  return (
    <section aria-labelledby="quiz-preview-title" className="space-y-4">
      <div className="flex w-full flex-wrap items-center gap-4">
        <h2
          id="quiz-preview-title"
          className="grow-999 text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl"
        >
          읽은 내용을 문제로 확인해보세요.
        </h2>

        <Link
          to="/quiz"
          className={cn(buttonVariants({ size: "lg" }), "shrink-0 grow")}
        >
          전체 퀴즈 시작하기
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>

      <article className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-muted-foreground">
            {representativeQuestion.sceneTitle}
          </p>
          <div className="flex flex-col gap-2">
            <QuizMarkdown
              markdown={representativeQuestion.question}
              variant="question"
            />
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="self-start"
          aria-expanded={answerRevealed}
          aria-controls="quiz-preview-answer"
          onClick={() => setAnswerRevealed((current) => !current)}
        >
          {answerRevealed ? (
            <ChevronUp aria-hidden="true" />
          ) : (
            <ChevronDown aria-hidden="true" />
          )}
          {answerRevealed ? "답변 숨기기" : "정답 보기"}
        </Button>
        {answerRevealed ? (
          <div
            id="quiz-preview-answer"
            role="status"
            className="rounded-lg bg-muted px-4 py-3"
          >
            <QuizMarkdown
              markdown={representativeQuestion.answer}
              variant="answer"
            />
          </div>
        ) : null}
      </article>
    </section>
  )
}
