// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest"

import type { ReactNode } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"

const { viewportRef } = vi.hoisted(() => ({
  viewportRef: { current: null as HTMLDivElement | null },
}))

vi.mock("@/features/viewport/use-scene-world", () => ({
  useSceneWorld: () => ({
    focusedSceneId: "root",
    layout: {
      rootSceneId: "root",
      scenes: new Map([
        [
          "root",
          {
            bounds: { x: 0, y: 0, width: 1000, height: 600 },
            scale: 1,
            scene: {
              id: "root",
              title: "Root Scene",
              elements: [],
              lightFlows: [],
            },
          },
        ],
      ]),
    },
  }),
}))

vi.mock("@/features/viewport/use-viewport-camera", () => ({
  useViewportCamera: () => ({
    viewportRef,
    viewport: { width: 800, height: 480 },
    camera: { centerX: 500, centerY: 300, scale: 0.8 },
    animating: false,
  }),
}))

vi.mock("@/features/viewport/use-light-flow-playback", () => ({
  useLightFlowPlayback: () => ({
    activeEdgeIds: new Set<string>(),
    stageEdgeIds: new Set<string>(),
    phase: undefined,
    status: "idle",
    activeFlowId: undefined,
    activeStageIndex: undefined,
    runToken: 0,
    play: vi.fn(),
    cancel: vi.fn(),
  }),
}))

vi.mock("@/features/explorer/light-flow-render-context", () => ({
  LightFlowRenderProvider: ({ children }: { children: ReactNode }) => (
    <>{children}</>
  ),
}))

vi.mock("@/features/viewport/SceneViewportHeader", () => ({
  SceneViewportHeader: () => <div data-testid="viewport-header" />,
}))

vi.mock("@/features/viewport/ViewportBreadcrumb", () => ({
  ViewportBreadcrumb: () => <div data-testid="viewport-breadcrumb" />,
}))

vi.mock("@/features/viewport/LightFlowControls", () => ({
  LightFlowControls: () => <div data-testid="light-flow-controls" />,
}))

vi.mock("@/features/explorer/components/WorldRenderer", () => ({
  WorldRenderer: () => <div data-testid="world-renderer" />,
}))

import { SceneViewport } from "../../../../src/features/viewport/SceneViewport"

afterEach(() => {
  cleanup()
  viewportRef.current = null
})

describe("SceneViewport layout", () => {
  it("Controller와 Renderer 높이를 분리하고 Renderer 영역만 측정한다", () => {
    render(
      <MemoryRouter>
        <SceneViewport
          sceneId="root"
          reducedMotion={false}
          onSelectTopic={vi.fn()}
          onSelectArea={vi.fn()}
        />
      </MemoryRouter>
    )

    const controller = screen.getByTestId("viewport-breadcrumb").parentElement
    const renderer = screen.getByTestId("world-renderer")
    const rendererRegion = renderer.parentElement

    expect(controller).toHaveClass("shrink-0")
    expect(rendererRegion).toBe(viewportRef.current)
    expect(rendererRegion).toHaveClass("relative", "min-h-0", "flex-1")
    expect(controller?.parentElement).toHaveClass(
      "flex",
      "min-h-0",
      "flex-1",
      "flex-col"
    )
    expect(controller?.nextElementSibling).toBe(rendererRegion)
  })
})
