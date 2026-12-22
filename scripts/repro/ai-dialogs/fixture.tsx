import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { WORKBENCH_CSS } from '../../../src/client/styles.js'
import { WorkbenchDialogs } from '../../../src/client/app/WorkbenchDialogs.js'
import { WorkbenchOverlays } from '../../../src/client/app/WorkbenchOverlays.js'
import { useWorkbenchAISessions } from '../../../src/client/hooks/useWorkbenchAISessions.js'
import { useWorkbenchQuickIntake } from '../../../src/client/hooks/useWorkbenchQuickIntake.js'
import { I18nProvider } from '../../../src/client/i18n.js'

// 此页面只连接本脚本提供的测试 HTTP 服务，所有会话和模型操作均留在内存。
const noop = () => {}
const log: any = { prompts: [], selections: [], opens: [], ready: false }
const groups = [{ id: 'test', name: '测试服务商', models: [
  { id: 'reasoning', name: '推理模型', reasoning: { defaultEffort: 'medium', efforts: [{ id: 'low', name: '低' }, { id: 'medium', name: '中' }, { id: 'high', name: '高' }] } },
  { id: 'plain', name: '普通模型' },
] }]
const directoryState = { current: { provider: 'test', model: 'reasoning', reasoningEffort: 'medium' }, status: 'ready', groups, failures: [], error: null }
const directory = { store: { getSnapshot: () => directoryState, subscribe: () => noop }, load: async () => directoryState, select: async (selection: any) => { log.selections.push(selection) } }
const session = { rename: async () => {}, prompt: async (parts: any) => { log.prompts.push(parts); return { ok: true } } }
const runtime: any = {
  sessions: { list: { getSnapshot: () => ({ ids: ['current'], current: 'current', byId: { current: { id: 'current', cwd: 'E:\\fixture', retainedBy: { mainView: 1 } } } }) },
    retain: () => ({ ready: Promise.resolve(), binding: { session }, release: noop }),
    retainInfo: () => ({ getSnapshot: () => ({ retainedBy: { mainView: 1 } }) }), open: (id: string) => log.opens.push(id),
  },
  workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'workspace', path: 'E:\\fixture' }] }) } },
  modelDirectories: { directoryFor: () => directory },
}
const task: any = { id: 'fixture-task', title: '整理本季度客户反馈，形成下一版产品改进清单', description: '汇总客户反馈并给出可验证的改进建议。', statusCode: 'todo', typeCode: 'work', priorityCode: 'normal', aiPolicyCode: 'execute', workspacePath: null, effectiveWorkspacePath: null }
const modalities = new Map([['test/reasoning', ['text', 'image']], ['test/plain', ['text']]])
function App() {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [settings, setSettings] = useState<any>({ defaultWorkspace: '', autoCreateTypeFolders: false, quickWorkspaceRecent: [], defaultEstimateMinutes: 30 })
  const quick = useWorkbenchQuickIntake({ runtime, settings, setSettings, detectWslHost: () => false, onError: setError })
  const ai = useWorkbenchAISessions({ runtime, closePanel: noop, settings, dicts: [], ideasAll: [], planPromptFor: () => ({ prompt: '测试计划', overflow: 0 } as any), todayPlan: null, pickedPlan: null, pendingDraft: null,
    clearQuickAttachments: quick.actions.clearQuickAttachments, closeIntake: quick.actions.closeIntake, isAlive: () => true, setError, setBusy,
    loadModelModalityTable: async () => modalities, aiSessionUsable: () => true, connectWorkspace: async () => 'new-session',
  })
  const props: any = {
    runtime, ai, quick, busyApi: { busy }, prefs: { settings }, forms: { showForm: false, editDraft: null, actions: {} },
    data: { selected: null, dicts: [], bootstrap: null, dictOf: () => [], actions: {} },
    day: { cursor: '2026-12-22', actions: {} }, dir: { dirPickerTarget: null, dirPickerPath: '', actions: {} },
    draftsApi: { allPendingDrafts: [], deferredDrafts: [], pendingDraft: null, pendingOpen: false, duplicatePrompt: null, actions: {} },
    feedback: { actions: { setError, pushToast: noop } }, remindersApi: { reminders: [], reminderModalOpen: false, actions: {} },
    ideas: { folderForm: null, actions: {} }, experts: { pickerPersonas: [], catalogLoading: false, catalogError: null, actions: {} },
    workspaceChoices: [], reparentCandidates: [], loadModelModalityTable: async () => modalities,
  }
  ;(window as any).fixture = {
    log, ai, quick, setError,
    open(mode: string) {
      setError(null)
      if (mode === 'clarify') { quick.actions.openIntake(); ai.actions.resetClarifyPicker() }
      else void ai.actions.startAISession(mode as any, ['execute', 'consult', 'breakdown', 'review'].includes(mode) ? task : null,
        mode === 'plan' ? '2026-12-22' : mode === 'report' ? 'day:2026-12-22' : '', [],
        mode === 'knowledge_doc' ? { fileLink: 'file:///fixture/source.md', content: '测试知识正文', name: 'source.md' } : undefined)
    },
  }
  log.ready = true
  return <><style>{WORKBENCH_CSS}</style><style>{'body{margin:0;font-family:Segoe UI,Microsoft Yahei,sans-serif;background:light-dark(#eef0f4,#111216);color:light-dark(#17191c,#eee)} .fixture-nav{padding:24px;display:flex;gap:12px} #fixture-error{padding:12px;color:#d44}'}</style>
    <nav className="fixture-nav"><button id="opener" onClick={() => (window as any).fixture.open('clarify')}>智能录入</button>{['execute', 'consult', 'breakdown', 'plan'].map((mode) => <button key={mode} onClick={() => (window as any).fixture.open(mode)}>{mode}</button>)}</nav>
    {error && <div id="fixture-error" role="alert">{error}</div>}
    <WorkbenchDialogs {...props} /><WorkbenchOverlays {...props} /></>
}
createRoot(document.getElementById('root')!).render(<I18nProvider locale="zh-CN"><App /></I18nProvider>)
