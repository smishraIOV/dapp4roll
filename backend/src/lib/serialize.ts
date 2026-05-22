export function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  return value
}

export function jsonStringify(obj: unknown): string {
  return JSON.stringify(obj, jsonReplacer)
}
