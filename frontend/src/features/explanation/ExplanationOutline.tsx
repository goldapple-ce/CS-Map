import { useEffect, useRef, useState, type RefObject } from "react"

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
  return top + Math.min(64, height / 4)
}

/** 현재 설명의 제목과 실제로 스크롤되는 영역만 추적한다. */
export function ExplanationOutline({
  articleRef,
  scrollWithPage,
}: ExplanationOutlineProps) {
  const [headings, setHeadings] = useState<Heading[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [tapped, setTapped] = useState(false)
  const listRef = useRef<HTMLOListElement>(null)
  const expanded = hovered || tapped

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
      // Markdown이 다시 렌더링되면 같은 제목에 새 DOM 요소가 생길 수 있다.
      const elements = article.querySelectorAll<HTMLElement>(HEADING_SELECTOR)
      const line = readingLine(viewport)
      let nextIndex = 0
      for (let index = 1; index < items.length; index++) {
        const element = elements[items[index].order]
        if (!element || element.getBoundingClientRect().top > line + 1) break
        nextIndex = index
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

  useEffect(() => {
    const list = listRef.current
    if (!expanded || !list) return

    const active = list.children.item(activeIndex)?.getBoundingClientRect()
    if (!active) return

    const bounds = list.getBoundingClientRect()
    if (active.top < bounds.top) list.scrollTop += active.top - bounds.top
    else if (active.bottom > bounds.bottom)
      list.scrollTop += active.bottom - bounds.bottom
  }, [activeIndex, expanded])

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
    setHovered(false)
    setTapped(false)
  }

  return (
    <div
      className={cn(
        "hidden shrink-0 flex-col @xl/explanation:flex",
        !scrollWithPage && "me-2.5"
      )}
    >
      <nav
        aria-label="설명 목차"
        className={cn(
          "sticky top-0 z-10",
          scrollWithPage
            ? "[--outline-height:calc(100svh-3rem)]"
            : "[--outline-height:calc(100cqh-3rem)]"
        )}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setHovered(true)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setHovered(false)
        }}
      >
        <button
          type="button"
          aria-label="설명 목차"
          aria-expanded={expanded}
          onClick={() => {
            if (!hovered) setTapped((open) => !open)
          }}
          className="flex max-h-(--outline-height) min-h-[min(2.25rem,var(--outline-height))] w-full cursor-pointer flex-col pt-20 pr-2"
        >
          {headings.map(({ id, order, depth }, index) => (
            <span
              key={`${id}-${order}`}
              aria-hidden="true"
              className="flex h-3 min-h-0 items-center justify-end"
            >
              <span
                style={{ width: `${Math.max(5, 15 - depth * 2)}px` }}
                className={cn(
                  "h-0.5 max-h-full rounded-full",
                  index === activeIndex
                    ? "bg-primary"
                    : "bg-muted-foreground/45"
                )}
              />
            </span>
          ))}
        </button>
        {expanded ? (
          <ol
            ref={listRef}
            className="absolute top-0 right-full max-h-[min(24rem,var(--outline-height))] w-56 max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          >
            {headings.map((heading, index) => (
              <li key={`${heading.id}-${heading.order}`}>
                <button
                  type="button"
                  aria-current={index === activeIndex ? "location" : undefined}
                  onClick={() => jumpTo(heading)}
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
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </nav>
    </div>
  )
}
