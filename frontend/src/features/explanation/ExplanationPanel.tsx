import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { BookOpenText, ListChecks } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { contentRepository } from "@shared/content/content-repository"
import { QuizPanel } from "@/features/explanation/QuizPanel"
import { ExplanationOutline } from "./ExplanationOutline"
import { MarkdownContent } from "./MarkdownContent"
import { TopicExplanationContent } from "./TopicExplanationContent"
import { ExplanationHeader } from "./ExplanationPanelHeader"
import type { ExplanationSelection } from "./explanation-selection"

type ExplanationPanelProps = {
  sceneId: string
  selection?: ExplanationSelection
  scrollWithPage?: boolean
  headerActions?: ReactNode
  onClearSelection: () => void
}

/** 선택된 Scene 또는 Topic의 설명과 퀴즈를 패널에 표시한다. */
export function ExplanationPanel({
  sceneId,
  selection,
  scrollWithPage = false,
  headerActions,
  onClearSelection,
}: ExplanationPanelProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const articleRef = useRef<HTMLElement>(null)

  const [activeTab, setActiveTab] = useState<"explanation" | "quiz">(
    "explanation"
  )

  useEffect(() => {
    const viewport = scrollAreaRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    )
    if (!viewport) return

    viewport.scrollTop = 0
  }, [selection, sceneId])

  const explanation = useMemo(() => {
    const { scene, markdown } = contentRepository.getScene(sceneId)

    return {
      scene,
      markdown,
    }
  }, [sceneId])

  const selectedMarkdown = useMemo(() => {
    if (!selection) return undefined
    return selection.kind === "topic"
      ? contentRepository.getTopicExplanation(
          selection.sceneId,
          selection.elementId
        )
      : contentRepository.getAreaExplanation(
          selection.sceneId,
          selection.areaId
        )
  }, [selection])

  const panelTitle = selection?.label ?? explanation.scene.title
  const displayedTab = selection ? "explanation" : activeTab
  const documentKey = selection
    ? `${selection.sceneId}:${selection.kind}:${selection.kind === "topic" ? selection.elementId : selection.areaId}`
    : sceneId
  const ContentContainer = scrollWithPage ? "div" : ScrollArea
  const scrollRegionClassName = scrollWithPage ? undefined : "min-h-0 flex-1"

  return (
    <aside
      aria-labelledby="explanation-title"
      className={
        scrollWithPage
          ? "@container/explanation flex w-full flex-col bg-background"
          : "@container/explanation flex size-full min-h-0 flex-col bg-background"
      }
    >
      <ExplanationHeader
        title={panelTitle}
        kind={selection?.kind ?? activeTab}
        actions={headerActions}
      />
      <Tabs
        value={displayedTab}
        onValueChange={(value) => {
          if (value === "explanation" || value === "quiz") {
            setActiveTab(value)
          }
        }}
        className={scrollRegionClassName}
      >
        <div ref={scrollAreaRef} className={scrollRegionClassName}>
          <ContentContainer
            className={scrollWithPage ? undefined : "@container-size size-full"}
          >
            <div className="min-h-full space-y-6 py-7">
              <div
                data-slot="explanation-toolbar"
                className="mx-auto flex max-w-5xl min-w-0 items-start px-6"
              >
                {selection ? (
                  <Button
                    variant="secondary"
                    className="max-w-full min-w-0 shrink truncate py-5"
                    onClick={() => {
                      setActiveTab("explanation")
                      onClearSelection()
                    }}
                  >
                    현재 Scene 설명으로 돌아가기
                  </Button>
                ) : (
                  <TabsList aria-label="Topic 콘텐츠" className="shrink-0">
                    <TabsTrigger className="gap-2" value="explanation">
                      <BookOpenText aria-hidden="true" />
                      설명
                    </TabsTrigger>
                    <TabsTrigger className="gap-2" value="quiz">
                      <ListChecks aria-hidden="true" />
                      퀴즈
                    </TabsTrigger>
                  </TabsList>
                )}
              </div>

              <TabsContent
                value="explanation"
                keepMounted
                className="data-hidden:hidden"
              >
                {displayedTab === "explanation" ? (
                  <ExplanationOutline
                    key={documentKey}
                    articleRef={articleRef}
                    scrollWithPage={scrollWithPage}
                  />
                ) : null}
                <article
                  ref={articleRef}
                  className="mx-auto max-w-5xl px-6 @xl/explanation:peer-data-[slot=explanation-outline]/outline:pr-12"
                >
                  {selection ? (
                    <TopicExplanationContent
                      selection={selection}
                      markdown={selectedMarkdown}
                    />
                  ) : (
                    <MarkdownContent
                      markdown={explanation.markdown}
                      idPrefix={`scene-${explanation.scene.id}`}
                    />
                  )}
                </article>
              </TabsContent>

              <TabsContent
                value="quiz"
                keepMounted
                className="data-hidden:hidden"
              >
                <article className="mx-auto max-w-5xl px-6">
                  <QuizPanel
                    key={explanation.scene.id}
                    questions={explanation.scene.selfCheckQuiz ?? []}
                  />
                </article>
              </TabsContent>
            </div>
          </ContentContainer>
        </div>
      </Tabs>
    </aside>
  )
}
