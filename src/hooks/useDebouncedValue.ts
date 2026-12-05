import { useEffect, useState } from 'react'

/**
 * Returns `value` once it has stopped changing for `ms` milliseconds. The first non-null value
 * passes straight through, so nothing waits on first load.
 */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), settled === null ? 0 : ms)
    return () => clearTimeout(timer)
  }, [value, ms, settled])
  return settled
}
