/** 新版任务页随工作台可用宽度切换布局。详情抽屉仍由公共布局控制。 */
export const TASK_LAYOUT_CSS = `
.wb-task-focus {
  --task-pad:clamp(14px,1.8cqi,24px); display:grid; align-items:start; gap:18px;
  grid-template-columns:clamp(196px,16cqi,214px) minmax(0,1fr); grid-template-rows:auto auto 1fr;
  grid-template-areas:"heading heading" "types tools" "types results";
  max-width:1480px; margin-inline:auto; padding:10px clamp(0px,3.4cqi - 18px,32px) 12px;
}
.wb-task-focus > * { min-width:0; }
.wb-task-focus :is(.wb-task-heading,.wb-task-head) { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; }
.wb-task-focus .wb-task-heading { grid-area:heading; }
.wb-task-focus h1 { margin:0; font-size:25px; font-weight:680; letter-spacing:-.02em; }
.wb-task-focus h2 { margin:0; font-size:16px; font-weight:650; }
.wb-task-focus :is(.wb-task-tools,.wb-task-types,.wb-list) { background:var(--wb-surface); border:1px solid var(--wb-line); border-radius:16px; box-shadow:var(--wb-sh-1); }
.wb-task-focus .wb-task-tools { grid-area:tools; padding:var(--task-pad); }
.wb-task-focus .wb-task-filters { margin-bottom:12px; }
.wb-task-focus .wb-task-filters .wb-filter-buttons { flex:0 1 300px; }
.wb-task-focus .wb-task-field { font-size:13px; min-height:36px; }
.wb-task-focus .wb-task-sort { margin:0; }
.wb-task-focus .wb-task-sort-label, .wb-task-focus .wb-task-count { color:var(--wb-ink-2); font-size:13px; }
.wb-task-focus .wb-task-sort .wb-task-clear { margin-inline-start:auto; border-color:transparent; color:var(--wb-accent); }
.wb-task-focus .wb-task-sort .wb-task-clear:disabled { color:var(--wb-ink-3); background:none; cursor:default; }
.wb-task-focus .wb-task-sort .wb-task-undo { color:var(--wb-accent); background:var(--wb-accent-soft); border-color:transparent; }

/* 类型栏与工具栏均保留下拉。只提升打开菜单的标题行，避免遮住其他筛选。 */
.wb-task-focus .wb-task-types { grid-area:types; padding:10px 12px 14px; }
.wb-task-focus .wb-task-types .wb-task-head { position:relative; z-index:1; margin:0 0 10px 4px; }
.wb-task-focus .wb-task-types .wb-task-head:has(.wb-filter-menu) { z-index:26; }
.wb-task-focus .wb-task-types .wb-filter-dropdown { position:static; }
.wb-task-focus .wb-task-types .wb-filter-trigger { padding:6px 2px; font-size:12px; border-color:transparent; color:var(--wb-accent); }
.wb-task-focus .wb-task-types .wb-filter-trigger .wb-filter-secondary { display:none; }
.wb-task-focus .wb-task-types .wb-filter-menu { min-width:0; width:min(100%,290px); }
.wb-task-focus .wb-filter-menu { max-height:min(320px,50dvh); overflow-wrap:anywhere; }
.wb-task-focus .wb-filter-menu .wb-chip { max-width:100%; white-space:normal; }
.wb-task-focus .wb-task-types .wb-tabs { display:grid; grid-template-columns:minmax(0,1fr); gap:5px; border:0; margin:0; }
.wb-task-focus .wb-task-types .wb-tab { color:var(--wb-ink-2); text-align:start; min-width:0; border:1px solid transparent; padding:9px 10px; font-size:14px; border-radius:9px; }
.wb-task-focus .wb-task-types .wb-tab:hover { color:var(--wb-accent); background:var(--wb-sunk); }
.wb-task-focus .wb-task-types .wb-tab.on { color:var(--wb-accent); background:var(--wb-accent-soft); }
.wb-task-focus .wb-task-types .wb-tab-cnt { margin-inline-start:auto; font-size:12px; color:inherit; background:none; }
.wb-task-focus .wb-tab.on .wb-tab-cnt { background:var(--wb-surface); border-radius:6px; }

/* 表头与既有 TaskTreeRows 的四个元数据列共用一套列宽。 */
.wb-task-focus .wb-list { grid-area:results; --task-meta:68px 74px 140px 106px; }
.wb-task-focus .wb-list .wb-task-head { padding:15px var(--task-pad); }
.wb-task-focus .wb-task-columns { display:grid; align-items:center; text-align:center; grid-template-columns:minmax(0,1fr) var(--task-meta); gap:10px; padding:10px var(--task-pad); font-size:12px; color:var(--wb-ink-2); border-top:1px solid var(--wb-line-soft); }
.wb-task-focus .wb-task-columns span:first-child { text-align:start; }
.wb-task-focus .wb-list .wb-row { min-height:56px; padding-block:12px; padding-right:var(--task-pad); border:0; border-top:1px solid var(--wb-line-soft); }
.wb-task-focus .wb-row:has(.wb-tree-toggle):not(.selected) { background:var(--wb-sunk); }
.wb-task-focus .wb-list .wb-row:not(.selected):hover { background:var(--wb-accent-soft); }
.wb-task-focus .wb-list .wb-row-context { opacity:1; }
.wb-task-focus .wb-list .wb-row-context .wb-row-title { color:var(--wb-ink-2); }
.wb-task-focus .wb-list .wb-row-title-text { white-space:normal; overflow-wrap:anywhere; }
.wb-task-focus .wb-list .wb-task-link { min-width:min(45px,100%); }
.wb-task-focus .wb-list .wb-row-meta { grid-template-columns:var(--task-meta) !important; gap:10px; }
.wb-task-focus .wb-list .wb-row-meta .wb-chip { white-space:normal; overflow-wrap:anywhere; }
.wb-task-focus .wb-list .wb-due { text-align:center; color:var(--wb-ink-2); white-space:normal; overflow-wrap:anywhere; }
.wb-task-focus .wb-list .wb-progress-compact { flex-wrap:wrap; }
.wb-task-focus .wb-list .wb-progress { flex:1 1 20px; min-width:0; }
@container wb-list (max-width:660px) {
  .wb-task-focus .wb-task-columns { display:none; }
  .wb-task-focus .wb-list .wb-row-meta { grid-template-columns:46px 58px minmax(0,1fr) minmax(62px,22%) !important; gap:5px; }
}
@container wb-list (max-width:370px) {
  .wb-task-focus .wb-list .wb-row-meta { grid-template-columns:repeat(2,minmax(0,1fr)) !important; gap:6px 10px; }
  .wb-task-focus .wb-list .wb-due { text-align:start; }
}

@container wb-app (max-width:900px) {
  .wb-task-focus { grid-template-columns:minmax(0,1fr); grid-template-areas:"heading" "tools" "types" "results"; grid-template-rows:auto; gap:12px; padding:0 0 8px; }
  .wb-task-focus .wb-task-types .wb-tabs { display:flex; }
  .wb-task-focus .wb-task-types .wb-tab { border-color:var(--wb-line); font-size:13px; padding:6px 9px; }
  .wb-task-focus .wb-task-types .wb-tab.on { border-color:var(--wb-accent-line); }
  .wb-task-focus .wb-task-types .wb-filter-menu { left:auto !important; right:0 !important; }
}
@container wb-app (max-width:600px) {
  .wb-task-focus { --task-pad:10px; }
  .wb-task-focus h1 { font-size:21px; }
  .wb-task-focus h2 { font-size:15px; }
  .wb-task-focus .wb-task-types { padding:5px 10px 10px; }
  .wb-task-focus .wb-task-types .wb-task-head { margin-bottom:5px; }
  .wb-task-focus .wb-task-types .wb-tabs { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(112px,100%),1fr)); }
  .wb-task-focus .wb-task-types .wb-tab { gap:4px; padding:5px 6px; font-size:12px; }
  .wb-task-focus .wb-task-types .wb-tab:nth-child(n+5):not([aria-selected=true]):not(:focus) { display:none; }
  .wb-task-focus .wb-task-types .wb-tab-cnt { font-size:11px; padding-inline:4px; }
  .wb-task-focus .wb-task-filters { margin-bottom:8px; }
  .wb-task-focus .wb-task-filters > .wb-task-field { flex-basis:100px; }
  .wb-task-focus .wb-task-filters .wb-filter-buttons { flex:1 1 288px; }
  .wb-task-focus .wb-task-tools :is(.wb-btn,.wb-task-field) { padding:6px; font-size:12px; min-height:32px; }
  .wb-task-focus .wb-task-sort { gap:6px; }
}
@container wb-app (max-width:429px) {
  .wb-task-focus .wb-task-filters > .wb-task-field { flex-basis:100%; }
  .wb-task-focus .wb-task-sort .wb-task-clear { margin-inline-start:0; }
}
@container wb-app (max-width:359px) {
  .wb-task-focus .wb-task-tools { padding-inline:6px; }
  .wb-task-focus .wb-task-filters .wb-filter-buttons { gap:4px; }
  .wb-task-focus .wb-task-tools .wb-filter-trigger { font-size:11px; padding-inline:2px; gap:3px; }
}
@media (max-height:400px) {
  .wb-task-focus { gap:8px; padding-block:0; }
  .wb-task-focus .wb-task-tools { padding-block:8px; }
  .wb-task-focus .wb-filter-menu { max-height:42dvh; }
}
`
