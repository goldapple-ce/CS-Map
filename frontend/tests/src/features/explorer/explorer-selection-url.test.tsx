// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest"

import type { ReactNode } from "react"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom"

import { ExploreRoute } from "../../../../src/app/routes/ExploreRoute"
import { useSceneNavigation } from "../../../../src/features/explorer/hooks/use-scene-navigation"
import { contentData } from "../../../../shared/content/generated"

const panel = vi.hoisted(() => ({
  expandViewport: vi.fn(),
  expandExplanation: vi.fn(),
  restoreSplit: vi.fn(),
  revealExplanation: vi.fn(),
  handleExplanationResize: vi.fn(),
  mode: "split" as "split" | "viewport-expanded" | "explanation-expanded",
}))

vi.mock("@/features/explorer/hooks/use-explanation-panel", () => ({
  useExplanationPanel: () => ({
    viewportPanelRef: { current: null },
    explanationPanelRef: { current: null },
    ...panel,
  }),
}))

vi.mock("@/features/explorer/hooks/use-reduce-motion", () => ({
  useReducedMotion: () => true,
}))

vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({
    children,
    orientation,
  }: {
    children: ReactNode
    orientation: "horizontal" | "vertical"
  }) => (
    <div data-testid="panel-group" data-orientation={orientation}>
      {children}
    </div>
  ),
  ResizablePanel: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  ResizableHandle: () => <div />,
}))

function ChildSceneButton({ sceneId }: { sceneId: string }) {
  const { enterScene } = useSceneNavigation({ sceneId })
  return (
    <button type="button" onClick={() => enterScene("https")}>
      child scene 이동
    </button>
  )
}

vi.mock("@/features/viewport/SceneViewport", () => ({
  SceneViewport: ({
    sceneId,
    selectedSceneId,
    selectedElementId,
    selectedAreaId,
    headerActions,
    onSelectTopic,
    onSelectArea,
  }: {
    sceneId: string
    selectedSceneId?: string
    selectedElementId?: string
    selectedAreaId?: string
    headerActions?: ReactNode
    onSelectTopic: (sceneId: string, elementId: string, label: string) => void
    onSelectArea: (sceneId: string, areaId: string, label: string) => void
  }) => (
    <section data-testid="scene-viewport">
      {headerActions}
      <output aria-label="focused scene">{sceneId}</output>
      <output aria-label="selected scene">{selectedSceneId}</output>
      <output aria-label="selected topic">{selectedElementId}</output>
      <output aria-label="selected area">{selectedAreaId}</output>
      <button
        type="button"
        onClick={() =>
          onSelectTopic(
            sceneId,
            sceneId === "server-redis" ? "resp" : "browser",
            "Topic"
          )
        }
      >
        focused topic 선택
      </button>
      <button
        type="button"
        onClick={() => onSelectArea("server-redis", "keyspace", "Keyspace")}
      >
        area 선택
      </button>
      <button
        type="button"
        onClick={() =>
          onSelectTopic(contentData.rootSceneId, "browser", "Browser")
        }
      >
        contextual topic 선택
      </button>
      <ChildSceneButton sceneId={sceneId} />
    </section>
  ),
}))

vi.mock("@/features/explanation/ExplanationPanel", () => ({
  ExplanationPanel: ({
    sceneId,
    selection,
    scrollWithPage,
    headerActions,
    onClearSelection,
  }: {
    sceneId: string
    selection?: { label: string }
    scrollWithPage?: boolean
    headerActions?: ReactNode
    onClearSelection: () => void
  }) => (
    <aside
      data-testid="explanation-panel"
      data-scroll-with-page={scrollWithPage}
    >
      {headerActions}
      <output aria-label="panel scene">{sceneId}</output>
      <output aria-label="panel title">
        {selection?.label ?? "Scene 설명"}
      </output>
      <button type="button" onClick={onClearSelection}>
        현재 Scene 설명으로 돌아가기
      </button>
    </aside>
  ),
}))

const SIDE_BY_SIDE_QUERY = "(min-width: 64rem) and (orientation: landscape)"
let matchesSideBySideQuery = true
const layoutQueryListeners = new Set<(event: MediaQueryListEvent) => void>()

beforeEach(() => {
  panel.mode = "split"
  matchesSideBySideQuery = true
  layoutQueryListeners.clear()
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      get matches() {
        return matchesSideBySideQuery
      },
      media: query,
      onchange: null,
      addEventListener: (
        _type: "change",
        listener: (event: MediaQueryListEvent) => void
      ) => layoutQueryListeners.add(listener),
      removeEventListener: (
        _type: "change",
        listener: (event: MediaQueryListEvent) => void
      ) => layoutQueryListeners.delete(listener),
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    }))
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function setMatchesSideBySideQuery(matches: boolean) {
  matchesSideBySideQuery = matches
  const event = { matches, media: SIDE_BY_SIDE_QUERY }

  act(() => {
    layoutQueryListeners.forEach((listener) =>
      listener(event as MediaQueryListEvent)
    )
  })
}

function LocationProbe() {
  const location = useLocation()
  return (
    <output aria-label="현재 URL">
      {location.pathname}
      {location.search}
      {location.hash}
    </output>
  )
}

function HistoryControls() {
  const navigate = useNavigate()
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>
        history back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        history forward
      </button>
    </div>
  )
}

function renderExplorer(initialEntries: string[], initialIndex?: number) {
  return render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
      <Routes>
        <Route path="/explore/*" element={<ExploreRoute />} />
        <Route path="*" element={<div>다른 화면</div>} />
      </Routes>
      <LocationProbe />
      <HistoryControls />
    </MemoryRouter>
  )
}

const rootRoute = contentData.routes.find(
  ({ id }) => id === contentData.rootSceneId
)!
const redisRoute = contentData.routes.find(({ id }) => id === "server-redis")!
const httpsRoute = contentData.routes.find(({ id }) => id === "https")!

describe("Explorer Panel layout", () => {
  it("lg 이상 가로형 창이 아니면 페이지 스크롤로 바꾸고 미디어 쿼리 구독을 해제한다", () => {
    const { unmount } = renderExplorer([rootRoute.path])

    expect(screen.getByTestId("panel-group")).toHaveAttribute(
      "data-orientation",
      "horizontal"
    )
    expect(window.matchMedia).toHaveBeenCalledWith(SIDE_BY_SIDE_QUERY)
    expect(layoutQueryListeners.size).toBe(1)

    setMatchesSideBySideQuery(false)
    expect(screen.queryByTestId("panel-group")).not.toBeInTheDocument()
    expect(screen.getByTestId("explanation-panel")).toHaveAttribute(
      "data-scroll-with-page",
      "true"
    )

    unmount()
    expect(layoutQueryListeners.size).toBe(0)
  })
})

describe("Explorer URL Fragment selection", () => {
  it("valid direct URL에서 Topic 선택과 Panel을 복원한다", async () => {
    renderExplorer([`${rootRoute.path}#browser`])

    expect(screen.getByLabelText("selected scene")).toHaveTextContent(
      contentData.rootSceneId
    )
    expect(screen.getByLabelText("selected topic")).toHaveTextContent("browser")
    expect(screen.getByLabelText("panel title")).toHaveTextContent("Browser")
    await waitFor(() => expect(panel.revealExplanation).toHaveBeenCalled())
  })

  it("같은 Scene의 Topic·Area 선택과 해제를 history에 남기고 query를 보존한다", async () => {
    renderExplorer([`${redisRoute.path}?mode=map`])

    fireEvent.click(screen.getByRole("button", { name: "focused topic 선택" }))
    expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
      `${redisRoute.path}?mode=map#resp`
    )
    expect(screen.getByLabelText("selected topic")).toHaveTextContent("resp")

    fireEvent.click(screen.getByRole("button", { name: "area 선택" }))
    expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
      `${redisRoute.path}?mode=map#keyspace`
    )
    expect(screen.getByLabelText("selected area")).toHaveTextContent("keyspace")

    fireEvent.click(
      screen.getByRole("button", { name: "현재 Scene 설명으로 돌아가기" })
    )
    expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
      `${redisRoute.path}?mode=map`
    )

    fireEvent.click(screen.getByRole("button", { name: "history back" }))
    await waitFor(() =>
      expect(screen.getByLabelText("selected area")).toHaveTextContent(
        "keyspace"
      )
    )
    fireEvent.click(screen.getByRole("button", { name: "history forward" }))
    await waitFor(() =>
      expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
        `${redisRoute.path}?mode=map`
      )
    )
  })

  it("contextual Topic은 owner Scene URL로 이동하고 Scene 이동은 stale hash를 버린다", async () => {
    renderExplorer([`${redisRoute.path}#resp`])

    fireEvent.click(
      screen.getByRole("button", { name: "contextual topic 선택" })
    )
    await waitFor(() =>
      expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
        `${rootRoute.path}#browser`
      )
    )

    fireEvent.click(screen.getByRole("button", { name: "child scene 이동" }))
    await waitFor(() =>
      expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
        httpsRoute.path
      )
    )
    expect(screen.getByLabelText("현재 URL")).not.toHaveTextContent("#")
  })

  it("invalid·navigation Node Fragment를 base Scene URL로 replace한다", async () => {
    renderExplorer(["/before", `${rootRoute.path}#https`], 1)

    await waitFor(() =>
      expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
        rootRoute.path
      )
    )
    expect(screen.getByLabelText("현재 URL")).not.toHaveTextContent("#https")
    expect(screen.getByLabelText("panel title")).toHaveTextContent("Scene 설명")

    fireEvent.click(screen.getByRole("button", { name: "history back" }))
    await waitFor(() =>
      expect(screen.getByLabelText("현재 URL")).toHaveTextContent("/before")
    )
  })

  it("Panel UI 제어는 valid Fragment를 변경하지 않는다", () => {
    renderExplorer([`${rootRoute.path}#browser`])

    const sceneViewport = within(screen.getByTestId("scene-viewport"))
    const explanationPanel = within(screen.getByTestId("explanation-panel"))
    fireEvent.click(
      sceneViewport.getByRole("button", { name: "World Viewport 확장" })
    )
    fireEvent.click(
      explanationPanel.getByRole("button", { name: "설명 패널 확장" })
    )

    expect(panel.expandViewport).toHaveBeenCalled()
    expect(panel.expandExplanation).toHaveBeenCalled()
    expect(screen.getByLabelText("현재 URL")).toHaveTextContent(
      `${rootRoute.path}#browser`
    )
  })

  it("Viewport 확장에서는 Scene Header에서 Split으로 복귀하고 설명 선택을 연다", async () => {
    panel.mode = "viewport-expanded"
    renderExplorer([`${rootRoute.path}#browser`])

    const sceneViewport = within(screen.getByTestId("scene-viewport"))
    fireEvent.click(
      sceneViewport.getByRole("button", { name: "분할 화면으로 돌아가기" })
    )

    expect(panel.restoreSplit).toHaveBeenCalled()
    await waitFor(() => expect(panel.revealExplanation).toHaveBeenCalled())
    expect(
      screen.queryByRole("button", { name: "설명 패널 확장" })
    ).not.toBeInTheDocument()
  })

  it("Explanation 확장에서는 Explanation Header에서 Split으로 복귀한다", () => {
    panel.mode = "explanation-expanded"
    renderExplorer([rootRoute.path])

    const explanationPanel = within(screen.getByTestId("explanation-panel"))
    fireEvent.click(
      explanationPanel.getByRole("button", { name: "분할 화면으로 돌아가기" })
    )

    expect(panel.restoreSplit).toHaveBeenCalled()
    expect(
      screen.queryByRole("button", { name: "World Viewport 확장" })
    ).not.toBeInTheDocument()
  })
})
