import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '../i18n.js'
import { Icon } from './Icon.js'
import type { WorkbenchView } from '../app/contracts.js'

const usePanelLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** 详情共用同一份选中状态。是否遮挡列表由实际可见的返回按钮决定。 */
export function DetailRegion({ view, selectedId, editing, readerOpen, onClose, children }: {
  view: WorkbenchView
  selectedId?: string
  editing: boolean
  readerOpen: boolean
  onClose: () => void
  children: ReactNode
}): JSX.Element {
  const { t } = useI18n()
  const isTask = view === 'today' || view === 'calendar' || view === 'list'
  const active = editing || (view === 'knowledge' ? readerOpen : selectedId !== undefined)
  const region = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  usePanelLayout(() => {
    const panel = region.current
    const button = back.current
    const list = panel?.parentElement?.querySelector<HTMLElement>('.wb-nav')
    if (!panel || !list) return
    panel.scrollTop = 0
    if (!active || !button) { opener.current = null; return }
    const doc = panel.ownerDocument
    const origin = doc.activeElement
    // 二级详情会卸载刚点过的按钮，保留最初的列表入口。
    if (origin instanceof HTMLElement && list.contains(origin)) opener.current = origin
    else if (!list.contains(opener.current)) opener.current = null

    // 返回按钮由容器样式控制。切版或调整侧栏宽度时，分栏和抽屉共用这一处判断。
    const sync = () => {
      const drawer = button.getClientRects().length > 0
      if (view === 'knowledge') panel.toggleAttribute('data-reader-drawer', drawer)
      if (drawer && (list.contains(doc.activeElement) || doc.activeElement === doc.body)) button.focus({ preventScroll: true })
      list.inert = drawer
    }
    sync()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
    observer?.observe(button)
    if (!observer) window.addEventListener('resize', sync)
    return () => {
      panel.removeAttribute('data-reader-drawer')
      observer?.disconnect()
      if (!observer) window.removeEventListener('resize', sync)
      list.inert = false
    }
  }, [active, selectedId, view, editing])

  function close() {
    if (editing && !window.confirm(t('放弃未保存的更改？'))) return
    const source = opener.current
    const list = region.current?.parentElement?.querySelector<HTMLElement>('.wb-nav')
    if (list) list.inert = false
    onClose()
    const target = source?.isConnected && source.getClientRects().length ? source : list
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <>
      {active && <div className="wb-detail-shade" aria-hidden="true" onClick={close} />}
      <div ref={region} className="wb-detail" data-detail={active ? 'open' : 'closed'}
        role={view === 'knowledge' ? 'region' : undefined}
        aria-label={view === 'knowledge' ? t('阅读详情') : undefined}
        data-task-detail={isTask ? (active ? 'open' : 'empty') : undefined}
        onKeyDown={event => {
          if (event.key !== 'Escape' || event.defaultPrevented || !active || !back.current?.getClientRects().length) return
          if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable=true], [role=dialog]')) return
          event.stopPropagation()
          close()
        }}>
        {active && <button type="button" className="wb-btn wb-detail-back" ref={back} onClick={close}>
          <Icon name="back" />{t('返回列表')}
        </button>}
        {children}
      </div>
    </>
  )
}
