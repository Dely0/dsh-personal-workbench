/**
 * D17 / P2：点子页左侧视图（页签 / 搜索 / AI 关联与新建按钮 / 文件夹网格 / 点子卡片网格 / 两种空态）。
 *
 * 本文件**不持有状态**：`model` 是 `hooks/useIdeas.ts` 的返回值。
 * 唯一例外是 `busy` 与 `startAISession` —— 它们属于 AI 会话域，拆前就直通入口，
 * 这里仍然只是**转发**（设计文档 §5：展示组件不拿跨域 setter、不自行调 HTTP）。
 */
import { Icon } from '../components/Icon.js'
import { IdeaCardGrid } from '../components/IdeaCardGrid.js'
import type { KnowledgeDictFn, StartAISessionFn } from '../hooks/useKnowledge.js'
import type { UseIdeasResult } from '../hooks/useIdeas.js'
import { useI18n } from '../i18n.js'

export type IdeasListViewProps = {
  focus?: boolean
  model: UseIdeasResult
  dictOf: KnowledgeDictFn
  busy: boolean
  startAISession: StartAISessionFn
}

export function IdeasListView({ model, focus = false, dictOf, busy, startAISession }: IdeasListViewProps): JSX.Element {
  const { t } = useI18n()
  const cards = focus || model.tab === 'unfiled' ? model.visibleCards : model.cardItems
  const picked = cards.filter(card => model.pickedIds.has(card.id))
  const candidates = picked.length >= 2 ? picked : cards
  const grid = (
    <IdeaCardGrid focus={focus}
      ideas={cards}
      dicts={dictOf('idea_kind')}
      selectedId={model.selectedIdea?.id}
      pickedIds={model.pickedIds}
      clusters={model.clusters.map((c) => ({ id: c.id, title: c.title }))}
      onOpen={(item) => model.actions.openIdeaById(item.id)}
      onTogglePick={(id) => model.togglePick(id)}
      onFileInto={(ideaId, clusterId) => model.actions.fileIdeaInto(ideaId, clusterId)}
      onCreateFolder={() => model.setFolderForm({ mode: 'create', id: null, title: '', summaryMd: '' })}
    />
  )
  const tools = (
    <>
      {candidates.length >= 2 && (
        <button className="wb-btn primary" disabled={busy} onClick={() => {
          void startAISession('idea_association', null, candidates.map(card => card.id).sort().join(','))
        }}>
          <Icon name="sparkles" />{picked.length >= 2 ? t('AI 关联（已选 {n}）', { n: picked.length }) : t('AI 自动关联')}
        </button>
      )}
      <button className="wb-btn" onClick={() => model.setFolderForm({ mode: 'create', id: null, title: '', summaryMd: '' })}><Icon name="folder" />{t('新建文件夹')}</button>
      <button className="wb-btn" onClick={() => { model.actions.startCreate() }}><Icon name="plus" />{t('记个点子')}</button>
    </>
  )
  if (focus) {
    const unfiled = model.tab === 'unfiled'
    const title = model.folder?.title ?? (unfiled ? t('未归类') : t('全部点子'))
    return (
      <section className="wb-ideas-focus">
        <header className="wb-shelf-heading"><h1>{t('点子')}</h1>{tools}</header>
        <div className="wb-shelf">
          <nav className="wb-folders" aria-label={t('文件夹')}>
            <button type="button" aria-pressed={!model.folder && !unfiled} onClick={() => model.setTab('ideas')}>
              <Icon name="idea" />{t('全部点子')}<span>{model.ideas.length}</span>
            </button>
            <button type="button" aria-pressed={unfiled} onClick={() => model.setTab('unfiled')}>
              <Icon name="list" />{t('未归类')}<span>{model.unfiledIdeas.length}</span>
            </button>
            <h2>{t('文件夹')}</h2>
            {model.clusters.map(folder => (
              <div key={folder.id} className="wb-shelf-folder">
                <button type="button" aria-pressed={model.folder?.id === folder.id} onClick={() => model.browseFolder(folder.id)}>
                  <Icon name="folder" />{folder.title}<span>{folder.ideas.length}</span>
                </button>
                <button type="button" className="wb-folder-info" aria-label={`${t('文件夹信息')} · ${folder.title}`} title={t('文件夹信息')}
                  onClick={() => model.actions.openCluster(folder)}>•••</button>
              </div>
            ))}
          </nav>
          <section className="wb-shelf-results">
            <div className="wb-shelf-search">
              <input className="wb-task-field" type="search" aria-label={t('搜索点子')} placeholder={t('搜索点子')}
                value={model.query} onChange={event => model.setQuery(event.target.value)} />
              <button type="button" className="wb-btn" disabled={!model.query} onClick={() => model.setQuery('')}>{t('清空搜索')}</button>
            </div>
            <h2>{title} <span>{cards.length}</span>{picked.length > 0 && <small>{t('已选 {n} 个', { n: picked.length })}</small>}</h2>
            {cards.length ? grid : (
              <div className="wb-empty">
                {model.query.trim() ? t('当前范围内没有匹配的点子') : model.folder ? t('所选文件夹为空')
                  : unfiled && model.ideas.length ? t('所有点子都已归类') : t('还没有点子')}
              </div>
            )}
          </section>
        </div>
      </section>
    )
  }
  return (
    <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="wb-segmented wb-sub-segmented">
                <button className={`wb-seg ${model.tab === 'ideas' ? 'on' : ''}`} onClick={() => model.setTab('ideas')}>{t('全部（{n}）', { n: model.ideas.length })}</button>
                <button className={`wb-seg ${model.tab === 'unfiled' ? 'on' : ''}`} onClick={() => model.setTab('unfiled')}>{t('未归类（{n}）', { n: model.unfiledIdeas.length })}</button>
                <button className={`wb-seg ${model.tab === 'clusters' ? 'on' : ''}`} onClick={() => model.setTab('clusters')}>{t('文件夹（{n}）', { n: model.clusters.length })}</button>
              </div>
              <input style={{ flex: 1, minWidth: 120, background: 'var(--dsw-alias-bg-base,#17171a)', border: '1px solid var(--wb-line, rgba(127,127,127,.26))', color: 'inherit', borderRadius: 8, padding: '7px 10px' }} placeholder={t('搜索点子或文件夹')} value={model.query} onChange={(e) => model.setQuery(e.target.value)} />
              {tools}
            </div>
            {model.tab === 'ideas' || model.tab === 'clusters' ? (
              <>
                {model.clusters.length > 0 && (
                  <>
                    <div className="wb-idea-crumb">
                      <b>{t('文件夹')}</b> · {t('{n} 个', { n: model.clusters.length })}
                      <span style={{ flex: 1 }} />
                      <span style={{ fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)' }}>{t('点开看成员；hover 可改名 / 删除')}</span>
                    </div>
                    <div className="wb-folder-grid">
                      {model.clusters.map((cluster) => (
                        <div key={cluster.id} className={`wb-folder ${model.selectedCluster?.id === cluster.id ? 'selected' : ''}`} onClick={() => model.actions.openCluster(cluster)}>
                          <div className="wb-folder-acts" onClick={(e) => e.stopPropagation()}>
                            <button className="wb-icon-btn" title={t('重命名')} onClick={() => model.setFolderForm({ mode: 'rename', id: cluster.id, title: cluster.title, summaryMd: cluster.summaryMd })}><Icon name="edit" size={13} /></button>
                            <button className="wb-icon-btn" title={t('删除文件夹（点子保留）')} onClick={() => model.actions.deleteFolder(cluster.id)}><Icon name="trash" size={13} /></button>
                          </div>
                          <div className="wb-folder-head">
                            <span className="wb-folder-ic"><Icon name="folder" size={13} /></span>
                            <h4>{cluster.title}</h4>
                            <span className="wb-folder-cnt">{cluster.ideas.length}</span>
                          </div>
                          <div className="wb-folder-mini">
                            {cluster.ideas.slice(0, 2).map((idea) => <span key={idea.id}>{idea.title}</span>)}
                            {cluster.ideas.length > 2 && <span className="more">{t('还有 {n} 个…', { n: cluster.ideas.length - 2 })}</span>}
                            {cluster.ideas.length === 0 && <span className="more">{t('空文件夹 · 可从下方点子归入')}</span>}
                          </div>
                        </div>
                      ))}
                      <div className="wb-folder new" onClick={() => model.setFolderForm({ mode: 'create', id: null, title: '', summaryMd: '' })}>{t('+ 新建空文件夹')}<br /><span style={{ fontSize: 11.5 }}>{t('也可以让 AI 自动关联')}</span></div>
                    </div>
                  </>
                )}
                <div className="wb-idea-crumb">
                  <b>{t('全部点子')}</b> · {t('{n} 个', { n: model.ideas.length })}
                  <span style={{ flex: 1 }} />
                  {model.pickedIds.size > 0 && <span style={{ fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)' }}>{t('已选 {n} 个', { n: model.pickedIds.size })}</span>}
                </div>
              </>
            ) : (
              <div className="wb-idea-crumb"><b>{t('未归类')}</b> · {t('{n} 个', { n: model.unfiledIdeas.length })}<span style={{ flex: 1 }} /></div>
            )}
            {model.tab !== 'clusters' && (
              <>
                {cards.length === 0 ? (
                  <div className="wb-empty" style={{ padding: '26px 18px' }}>
                    <div className="wb-empty-ic"><Icon name="idea" size={17} /></div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{model.ideas.length === 0 ? t('还没有点子') : t('所有点子都已归类')}</div>
                    <div style={{ fontSize: 12, opacity: .8, marginBottom: 12 }}>{model.ideas.length === 0 ? t('把一闪而过的灵感先记下来，之后可以 AI 找关联、头脑风暴') : t('新记的点子会先出现在这里')}</div>
                    <button className="wb-btn primary" onClick={() => { model.actions.startCreate() }}>{t('记个点子')}</button>
                  </div>
                ) : grid}
              </>
            )}
            {model.tab === 'clusters' && model.clusters.length === 0 && (
              <div className="wb-empty" style={{ padding: '26px 18px' }}>
                <div className="wb-empty-ic"><Icon name="folder" size={17} /></div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('还没有文件夹')}</div>
                <div style={{ fontSize: 12, opacity: .8, marginBottom: 12 }}>{t('先手动建一个，或者选中 2 个以上点子点「AI 关联」自动生成')}</div>
                <button className="wb-btn primary" onClick={() => model.setFolderForm({ mode: 'create', id: null, title: '', summaryMd: '' })}>{t('新建文件夹')}</button>
              </div>
            )}
    </>
  )
}
