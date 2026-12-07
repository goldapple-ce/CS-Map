import type { SceneEdgeElement } from "@shared/content/types"
import type { LayoutPoint } from "@shared/layout/scene-layout-contract"
import { useEffect, useRef } from "react"

import type { LightFlowEdgeDirection } from "@/features/explorer/light-flow-render-context"
import { LIGHT_FLOW_EDGE_DURATION_MS } from "@/features/explorer/light-flow-timing"

type SceneEdgeProps = {
  element: SceneEdgeElement
  points: readonly LayoutPoint[]
  contextual?: boolean
  lightFlowDirection?: LightFlowEdgeDirection
}

const LABEL_FONT_SIZE = 12
const LABEL_OUTLINE_WIDTH = 4

type LabelSide = NonNullable<SceneEdgeElement["labelSide"]>

const OPPOSITE_LABEL_SIDE: Record<LabelSide, LabelSide> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
}

function edgeMotionPath(points: readonly LayoutPoint[]) {
  return points
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ")
}

/** 동적으로 추가된 SMIL pulse를 현재 SVG 시간축에서 정확히 한 번 시작한다. */
function SceneEdgeLightPulse({ motionPath }: { motionPath: string }) {
  const animationRef = useRef<SVGAnimateMotionElement>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      animationRef.current?.beginElement()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <g>
      <circle
        r="6"
        fill="var(--primary)"
        stroke="var(--foreground)"
        strokeWidth="1"
      />
      <animateMotion
        ref={animationRef}
        begin="indefinite"
        dur={`${LIGHT_FLOW_EDGE_DURATION_MS}ms`}
        fill="freeze"
        path={motionPath}
        repeatCount="1"
      />
    </g>
  )
}

/** 두 방향의 Label이 공유할 선분 중점과 순방향 Label의 위치를 고른다. */
function labelPlacement(
  points: readonly LayoutPoint[],
  labelSide?: LabelSide
): LayoutPoint & { side: LabelSide } {
  const segments = points.slice(0, -1).map((start, index) => {
    const end = points[index + 1]
    const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
    return {
      start,
      end,
      horizontal,
      length: Math.hypot(end.x - start.x, end.y - start.y),
    }
  })
  const wantsHorizontal = labelSide === "top" || labelSide === "bottom"
  const matchingSegments = labelSide
    ? segments.filter(({ horizontal }) => horizontal === wantsHorizontal)
    : segments
  const candidates = matchingSegments.length > 0 ? matchingSegments : segments
  const segment = candidates.reduce((longest, candidate) =>
    candidate.length > longest.length ? candidate : longest
  )
  return {
    x: (segment.start.x + segment.end.x) / 2,
    y: (segment.start.y + segment.end.y) / 2,
    side: labelSide ?? (segment.horizontal ? "top" : "right"),
  }
}

function labelPosition(
  { x, y }: LayoutPoint,
  side: LabelSide,
  clearance: number
) {
  if (side === "top") {
    return { x, y: y - clearance, textAnchor: "middle" as const }
  }
  if (side === "bottom") {
    return { x, y: y + clearance, textAnchor: "middle" as const }
  }
  if (side === "left") {
    return { x: x - clearance, y, textAnchor: "end" as const }
  }
  return { x: x + clearance, y, textAnchor: "start" as const }
}

/** 직교 경로와 선택적 Label을 의미에 맞는 SVG Edge로 표시한다. */
export function SceneEdge({
  element,
  points,
  contextual = false,
  lightFlowDirection,
}: SceneEdgeProps) {
  if (points.length < 2) return null
  const { label, reverseLabel } = element
  const labelClearance = LABEL_FONT_SIZE / 2 + LABEL_OUTLINE_WIDTH / 2 + 6
  const description =
    label && reverseLabel ? `${label} / ${reverseLabel}` : label ?? reverseLabel
  const placement = description
    ? labelPlacement(points, element.labelSide)
    : undefined
  const labels = placement
    ? [
        { text: label, side: placement.side },
        { text: reverseLabel, side: OPPOSITE_LABEL_SIDE[placement.side] },
      ].flatMap(({ text, side }) =>
        text
          ? [{ text, side, ...labelPosition(placement, side, labelClearance) }]
          : []
      )
    : []
  const supporting = element.variant === "supporting"
  const returning = element.variant === "return"
  const secondary = supporting || returning
  const pointList = points.map(({ x, y }) => `${x},${y}`).join(" ")

  return (
    <g aria-label={description} role={description ? "img" : undefined}>
      <polyline
        points={pointList}
        fill="none"
        stroke={contextual ? "var(--muted-foreground)" : "var(--foreground)"}
        strokeWidth={contextual ? "1.2" : "1.75"}
        opacity={contextual ? "0.2" : secondary ? "0.58" : "0.72"}
        strokeDasharray={secondary ? "8 7" : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        markerStart={element.bidirectional ? "url(#scene-arrowhead)" : undefined}
        markerEnd="url(#scene-arrowhead)"
        vectorEffect={contextual ? "non-scaling-stroke" : undefined}
      />
      {lightFlowDirection ? (
        <g aria-hidden="true" data-light-flow-edge={element.id}>
          {lightFlowDirection !== "reverse" ? (
            <SceneEdgeLightPulse motionPath={edgeMotionPath(points)} />
          ) : null}
          {lightFlowDirection !== "forward" ? (
            <SceneEdgeLightPulse
              motionPath={edgeMotionPath([...points].reverse())}
            />
          ) : null}
        </g>
      ) : null}
      {description ? <title>{description}</title> : null}
      {labels.map(({ text, side, x, y, textAnchor }) => (
        <text
          key={side}
          x={x}
          y={y}
          textAnchor={textAnchor}
          dominantBaseline="middle"
          fill={
            contextual || secondary
              ? "var(--muted-foreground)"
              : "var(--foreground)"
          }
          stroke="var(--background)"
          strokeWidth={LABEL_OUTLINE_WIDTH}
          strokeLinejoin="round"
          paintOrder="stroke"
          opacity={contextual ? "0.35" : secondary ? "0.72" : "0.82"}
          aria-hidden="true"
          className="pointer-events-none text-xs select-none"
        >
          {text}
        </text>
      ))}
    </g>
  )
}
