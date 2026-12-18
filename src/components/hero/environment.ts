import { useEffect, useState } from 'react'

/** Data saver: Save-Data on the connection, or the prefers-reduced-data media query where supported. */
export function prefersReducedData(): boolean {
  if (typeof window === 'undefined') return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData) return true
  return window.matchMedia?.('(prefers-reduced-data: reduce)').matches ?? false
}

export function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}
