import { useState } from 'react'
import {
  LAYOUT_PREFERENCE, SKIN_PREFERENCE, readPreference, retryPreference, writePreference,
  type Preference, type PreferenceState,
} from '../workbenchAppearance.js'

function openStorage(): Storage {
  return window.localStorage
}

function usePreference<T extends string>(field: Preference<T>) {
  const [state, setState] = useState<PreferenceState<T>>(() => (
    typeof window === 'undefined' ? { value: field.fallback, issue: null } : readPreference(field, openStorage)
  ))
  // 写入只发生在用户操作时。首屏、重渲染、读取失败都不回写默认值。
  return {
    ...state,
    select: (value: T) => setState(writePreference(field, value, openStorage)),
    retry: () => setState(retryPreference(field, state, openStorage)),
  }
}

export function useWorkbenchAppearance() {
  const layout = usePreference(LAYOUT_PREFERENCE)
  const skin = usePreference(SKIN_PREFERENCE)
  return {
    layout: layout.value,
    skin: skin.value,
    setLayout: layout.select,
    setSkin: skin.select,
    issue: layout.issue === 'save' ? layout.issue : skin.issue ?? layout.issue,
    retry: () => { layout.retry(); skin.retry() },
  }
}

export type WorkbenchAppearance = ReturnType<typeof useWorkbenchAppearance>
