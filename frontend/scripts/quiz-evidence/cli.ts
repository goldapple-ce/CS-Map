export function argumentValues(argv: readonly string[]) {
  const values = new Map<string, string | true>()
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    if (!current?.startsWith("--"))
      throw new Error(`Unexpected argument: ${current}`)
    const key = current.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith("--")) values.set(key, true)
    else {
      values.set(key, next)
      index += 1
    }
  }
  return values
}

export function requiredArgument(
  values: ReadonlyMap<string, string | true>,
  key: string
) {
  const value = values.get(key)
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required --${key} value`)
  }
  return value
}
