/**
 * CLI 인자를 파싱하여 인자 이름과 값을 Map으로 반환한다.
 * 값이 없는 옵션은 true로 저장하고, 값이 있는 옵션은 문자열로 저장한다.
 */
export function argumentValues(argv: readonly string[]) {
  const values = new Map<string, string | true>()

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]

    // --로 시작하지 않는 인자는 허용하지 않음
    if (!current?.startsWith("--"))
      throw new Error(`Unexpected argument: ${current}`)

    // -- 접두사를 제거하여 인자 이름 추출
    const key = current.slice(2)
    const next = argv[index + 1]

    // 다음 인자가 없거나 다른 옵션이면 true로 저장
    if (!next || next.startsWith("--")) values.set(key, true)
    else {
      // 다음 인자를 현재 옵션의 값으로 저장
      values.set(key, next)

      // 값으로 사용한 인자는 다음 반복에서 건너뜀
      index += 1
    }
  }

  return values
}

/**
 * 지정된 필수 CLI 인자의 값을 조회한다.
 * 인자가 존재하지 않거나 값이 비어 있으면 예외를 발생시킨다.
 */
export function requiredArgument(
  values: ReadonlyMap<string, string | true>,
  key: string
) {
  const value = values.get(key)

  // 인자 값이 문자열이고 공백을 제외한 내용이 존재하는지 검증
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required --${key} value`)
  }

  return value
}
