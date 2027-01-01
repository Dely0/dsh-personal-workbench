/**
 * D17 / P3-1：任务页左侧列表视图（搜索 / 状态与优先级下拉 / 类型页签 / 排序与清空 / 归档切换 / 任务树 / 三种空态）。
 *
 * 本文件**不持有状态**：`model` 是 `hooks/useTaskListModel.ts` 的返回值，
 * 其余 props 都是入口已算好的只读快照或跨域回调（设计 §5：展示组件不拿跨域 setter、不自行调 HTTP）。
 */
import { ALL, TabBar } from '../components/TabBar.js'
import { MultiSelectDropdown, TaskTreeRows, type PendingMap } from '../components/TaskList.js'
import { Icon } from '../components/Icon.js'
import { isTaskFilterEmpty, type TaskSortKey } from '../taskFilterSort.js'
import type { UseTaskListModelResult } from '../hooks/useTaskListModel.js'
import type { Dict, Task } from '../viewTypes.js'
import { useI18n } from '../i18n.js'

export type TaskListViewProps = {
  focus?: boolean
  model: UseTaskListModelResult
  dictOf: (kind: string) => Dict[]
  dicts: Dict[]
  selectedId?: string
  pending?: PendingMap
  childrenOf?: (taskId: string) => readonly Task[] | undefined
  onOpen: (task: Task) => void
}

export function TaskListView({ focus = false, model, dictOf, dicts, selectedId, pending, childrenOf, onOpen }: TaskListViewProps): JSX.Element {
  const { t, count } = useI18n()
  const sortLabel = focus ? t('同级排序') : t('排序')
  const emptyFilter = isTaskFilterEmpty(model.filter)
  const archive = (
    <button type="button" className="wb-btn wb-task-archive" onClick={model.actions.toggleArchived}>
      {focus && <Icon name={model.archivedMode ? 'back' : 'archive'} />}
      {model.archivedMode ? t('返回任务') : t('查看归档')}
    </button>
  )
  // 新版点按即可多选，经典版仍使用 Ctrl/Cmd。两种布局共用同一个 TabBar 和选择集合。
  const types = (
    <TabBar
      tabs={model.typeTabs.map((tab) => (tab.code === ALL ? { ...tab, name: t('全部') } : tab))}
      selected={model.filter.typeCodes.length === 0 ? [ALL] : model.filter.typeCodes}
      onSelect={(code, multi) => model.actions.selectType(code, focus || multi)}
      ariaLabel={t('任务类型')}
    />
  )
  return (
    <div className={focus ? 'wb-task-focus' : undefined} onKeyDown={event => {
      if (!focus || event.key !== 'Escape' || model.openFilter === null) return
      event.stopPropagation()
      event.currentTarget.querySelector<HTMLButtonElement>('.wb-filter-dropdown:has(.wb-filter-menu) .wb-filter-trigger')?.focus()
      model.actions.setOpenFilter(null)
    }}>
      {focus && <div className="wb-task-heading">
        <h1>{model.archivedMode ? t('归档') : t('任务')}</h1>
        {archive}
      </div>}
      <div className="wb-task-tools">
        <div className="wb-task-filters">
          <input
            className="wb-task-field"
            aria-label={t('搜索标题 / 描述')}
            placeholder={t('搜索标题 / 描述')}
            value={model.filter.keyword}
            onChange={(e) => model.actions.patchFilter({ keyword: e.target.value })}
          />
          <div className="wb-filter-buttons">
            <MultiSelectDropdown
              label={t('状态')}
              options={dictOf('status')}
              selected={model.filter.statusCodes}
              open={model.openFilter === 'status'}
              onToggle={() => model.actions.toggleOpenFilter('status')}
              onClose={() => model.actions.setOpenFilter(null)}
              onChange={(codes) => model.actions.patchFilter({ statusCodes: codes })}
            />
            <MultiSelectDropdown
              label={t('优先级')}
              options={dictOf('priority')}
              selected={model.filter.priorityCodes}
              open={model.openFilter === 'priority'}
              onToggle={() => model.actions.toggleOpenFilter('priority')}
              onClose={() => model.actions.setOpenFilter(null)}
              onChange={(codes) => model.actions.patchFilter({ priorityCodes: codes })}
              alignRight
            />
          </div>
        </div>
        {!focus && types}
        <div className="wb-task-sort">
          <span className="wb-task-sort-label">{sortLabel}</span>
          <select
            className="wb-task-field"
            aria-label={sortLabel}
            value={model.sortKey}
            onChange={(e) => model.actions.setSortKey(e.target.value as TaskSortKey)}
          >
            <option value="dueAt">{t('截止时间')}</option>
            <option value="priority">{t('优先级')}</option>
            <option value="createdAt">{t('创建时间')}</option>
            <option value="title">{t('标题')}</option>
          </select>
          <button className="wb-btn" onClick={() => model.actions.toggleSortDir()} title={model.sortDir === 'asc' ? t('当前升序，点击切换为降序') : t('当前降序，点击切换为升序')}>
            {model.sortDir === 'asc' ? t('↑ 升序') : t('↓ 降序')}
          </button>
          {!focus && <span style={{ fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }}>{t('共 {n} 条', { n: model.matchCount + model.contextIds.size })}</span>}
          {!focus && <div style={{ flex: 1 }} />}
          <button type="button" className="wb-btn wb-task-clear" disabled={emptyFilter} onClick={model.actions.clearFilter}>
            {!focus && <Icon name="refresh" />}{focus ? t('清空筛选') : t('清空')}
          </button>
          {focus && model.canUndoClear && <button type="button" className="wb-btn wb-task-undo" onClick={model.actions.undoClear}>
            <Icon name="back" />{t('撤销清空')}
          </button>}
          {!focus && archive}
        </div>
      </div>
      {focus && <aside className="wb-task-types">
        <div className="wb-task-head">
          <h2>{t('任务类型')}</h2>
          <MultiSelectDropdown
            label={t('更多类型')}
            options={dictOf('type')}
            selected={model.filter.typeCodes}
            open={model.openFilter === 'type'}
            onToggle={() => model.actions.toggleOpenFilter('type')}
            onClose={() => model.actions.setOpenFilter(null)}
            onChange={(codes) => model.actions.patchFilter({ typeCodes: codes })}
          />
        </div>
        {types}
      </aside>}
      <div className="wb-list">
        {focus && <div className="wb-task-head">
          <h2>{t('任务清单')}</h2>
          <span className="wb-task-count" role="status">{t('匹配 {n} 项', { n: count(model.matchCount) })}</span>
        </div>}
        {focus && model.visibleTree.length > 0 && <div className="wb-task-columns" aria-hidden="true">
          <span>{t('任务标题')}</span><span>{t('优先级')}</span><span>{t('状态')}</span><span>{t('截止')}</span><span>{t('进度')}</span>
        </div>}
        <TaskTreeRows roots={model.visibleTree} depth={0} expanded={model.expanded} toggle={model.actions.toggleExpanded}
          dicts={dicts} onOpen={onOpen} selectedId={selectedId} contextIds={focus ? model.contextIds : undefined}
          pending={pending} childrenOf={childrenOf} />
        {model.archivedMode && model.sourceEmpty && <div className="wb-empty">{t('没有归档任务')}</div>}
        {!model.archivedMode && model.sourceEmpty && <div className="wb-empty">{t('还没有任务，点“快速录入”或“新建”开始')}</div>}
        {!emptyFilter && model.visibleTree.length === 0 && (!focus || !model.sourceEmpty) && <div className="wb-empty">{t('没有符合条件的任务，点“清空”恢复完整列表')}</div>}
      </div>
    </div>
  )
}
