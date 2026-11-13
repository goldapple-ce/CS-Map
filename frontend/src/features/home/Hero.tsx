export function Hero() {
  return (
    <div className="flex flex-col items-center space-y-3 text-center">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
        {/* CS 지식을 <span className="text-primary">흐름으로</span> 이해하세요. */}
        흩어진 CS 지식을 <span className="text-primary">연결</span>하세요.
      </h1>
      <p className="text-base text-muted-foreground sm:text-lg lg:text-xl">
        하나의 질문에서 시작해, 연결된 개념을 카드로 탐색할 수 있어요.
      </p>
    </div>
  )
}
