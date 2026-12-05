import { useEffect, useRef, useState } from 'react'

/**
 * Returns `value`, but while `throttle` is true it changes at most once every `ms` milliseconds.
 * When `throttle` turns false (paused, finished, reset) the latest value shows at once.
 * Used so the side panels redraw a few times a second during a run instead of on every tick.
 */
export function useThrottledValue<T>(value: T, throttle: boolean, ms: number): T {
  const [shown, setShown] = useState(value)
  const last = useRef(0)
  useEffect(() => {
    if (!throttle) return
    const wait = Math.max(0, last.current + ms - performance.now())
    const timer = setTimeout(() => {
      last.current = performance.now()
      setShown(value)
    }, wait)
    return () => clearTimeout(timer)
  }, [value, throttle, ms])
  return throttle ? shown : value
}
