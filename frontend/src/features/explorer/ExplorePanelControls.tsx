import { Button } from "@/components/ui/button"
import { Maximize2, Minimize2 } from "lucide-react"

type PanelExpandButtonProps = {
  panelLabel: string
  expanded: boolean
  onToggle: () => void
}

/** 각 Panel Header에서 단독 확장과 Split 복귀를 전환한다. */
export function PanelExpandButton({
  panelLabel,
  expanded,
  onToggle,
}: PanelExpandButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={expanded ? "분할 화면으로 돌아가기" : `${panelLabel} 확장`}
      onClick={onToggle}
    >
      {expanded ? (
        <Minimize2 aria-hidden="true" />
      ) : (
        <Maximize2 aria-hidden="true" />
      )}
    </Button>
  )
}
