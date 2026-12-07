import { useCallback, useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { ExplanationPanel } from "@/features/explanation/ExplanationPanel"
import type { ExplanationSelection } from "@/features/explanation/explanation-selection"
import {
  explanationBaseUrl,
  explanationSelectionUrl,
  parseExplanationHash,
} from "@/features/explanation/explanation-url"
import { contentRepository } from "@shared/content/content-repository"
import { SceneViewport } from "@/features/viewport/SceneViewport"
import { useSceneNavigation } from "./hooks/use-scene-navigation"
import { useExplanationPanel } from "./hooks/use-explanation-panel"
import { useReducedMotion } from "./hooks/use-reduce-motion"
import { PanelExpandButton } from "./ExplorePanelControls"

type ExplorerShellProps = {
  sceneId: string
}

const SIDE_BY_SIDE_QUERY = "(min-width: 64rem) and (orientation: landscape)"

function useSideBySidePanels() {
  const [sideBySide, setSideBySide] = useState(() =>
    typeof window.matchMedia === "function"
      ? window.matchMedia(SIDE_BY_SIDE_QUERY).matches
      : true
  )

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return

    const mediaQuery = window.matchMedia(SIDE_BY_SIDE_QUERY)
    const handleChange = (event: MediaQueryListEvent) => {
      setSideBySide(event.matches)
    }

    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [])

  return sideBySide
}

/** Route와 World Viewport, Explanation Panel의 탐색 상태를 조립한다. */
export function ExplorerShell({ sceneId }: ExplorerShellProps) {
  const panel = useExplanationPanel()
  const { revealExplanation } = panel
  const navigation = useSceneNavigation({ sceneId })
  const reducedMotion = useReducedMotion()
  const sideBySide = useSideBySidePanels()
  const location = useLocation()
  const navigate = useNavigate()
  const parsedHash = useMemo(
    () => parseExplanationHash(location.hash),
    [location.hash]
  )
  const selection: ExplanationSelection | undefined = useMemo(
    () =>
      parsedHash.kind === "selection"
        ? contentRepository.findExplanationTarget(
            sceneId,
            parsedHash.selectionId
          )
        : undefined,
    [parsedHash, sceneId]
  )
  const selectionKey = selection
    ? `${selection.sceneId}:${selection.kind === "topic" ? selection.elementId : selection.areaId}`
    : undefined
  const invalidHash =
    parsedHash.kind === "invalid" ||
    (parsedHash.kind === "selection" && !selection)

  useEffect(() => {
    if (!invalidHash) return
    const route = contentRepository.findSceneRoute(sceneId)
    if (!route) return
    navigate(explanationBaseUrl(route.path, location.search), { replace: true })
  }, [invalidHash, location.search, navigate, sceneId])

  useEffect(() => {
    if (selectionKey) revealExplanation()
  }, [revealExplanation, selectionKey])

  /** 선택한 Topic 설명을 열고 접혀 있던 Panel을 펼친다. */
  const selectTopic = useCallback(
    (ownerSceneId: string, elementId: string) => {
      const route = contentRepository.findSceneRoute(ownerSceneId)
      if (!route) return
      revealExplanation()
      navigate(
        explanationSelectionUrl(
          route.path,
          elementId,
          ownerSceneId === sceneId ? location.search : ""
        )
      )
    },
    [location.search, navigate, revealExplanation, sceneId]
  )
  /** 선택한 Area 설명을 열고 접혀 있던 Panel을 펼친다. */
  const selectArea = useCallback(
    (ownerSceneId: string, areaId: string) => {
      const route = contentRepository.findSceneRoute(ownerSceneId)
      if (!route) return
      revealExplanation()
      navigate(
        explanationSelectionUrl(
          route.path,
          areaId,
          ownerSceneId === sceneId ? location.search : ""
        )
      )
    },
    [location.search, navigate, revealExplanation, sceneId]
  )

  const clearSelection = useCallback(() => {
    const route = contentRepository.findSceneRoute(sceneId)
    if (!route) return
    navigate(explanationBaseUrl(route.path, location.search))
  }, [location.search, navigate, sceneId])
  const viewportExpanded = panel.mode === "viewport-expanded"
  const explanationExpanded = panel.mode === "explanation-expanded"
  const viewport = (
    <SceneViewport
      sceneId={sceneId}
      selectedSceneId={selection?.sceneId}
      selectedElementId={
        selection?.kind === "topic" ? selection.elementId : undefined
      }
      selectedAreaId={selection?.kind === "area" ? selection.areaId : undefined}
      navigationDisabled={navigation.navigationDisabled}
      reducedMotion={reducedMotion}
      headerActions={
        !explanationExpanded ? (
          <PanelExpandButton
            panelLabel="World Viewport"
            expanded={viewportExpanded}
            onToggle={
              viewportExpanded ? panel.restoreSplit : panel.expandViewport
            }
          />
        ) : undefined
      }
      onEnterScene={navigation.enterScene}
      onSelectTopic={selectTopic}
      onSelectArea={selectArea}
      onAnimationChange={navigation.handleAnimationChange}
    />
  )
  const explanation = (
    <ExplanationPanel
      sceneId={sceneId}
      selection={selection}
      scrollWithPage={!sideBySide}
      headerActions={
        !viewportExpanded ? (
          <PanelExpandButton
            panelLabel="설명 패널"
            expanded={explanationExpanded}
            onToggle={
              explanationExpanded ? panel.restoreSplit : panel.expandExplanation
            }
          />
        ) : undefined
      }
      onClearSelection={clearSelection}
    />
  )

  if (!sideBySide) {
    return (
      <div className={viewportExpanded ? "h-full" : undefined}>
        <div
          hidden={explanationExpanded}
          className={viewportExpanded ? "h-full" : "h-[60svh] min-h-72"}
        >
          {viewport}
        </div>
        <div
          hidden={viewportExpanded}
          className={explanationExpanded ? undefined : "border-t"}
        >
          {explanation}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="relative min-h-0 flex-1">
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel
            id="scene-viewport"
            panelRef={panel.viewportPanelRef}
            defaultSize={
              viewportExpanded ? "100%" : explanationExpanded ? "0%" : "62%"
            }
            minSize="36%"
            collapsible={panel.mode !== "split"}
            collapsedSize="0%"
          >
            {viewport}
          </ResizablePanel>

          <ResizableHandle
            withHandle={panel.mode === "split"}
            className={
              panel.mode !== "split"
                ? "pointer-events-none opacity-0"
                : undefined
            }
          />

          <ResizablePanel
            id="explanation-panel"
            panelRef={panel.explanationPanelRef}
            defaultSize={
              explanationExpanded ? "100%" : viewportExpanded ? "0%" : "38%"
            }
            minSize="26%"
            maxSize={panel.mode === "explanation-expanded" ? "100%" : "58%"}
            collapsible={panel.mode !== "split"}
            collapsedSize="0%"
            onResize={({ asPercentage }) => {
              panel.handleExplanationResize(asPercentage)
            }}
          >
            {explanation}
          </ResizablePanel>
        </ResizablePanelGroup>
      </main>
    </div>
  )
}
