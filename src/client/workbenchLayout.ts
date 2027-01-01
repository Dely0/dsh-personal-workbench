/** 自适应依据插件可用宽度，独立于主窗口和宿主侧栏。 */
export const WORKBENCH_LAYOUT_CSS = `
.wb-app { container:wb-app / inline-size; min-width:0; font-size:14px; line-height:1.5; }
.wb-app *, .wb-app *::before, .wb-app *::after { box-sizing:border-box; }
.wb-app .wb-body { position:relative; min-width:0; }
.wb-app .wb-h { flex-wrap:wrap; background:var(--wb-surface); gap:8px 12px; padding:10px 18px; }
.wb-app .wb-h .wb-title { white-space:nowrap; font-size:16px; gap:9px; }
.wb-app .wb-h .wb-title svg { box-sizing:content-box; padding:6px; border-radius:10px; background:var(--wb-primary); color:white; }
.wb-app .wb-h .wb-primary-nav { gap:2px; padding:0; border:none; border-radius:0; background:transparent; }
.wb-app .wb-primary-nav .wb-seg { position:relative; min-height:36px; padding:6px 10px; font-size:13px; color:var(--wb-ink-2); }
.wb-app .wb-primary-nav .wb-seg.on { color:var(--wb-accent); background:none; box-shadow:none; }
.wb-app .wb-primary-nav .wb-seg.on::after { content:''; position:absolute; inset:auto 8px -10px; height:3px; border-radius:3px; background:var(--wb-series); }
.wb-app .wb-h .wb-appearance { margin-inline-start:auto; }
.wb-header-actions { display:flex; gap:5px; align-items:center; flex-wrap:wrap; }
.wb-app .wb-header-actions .wb-btn:not(.primary) { background:transparent; border-color:transparent; padding:6px 7px; }
.wb-app .wb-header-actions .wb-btn:hover:not(.primary) { color:var(--wb-accent); background:var(--wb-sunk); }
.wb-app .wb-header-actions .wb-btn { min-height:32px; }
.wb-app .wb-header-actions .wb-pending-pill { margin:0; }
.wb-app .wb-task-link { display:flex; min-width:0; gap:0; text-decoration:inherit; padding:0; background:none; border:0; font:inherit; color:inherit; cursor:pointer; text-align:start; }
.wb-app .wb-task-link:hover { text-decoration:underline; color:var(--wb-accent); }
.wb-app .wb-task-link:focus-visible { outline-offset:-1px; }
.wb-app .wb-detail-back { display:none; }
.wb-app .wb-detail-shade { display:none; }
.wb-app .wb-nav[inert] ~ .wb-detail-shade { display:block; position:absolute; inset:0; z-index:39; background:rgb(12 33 53 / 24%); }
.wb-app .wb-nav { min-width:0; }
.wb-app .wb-nav > .wb-today:first-child { margin-top:0; }
.wb-app .wb-nav .wb-tabs { flex-wrap:wrap; overflow:visible; gap:3px; }
.wb-app .wb-nav .wb-tabs > button { max-width:100%; white-space:normal; overflow-wrap:anywhere; }
.wb-app .wb-nav [data-day-tabs] { display:flex; flex-wrap:wrap; width:fit-content; max-width:100%; border-radius:11px; gap:3px; }
.wb-app .wb-cap-head, .wb-app .wb-cap-meta, .wb-app .wb-plan h4, .wb-app .wb-plan-item { flex-wrap:wrap; }
.wb-app .wb-cap-edit { font:inherit; padding:0; background:none; border:none; border-bottom:1px dashed currentColor; color:inherit; }
.wb-cap-meta input { width:72px; font:inherit; font-variant-numeric:tabular-nums; background:var(--wb-surface); color:var(--wb-ink-1); border-radius:5px; border:1px solid var(--wb-line); }
.wb-app .wb-cap-error { display:grid; gap:4px; min-width:0; overflow-wrap:anywhere; font-size:13px; }
.wb-app .wb-cap-legend .wb-cap-rule-body { min-width:0; max-width:100%; overflow-wrap:anywhere; }
.wb-app .wb-cap-audit-wrap, .wb-app .wb-cap-unscheduled { max-width:100%; overflow-x:auto; }
.wb-app .wb-plan-add, .wb-app .wb-plan-footer > span, .wb-app .wb-plan-tools { max-width:100%; min-width:0; }
.wb-app .wb-plan-footer { overflow-wrap:anywhere; }
.wb-app .wb-plan-item-actions, .wb-app .wb-plan-progress-hint { flex-wrap:wrap; max-width:100%; }
.wb-app .wb-plan-item :is(.wb-plan-edit-note,.wb-plan-edit-minutes) { min-height:29px; }
.wb-app .wb-plan-edit-note { min-width:min(130px,100%); }
.wb-app .wb-plan-related { margin:0; padding:13px 15px; font-size:14px; }
 .wb-task-filters { position:relative; z-index:25; display:flex; gap:8px; margin-bottom:8px; align-items:center; flex-wrap:wrap; }
  .wb-task-filters > .wb-task-field { position:relative; z-index:25; flex:1 1 140px; min-width:0; }
  .wb-task-field { min-width:0; background:var(--wb-surface); border:1px solid var(--wb-line); color:var(--wb-ink-1); border-radius:8px; padding:7px 10px; font:inherit; }
 .wb-task-field::placeholder { color:var(--wb-ink-2); opacity:1; }
 .wb-task-sort { display:flex; gap:8px; margin-bottom:8px; align-items:center; flex-wrap:wrap; }
 .wb-task-sort-label { color:var(--wb-ink-2); font-size:12px; }
  .wb-filter-buttons { display:flex; gap:8px; flex:1 1 288px; min-width:min(100%,288px); max-width:100%; }
 .wb-filter-buttons > .wb-filter-dropdown { flex:1 1 0; min-width:0; }
 .wb-filter-dropdown { position:relative; min-width:0; }
 .wb-app .wb-filter-trigger { position:relative; z-index:25; width:100%; min-width:0; max-width:none; overflow:hidden; justify-content:center; gap:4px; padding-inline:6px; color:var(--wb-ink-1); background:var(--wb-surface); border-color:var(--wb-line); }
 .wb-filter-secondary { color:var(--wb-ink-2); white-space:nowrap; }
 .wb-filter-overlay { position:fixed; inset:0; z-index:20; }
 .wb-filter-menu { position:absolute; top:calc(100% + 4px); z-index:30; min-width:240px; max-width:calc(100vw - 24px); max-height:320px; overflow-y:auto; background:var(--wb-surface); color:var(--wb-ink-1); border:1px solid var(--wb-line); border-radius:10px; padding:6px; box-shadow:0 12px 32px rgba(0,0,0,.45); }
 .wb-filter-selected { padding:6px 8px 8px; border-bottom:1px solid var(--wb-line-soft); margin-bottom:6px; }
 .wb-filter-selected-label { margin-bottom:4px; font-size:11px; }
  .wb-filter-option { display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:8px; cursor:pointer; }
  .wb-filter-option span { font-size:12.5px; font-weight:600; }
  .wb-filter-empty { padding:6px 8px; color:var(--wb-ink-2); font-size:12px; }
@container wb-app (max-width:1320px) {
  .wb-header-actions .wb-btn:not(.primary) .wb-label { display:none; }
}
@container wb-app (max-width:1130px) {
  .wb-header-actions .wb-pending-pill .wb-label { display:none; }
  .wb-app .wb-header-actions .wb-btn:not(.primary) { padding:6px; width:31px; justify-content:center; }
  .wb-app .wb-header-actions .wb-btn.primary { padding-inline:9px; }
  .wb-app .wb-h { gap:8px; padding-inline:12px; }
  .wb-app .wb-primary-nav .wb-seg { padding-inline:7px; }
}
@container wb-app (max-width:985px) {
  .wb-app .wb-h .wb-primary-nav { flex:1 0 100%; order:5; justify-content:flex-start; }
  .wb-app .wb-primary-nav .wb-seg { padding:4px 9px; min-height:30px; }
  .wb-app .wb-primary-nav .wb-seg.on::after { bottom:-7px; }
  .wb-app .wb-h { padding-block:8px 7px; }
}
@container wb-app (max-width:660px) {
  .wb-app .wb-h { gap:5px; padding-inline:10px; }
  .wb-app .wb-h .wb-primary-nav { justify-content:space-between; flex-wrap:wrap; }
  .wb-app .wb-primary-nav .wb-seg { padding:4px 3px; font-size:12px; gap:3px; }
  .wb-app .wb-primary-nav .wb-seg svg { width:14px; height:14px; }
  .wb-app .wb-h .wb-title { font-size:14px; gap:6px; }
  .wb-app .wb-h .wb-title svg { padding:4px; }
  .wb-app .wb-header-actions { gap:3px; }
  .wb-app .wb-nav { padding-inline:12px; }
  .wb-app .wb-stats-sticky { margin-inline:-12px; padding:10px 12px; gap:5px; }
  .wb-app .wb-stat { min-width:0; padding:8px; overflow-wrap:anywhere; }
  .wb-app .wb-stat b { font-size:19px; }
  .wb-app .wb-nav [data-day-tabs] .wb-seg { padding:5px; gap:4px; }
  .wb-app .wb-cap-meta { margin-left:0; gap:5px 10px; flex-wrap:wrap; }
  .wb-app .wb-detail { padding:12px; }
}
@container wb-app (max-width:525px) {
  .wb-app .wb-header-actions { order:6; flex:1 0 100%; justify-content:space-between; border-top:1px solid var(--wb-line-soft); padding-top:4px; }
  .wb-app .wb-primary-nav .wb-seg.on::after { bottom:-3px; }
}
@container wb-app (max-width:359px) {
  .wb-app .wb-primary-nav .wb-seg svg, .wb-app .wb-h .wb-title svg { display:none; }
}
@media (max-height:400px) {
  .wb-app .wb-h { max-height:45dvh; overflow-y:auto; }
  .wb-app .wb-stats-sticky { position:static; }
}

.wb-app[data-wb-layout=focus]:is([data-wb-view=today],[data-wb-view=list],[data-wb-view=calendar],[data-wb-view=ideas]) > .wb-body > .wb-nav { flex:1 1 auto; border-right:0 !important; }
.wb-app[data-wb-layout=focus]:is([data-wb-view=today],[data-wb-view=list],[data-wb-view=calendar],[data-wb-view=ideas]) .wb-detail[data-detail=closed] { display:none; }
.wb-app[data-wb-layout=focus]:is([data-wb-view=today],[data-wb-view=list],[data-wb-view=calendar],[data-wb-view=ideas]) .wb-detail[data-detail=open] { position:absolute; z-index:40; inset:0 0 0 auto; width:min(100%,540px); background:var(--wb-surface); box-shadow:-8px 0 36px #111e3926; border-left:1px solid var(--wb-line); }
.wb-app[data-wb-layout=focus]:is([data-wb-view=today],[data-wb-view=list],[data-wb-view=calendar],[data-wb-view=ideas]) .wb-detail .wb-detail-back { display:inline-flex; margin:0 0 12px; }
@container wb-app (max-width:900px) {
  .wb-app:is([data-wb-view=today],[data-wb-view=calendar],[data-wb-view=list]) > .wb-body > .wb-nav { flex:1 1 auto; border-right:0 !important; }
  .wb-app:is([data-wb-view=today],[data-wb-view=calendar],[data-wb-view=list]) .wb-detail[data-task-detail=empty] { display:none; }
  .wb-app:is([data-wb-view=today],[data-wb-view=calendar],[data-wb-view=list]) .wb-detail[data-task-detail=open] { position:absolute; z-index:40; inset:0 0 0 auto; width:min(100%,540px); background:var(--wb-surface); box-shadow:-8px 0 36px #111e3926; border-left:1px solid var(--wb-line); }
  .wb-app:is([data-wb-view=today],[data-wb-view=calendar],[data-wb-view=list]) .wb-detail .wb-detail-back { display:inline-flex; margin:0 0 12px; }
  .wb-app[data-wb-layout=classic]:is([data-wb-view=ideas],[data-wb-view=knowledge]) .wb-body { flex-direction:column; overflow:auto; }
  .wb-app[data-wb-layout=classic]:is([data-wb-view=ideas],[data-wb-view=knowledge]) .wb-body > :is(.wb-nav,.wb-detail) { flex:none; overflow:visible; width:100%; }
}

/* 右栏独占宽屏的约三成。窄屏将相同图表放在清单上方。 */
.wb-app[data-wb-layout=focus][data-wb-view=today] > .wb-body > .wb-nav { padding:0 clamp(12px,3.4cqi,50px) 24px; }
.wb-today { container:wb-today / inline-size; }
.wb-app[data-wb-layout=focus] .wb-today {
  max-width:1480px; margin-inline:auto; display:grid; align-items:start; padding-top:26px;
  grid-template-columns:minmax(0,1fr) auto; grid-template-areas:"title toggle" "capacity capacity" "tasks tasks"; gap:16px 20px;
}
.wb-app[data-wb-layout=focus] .wb-today[data-charts=open] {
  grid-template-columns:minmax(0,1fr) clamp(314px,30%,416px);
  grid-template-areas:"title toggle" "capacity charts" "tasks charts"; grid-template-rows:auto auto 1fr;
}
.wb-today-heading { grid-area:title; display:flex; align-items:center; gap:3px 15px; flex-wrap:wrap; align-self:center; }
.wb-today-heading h1 { margin:0; font-size:25px; font-weight:680; letter-spacing:-.02em; }
.wb-today-heading time { color:var(--wb-ink-3); font-size:14px; }
.wb-today .wb-chart-toggle { grid-area:toggle; justify-self:end; align-self:center; }
.wb-today .wb-chart-rail { grid-area:charts; }
.wb-today-tasks { grid-area:tasks; min-width:0; container:wb-tasks / inline-size; }
.wb-app[data-wb-layout=focus] .wb-today .wb-cap { grid-area:capacity; margin:0; border:0; padding:0; background:none; box-shadow:none; min-width:0; position:relative; }
.wb-app[data-wb-layout=focus] .wb-today .wb-cap-head {
  position:relative; isolation:isolate; overflow:hidden; display:flex; flex-direction:column; align-items:flex-start; justify-content:center;
  min-height:178px; margin:0; padding:22px 28px; gap:12px; color:white; border-radius:16px;
  background:linear-gradient(110deg,var(--wb-banner-start),var(--wb-banner-mid) 49%,var(--wb-banner-end));
}
.wb-land { position:absolute; z-index:-2; right:0; bottom:0; height:100%; width:min(58%,545px); mask-image:linear-gradient(90deg,transparent,#000 34%); pointer-events:none; }
.wb-app[data-wb-layout=focus] .wb-cap-head h3 { display:flex; gap:7px; align-items:center; color:white; font-size:14px; }
.wb-app[data-wb-layout=focus] .wb-cap-meta { margin:0; color:white; font-size:14px; gap:6px 0; }
.wb-app[data-wb-layout=focus] .wb-cap-meta b { color:white; font-weight:620; }
.wb-app[data-wb-layout=focus] .wb-cap-meta > span { display:inline-flex; align-items:center; gap:7px; padding-right:14px; }
.wb-app[data-wb-layout=focus] .wb-cap-meta > span + span { padding-left:14px; border-left:1px solid #ffffff50; }
.wb-app[data-wb-layout=focus] .wb-cap-head .wb-cap-edit { display:inline-flex; gap:7px; align-items:center; border:0; padding:2px; }
.wb-app[data-wb-layout=focus] .wb-cap-head .wb-cap-edit:focus-visible { outline-color:white; }
.wb-app[data-wb-layout=focus] .wb-cap-error { max-width:56%; }
.wb-cap-balance { font-size:24px; font-weight:650; font-variant-numeric:tabular-nums; line-height:1.4; }
.wb-cap-balance strong { font-size:1.36em; letter-spacing:-.03em; }
.wb-cap-balance[data-over=true] strong { color:#ffe49e; }
.wb-app[data-wb-layout=focus] .wb-cap .wb-cap-legend { margin:0; }
.wb-app[data-wb-layout=focus] .wb-cap .wb-cap-rule-head { position:absolute; right:12px; top:12px; }
.wb-app[data-wb-layout=focus] .wb-cap .wb-cap-rule-toggle { background:var(--wb-banner-start); color:white; border:1px solid #ffffff4a; border-radius:18px; padding:4px 9px; }
.wb-app[data-wb-layout=focus] .wb-cap .wb-cap-rule-body { background:var(--wb-surface); border:1px solid var(--wb-line); border-radius:14px; padding:15px; }
.wb-app[data-wb-layout=focus] .wb-today-tasks [data-day-tabs] { width:100%; padding:6px 9px; border:1px solid var(--wb-line); background:var(--wb-surface); margin-bottom:10px; }
.wb-app[data-wb-layout=focus] .wb-today-tasks [data-day-tabs] .wb-seg.on { background:var(--wb-accent-soft); color:var(--wb-accent); box-shadow:none; }
.wb-today-tasks .wb-plan-focus .wb-plan-scroll { max-height:max(380px,min(58vh,620px)); padding:0 3px; }
.wb-today-tasks .wb-plan-focus.wb-plan-expanded .wb-plan-scroll { max-height:none; }
@container wb-app (max-width:1040px) {
  .wb-app[data-wb-layout=focus] .wb-today { padding-top:18px; gap:14px; }
  .wb-app[data-wb-layout=focus] .wb-today[data-charts=open] { grid-template-columns:minmax(0,1fr) auto; grid-template-areas:"title toggle" "capacity capacity" "charts charts" "tasks tasks"; grid-template-rows:auto; }
  .wb-app[data-wb-layout=focus][data-wb-view=today] > .wb-body > .wb-nav { padding-inline:18px; }
}
@container wb-today (max-width:740px) {
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-head { min-height:152px; padding:16px 18px; }
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-meta { font-size:12px; }
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-meta > span { gap:4px; padding-inline:7px; }
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-meta > span:first-child { padding-left:0; }
  .wb-land { width:65%; mask-image:linear-gradient(90deg, transparent,#000 50%); }
  .wb-cap-balance { font-size:20px; }
  .wb-app[data-wb-layout=focus] .wb-cap-head::after { content:''; position:absolute; z-index:-1; inset:0; pointer-events:none; background:linear-gradient(transparent 30%,color-mix(in srgb,var(--wb-banner-start) 90%,transparent) 71%); }
}
@container wb-app (max-width:600px) {
  .wb-app[data-wb-layout=focus][data-wb-view=today] > .wb-body > .wb-nav { padding-inline:12px; }
  .wb-app[data-wb-layout=focus] .wb-today { gap:12px 6px; padding-top:14px; }
  .wb-today-heading h1 { font-size:21px; }
  .wb-today-heading time { font-size:12px; }
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-meta > span { border:none; padding-inline:0 8px; }
  .wb-app[data-wb-layout=focus] .wb-cap .wb-cap-head { padding:15px; }
}
.wb-app .wb-today .wb-stats-sticky { margin-inline:0; padding-inline:0; }
.wb-app .wb-tree-toggle, .wb-app .wb-leaf { display:inline-grid; place-items:center; flex:none; width:19px; padding:0; height:24px; border:0; background:none; }
.wb-app .wb-list { container:wb-list / inline-size; }
.wb-app .wb-row-title .wb-task-link { overflow:hidden; }
@container wb-list (max-width:660px) {
  .wb-app .wb-list .wb-row { align-items:flex-start; padding-right:8px; gap:4px; }
  .wb-app .wb-row-content, .wb-app .wb-list .wb-row:not(:has(.wb-row-content)) { flex-wrap:wrap; }
  .wb-app .wb-list .wb-row-title { flex:1 1 100%; flex-wrap:wrap; gap:4px 6px; white-space:normal; }
  .wb-app .wb-list .wb-row-title-text { overflow-wrap:anywhere; white-space:normal; }
  .wb-app .wb-list .wb-row-meta { flex:1 0 100%; grid-template-columns:44px 52px minmax(0,1fr) minmax(58px,22%) !important; gap:4px; }
  .wb-app .wb-list .wb-due { font-size:11px; white-space:normal; overflow-wrap:anywhere; }
  .wb-app .wb-list .wb-schedule { margin-left:auto; }
}
@container wb-tasks (max-width:500px) {
  .wb-app .wb-today-tasks [data-day-tabs] { gap:2px; padding:4px; justify-content:space-between; }
  .wb-app .wb-today-tasks [data-day-tabs] .wb-seg { padding:5px 3px; gap:3px; }
  .wb-app .wb-today-tasks [data-day-tabs] .wb-seg svg { display:none; }
}
@container wb-tasks (max-width:340px) {
  .wb-app .wb-today-tasks [data-day-tabs] .count { min-width:13px; padding:0 2px; }
}
`
