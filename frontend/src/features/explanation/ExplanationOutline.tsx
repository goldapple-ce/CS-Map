import { Popover } from "@base-ui/react/popover"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

type Heading = { id: string; order: number; title: string; depth: number }

type ExplanationOutlineProps = {
  articleRef: RefObject<HTMLElement | null>
  scrollWithPage: boolean
}

const SCROLL_VIEWPORT_SELECTOR = '[data-slot="scroll-area-viewport"]'
const HEADING_SELECTOR = "[data-heading-depth][id]"

function readingLine(viewport: HTMLElement | null) {
  const top = viewport?.getBoundingClientRect().top ?? 0
  const height = viewport?.clientHeight ?? window.innerHeight
  return top + height / 2
}

function OutlineList({
  headings,
  activeIndex,
  onSelect,
}: {
  headings: Heading[]
  activeIndex: number
  onSelect: (heading: Heading) => void
}) {
  const listRef = useRef<HTMLOListElement>(null)

  useLayoutEffect(() => {
    const list = listRef.current
    const viewport = list?.closest<HTMLElement>(SCROLL_VIEWPORT_SELECTOR)
    if (!list || !viewport) return

    const scrollActiveItemIntoView = () => {
      const active = list.children.item(activeIndex)?.getBoundingClientRect()
      if (!active) return

      const bounds = viewport.getBoundingClientRect()
      if (active.top < bounds.top) viewport.scrollTop += active.top - bounds.top
      else if (active.bottom > bounds.bottom)
        viewport.scrollTop += active.bottom - bounds.bottom
    }

    scrollActiveItemIntoView()
    if (typeof ResizeObserver === "undefined") return

    // Positioner가 최대 높이를 설정한 뒤 목록 안에서 현재 항목을 다시 맞춘다.
    const observer = new ResizeObserver(scrollActiveItemIntoView)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [activeIndex])

  return (
    <ScrollArea className="*:data-[slot=scroll-area-viewport]:h-auto *:data-[slot=scroll-area-viewport]:max-h-(--available-height) *:data-[slot=scroll-area-viewport]:overscroll-contain">
      <ol ref={listRef} className="space-y-1 p-1 pr-3">
        {headings.map((heading, index) => (
          <li key={`${heading.id}-${heading.order}`}>
            <Popover.Close
              aria-current={index === activeIndex ? "location" : undefined}
              onClick={() => onSelect(heading)}
              style={{
                paddingInlineStart: `${0.5 + (heading.depth - 1) * 0.5}rem`,
              }}
              className={cn(
                "w-full cursor-pointer rounded-sm py-1.5 pr-2 text-left text-xs wrap-anywhere hover:bg-muted hover:text-foreground",
                index === activeIndex &&
                  "bg-muted font-semibold text-foreground"
              )}
            >
              {heading.title}
            </Popover.Close>
          </li>
        ))}
      </ol>
    </ScrollArea>
  )
}

/** 현재 설명의 제목과 실제로 스크롤되는 영역만 추적한다. */
export function ExplanationOutline({
  articleRef,
  scrollWithPage,
}: ExplanationOutlineProps) {
  const [headings, setHeadings] = useState<Heading[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const article = articleRef.current
    if (!article) return

    const viewport = scrollWithPage
      ? null
      : article.closest<HTMLElement>(SCROLL_VIEWPORT_SELECTOR)
    if (!scrollWithPage && !viewport) return

    const items = Array.from(
      article.querySelectorAll<HTMLElement>(HEADING_SELECTOR),
      (element, order) => ({
        id: element.id,
        order,
        title: element.textContent?.replace(/\s+/g, " ").trim() ?? "",
        depth: Number(element.dataset.headingDepth ?? 1),
      })
    ).filter(({ title }) => title)
    if (!items.length) return

    const scrollTarget = viewport ?? window
    let frame: number | undefined
    let previousIndex = -1

    const measure = () => {
      frame = undefined
      // 상하 배치에서는 지도 뒤에 있는 설명 본문의 시작을 기준으로 본다.
      const atStart = viewport
        ? viewport.scrollTop <= 1
        : article.getBoundingClientRect().top >= -1
      let nextIndex = 0
      if (!atStart) {
        // Markdown이 다시 렌더링되면 같은 제목에 새 DOM 요소가 생길 수 있다.
        const elements = article.querySelectorAll<HTMLElement>(HEADING_SELECTOR)
        const line = readingLine(viewport)
        for (let index = 1; index < items.length; index++) {
          const element = elements[items[index].order]
          if (!element || element.getBoundingClientRect().top > line + 1) break
          nextIndex = index
        }
      }

      if (previousIndex === -1) setHeadings(items)
      if (previousIndex !== nextIndex) setActiveIndex(nextIndex)
      previousIndex = nextIndex
    }

    const scheduleMeasure = () => {
      if (frame === undefined) frame = window.requestAnimationFrame(measure)
    }

    scrollTarget.addEventListener("scroll", scheduleMeasure, { passive: true })
    window.addEventListener("resize", scheduleMeasure)
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(scheduleMeasure)
    observer?.observe(article)
    if (viewport) observer?.observe(viewport)
    scheduleMeasure()

    return () => {
      scrollTarget.removeEventListener("scroll", scheduleMeasure)
      window.removeEventListener("resize", scheduleMeasure)
      observer?.disconnect()
      if (frame !== undefined) window.cancelAnimationFrame(frame)
    }
  }, [articleRef, scrollWithPage])

  if (!headings.length) return null

  function jumpTo({ id, order }: Heading) {
    const article = articleRef.current
    if (!article) return

    const element =
      article.querySelectorAll<HTMLElement>(HEADING_SELECTOR)[order]
    if (!element || element.id !== id) return

    const viewport = scrollWithPage
      ? null
      : article.closest<HTMLElement>(SCROLL_VIEWPORT_SELECTOR)
    if (!scrollWithPage && !viewport) return

    const delta = element.getBoundingClientRect().top - readingLine(viewport)
    const scrollTop = viewport?.scrollTop ?? window.scrollY
    const scrollTarget = viewport ?? window
    scrollTarget.scrollTo({ top: scrollTop + delta })
  }

  return (
    <div
      data-slot="explanation-outline"
      className="peer/outline sticky top-20 z-10 hidden h-0 @xl/explanation:block"
    >
      <nav
        ref={navRef}
        aria-label="설명 목차"
        className={cn(
          "absolute top-0",
          scrollWithPage
            ? "right-0 [--outline-height:calc(100svh-3rem)]"
            : "right-2.5 [--outline-height:calc(100cqh-3rem)]"
        )}
      >
        <Popover.Root>
          <Popover.Trigger
            aria-label="설명 목차"
            openOnHover
            delay={0}
            className="flex max-h-(--outline-height) min-h-[min(2.25rem,var(--outline-height))] w-full cursor-pointer flex-col pr-2"
          >
            {headings.map(({ id, order, depth }, index) => (
              <span
                key={`${id}-${order}`}
                aria-hidden="true"
                className="flex h-3 min-h-0 items-center justify-end"
              >
                <span
                  style={{ width: `${Math.max(5, 20 - depth * 5)}px` }}
                  className={cn(
                    "h-0.5 max-h-full rounded-full",
                    index === activeIndex
                      ? "bg-primary"
                      : "bg-muted-foreground/45"
                  )}
                />
              </span>
            ))}
          </Popover.Trigger>
          <Popover.Portal container={navRef}>
            <Popover.Positioner
              side="left"
              align="start"
              collisionAvoidance={{ side: "none", align: "none" }}
              collisionPadding={{ top: 5, right: 5, bottom: 20, left: 5 }}
            >
              <Popover.Popup
                aria-label="설명 목차"
                initialFocus={false}
                finalFocus={false}
                className="w-60 max-w-[calc(100vw-3rem)] rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-border ring-inset"
              >
                <OutlineList
                  headings={headings}
                  activeIndex={activeIndex}
                  onSelect={jumpTo}
                />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </nav>
    </div>
  )
}
