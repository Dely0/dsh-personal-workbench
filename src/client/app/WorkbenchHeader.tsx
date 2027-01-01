/** 两种布局共用导航和业务动作，选色与布局仅改变本页的外观。 */
import type { WorkbenchAssembly } from './assembly.js'
import { Icon } from '../components/Icon.js'
import { useI18n } from '../i18n.js'
import { ENTRY_LABEL_KEY } from '../entryContract.js'
import { AppearanceControls } from '../components/AppearanceControls.js'

export function WorkbenchHeader(props: WorkbenchAssembly): JSX.Element {
  const { t } = useI18n()
  const { busy } = props.busyApi
  const { setPendingOpen } = props.draftsApi.actions
  const { view } = props.nav
  const { setView } = props.nav.actions
  const { setShowSettings } = props.prefs.actions
  const { closePanel, collapseAll, forms, openQuickEntry, pendingCount } = props
  const label = t(ENTRY_LABEL_KEY)
  return (
    <div className="wb-h">
      <div className="wb-title"><Icon name="calendar" size={19} />{label}</div>
      <nav className="wb-segmented wb-primary-nav" aria-label={label}>
        <button className={`wb-seg ${view === 'today' ? 'on' : ''}`} aria-current={view === 'today' ? 'page' : undefined} onClick={() => setView('today')}><Icon name="today" />{t('今日')}</button>
        <button className={`wb-seg ${view === 'calendar' ? 'on' : ''}`} aria-current={view === 'calendar' ? 'page' : undefined} onClick={() => setView('calendar')}><Icon name="calendar" />{t('日历')}</button>
        <button className={`wb-seg ${view === 'list' ? 'on' : ''}`} aria-current={view === 'list' ? 'page' : undefined} onClick={() => setView('list')}><Icon name="list" />{t('任务')}</button>
        <button className={`wb-seg ${view === 'knowledge' ? 'on' : ''}`} aria-current={view === 'knowledge' ? 'page' : undefined} onClick={() => setView('knowledge')}><Icon name="book" />{t('知识库')}</button>
        <button className={`wb-seg ${view === 'ideas' ? 'on' : ''}`} aria-current={view === 'ideas' ? 'page' : undefined} onClick={() => setView('ideas')}><Icon name="idea" />{t('点子')}</button>
      </nav>
      <AppearanceControls appearance={props.appearance} />
      <div className="wb-header-actions">
        {pendingCount > 0 && (
          <button className="wb-pending-pill" aria-label={t('待处理 {n} 项', { n: pendingCount })} onClick={() => setPendingOpen(true)} title={t('待你处理的草稿与提醒')}>
            <Icon name="bell" size={13} /><span className="wb-label">{t('待处理')}</span> <span className="count">{pendingCount}</span>
          </button>
        )}
        <button className="wb-btn primary" aria-label={t('快速录入')} title={t('快速录入')} onClick={openQuickEntry} disabled={busy}><Icon name="sparkles" /><span className="wb-label">{t('快速录入')}</span></button>
        <button className="wb-btn" aria-label={t('新建')} title={t('新建')} onClick={() => forms.actions.toggleCreate()}><Icon name="plus" /><span className="wb-label">{t('新建')}</span></button>
        <button className="wb-btn" aria-label={t('设置')} title={t('设置')} onClick={() => setShowSettings((v) => !v)}><Icon name="settings" /><span className="wb-label">{t('设置')}</span></button>
        <button className="wb-btn" aria-label={t('收起全部')} title={t('收起全部')} onClick={collapseAll}><Icon name="list" /><span className="wb-label">{t('收起全部')}</span></button>
        <button className="wb-btn" aria-label={t('返回对话')} title={t('返回对话')} onClick={() => closePanel()}><Icon name="back" /><span className="wb-label">{t('返回对话')}</span></button>
      </div>
    </div>
  )
}
