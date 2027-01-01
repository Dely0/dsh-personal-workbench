import { placePopover, type PopoverAnchor } from './popoverPlacement.js'

/** 版式和配色各自保存。只读失败时重读，用户做出选择后仅重试保存该选择。 */
export const LAYOUT_PREFERENCE = {
  key: 'dsh-personal-workbench.layout.v1',
  values: ['classic', 'focus'],
  fallback: 'classic',
} as const

export const SKIN_PREFERENCE = {
  key: 'dsh-personal-workbench.skin.v1',
  values: ['blue', 'violet', 'slate', 'jade', 'amber', 'rose'],
  fallback: 'blue',
} as const

export type WorkbenchLayout = typeof LAYOUT_PREFERENCE.values[number]
export type WorkbenchSkin = typeof SKIN_PREFERENCE.values[number]
export type PreferenceIssue = 'read' | 'save' | null

export interface Preference<T extends string> {
  readonly key: string
  readonly values: readonly T[]
  readonly fallback: T
}

export interface PreferenceState<T extends string> {
  readonly value: T
  readonly issue: PreferenceIssue
}

// 存储本身的 getter 也可能抛异常，所以只在 try 内通过工厂取用。
type OpenStorage = () => {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function readPreference<T extends string>(field: Preference<T>, open: OpenStorage): PreferenceState<T> {
  try {
    const raw = open().getItem(field.key)
    return { value: field.values.find(value => value === raw) ?? field.fallback, issue: null }
  } catch {
    return { value: field.fallback, issue: 'read' }
  }
}

export function writePreference<T extends string>(
  field: Preference<T>, value: NoInfer<T>, open: OpenStorage,
): PreferenceState<T> {
  if (!field.values.includes(value)) throw new RangeError(`Invalid ${field.key}`)
  try {
    const storage = open()
    if (storage.getItem(field.key) !== value) storage.setItem(field.key, value)
    return { value, issue: null }
  } catch {
    return { value, issue: 'save' }
  }
}

export function retryPreference<T extends string>(
  field: Preference<T>, current: PreferenceState<NoInfer<T>>, open: OpenStorage,
): PreferenceState<T> {
  if (current.issue === 'read') return readPreference(field, open)
  if (current.issue === 'save') return writePreference(field, current.value, open)
  return current
}

export const SKIN_COLUMNS = 3
export const SKIN_PANEL_WIDTH = 336

/** 限制在工作台与可视区的交集，右对齐入口，避免遮住侧栏和桌面标题栏。 */
export function placeSkinPanel(
  trigger: PopoverAnchor, viewport: PopoverAnchor, app: PopoverAnchor, height: number,
) {
  const left = Math.max(viewport.left, app.left)
  const top = Math.max(viewport.top, app.top)
  const pos = placePopover({
    anchor: {
      left: trigger.right - left - SKIN_PANEL_WIDTH, right: trigger.right - left,
      top: trigger.top - top, bottom: trigger.bottom - top,
    },
    menu: { width: SKIN_PANEL_WIDTH, height },
    viewport: {
      width: Math.min(viewport.right, app.right) - left,
      height: Math.min(viewport.bottom, app.bottom) - top,
    },
    prefer: 'bottom',
  })
  return { left: left + pos.left, top: top + pos.top, width: pos.width, maxHeight: pos.maxHeight }
}

// 按键只移动焦点，Enter 和空格保留给原生按钮。
export function skinKeyIndex(index: number, key: string): number | null {
  const count = SKIN_PREFERENCE.values.length
  switch (key) {
    case 'Home': return 0
    case 'End': return count - 1
    case 'ArrowRight': return (index + 1) % count
    case 'ArrowLeft': return (index + count - 1) % count
    case 'ArrowDown': return (index + SKIN_COLUMNS) % count
    case 'ArrowUp': return (index + count - SKIN_COLUMNS) % count
    default: return null
  }
}
