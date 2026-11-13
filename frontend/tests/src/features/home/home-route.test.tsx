// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { MemoryRouter } from "react-router-dom"

import { HomeRoute } from "../../../../src/app/routes/HomeRoute"

afterEach(cleanup)

describe("HomeRoute", () => {
  it("대표 흐름과 독립 퀴즈 진입점을 한 화면에 표시한다", () => {
    render(
      <MemoryRouter>
        <HomeRoute />
      </MemoryRouter>
    )

    expect(
      screen.getByRole("heading", {
        name: "브라우저에 google.com을 입력하면 무슨 일이 발생할까요?",
      })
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
