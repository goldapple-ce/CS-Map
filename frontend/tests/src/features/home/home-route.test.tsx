// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { MemoryRouter } from "react-router-dom"

vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => (
    <span data-number-flow>{value}</span>
  ),
}))

import { HomeRoute } from "../../../../src/app/routes/HomeRoute"

afterEach(cleanup)

describe("HomeRoute", () => {
  it("대표 흐름과 독립 퀴즈 진입점을 한 화면에 표시한다", () => {
    const { container } = render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("heading", {
        name: "브라우저에 google.com을 입력하면 무슨 일이 발생할까요?",
      })
    ).toBeInTheDocument()
    expect(container.querySelectorAll("[data-number-flow]")).toHaveLength(2)
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.includes("개의 카드") === true &&
          element.textContent.includes("개의 질문이 있어요."),
        { selector: "p" }
      )
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", {
        name: "읽은 내용을 문제로 확인해보세요.",
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "전체 퀴즈 시작하기" })
    ).toHaveAttribute("href", "/quiz")
    expect(
      screen.getByText("아래 카드를 클릭하면, 설명을 볼 수 있어요")
    ).toBeInTheDocument()
  })
})
