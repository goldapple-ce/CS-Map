import type { LayoutBox } from "@shared/layout/scene-layout-contract"
import type { SceneNodeProjection } from "@/features/explorer/components/SceneNode"

export type PreviewSize = {
  width: number
  height: number
}

/** SVG viewBox의 meet 정렬과 같은 화면 좌표로 Home Topic을 투영한다. */
export function previewNodeProjection(
  bounds: LayoutBox,
  viewport: PreviewSize
): SceneNodeProjection | undefined {
  if (viewport.width <= 0 || viewport.height <= 0) return undefined

  const scale = Math.min(
    viewport.width / Math.max(bounds.width, 0.0001),
    viewport.height / Math.max(bounds.height, 0.0001)
  )
  const contentWidth = bounds.width * scale
  const contentHeight = bounds.height * scale

  return {
    originX: (viewport.width - contentWidth) / 2 - bounds.x * scale,
    originY: (viewport.height - contentHeight) / 2 - bounds.y * scale,
    scale,
  }
}
