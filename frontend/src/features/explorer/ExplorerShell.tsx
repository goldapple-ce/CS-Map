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

const LANDSCAPE_QUERY = "(orientation: landscape)"

/** Browser content viewport 방향을 분할 Panel 방향으로 변환한다. */
function usePanelOrientation() {
  const [landscape, setLandscape] = useState(() =>
    typeof window.matchMedia === "function"
      ? window.matchMedia(LANDSCAPE_QUERY).matches
      : true
  )

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return

    const mediaQuery = window.matchMedia(LANDSCAPE_QUERY)
    const handleChange = (event: MediaQueryListEvent) => {
      setLandscape(event.matches)
    }

    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [])

  return landscape ? "horizontal" : "vertical"
}

/** Route와 World Viewport, Explanation Panel의 탐색 상태를 조립한다. */
export function ExplorerShell({ sceneId }: ExplorerShellProps) {
  const panel = useExplanationPanel()
  const { revealExplanation } = panel
  const navigation = useSceneNavigation({ sceneId })
  const reducedMotion = useReducedMotion()
  const panelOrientation = usePanelOrientation()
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
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <main className="relative min-h-0 flex-1">
        <ResizablePanelGroup orientation={panelOrientation}>
          <ResizablePanel
            id="scene-viewport"
            panelRef={panel.viewportPanelRef}
            defaultSize="62%"
            minSize="36%"
            collapsible={panel.mode !== "split"}
            collapsedSize="0%"
          >
            <SceneViewport
              sceneId={sceneId}
              selectedSceneId={selection?.sceneId}
              selectedElementId={
                selection?.kind === "topic" ? selection.elementId : undefined
              }
              selectedAreaId={
                selection?.kind === "area" ? selection.areaId : undefined
              }
              navigationDisabled={navigation.navigationDisabled}
              reducedMotion={reducedMotion}
              headerActions={
                panel.mode !== "explanation-expanded" ? (
                  <PanelExpandButton
                    panelLabel="World Viewport"
                    expanded={panel.mode === "viewport-expanded"}
                    onToggle={
                      panel.mode === "viewport-expanded"
                        ? panel.restoreSplit
                        : panel.expandViewport
                    }
                  />
                ) : undefined
              }
              onEnterScene={navigation.enterScene}
              onSelectTopic={selectTopic}
              onSelectArea={selectArea}
              onAnimationChange={navigation.handleAnimationChange}
            />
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
            defaultSize="38%"
            minSize="26%"
            maxSize={panel.mode === "explanation-expanded" ? "100%" : "58%"}
            collapsible={panel.mode !== "split"}
            collapsedSize="0%"
            onResize={({ asPercentage }) => {
              panel.handleExplanationResize(asPercentage)
            }}
          >
            <ExplanationPanel
              sceneId={sceneId}
              selection={selection}
              headerActions={
                panel.mode !== "viewport-expanded" ? (
                  <PanelExpandButton
                    panelLabel="설명 패널"
                    expanded={panel.mode === "explanation-expanded"}
                    onToggle={
                      panel.mode === "explanation-expanded"
                        ? panel.restoreSplit
                        : panel.expandExplanation
                    }
                  />
                ) : undefined
              }
              onClearSelection={clearSelection}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      </main>
    </div>
  )
}
