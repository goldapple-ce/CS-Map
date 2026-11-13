import { useCallback, useEffect, useRef, useState } from "react"
import { usePanelRef } from "react-resizable-panels"

export type PanelMode = "split" | "viewport-expanded" | "explanation-expanded"

/** Explorer의 분할 패널 상태와 사용자 명령을 관리한다. */
export function useExplanationPanel() {
  const viewportPanelRef = usePanelRef()
  const explanationPanelRef = usePanelRef()

  const splitExplanationSizeRef = useRef(38)
  const pendingFrameRef = useRef<number | undefined>(undefined)
  const [mode, setMode] = useState<PanelMode>("split")
  const modeRef = useRef<PanelMode>("split")

  const setPanelMode = useCallback((nextMode: PanelMode) => {
    modeRef.current = nextMode
    setMode(nextMode)
  }, [])

  const schedulePanelUpdate = useCallback((update: () => void) => {
    if (pendingFrameRef.current !== undefined) {
      cancelAnimationFrame(pendingFrameRef.current)
    }
    pendingFrameRef.current = requestAnimationFrame(() => {
      pendingFrameRef.current = undefined
      update()
    })
  }, [])

  useEffect(
    () => () => {
      if (pendingFrameRef.current !== undefined) {
        cancelAnimationFrame(pendingFrameRef.current)
      }
    },
    []
  )

  /** Split에서 사용자가 정한 Explanation 비율을 저장한다. */
  const handleExplanationResize = useCallback(
    (size: number) => {
      if (mode === "split" && size > 0) {
        splitExplanationSizeRef.current = size
      }
    },
    [mode]
  )

  /** Viewport만 남기고 Explanation Panel을 접는다. */
  const expandViewport = useCallback(() => {
    setPanelMode("viewport-expanded")
    viewportPanelRef.current?.expand()
    schedulePanelUpdate(() => explanationPanelRef.current?.collapse())
  }, [explanationPanelRef, schedulePanelUpdate, setPanelMode, viewportPanelRef])

  /** Explanation Panel만 남기고 Viewport를 접는다. */
  const expandExplanation = useCallback(() => {
    setPanelMode("explanation-expanded")
    explanationPanelRef.current?.expand()
    schedulePanelUpdate(() => viewportPanelRef.current?.collapse())
  }, [explanationPanelRef, schedulePanelUpdate, setPanelMode, viewportPanelRef])

  /** 저장한 비율로 두 Panel이 보이는 Split 상태를 복원한다. */
  const restoreSplit = useCallback(() => {
    const explanationSize = splitExplanationSizeRef.current
    setPanelMode("split")
    viewportPanelRef.current?.expand()
    explanationPanelRef.current?.expand()
    schedulePanelUpdate(() => {
      viewportPanelRef.current?.resize(`${100 - explanationSize}%`)
      explanationPanelRef.current?.resize(`${explanationSize}%`)
    })
  }, [explanationPanelRef, schedulePanelUpdate, setPanelMode, viewportPanelRef])

  /** 설명 선택 시 Viewport 확장 상태만 Split으로 되돌린다. */
  const revealExplanation = useCallback(() => {
    if (modeRef.current === "viewport-expanded") restoreSplit()
  }, [restoreSplit])

  return {
    viewportPanelRef,
    explanationPanelRef,
    mode,
    expandViewport,
    expandExplanation,
    restoreSplit,
    revealExplanation,
    handleExplanationResize,
  }
}
