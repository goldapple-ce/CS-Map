import type {
  Scene,
  SceneLightFlow,
  SceneLightFlowTraversal,
} from "@shared/content/types"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import type { LightFlowEdgeDirection } from "@/features/explorer/light-flow-render-context"
import {
  LIGHT_FLOW_EDGE_DURATION_MS,
  LIGHT_FLOW_NODE_DURATION_MS,
} from "@/features/explorer/light-flow-timing"

type PlaybackStatus = "idle" | "playing" | "completed"
type LightFlowPhase = "source" | "edge" | "target"

type UseLightFlowPlaybackOptions = {
  sceneId: string
  scene?: Scene
  lightFlows: readonly SceneLightFlow[]
  blocked: boolean
}

type EdgeEndpoints = { from: string; to: string }

/** stage가 참조하는 Edge의 출발 또는 도착 Node 집합을 만든다. */
function stageNodeIds(
  traversals: readonly SceneLightFlowTraversal[],
  endpoints: ReadonlyMap<string, EdgeEndpoints>,
  side: keyof EdgeEndpoints
) {
  const nodeIds = new Set<string>()
  for (const { edgeId, reversed } of traversals) {
    const endpoint = endpoints.get(edgeId)
    const endpointSide = reversed ? (side === "from" ? "to" : "from") : side
    if (endpoint) nodeIds.add(endpoint[endpointSide])
  }
  return nodeIds
}

/** 현재 Scene의 Light Flow 단계 재생과 Scene 이동 시 취소를 관리한다. */
export function useLightFlowPlayback({
  sceneId,
  scene,
  lightFlows,
  blocked,
}: UseLightFlowPlaybackOptions) {
  const autoEntrySceneRef = useRef<string | undefined>(undefined)
  const autoPlayPendingRef = useRef(false)
  const [status, setStatus] = useState<PlaybackStatus>("idle")
  const [playbackSceneId, setPlaybackSceneId] = useState<string>()
  const [activeFlowId, setActiveFlowId] = useState<string>()
  const [activeStageIndex, setActiveStageIndex] = useState<number>()
  const [phase, setPhase] = useState<LightFlowPhase>("source")
  const [runToken, setRunToken] = useState(0)
  const edgeEndpoints = useMemo(
    () =>
      new Map(
        (scene?.elements ?? []).flatMap((element) =>
          element.kind === "edge"
            ? [
                [
                  element.id,
                  {
                    from: element.fromElementId,
                    to: element.toElementId,
                  },
                ] as const,
              ]
            : []
        )
      ),
    [scene]
  )

  const sceneMatches = playbackSceneId === sceneId
  const resolvedStatus = sceneMatches ? status : "idle"
  const resolvedFlowId = sceneMatches ? activeFlowId : undefined
  const resolvedStageIndex = sceneMatches ? activeStageIndex : undefined
  const activeFlow = lightFlows.find((flow) => flow.id === resolvedFlowId)
  const activeStage =
    resolvedStageIndex === undefined
      ? undefined
      : activeFlow?.stages[resolvedStageIndex]
  const activeEdgeDirections = useMemo(() => {
    const directions = new Map<string, LightFlowEdgeDirection>()
    if (phase !== "edge" || !activeStage) return directions

    for (const { edgeId, reversed } of activeStage.traversals) {
      const direction = reversed ? "reverse" : "forward"
      const existing = directions.get(edgeId)
      directions.set(
        edgeId,
        existing && existing !== direction ? "both" : direction
      )
    }

    return directions
  }, [activeStage, phase])
  const activeNodeIds = useMemo(
    () =>
      phase === "edge" || !activeStage
        ? new Set<string>()
        : stageNodeIds(
            activeStage.traversals,
            edgeEndpoints,
            phase === "source" ? "from" : "to"
          ),
    [activeStage, edgeEndpoints, phase]
  )

  const cancel = useCallback(() => {
    setStatus("idle")
    setPlaybackSceneId(undefined)
    setActiveFlowId(undefined)
    setActiveStageIndex(undefined)
    setPhase("source")
  }, [])

  /** 선택한 Flow를 첫 단계부터 시작한다. */
  const startPlayback = useCallback(
    (flowId: string) => {
      if (blocked || resolvedStatus === "playing") return
      const flow = lightFlows.find((candidate) => candidate.id === flowId)
      if (!flow) return
      setPlaybackSceneId(sceneId)
      setActiveFlowId(flow.id)
      setActiveStageIndex(0)
      setPhase("source")
      setRunToken((current) => current + 1)
      setStatus("playing")
    },
    [blocked, lightFlows, resolvedStatus, sceneId]
  )

  /** 선택한 Flow를 첫 단계부터 재생하거나 완료된 Flow를 다시 재생한다. */
  const play = useCallback(
    (flowId: string) => {
      autoPlayPendingRef.current = false
      startPlayback(flowId)
    },
    [startPlayback]
  )

  /** Scene 진입마다 첫 번째 Flow의 자동 재생을 한 번 준비한다. */
  useEffect(() => {
    if (autoEntrySceneRef.current === sceneId) return
    autoEntrySceneRef.current = sceneId
    autoPlayPendingRef.current = true
  }, [sceneId])

  useEffect(() => {
    if (!blocked || resolvedStatus !== "playing") return
    const timeout = window.setTimeout(cancel, 0)
    return () => window.clearTimeout(timeout)
  }, [blocked, cancel, resolvedStatus])

  /** Camera 전환이 끝나면 준비된 첫 번째 Flow만 자동으로 시작한다. */
  useEffect(() => {
    const firstFlow = lightFlows[0]
    if (
      !autoPlayPendingRef.current ||
      blocked ||
      !firstFlow ||
      resolvedStatus === "playing"
    ) {
      return
    }
    const timeout = window.setTimeout(() => {
      if (!autoPlayPendingRef.current) return
      autoPlayPendingRef.current = false
      startPlayback(firstFlow.id)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [blocked, lightFlows, resolvedStatus, startPlayback])

  useEffect(() => {
    if (
      resolvedStatus !== "playing" ||
      !activeFlow ||
      resolvedStageIndex === undefined
    ) {
      return
    }
    let frame: number | undefined
    let timeout: number | undefined

    const advance = () => {
      if (phase === "source") {
        setPhase("edge")
        return
      }
      if (phase === "edge") {
        setPhase("target")
        return
      }

      const nextStageIndex = resolvedStageIndex + 1
      if (nextStageIndex < activeFlow.stages.length) {
        const currentTargets = stageNodeIds(
          activeFlow.stages[resolvedStageIndex].traversals,
          edgeEndpoints,
          "to"
        )
        const nextSources = stageNodeIds(
          activeFlow.stages[nextStageIndex].traversals,
          edgeEndpoints,
          "from"
        )
        const continuous =
          nextSources.size > 0 &&
          [...nextSources].every((nodeId) => currentTargets.has(nodeId))
        setActiveStageIndex(nextStageIndex)
        setPhase(continuous ? "edge" : "source")
        return
      }
      setStatus("completed")
      setActiveStageIndex(undefined)
      setPhase("source")
    }

    if (phase === "edge") {
      frame = requestAnimationFrame(() => {
        timeout = window.setTimeout(advance, LIGHT_FLOW_EDGE_DURATION_MS)
      })
    } else {
      timeout = window.setTimeout(advance, LIGHT_FLOW_NODE_DURATION_MS)
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (timeout !== undefined) window.clearTimeout(timeout)
    }
  }, [
    activeFlow,
    edgeEndpoints,
    phase,
    resolvedStageIndex,
    resolvedStatus,
    sceneId,
  ])

  return {
    status: resolvedStatus,
    activeFlowId: resolvedFlowId,
    activeStageIndex: resolvedStageIndex,
    activeStageCount: activeFlow?.stages.length,
    runToken,
    activeEdgeDirections,
    activeNodeIds,
    play,
    cancel,
  }
}
