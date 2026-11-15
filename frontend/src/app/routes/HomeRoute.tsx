import { useNavigate } from "react-router-dom"
import exploreVideo from "/example.mp4"

import { contentRepository } from "@/content/content-repository"
import { contentData } from "@/content/generated/content-data"
import { EnterGooglePreview } from "@/features/home/EnterGooglePreview"
import { Hero } from "@/features/home/Hero"
import { QuizPreview } from "@/features/home/QuizPreview"
import { MousePointerClick } from "lucide-react"
import { Separator } from "@/components/ui/separator"

/** Root Scene 미리보기와 Explorer 진입 안내를 시작 화면에 표시한다. */
export function HomeRoute() {
  const navigate = useNavigate()
  const rootScene = contentRepository.getScene(contentData.rootSceneId).scene
  const rootRoute = contentData.routes.find(
    ({ id }) => id === contentData.rootSceneId
  )
  if (!rootRoute) {
    throw new Error(
      `Root Scene route is unavailable: ${contentData.rootSceneId}`
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8">
      <div className="flex flex-col items-center justify-between gap-8 lg:flex-row">
        <Hero />
        <div className="w-full max-w-2xl min-w-0 overflow-hidden rounded-lg border border-border lg:max-w-xl">
          <div className="flex gap-1.5 border-b border-border bg-muted p-2.5">
            <span className="size-2.5 rounded-full bg-red-400" />
            <span className="size-2.5 rounded-full bg-yellow-400" />
            <span className="size-2.5 rounded-full bg-green-400" />
          </div>

          <video
            src={exploreVideo}
            autoPlay
            loop
            muted
            playsInline
            className="block w-full"
          />
        </div>
      </div>
      <Separator />
      <section aria-labelledby="first-topic-title" className="space-y-1">
        <h2
          id="first-topic-title"
          className="text-lg font-semibold tracking-tight sm:text-xl lg:text-2xl"
        >
          브라우저에 google.com을 입력하면 무슨 일이{" "}
          <span className="whitespace-nowrap">발생할까요?</span>
        </h2>
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <MousePointerClick className="size-4" aria-hidden="true" />
          <p>아래 카드를 클릭하면, 설명을 볼 수 있어요</p>
        </div>
        <EnterGooglePreview
          scene={rootScene}
          onEnter={() => navigate(rootRoute.path)}
        />
      </section>

      <QuizPreview />
    </div>
  )
}
