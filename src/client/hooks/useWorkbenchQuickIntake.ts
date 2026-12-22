/** 智能录入的字段、工作区偏好和附件状态。附件生命周期由 useAIAttachments 统一管理。 */
import { useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { api } from '../api.js'
import { withSettingsFallback } from '../settingsFallback.js'
import type { QuickAttachmentDraft } from '../quickAttachments.js'
import { useAIAttachments } from './useAIAttachments.js'
import {
  decideQuickWorkspaceDefault, quickFollowFolderDefault,
  type QuickWorkspaceDefaultDecision, type QuickWorkspaceDefaultSource,
} from '../quickWorkspaceDefault.js'
import { forgetRecentWorkspace, mergeRecentWorkspaces, sameRecentWorkspaces } from '../../shared/quickWorkspaceRecent.js'
import type { WorkbenchRuntime } from '../viewTypes.js'
import type { WorkbenchSettings } from '../../shared/contracts.js'

export interface UseWorkbenchQuickIntakeInput {
  runtime: WorkbenchRuntime
  /** 设置域的当前值：默认工作区 / 最近手动选择 / 全局"建资料夹"开关都从这里读。 */
  settings: WorkbenchSettings
  /** 设置域的写口原语（`remember` / `forget` 两个写入点用；服务端回传值经 `withSettingsFallback`）。 */
  setSettings: Dispatch<SetStateAction<WorkbenchSettings>>
  /** 宿主平台探测（挂载在入口尾部的纯函数，注入以避免 hook ↔ 入口成环）。 */
  detectWslHost: (runtime: WorkbenchRuntime) => boolean
  onError: (message: string) => void
}

export interface UseWorkbenchQuickIntakeActions {
  /** 受控输入框：可留空、供 AI 拟定的任务标题。 */
  setQuickTitle: (value: string) => void
  /** 受控输入框：需求与目标。 */
  setQuickText: (value: string) => void
  /** 受控勾选：明确授权 AI 在任务草稿中附带子任务建议。 */
  setQuickIncludeSubtasks: (value: boolean) => void
  /** 受控勾选：在该工作区下建任务资料夹。 */
  setQuickFollowFolder: (value: boolean) => void
  /**
   * 打开「快速录入」——**本域那一半**：把工作区预填重置成稳定默认值、清空输入、弹窗打开。
   * 角色/技能选择器的复位属 AI 会话域，由装配层在同一次点击里拼上（见 `openQuickEntry`）。
   */
  openIntake: () => void
  /** 收起弹窗（右上角关闭 / 点遮罩）。**不清附件**：与下面的 `cancelIntake` 语义不同。 */
  closeIntake: () => void
  /** 「取消」：先清附件（含 object URL），再收起弹窗。 */
  cancelIntake: () => void
  /**
   * 用户在工作区输入框 / 「浏览…」弹窗里选定了一个目录 —— **唯一**的"用户输入"写点。
   *
   * 两处调用点（`WorkspacePicker.onChange` 与装配层的 `applyWorkspaceDir`）语义相同：
   * 写明"手动改过"并写入路径。收成一个动作是因为拆分前这两处各写了一遍两连 setState。
   */
  overrideWorkspace: (path: string) => void
  rememberQuickWorkspace: (path: string) => Promise<void>
  forgetQuickWorkspace: (path: string) => Promise<void>
  addQuickAttachments: (files: readonly File[]) => void
  removeQuickAttachment: (id: string) => void
  clearQuickAttachments: () => void
}

export interface UseWorkbenchQuickIntakeResult {
  showQuick: boolean
  quickTitle: string
  quickText: string
  quickIncludeSubtasks: boolean
  quickWorkspace: string
  quickWorkspaceTouched: boolean
  quickWorkspaceSource: QuickWorkspaceDefaultSource
  quickFollowFolder: boolean
  quickAttachments: QuickAttachmentDraft[]
  quickAttachmentsPending: number
  quickAttachmentNotice: string | null
  /** 隐藏的 `<input type="file">`（「添加附件」按钮点它）。 */
  quickImageInputRef: RefObject<HTMLInputElement>
  actions: UseWorkbenchQuickIntakeActions
}

export function useWorkbenchQuickIntake(input: UseWorkbenchQuickIntakeInput): UseWorkbenchQuickIntakeResult {
  // 注入回调/依赖在函数体第一行改回原名 —— 下面从入口搬过来的函数体因此逐字未改。
  const { runtime, settings, setSettings, detectWslHost, onError: setError } = input

  const [showQuick, setShowQuick] = useState(false)
  const [quickTitle, setQuickTitle] = useState('')
  const [quickText, setQuickText] = useState('')
  const [quickIncludeSubtasks, setQuickIncludeSubtasks] = useState(false)
  /**
   * 快速录入的工作区选择（v1.14.0）。
   * - `quickWorkspace`：用户最终采用的工作区路径（空 = 交给既有隐式逻辑）。
   * - `quickWorkspaceTouched`：用户是否动过它 —— 决定来源提示显示"默认值"还是"手动指定"。
   * - `quickFollowFolder`：勾选时在所选工作区下建**任务资料夹**（`<任务ID>-<标题片段>`）。
   *   v1.15.1 起不再按标题命名（改标题会留孤儿目录、同名任务会挤同一目录）。
   */
  const [quickWorkspace, setQuickWorkspace] = useState('')
  const [quickWorkspaceTouched, setQuickWorkspaceTouched] = useState(false)
  /**
   * 当前预填值是"从哪来的"（上次手动选择 / 系统默认 / 未设置）。
   *
   * 由 `decideQuickWorkspaceDefault()` 一次性给出，界面只负责显示 ——
   * 界面上再自己判一遍"这算不算继承"就是同一个语义两处实现（本次事故的形态）。
   */
  const [quickWorkspaceSource, setQuickWorkspaceSource] = useState<QuickWorkspaceDefaultSource>('unset')
  const [quickFollowFolder, setQuickFollowFolder] = useState(false)
  const attachmentState = useAIAttachments()
  const { attachments: quickAttachments, pending: quickAttachmentsPending, notice: quickAttachmentNotice, inputRef: quickImageInputRef } = attachmentState
  const addQuickAttachments = (files: readonly File[]): void => { void attachmentState.add(files) }
  const removeQuickAttachment = attachmentState.remove
  const clearQuickAttachments = attachmentState.clear

  /**
   * 把一份判定结果投影到工作区那几个状态上（预填路径 / 来源提示 / 是否手动改过 / 建资料夹默认勾选）。
   *
   * 抽出来是因为"打开弹窗"与"不再记住这个目录"都要做**同一件事** ——
   * 两处各写一遍就是本项目最大的 bug 类别（同一个语义两处实现）。
   * 建资料夹的判据走 `quickFollowFolderDefault()`，与判定模块同一处口径。
   */
  const applyDecision = (decided: QuickWorkspaceDefaultDecision, autoCreateTypeFolders: boolean): void => {
    setQuickWorkspace(decided.path)
    setQuickWorkspaceSource(decided.source)
    // 有默认值时显示来源提示；用户改过就切到"手动指定"
    setQuickWorkspaceTouched(false)
    setQuickFollowFolder(quickFollowFolderDefault(decided.path, autoCreateTypeFolders))
  }

  /**
   * 打开「快速录入」并把工作区选择**重置成稳定默认值**。
   *
   * ## ⚠️ 这里曾经被"最近执行过哪个任务"污染（v1.15.2 修）
   *
   * 原实现是 `const inherited = selected?.task.effectiveWorkspacePath ?? ''`，
   * 即**从当前选中的任务派生默认值**。而执行一个任务恰好会留下这个状态：
   * 「AI 执行」只在任务详情里 → 点它之前 `selected` 必然是被执行的任务；
   * `startAISession` 结尾的 `closePanel()` 只收起面板（React 树不卸载）→
   * `selected` 原样留着。于是"执行过任务 A（工作区 X）→ 打开快速录入"
   * 默认工作区就变成了 X（真机复现截图见 `_local-archive/quick-workspace-default/`）。
   *
   * 现在默认值**只**由用户偏好与系统配置决定（`decideQuickWorkspaceDefault`，
   * 纯函数、有判定表单测）：上次手动选过的目录 → 系统默认工作区 → 空。
   * 输入里没有任何任务/选中项，从类型上就再见不到这种污染。
   *
   * 每次打开都重算 —— 用户可能刚改过默认工作区、或刚手动选过别的目录。
   */
  const openIntake = (): void => {
    clearQuickAttachments()
    applyDecision(decideQuickWorkspaceDefault({
      recent: settings.quickWorkspaceRecent,
      defaultWorkspace: settings.defaultWorkspace,
      isWsl: detectWslHost(runtime),
    }), settings.autoCreateTypeFolders)
    setQuickTitle('')
    setQuickText('')
    setQuickIncludeSubtasks(false)
    setShowQuick(true)
  }

  /** 收起弹窗（不清附件）：右上角关闭与点遮罩走这里。 */
  const closeIntake = (): void => {
    setShowQuick(false)
  }

  /** 「取消」：连附件一起收掉（含 object URL 释放），再关闭。 */
  const cancelIntake = (): void => {
    clearQuickAttachments()
    setShowQuick(false)
  }

  /** 用户在输入框 / 「浏览…」里选定目录：写明"手动改过"并写入路径。 */
  const overrideWorkspace = (path: string): void => {
    setQuickWorkspaceTouched(true)
    setQuickWorkspace(path)
  }

  /**
   * 记住这次用过的工作区（写进设置，最新的排最前）。
   *
   * 合并口径在 `shared/quickWorkspaceRecent.ts`（置顶 + 去重 + 截断），**同一目录再选一次会挪到第一位**
   * —— 修前实现是"已存在就直接 return"，于是"我明明刚选过这个"却仍预填旧的第一条（审查 F5）。
   * 同值不写：算出来和当前完全一样就不发请求（避免无意义写盘与自激回路）。
   * 失败静默：这只是便利功能，不能因为它挡住"创建工作区"这个主流程。
   */
  const rememberQuickWorkspace = async (path: string): Promise<void> => {
    const next = mergeRecentWorkspaces(settings.quickWorkspaceRecent, path)
    if (sameRecentWorkspaces(settings.quickWorkspaceRecent, next)) return
    try {
      const res = await api<{ settings: WorkbenchSettings }>('/api/workbench/settings', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ quickWorkspaceRecent: next }),
      })
      setSettings(withSettingsFallback(res.settings))
    } catch { /* 记不住就算了，不影响主流程 */ }
  }

  /**
   * 「不再记住这个目录」——把当前预填（若来自"上次手动选择"）从最近列表里删掉。
   *
   * 为什么必须有（审查 F1）：这个列表是默认值的**唯一来源**，删不掉就意味着
   * "用户在设置里改了默认工作区也永远回不去"。删除后立刻用**服务端回传的权威设置**重算预填，
   * 走的还是同一个 `decideQuickWorkspaceDefault()`，不另写一套。
   *
   * ⚠️ 基准取**服务端当前值**而不是本地快照（fresh-eyes 复审 N1）：服务端是整表替换语义，
   * 拿"弹窗打开那一刻"的旧快照算整表，会把期间别的窗口刚记下的条目一起抹掉。
   * 这一步只把竞争窗口从"弹窗存活期间"缩到"这一两次请求之间"，**不是**并发安全的证明。
   */
  const forgetQuickWorkspace = async (path: string): Promise<void> => {
    try {
      const snapshot = await api<{ settings: WorkbenchSettings }>('/api/workbench/settings')
      const next = forgetRecentWorkspace(snapshot.settings.quickWorkspaceRecent, path)
      const res = await api<{ settings: WorkbenchSettings }>('/api/workbench/settings', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ quickWorkspaceRecent: next }),
      })
      setSettings(withSettingsFallback(res.settings))
      /**
       * 后置校验：服务端必须按**提交的整表**落库。
       *
       * 为什么值得写：这条链跨了服务端（旧版本是"合并"语义，会把删掉的又并回来），
       * 而"提交成功但记录还在"是**静默失败** —— 用户以为已经不再记住，下次打开它又回来了。
       * 换成可读错误至少能说清"重启 DSH 后生效"。
       *
       * 它证明的只是"我提交的表被照单落库"，**不覆盖**并发覆盖（那是 false negative 的边界，见复审 N1）。
       */
      if (!sameRecentWorkspaces(res.settings.quickWorkspaceRecent, next)) {
        setError('服务端没有按提交的列表落库：「最近手动选择」里那条记录仍在。宿主若还是旧版本，重启 DSH 后生效。')
      }
      applyDecision(decideQuickWorkspaceDefault({
        recent: res.settings.quickWorkspaceRecent,
        defaultWorkspace: res.settings.defaultWorkspace,
        isWsl: detectWslHost(runtime),
      }), res.settings.autoCreateTypeFolders)
    } catch (e) {
      // 失败必须可观测：否则用户以为已经不再记住，下次打开它又回来了
      setError(`不再记住「${path}」失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return {
    showQuick, quickTitle, quickText, quickIncludeSubtasks, quickWorkspace, quickWorkspaceTouched, quickWorkspaceSource,
    quickFollowFolder, quickAttachments, quickAttachmentsPending, quickAttachmentNotice, quickImageInputRef,
    actions: {
      setQuickTitle, setQuickText, setQuickIncludeSubtasks, setQuickFollowFolder,
      openIntake, closeIntake, cancelIntake, overrideWorkspace,
      rememberQuickWorkspace, forgetQuickWorkspace,
      addQuickAttachments, removeQuickAttachment, clearQuickAttachments,
    },
  }
}
