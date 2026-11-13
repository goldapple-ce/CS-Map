import type { ReactNode } from "react"

/** 표시 방식에 맞는 Scene 제목과 확대 비율을 렌더링한다. */
export function SceneViewportHeader({
  title,
  relativeZoom,
  actions,
}: {
  title: string
  relativeZoom: number
  actions?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between border-b border-border px-5 py-3">
      <div className="flex min-w-0 flex-col">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          World viewport
        </p>
        <h1 id="scene-title" className="text-lg font-semibold">
          {title}
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <p className="text-xs text-muted-foreground">{relativeZoom}%</p>
        {actions}
      </div>
    </div>
  )
}
