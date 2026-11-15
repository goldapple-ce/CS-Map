import { describe, expect, it } from "vitest"

import { previewNodeProjection } from "../../../../src/features/home/preview-node-projection"

describe("EnterGooglePreview Topic projection", () => {
  it("viewBox meet 정렬을 실제 Preview 화면 좌표와 scale로 변환한다", () => {
    expect(
      previewNodeProjection(
        { x: 10, y: 20, width: 200, height: 100 },
        { width: 400, height: 300 }
      )
    ).toEqual({
      originX: -20,
      originY: 10,
      scale: 2,
    })
  })

  it("측정 전에는 Topic을 화면 좌표로 투영하지 않는다", () => {
    expect(
      previewNodeProjection(
        { x: 10, y: 20, width: 200, height: 100 },
        { width: 0, height: 0 }
      )
    ).toBeUndefined()
  })
})
