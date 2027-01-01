import { useCallback, useEffect, useState } from 'react'

/** 首次按工作台实际宽度开合，用户选择后不再随窗口或版式变化重置。 */
export function useChartVisibility() {
  const [width, setWidth] = useState<number | null>(null)
  const [chosen, setChosen] = useState<boolean | null>(null)
  const [element, attach] = useState<HTMLElement | null>(null)
  const onExpandedChange = useCallback((value: boolean) => setChosen(value), [])
  useEffect(() => {
    if (!element || chosen !== null) return
    const measure = () => {
      const current = element.clientWidth
      if (current > 0) setWidth(current)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, chosen])
  return { attach, expanded: chosen ?? (width !== null && width > 600), onExpandedChange }
}
