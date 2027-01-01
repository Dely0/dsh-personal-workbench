/** 工作台主体保留同一套列表、详情和表单，布局切换仅改变呈现。 */
import type { WorkbenchAssembly } from './assembly.js'
import { SettingsModal } from '../components/SettingsModal.js'
import { DetailRegion } from '../components/DetailRegion.js'
import { readNotificationCtor, requestNotificationPermission, sendSystemNotification } from '../notificationCapability.js'
import { CalendarView } from '../views/CalendarView.js'
import { IdeasDetailPane } from '../views/IdeasDetailPane.js'
import { IdeasListView } from '../views/IdeasListView.js'
import { KnowledgeDetailPane } from '../views/KnowledgeDetailPane.js'
import { KnowledgeListView } from '../views/KnowledgeListView.js'
import { TaskDetailPane } from '../views/TaskDetailPane.js'
import { TaskListView } from '../views/TaskListView.js'
import { TodayPane } from '../views/TodayPane.js'

export function WorkbenchBody(props: WorkbenchAssembly): JSX.Element {
  const { openSessionInPanel, startAISession } = props.ai.actions
  const { busy } = props.busyApi
  const { bootstrap, childrenOf, dictOf, dicts, pendingMap, selected, taskKnowledge, tasks } = props.data
  const { archiveSelectedTask, completeTaskFromProgress, createSubtask, patchTask, restoreTask, saveProgress } = props.data.actions
  const { addingPlanTaskId, calMode, capacity, capacityEdit, capacityExpanded, cursor, dayPanel, monthGrid, picked, weekDays } = props.day
  const { addTaskToPlan, goToday, moveCalendar, setCalMode, setCapacityEdit, setCapacityExpanded, setPicked } = props.day.actions
  const { draftProblems } = props.draftsApi
  const { setDraftProblems } = props.draftsApi.actions
  const { pushToast, setError, setNotice } = props.feedback.actions
  const { editDraft, subtaskParent } = props.forms
  const { view } = props.nav
  const focus = props.appearance.layout === 'focus'
  const { setView } = props.nav.actions
  const { dictEditCode, dictError, dictForm, dictKind, recallLog, recallSessionOff, settings, settingsSaving, showSettings } = props.prefs
  const { deleteDictionaryEntry, loadRecallLog, recallSessionRestore, saveDictionaryEntry, saveIncludeOverdue, saveSettings, setDictEditCode, setDictError, setDictForm, setDictKind, setSettings, setShowSettings, toggleDictionaryEntry } = props.prefs.actions
  const { notifyPerm, reminderBusy, reminderChannel, reminderOptions, reminderPolicy } = props.remindersApi
  const { addTaskReminder, loadReminderChannel, resetReminderState, saveReminderPolicy, saveReminderTarget, sendReminderTest, setNotifyPerm, setReminderChannel, setReminderPolicy } = props.remindersApi.actions
  const { aiSessionUsable, dayPanelProps, detail, forms, ideas, knowledge, linkExistingSession, linkedSessionIds, now, openQuickEntry, openTask, openTaskById, runtime, saveDailyCapacity, sessionCandidates, sessionListSnapshot, taskList } = props
  const reading = focus && view === 'knowledge' ? knowledge.reading : knowledge.selected
  const editing = view === 'knowledge' ? knowledge.draft !== null
    : view === 'ideas' ? ideas.draft !== null
    : selected !== null && (editDraft !== null || subtaskParent?.id === selected.task.id)
  const detailId = view === 'knowledge' ? reading?.id : view === 'ideas'
    ? (ideas.selectedCluster?.id ?? ideas.selectedIdea?.id) : selected?.task.id
  function closeDetail() {
    if (view === 'knowledge') {
      knowledge.closeDraft()
      knowledge.closeReader()
    } else if (view === 'ideas') ideas.actions.closeDetail()
    else props.data.actions.clearSelectedTask()
  }
  return (
    <div className="wb-body">
        {draftProblems.length > 0 && (
          <div className="wb-draft-problems" role="alert">
            <h5>⚠️ 有 {draftProblems.length} 项没能创建（其余已正常入册）</h5>
            {draftProblems.map((p, i) => (
              <div key={i}>
                <b>{p.title === '' ? '(无标题)' : p.title}</b>：{p.reason}
                <span style={{ color: 'var(--dsw-alias-label-secondary)' }}>（{p.field} = {p.code}）</span>
              </div>
            ))}
            <div style={{ marginTop: 6, color: 'var(--dsw-alias-label-secondary)' }}>
              这些条目<b>没有被创建</b>。请让 AI 用合法 code 重新提交，或在界面上手动补建。
            </div>
            <button className="wb-btn" style={{ marginTop: 6 }} onClick={() => setDraftProblems([])}>知道了，关闭提示</button>
          </div>
        )}
        <div className="wb-nav" tabIndex={-1}>
      {showSettings && (
        <SettingsModal
          settings={settings}
          onSettingsChange={setSettings}
          onSaveSettings={saveSettings}
          saving={settingsSaving}
          notifyPermission={notifyPerm}
          /**
           * 请求授权（v1.15.7）：**先判支不支持**再请求。
           *
           * 旧写法直接 `Notification.requestPermission()`，rc.2 上不支持的客户端会抛
           * `TypeError`，而 `.then()` 后面没有 `.catch()` ⇒ 用户点完什么也看不到。
           * 现在失败一定变成一条可读提示（控制台也留痕），不再有"点了没反应的按钮"。
           */
          onRequestNotifyPermission={() => {
            void requestNotificationPermission(readNotificationCtor(globalThis)).then((result) => {
              setNotifyPerm(result.permission)
              if (result.ok) pushToast('桌面通知已开启', 'success')
              else pushToast(`通知授权未成功：${result.reason}`, 'error')
            })
          }}
          /**
           * 发送测试通知（v1.15.7）：失败**必须可观测**。
           *
           * 旧写法 `try { new Notification(…) } catch { ignore }` 把失败吞得干干净净，
           * 用户看到的就是"显示已开启但毫无反应"（本次 P0 的原始描述）。
           * 现在：成功给一条成功提示，失败把**宿主原话**带出来。
           * ⚠️ 成功的措辞只说"已交给浏览器"——系统级是否真的显示，网页侧读不到。
           */
          onSendTestNotification={() => {
            const sent = sendSystemNotification({
              NotificationCtor: readNotificationCtor(globalThis),
              title: 'dsh-personal-workbench 通知测试',
              body: '如果你看到这条系统通知，说明桌面提醒已正常工作。',
            })
            if (sent.ok) {
              pushToast('测试通知已交给浏览器；若没看到，请检查系统的通知/专注助手设置', 'success')
            } else {
              pushToast(`测试通知发送失败：${sent.reason}`, 'error')
            }
          }}
          reminderPolicy={reminderPolicy}
          onReminderPolicyChange={setReminderPolicy}
          onSaveReminderPolicy={saveReminderPolicy}
          reminderChannel={reminderChannel}
          reminderOptions={reminderOptions}
          reminderBusy={reminderBusy}
          onSelectTarget={(botId, targetId) => setReminderChannel((prev) => prev === null ? prev : { ...prev, botId, targetId })}
          onSaveTarget={saveReminderTarget}
          onRefreshChannel={loadReminderChannel}
          onSendTestMessage={sendReminderTest}
          dicts={dicts}
          dictKind={dictKind}
          onDictKindChange={setDictKind}
          dictForm={dictForm}
          onDictFormChange={setDictForm}
          dictEditCode={dictEditCode}
          onDictEditCodeChange={setDictEditCode}
          dictError={dictError}
          onDictErrorChange={setDictError}
          onSaveDictionary={saveDictionaryEntry}
          onToggleDictionary={toggleDictionaryEntry}
          onDeleteDictionary={deleteDictionaryEntry}
          recallLog={recallLog}
          onRefreshRecallLog={() => void loadRecallLog()}
          recallSessionOff={recallSessionOff}
          onRecallSessionOffChange={(sessionId, mode) => void recallSessionRestore(sessionId, mode)}
          /**
           * 专家域（P8）：整束下发（`useWorkbenchExperts` 的结果 + 待确认专家草稿）。
           *
           * 待确认草稿从**草稿域**里筛出来（`allPendingDrafts` 是服务端事实，含被本地
           * 屏蔽的那些）——「设置 → 角色库」里的"待确认草稿"区要看到全部，
           * 而不是"当前弹着的那一份"。这是跨域读取，不新增任何状态。
           */
          experts={props.experts}
          pendingExpertDrafts={props.draftsApi.allPendingDrafts.filter((draft) => draft.kindCode === 'expert')}
          /**
           * 「查看草稿」/「继续修改」都**先收设置弹窗**：
           * 草稿横幅是右下角的非模态浮卡，设置弹窗还在时它要么被挡在后面（同 z-index 时
           * 后渲染的弹窗赢），要么把会话切换挡在弹窗后面 —— 实测点「继续修改」后
           * `dsh.sessions.current` 已经切到生成会话，但用户仍停在设置页，看起来像没反应。
           */
          onOpenExpertDraft={(draft) => {
            setShowSettings(false)
            void props.draftsApi.actions.resumePendingDraft(draft)
          }}
          onEditExpertDraft={(draft) => {
            setShowSettings(false)
            props.draftsApi.actions.dismissDraft(draft)
            props.experts.actions.openGenerationSession(draft)
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
          {view === 'today' && (
            <TodayPane
              focus={focus}
              now={now}
              charts={props.chartVisibility}
              stats={bootstrap?.stats}
              capacity={capacity}
              capacityEdit={capacityEdit}
              dailyCapacityMinutes={settings.dailyCapacityMinutes}
              defaultEstimateMinutes={settings.defaultEstimateMinutes}
              includeOverdue={settings.dailyCapacityIncludeOverdue}
              capacityExpanded={capacityExpanded}
              onCapacityEditStart={() => setCapacityEdit(String(settings.dailyCapacityMinutes))}
              onCapacityEditChange={setCapacityEdit}
              onCapacityEditCommit={() => void saveDailyCapacity()}
              onCapacityEditCancel={() => setCapacityEdit(null)}
              onIncludeOverdueChange={(next) => void saveIncludeOverdue(next)}
              onCapacityExpandedChange={setCapacityExpanded}
              onAddToPlan={addTaskToPlan}
              addingTaskId={addingPlanTaskId}
              dayPanelProps={dayPanelProps}
              onQuickEntry={openQuickEntry}
              onNewTask={() => forms.actions.toggleCreate()}
            />
          )}
          {view === 'calendar' && (
            <CalendarView
              focus={focus}
              calMode={calMode}
              cursor={cursor}
              now={now}
              picked={picked}
              weekDays={weekDays}
              monthGrid={monthGrid}
              tasks={tasks}
              dayPanelProps={dayPanelProps}
              onMove={moveCalendar}
              onToday={goToday}
              onPick={setPicked}
              onCalModeChange={setCalMode}
              onStartPlanAISession={(d) => void startAISession('plan', null, d)}
              readOnly={dayPanel.readOnly}
              day={dayPanel.day}
            />
          )}

          {view === 'knowledge' && <KnowledgeListView focus={focus} model={knowledge} dictOf={dictOf} busy={busy} />}

          {view === 'ideas' && <IdeasListView focus={focus} model={ideas} dictOf={dictOf} busy={busy} startAISession={startAISession} />}

          {view === 'list' && <TaskListView focus={focus} model={taskList} dictOf={dictOf} dicts={dicts} selectedId={selected?.task.id} pending={pendingMap} childrenOf={childrenOf} onOpen={openTask} />}
        </div>

        <DetailRegion
          view={view}
          selectedId={detailId}
          editing={editing}
          readerOpen={view === 'knowledge' && knowledge.readerOpen}
          onClose={closeDetail}
        >
          {view === 'ideas'
            ? <IdeasDetailPane model={ideas} dictOf={dictOf} busy={busy} startAISession={startAISession} />
            : view === 'knowledge'
            ? <KnowledgeDetailPane model={knowledge} entry={reading} tasks={tasks} dictOf={dictOf} setError={setError} setNotice={setNotice} openTaskById={openTaskById} />
            : (
              <TaskDetailPane
                selected={selected}
                detail={detail}
                dicts={dicts}
                dictOf={dictOf}
                pendingMap={pendingMap}
                settings={settings}
                taskKnowledge={taskKnowledge}
                knowledge={knowledge}
                busy={busy}
                editing={editDraft !== null}
                onOpenEdit={forms.actions.openEdit}
                subtaskParent={subtaskParent}
                onAddSubtask={forms.actions.setSubtaskParent}
                onCancelSubtask={() => forms.actions.setSubtaskParent(null)}
                startAISession={startAISession}
                setNotice={setNotice}
                patchTask={patchTask}
                saveProgress={saveProgress}
                completeTaskFromProgress={completeTaskFromProgress}
                archiveSelectedTask={archiveSelectedTask}
                openTask={openTask}
                onRestoreTask={restoreTask}
                onCreateSubtask={createSubtask}
                setView={setView}
                isSessionUsable={(sessionId) => aiSessionUsable(runtime, sessionId)}
                sessionCandidates={sessionCandidates}
                sessionListSnapshot={sessionListSnapshot}
                linkedSessionIds={linkedSessionIds}
                linkExistingSession={linkExistingSession}
                openSessionInPanel={openSessionInPanel}
                addTaskReminder={addTaskReminder}
                resetReminderState={resetReminderState}
              />
            )}
        </DetailRegion>
    </div>
  )
}
