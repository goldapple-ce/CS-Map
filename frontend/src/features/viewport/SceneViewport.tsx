import { cameraForGridScene } from "@/features/explorer/camera"
import { useSceneNavigation } from "@/features/explorer/hooks/use-scene-navigation"
import { LightFlowRenderProvider } from "@/features/explorer/light-flow-render-context"
import type { ReactNode } from "react"
import { useSceneWorld } from "./use-scene-world"
import { useViewportCamera } from "./use-viewport-camera"
import { WorldRenderer } from "../explorer/components/WorldRenderer"
import { SceneViewportHeader } from "./SceneViewportHeader"
import { ViewportBreadcrumb } from "./ViewportBreadcrumb"
import { LightFlowControls } from "./LightFlowControls"
import { useLightFlowPlayback } from "./use-light-flow-playback"

type SceneViewportProps = {
  sceneId: string
  selectedSceneId?: string
  selectedElementId?: string
  selectedAreaId?: string
  reducedMotion: boolean
  headerActions?: ReactNode
  onSelectTopic: (sceneId: string, elementId: string, label: string) => void
  onSelectArea: (sceneId: string, areaId: string, label: string) => void
}

/** Scene 경로를 불러오고 Camera·선택·전환 상태를 조립한다. */
export function SceneViewport({
  sceneId,
  selectedSceneId,
  selectedElementId,
  selectedAreaId,
  reducedMotion,
  headerActions,
  onSelectTopic,
  onSelectArea,
}: SceneViewportProps) {
  const navigation = useSceneNavigation({ sceneId })
  const world = useSceneWorld(sceneId)
  const positionedScene = world.layout.scenes.get(world.focusedSceneId)
  const focusedScene = positionedScene?.scene
  const {
    viewportRef,
    viewport,
    camera: cameraState,
    animating,
    settledSceneId,
  } = useViewportCamera({
    sceneId,
    positionedScene,
    reducedMotion,
    onAnimationChange: navigation.handleAnimationChange,
  })
  const navigationDisabled = navigation.navigationDisabled || animating
  const transitionFromSceneId =
    !reducedMotion && settledSceneId !== sceneId ? settledSceneId : undefined

  const rootPositioned = world.layout.scenes.get(world.layout.rootSceneId)
  const rootCamera = rootPositioned
    ? cameraForGridScene(rootPositioned.bounds, rootPositioned.scale, viewport)
    : undefined
  const relativeZoom = rootCamera
    ? Math.round((cameraState.scale / rootCamera.scale) * 100)
    : 100
  const sceneTitle = focusedScene?.title ?? "지식 공간 로딩"
  const lightFlows = focusedScene?.lightFlows ?? []
  const lightFlow = useLightFlowPlayback({
    sceneId: world.focusedSceneId,
    scene: focusedScene,
    lightFlows,
    blocked: navigationDisabled,
  })

  /** Camera 전환 중이 아닐 때 Child Scene 진입을 전달한다. */
  const enterScene = (targetSceneId: string) => {
    if (animating) return
    lightFlow.cancel()
    navigation.enterScene(targetSceneId)
  }

  return (
    <section
      aria-labelledby="scene-title"
      aria-busy={animating}
      className="flex size-full min-h-0 flex-col bg-muted/20"
    >
      <SceneViewportHeader
        title={sceneTitle}
        relativeZoom={relativeZoom}
        actions={headerActions}
      />

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex w-full shrink-0 justify-between gap-2 bg-background px-4 pt-4">
          <ViewportBreadcrumb />
          <LightFlowControls
            lightFlows={lightFlows}
            playing={lightFlow.status === "playing"}
            disabled={navigationDisabled}
            onPlay={lightFlow.play}
          />
        </div>
        <div ref={viewportRef} className="relative min-h-0 flex-1 overflow-clip">
          <LightFlowRenderProvider
            activeEdgeDirections={lightFlow.activeEdgeDirections}
            activeNodeIds={lightFlow.activeNodeIds}
            playbackKey={
              lightFlow.activeFlowId &&
              lightFlow.activeStageIndex !== undefined
                ? `${lightFlow.runToken}-${lightFlow.activeFlowId}-${lightFlow.activeStageIndex}`
                : undefined
            }
          >
            <WorldRenderer
              layout={world.layout}
              camera={cameraState}
              viewport={viewport}
              focusedSceneId={world.focusedSceneId}
              transitionFromSceneId={transitionFromSceneId}
              selectedSceneId={selectedSceneId}
              selectedElementId={selectedElementId}
              selectedAreaId={selectedAreaId}
              navigationDisabled={navigationDisabled}
              onEnterScene={enterScene}
              onSelectTopic={onSelectTopic}
              onSelectArea={onSelectArea}
            />
          </LightFlowRenderProvider>
        </div>
      </div>
    </section>
  )
}
