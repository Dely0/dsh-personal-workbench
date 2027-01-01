import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { WorkbenchAppearance } from '../hooks/useWorkbenchAppearance.js'
import { useI18n } from '../i18n.js'
import { LAYOUT_PREFERENCE, SKIN_PREFERENCE, placeSkinPanel, skinKeyIndex, type WorkbenchSkin } from '../workbenchAppearance.js'
import { Icon } from './Icon.js'

const usePanelLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

// 不用 scrollIntoView，避免把工作台或宿主页面一起卷走。
function reveal(panel: HTMLElement, item: Element | null): void {
  if (!item || !panel.contains(item)) return
  const bounds = panel.getBoundingClientRect()
  const rect = item.getBoundingClientRect()
  if (rect.top < bounds.top + 6) panel.scrollTop -= bounds.top + 6 - rect.top
  else if (rect.bottom > bounds.bottom - 6) panel.scrollTop += rect.bottom - bounds.bottom + 6
}

function positionPanel(trigger: HTMLElement, panel: HTMLElement): void {
  const viewport = window.visualViewport
  const x = viewport?.offsetLeft ?? 0
  const y = viewport?.offsetTop ?? 0
  const bounds = {
    left: x, top: y, right: x + (viewport?.width ?? window.innerWidth),
    bottom: y + (viewport?.height ?? window.innerHeight),
  }
  const style = placeSkinPanel(
    trigger.getBoundingClientRect(), bounds, trigger.closest('.wb-app')?.getBoundingClientRect() ?? bounds,
    panel.scrollHeight + panel.offsetHeight - panel.clientHeight,
  )
  for (const key of Object.keys(style) as Array<keyof typeof style>) {
    const px = `${style[key]}px`
    if (panel.style[key] !== px) panel.style[key] = px
  }
  reveal(panel, panel.ownerDocument.activeElement)
}

/** 工具栏接手焦点时，行内编辑继续保留，只有正常离开输入框才提交。 */
export function movedToAppearance(next: EventTarget | null): boolean {
  return next instanceof Element && next.closest('.wb-appearance') !== null
}

export function AppearanceControls({ appearance }: { appearance: WorkbenchAppearance }): JSX.Element {
  const { t } = useI18n()
  const { layout, skin, issue } = appearance
  const names: Record<WorkbenchSkin, string> = {
    blue: t('雾蓝'), violet: t('鸢紫'), slate: t('石墨'),
    jade: t('青绿'), amber: t('琥珀'), rose: t('蔷薇'),
  }
  const label = t('换肤，当前为{skin}', { skin: names[skin] })
  const note = issue === 'read' ? t('无法读取本机偏好，仍可在本页切换。')
    : issue === 'save' ? t('保存失败，更改仅在本页生效。') : t('版式和配色会自动保存在本机。')
  const panelId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const options = useRef<Array<HTMLButtonElement | null>>([])
  const selected = SKIN_PREFERENCE.values.indexOf(skin)
  const [open, setOpen] = useState(false)
  const [focused, setFocused] = useState(selected)

  function close() {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  usePanelLayout(() => {
    const trigger = triggerRef.current
    const panel = panelRef.current
    if (!open || !trigger || !panel) return
    // 原生顶层避开标题区的裁剪，旧浏览器仍按 fixed 定位。
    panel.showPopover?.()
    const update = () => {
      if (!trigger.getClientRects().length) { setOpen(false); return }
      positionPanel(trigger, panel)
    }
    // 仅监听可能移动入口的祖先。滚动色卡列表时不强制拉回当前焦点。
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && event.target.contains(trigger)) update()
    }
    const outside = (event: Event) => {
      if (event.target instanceof Node && !trigger.contains(event.target) && !panel.contains(event.target)) {
        setOpen(false)
      }
    }
    update()
    options.current[selected]?.focus({ preventScroll: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(trigger)
    observer?.observe(panel)
    if (panel.firstElementChild) observer?.observe(panel.firstElementChild)
    const header = trigger.closest('.wb-h')
    if (header) observer?.observe(header)
    const viewport = window.visualViewport
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    return () => {
      observer?.disconnect()
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      if (panel.isConnected && panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover()
    }
  }, [open, selected])

  return (
    <div className="wb-appearance" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }}>
      <div className="wb-appearance-layout" role="group" aria-label={t('工作台布局')}>
        {LAYOUT_PREFERENCE.values.map(mode => (
          <button type="button" key={mode} aria-pressed={mode === layout} onClick={() => appearance.setLayout(mode)}>
            {mode === 'classic' ? t('经典版') : t('新版')}
          </button>
        ))}
      </div>
      <button ref={triggerRef} type="button" className="wb-skin-toggle" aria-expanded={open}
        aria-haspopup="dialog" aria-controls={panelId} aria-label={label} title={issue ? note : label}
        onClick={() => { setFocused(selected); setOpen(!open) }}>
        <span className="wb-skin-dot" aria-hidden="true" />
        <span className="wb-skin-label">{t('换肤')}</span><Icon name="chevron" size={13} />
      </button>
      {issue && <button type="button" className="wb-skin-issue" title={note} aria-label={`${note} ${t('重试')}`}
        onClick={() => { appearance.retry(); close() }}>
        <Icon name="refresh" size={14} />{issue === 'read' ? t('读取失败') : t('未保存')}
      </button>}
      <section ref={panelRef} id={panelId} className="wb-skin-panel" role="dialog" aria-label={t('选择皮肤')}
        {...{ popover: 'manual' }} hidden={!open} onFocus={event => reveal(event.currentTarget, event.target)}>
        <div>
          <div className="wb-skin-heading">
            <strong>{t('选择皮肤')}</strong>
            <button type="button" onClick={close} aria-label={t('关闭皮肤选择')}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="wb-skin-grid" role="group" aria-label={t('配色')}>
            {SKIN_PREFERENCE.values.map((key, index) => (
              <button type="button" className="wb-skin-option" key={key} aria-pressed={key === skin}
                ref={button => { options.current[index] = button }} tabIndex={index === focused ? 0 : -1}
                onKeyDown={event => {
                  const next = skinKeyIndex(index, event.key)
                  if (next === null) return
                  event.preventDefault()
                  event.stopPropagation()
                  setFocused(next)
                  options.current[next]?.focus({ preventScroll: true })
                }}
                onClick={() => { appearance.setSkin(key); close() }}>
                <span className="wb-skin-scene" data-wb-skin={key} aria-hidden="true" />
                {names[key]}
                {key === skin && <Icon name="check" size={18} />}
              </button>
            ))}
          </div>
          <div className="wb-skin-note" role="status">
            {note}
            {issue && <button type="button" onClick={() => { appearance.retry(); close() }}>{t('重试')}</button>}
          </div>
        </div>
      </section>
    </div>
  )
}
