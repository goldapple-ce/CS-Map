import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
} from "react"

export type LightFlowEdgeDirection = "forward" | "reverse" | "both"

type LightFlowRenderState = {
  activeEdgeDirections: ReadonlyMap<string, LightFlowEdgeDirection>
  activeNodeIds: ReadonlySet<string>
  playbackKey?: string
}

const EMPTY_IDS: ReadonlySet<string> = new Set()
const INACTIVE_LIGHT_FLOW: LightFlowRenderState = {
  activeEdgeDirections: new Map(),
  activeNodeIds: EMPTY_IDS,
}

const LightFlowRenderContext = createContext(INACTIVE_LIGHT_FLOW)

type LightFlowRenderProviderProps = LightFlowRenderState & {
  children: ReactNode
}

/** focused Scene의 Light Flow 표시 상태를 Renderer 하위에 공유한다. */
export function LightFlowRenderProvider({
  activeEdgeDirections,
  activeNodeIds,
  playbackKey,
  children,
}: LightFlowRenderProviderProps) {
  const value = useMemo(
    () => ({ activeEdgeDirections, activeNodeIds, playbackKey }),
    [activeEdgeDirections, activeNodeIds, playbackKey]
  )

  return (
    <LightFlowRenderContext.Provider value={value}>
      {children}
    </LightFlowRenderContext.Provider>
  )
}

/** Provider 밖에서는 모든 Light Flow 표시가 꺼진 안전한 기본 상태를 반환한다. */
// eslint-disable-next-line react-refresh/only-export-components
export function useLightFlowRender() {
  return useContext(LightFlowRenderContext)
}
