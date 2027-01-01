import { computeTodayCapacity, DEFAULT_ESTIMATE_MINUTES, type CapacityLedger } from './capacity.js'
import type { DailyPlanView } from './viewTypes.js'

/** 今日沿用已有账本。日历只需快照合计和诊断，不另做候选、优先级或任务状态判断。 */
export function planSummary(plan: DailyPlanView, planLedger?: CapacityLedger) {
  const ledger = planLedger ?? computeTodayCapacity({
    plan, tasks: [], now: new Date(`${plan.planDate}T00:00:00`),
    dailyCapacityMinutes: 0, defaultEstimateMinutes: DEFAULT_ESTIMATE_MINUTES, includeOverdue: false,
  })
  const diagnostics = [...new Set([...(plan.diagnostics ?? []), ...ledger.diagnostics])]
  return { ledger, diagnostics }
}

/** PATCH 按 taskId 找第一条。重复行保留快照且只读，整单编辑仍能逐条移除。 */
export function planRows<T extends { taskId: string }>(items: readonly T[]) {
  const seen = new Set<string>()
  return items.map((item, index) => {
    const duplicate = seen.has(item.taskId)
    seen.add(item.taskId)
    return { item, duplicate, key: duplicate ? `dup:${index}:${item.taskId}` : `task:${item.taskId}` }
  })
}

export const PLAN_APPEARANCE_CSS = `
/* 计划清单外观（第 4 阶段本地接入）。经典版保留既有结构，新版沿用样稿的清单层级。 */
.wb-plan > h4 { gap: 8px; flex-wrap: wrap; }
.wb-plan-open {
  flex: 0 1 auto; min-width: 0; padding: 0; border: 0; border-radius: 4px; background: none;
  color: var(--wb-ink-1, inherit); font: inherit; font-weight: 600; text-align: left; cursor: pointer;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wb-plan-open:hover { color: var(--wb-accent, #2E9B7B); text-decoration: underline; }
.wb-plan-open:focus-visible { outline: 2px solid var(--wb-accent, #2E9B7B); outline-offset: 2px; }
.wb-plan-focus {
  border: 1px solid var(--wb-line, rgba(127,127,127,.26)); border-left: 1px solid var(--wb-line, rgba(127,127,127,.26));
  border-radius: 16px; padding: 13px 16px; background: var(--wb-surface, transparent);
  box-shadow: var(--wb-sh-1, 0 1px 2px rgba(0,0,0,.05)); max-width: 100%; min-width: 0;
}
.wb-plan-focus .wb-plan-item {
  flex-wrap: wrap; gap: 6px 8px; margin: 0; padding: 9px 2px; min-width: 0;
  border-top: 1px solid var(--wb-line-soft, rgba(127,127,127,.15));
}
.wb-plan-focus .wb-plan-scroll { min-width: 0; }
.wb-plan-focus .wb-plan-item:first-child { border-top: 0; }
.wb-plan-focus .wb-plan-item:hover { background: color-mix(in srgb, var(--wb-ink-1, #888) 4%, transparent); }
.wb-plan-focus .wb-plan-num {
  width: 22px; height: 22px; margin-right: 2px; border: 0; background: transparent;
  color: var(--wb-ink-3, #888); font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums;
}
.wb-plan-focus .wb-plan-item b, .wb-plan-focus .wb-plan-open { flex: 0 1 auto; font-size: 14px; font-weight: 580; }
.wb-plan-focus .wb-plan-note { font-size: 12px; color: var(--wb-ink-3, #888); }
.wb-plan-tag {
  flex: none; padding: 1px 7px; border: 1px solid var(--wb-line-soft, rgba(127,127,127,.18));
  border-radius: 999px; font-size: 11px; line-height: 1.55; white-space: nowrap;
  color: var(--wb-ink-2, #a9a9ad); background: var(--wb-sunk, transparent);
}
.wb-plan-priority[data-priority='p0'] { color: var(--wb-danger, #aa302a); border-color: color-mix(in srgb, var(--wb-danger, #aa302a) 45%, transparent); background: color-mix(in srgb, var(--wb-p0, #ec725b) 14%, var(--wb-surface, transparent)); }
.wb-plan-priority[data-priority='p1'] { color: var(--wb-warn, #9f4716); border-color: color-mix(in srgb, var(--wb-warn, #9f4716) 45%, transparent); background: color-mix(in srgb, var(--wb-p1, #efb44d) 14%, var(--wb-surface, transparent)); }
.wb-plan-priority[data-priority='p2'] { color: var(--wb-ok, #086952); border-color: color-mix(in srgb, var(--wb-ok, #086952) 45%, transparent); background: color-mix(in srgb, var(--wb-p2, #269e84) 14%, var(--wb-surface, transparent)); }
.wb-plan-priority[data-priority='p3'] { color: var(--wb-ink-2, #47566b); border-color: var(--wb-line-soft, rgba(127,127,127,.18)); background: var(--wb-sunk, transparent); }
.wb-plan-status { color: var(--wb-ink-2, #47566b); border-color: var(--wb-line-soft, rgba(127,127,127,.18)); background: var(--wb-sunk, transparent); }
.wb-plan-focus .wb-plan-minutes { border-radius: 999px; font-size: 11.5px; }
.wb-plan-focus .wb-plan-item-actions { margin-left: auto; flex-wrap: wrap; justify-content: flex-end; }
.wb-plan-dup { opacity: .68; }
.wb-plan-dup b { font-weight: 500; }
.wb-plan-repeat { flex: 0 1 auto !important; color: var(--wb-warn, #d9a03f) !important; margin-left: 0; white-space: nowrap; }
.wb-plan-focus .wb-plan-footer { margin-top: 12px; gap: 6px 8px; }
.wb-plan-focus .wb-plan-footer > span:first-child { min-width: 0; overflow-wrap: anywhere; }
.wb-plan-edit-row { flex-wrap: wrap; gap: 6px; }
.wb-plan-edit-row .wb-plan-edit-title { flex: 1 1 120px; }
.wb-plan-edit-row .wb-plan-edit-minutes { box-sizing: border-box; width: 76px; max-width: 100%; }
.wb-plan-edit-row .wb-plan-edit-note { flex: 1 1 110px; min-width: 0; max-width: 100%; box-sizing: border-box; }
.wb-plan-edit-row .wb-plan-edit-actions { flex: 1 1 auto; flex-wrap: wrap; justify-content: flex-end; }
.wb-plan-edit-row .wb-plan-repeat { white-space: normal; flex: 1 1 100%; }
.wb-plan-focus .wb-plan-edit-row .wb-btn { min-height: 28px; padding: 3px 8px; }
.wb-plan-unreadable { border-color: color-mix(in srgb, var(--wb-danger, #d9534f) 46%, transparent); }
.wb-plan-unreadable [role='alert'] { color: var(--wb-ink-2, inherit); }
@container wb-today (max-width: 600px) {
  .wb-plan-focus { padding: 11px 12px; }
  .wb-plan-focus .wb-plan-tag { font-size: 10.5px; padding: 1px 6px; }
  .wb-plan-focus .wb-plan-item { padding: 8px 0; gap: 5px 6px; }
  .wb-plan-focus .wb-plan-item-actions { margin-left: 0; }
  .wb-plan-edit-row .wb-plan-edit-actions { flex: 1 1 100%; justify-content: flex-start; }
}
@media (max-width: 420px) {
  .wb-plan-focus { padding: 11px 12px; }
  .wb-plan-focus .wb-plan-tag { font-size: 10.5px; padding: 1px 6px; }
  .wb-plan-focus .wb-plan-item { padding: 8px 0; gap: 5px 6px; }
  .wb-plan-focus .wb-plan-item-actions { margin-left: 0; }
  .wb-plan-edit-row .wb-plan-edit-title { flex-basis: 100px; }
  .wb-plan-edit-row .wb-plan-edit-minutes { flex: 0 0 68px; width: 68px; }
  .wb-plan-edit-row .wb-plan-edit-note { flex: 1 1 92px; }
  .wb-plan-edit-row .wb-plan-edit-actions { flex: 1 1 100%; justify-content: flex-start; }
}
/* 复用同一行的编辑和业务动作，宽度按清单所在列计算。 */
.wb-plan-name { display:contents; }
.wb-plan-columns { display:none; }
.wb-plan-help { display:inline-grid; place-items:center; width:15px; height:15px; margin-left:4px; border-radius:50%; background:var(--wb-sunk); }
.wb-plan-focus .wb-plan-name { display:grid; justify-items:start; gap:3px; min-width:0; }
.wb-plan-focus .wb-plan-name > * { min-width:0; max-width:100%; margin-left:0; }
.wb-plan-focus .wb-plan-name .wb-plan-open { line-height:1.55; white-space:normal; overflow-wrap:anywhere; }
.wb-plan-focus .wb-plan-comment { margin:0; line-height:1.5; }
.wb-plan-focus .wb-plan-effort-done { color:var(--wb-ok); }
.wb-plan-focus .wb-plan-item.closed, .wb-plan-focus .wb-plan-dup { opacity:1; color:var(--wb-ink-3); }
.wb-plan-focus .wb-plan-act { font-size:12px; min-height:28px; padding:3px 7px; border-color:var(--wb-line); background:var(--wb-surface); }
.wb-plan-focus .wb-plan-act:hover { background:var(--wb-sunk); }
.wb-plan-focus .wb-plan-minutes { font-size:12px; color:var(--wb-ink-1); padding:4px 7px; border:1px solid transparent; background:none; }
.wb-plan-focus .wb-plan-minutes:hover { color:var(--wb-accent); background:var(--wb-accent-soft); }
.wb-plan-focus .wb-plan-item-actions { gap:5px; }
.wb-plan-focus .wb-plan-tag { font-size:12px; border-radius:6px; border-color:transparent; font-weight:500; }
.wb-plan-focus .wb-plan-status { background:none; padding-inline:0; }
.wb-plan-focus .wb-plan-status::before { content:''; display:inline-block; width:6px; height:6px; background:var(--wb-series); border-radius:100%; margin:0 5px 2px 0; }
.wb-plan-focus .wb-plan-tools .wb-btn.primary { background:var(--wb-accent-soft); color:var(--wb-accent); border:0; }
.wb-app .wb-plan-focus h4 { font-size:15px; margin-bottom:0; padding-bottom:12px; }
.wb-plan-focus .wb-plan-footer { margin-top:0; padding-top:12px; }
@container wb-tasks (min-width:700px) {
  .wb-plan-columns, .wb-plan-focus [data-plan-row=view] {
    display:grid; grid-template-columns:34px minmax(0,1fr) 59px 66px 86px minmax(244px,auto);
    align-items:center; justify-items:start; gap:6px; padding:10px 4px; min-height:68px;
  }
  .wb-plan-columns { display:grid; border-bottom:1px solid var(--wb-line-soft); background:var(--wb-sunk); min-height:36px; padding-block:6px; font-size:12px; color:var(--wb-ink-3); }
  .wb-plan-columns > :first-child, .wb-plan-focus .wb-plan-num, .wb-plan-columns > :last-child { justify-self:center; }
  .wb-plan-focus [data-plan-row=view] .wb-plan-num { grid-column:1; margin:0; }
  .wb-plan-focus .wb-plan-name { grid-column:2; width:100%; }
  .wb-plan-focus .wb-plan-priority { grid-column:3; }
  .wb-plan-focus .wb-plan-status { grid-column:4; }
  .wb-plan-focus :is(.wb-plan-minutes,.wb-plan-minutes-static,.wb-plan-minutes-input) { grid-column:5; margin:0; }
  .wb-plan-focus .wb-plan-item-actions { grid-column:6; }
  .wb-plan-focus .wb-plan-progress-hint { grid-column:2/-1; justify-self:end; }
}
@container wb-tasks (max-width:699px) {
  .wb-plan-focus [data-plan-row=view] { display:grid; grid-template-columns:21px auto auto 1fr; gap:6px; align-items:center; justify-items:start; padding:12px 0; }
  .wb-plan-focus .wb-plan-name { grid-column:2/-1; width:100%; }
  .wb-plan-focus .wb-plan-priority { grid-column:2; }
  .wb-plan-focus .wb-plan-status { grid-column:3; }
  .wb-plan-focus :is(.wb-plan-minutes,.wb-plan-minutes-static,.wb-plan-minutes-input) { grid-column:4; margin:0; justify-self:end; }
  .wb-plan-focus .wb-plan-item-actions, .wb-plan-focus .wb-plan-progress-hint { grid-column:2/-1; justify-content:flex-start; margin-left:0; }
  .wb-plan-focus .wb-plan-item-actions { justify-self:stretch; }
}
@container wb-tasks (max-width:440px) {
  .wb-plan-focus h4 { gap:6px; }
  .wb-app .wb-plan-focus h4 .wb-btn { padding:6px; gap:3px; font-size:12px; }
  .wb-plan-focus .wb-plan-confirm { font-weight:400; }
  .wb-plan-focus .wb-plan-tools { flex:0 0 auto; }
  .wb-plan-focus .wb-plan-item-actions, .wb-plan-focus .wb-plan-progress-hint { grid-column:1/-1; }
  .wb-plan-focus .wb-plan-act { padding-inline:5px; min-height:30px; }
}
`
