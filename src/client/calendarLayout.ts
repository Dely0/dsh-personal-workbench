/** 经典周历在分栏临界宽度下只有约 470px。周几和日期分行，避免撑开列。 */
export const CALENDAR_LAYOUT_CSS = `
@container wb-app (max-width:1320px) {
  .wb-app[data-wb-layout=classic] .wb-day { min-width:0; padding-inline:4px; }
  .wb-app[data-wb-layout=classic] .wb-day-head { flex-direction:column; gap:2px; }
  .wb-app[data-wb-layout=classic] .wb-day-date { white-space:nowrap; }
}
.wb-calendar-focus {
  container:wb-calendar / inline-size; max-width:1480px; margin-inline:auto; padding:8px clamp(0px,3.4cqi - 18px,32px) 12px;
  --cal-gap:clamp(12px,1.5cqi,20px); --cal-pad:clamp(12px,1.7cqi,22px); overflow-wrap:anywhere;
}
.wb-calendar-focus > h1 { margin:0 0 var(--cal-gap); font-size:clamp(20px,3cqi,25px); letter-spacing:-.02em; }
.wb-calendar-focus :is(.wb-calendar-layout,.wb-calendar-agenda) {
  display:grid; grid-template-columns:minmax(0,1fr); align-items:start; gap:var(--cal-gap);
}
.wb-calendar-focus .wb-calendar-picker, .wb-calendar-focus .wb-calendar-due {
  min-width:0; border-radius:16px; border:1px solid var(--wb-line); background:var(--wb-surface); box-shadow:var(--wb-sh-1);
}
.wb-calendar-focus .wb-calendar-picker { container:wb-picker / inline-size; padding:var(--cal-pad); }
.wb-calendar-focus .wb-calendar-day { min-width:0; container:wb-day-panel / inline-size; }
.wb-calendar-focus .wb-calendar-agenda { margin-bottom:var(--cal-gap); }
.wb-calendar-focus .wb-calendar-plan { min-width:0; container:wb-tasks / inline-size; }
@container wb-calendar (min-width:716px) {
  .wb-calendar-focus[data-period=month] .wb-calendar-layout { grid-template-columns:minmax(0,1.42fr) minmax(332px,1fr); }
  .wb-calendar-focus[data-period=week] .wb-calendar-agenda { grid-template-columns:minmax(0,1.48fr) minmax(310px,1fr); }
  @media (min-height:720px) {
    .wb-calendar-focus[data-period=month] .wb-calendar-picker { position:sticky; top:10px; }
  }
}

.wb-calendar-focus .wb-cal-nav { gap:5px; margin-bottom:16px; }
.wb-calendar-focus .wb-cal-period { order:-1; text-align:start; }
.wb-calendar-focus .wb-cal-nav .wb-segmented { margin-inline-start:8px; border-radius:10px; }
.wb-calendar-focus .wb-cal-nav .wb-seg { border-radius:7px; padding:5px 13px; }
.wb-calendar-focus .wb-cal-nav .wb-seg.on { color:var(--wb-accent); }
.wb-calendar-focus .wb-cal-nav .wb-cal-arrow { padding:0; background:transparent; border-color:transparent; font-size:20px; }
.wb-calendar-focus .wb-cal-nav .wb-cal-arrow:hover { background:var(--wb-sunk); }
.wb-calendar-focus :is(.wb-week,.wb-month,.wb-month-weekdays) { grid-template-columns:repeat(7,minmax(0,1fr)); gap:6px; margin:0; }
.wb-calendar-focus .wb-month-weekdays { padding-block:4px 10px; color:var(--wb-ink-3); font-size:13px; font-weight:500; }
.wb-calendar-focus .wb-calendar-picker :is(.wb-day,.wb-mday) {
  display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(16px,auto); align-content:center; gap:3px;
  min-width:0; min-height:68px; padding:6px 0; border-radius:11px; background:var(--wb-sunk); box-shadow:none;
  text-align:center; font-variant-numeric:tabular-nums; color:var(--wb-ink-2); border-color:transparent !important;
}
.wb-calendar-focus .wb-calendar-picker .wb-day { min-height:94px; }
.wb-calendar-focus .wb-calendar-picker .wb-mday.other { opacity:1; background:var(--wb-surface); color:var(--wb-ink-3); }
.wb-calendar-focus .wb-day-head { display:grid; grid-template-columns:minmax(0,1fr); gap:3px; }
.wb-calendar-focus .wb-day-weekday { font-size:13px; color:inherit; font-weight:500; }
.wb-calendar-focus :is(.wb-day-date,.wb-mday-date) { font-size:22px; color:var(--wb-ink-1); font-weight:660; line-height:1.28; }
.wb-calendar-focus .wb-mday-date { font-size:17px; }
.wb-calendar-focus .wb-calendar-picker .wb-calendar-count {
  min-width:0; height:auto; margin:0; padding:0; font-size:12px; line-height:1.35; color:var(--wb-ink-3); background:none; font-weight:500;
}
.wb-calendar-focus .wb-calendar-count::after { content:attr(data-label); margin-inline-start:.25em; }
.wb-calendar-focus .wb-calendar-picker :is(.wb-day,.wb-mday):hover { background:var(--wb-accent-soft); border-color:var(--wb-series) !important; }
.wb-calendar-focus .wb-calendar-picker :is(.wb-day,.wb-mday).today { background:var(--wb-accent-soft) !important; color:var(--wb-accent); }
.wb-calendar-focus .wb-calendar-picker :is(.wb-day,.wb-mday).selected {
  background:var(--wb-primary) !important; border-color:var(--wb-primary) !important; color:white; box-shadow:0 4px 10px color-mix(in srgb,var(--wb-series) 16%,transparent);
}
.wb-calendar-focus .wb-calendar-picker :is(.selected,.today,.other) :is(.wb-day-date,.wb-mday-date,.wb-calendar-count) { color:inherit; }
.wb-calendar-focus .wb-calendar-hint { margin:12px 0 0; color:var(--wb-ink-3); font-size:12px; }
@container wb-picker (max-width:510px) {
  .wb-calendar-focus .wb-cal-period { flex-basis:100%; margin-bottom:4px; }
  .wb-calendar-focus .wb-cal-nav .wb-segmented { margin-inline-start:auto; }
  .wb-calendar-focus .wb-cal-nav { margin-bottom:10px; gap:3px; }
  .wb-calendar-focus .wb-cal-nav .wb-btn { padding-inline:7px; font-size:12px; }
  .wb-calendar-focus .wb-cal-nav .wb-cal-arrow { width:27px; padding:0; font-size:19px; }
  .wb-calendar-focus .wb-cal-nav .wb-seg { padding-inline:8px; }
  .wb-calendar-focus :is(.wb-week,.wb-month,.wb-month-weekdays) { gap:3px; }
  .wb-calendar-focus .wb-calendar-picker .wb-mday { min-height:46px; padding-block:4px; }
  .wb-calendar-focus .wb-calendar-picker .wb-day { min-height:72px; }
  .wb-calendar-focus .wb-calendar-count::after { display:none; }
  .wb-calendar-focus .wb-day-weekday, .wb-calendar-focus .wb-month-weekdays, .wb-calendar-focus .wb-calendar-picker .wb-calendar-count { font-size:11px; }
  .wb-calendar-focus :is(.wb-day-date,.wb-mday-date) { font-size:15px; }
}
@media (max-height:540px) {
  .wb-calendar-focus .wb-calendar-picker .wb-mday { min-height:44px; padding-block:3px; }
  .wb-calendar-focus .wb-calendar-picker .wb-day { min-height:64px; padding-block:3px; }
}

.wb-calendar-focus .wb-calendar-selected {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:4px 0 14px; scroll-margin-block:12px;
  font-size:15px; color:var(--wb-ink-2); font-weight:650;
}
.wb-calendar-focus .wb-calendar-selected svg { color:var(--wb-accent); }
.wb-calendar-focus .wb-calendar-selected span { font-size:12px; color:var(--wb-accent); padding:3px 8px; border-radius:7px; background:var(--wb-accent-soft); }
.wb-calendar-focus .wb-calendar-day [data-day-tabs] { width:100%; padding:5px; background:var(--wb-surface); border-color:var(--wb-line); }
.wb-calendar-focus .wb-calendar-day [data-day-tabs] .wb-seg.on { color:var(--wb-accent); background:var(--wb-accent-soft); box-shadow:none; }
.wb-calendar-focus .wb-calendar-plan > .wb-card { margin-bottom:0; border-radius:16px; }
.wb-calendar-focus .wb-calendar-plan .wb-plan-focus .wb-plan-scroll { max-height:clamp(280px,58vh,620px); padding:0 3px; }
.wb-calendar-focus .wb-calendar-plan .wb-plan-expanded .wb-plan-scroll { max-height:none; }
.wb-calendar-focus .wb-calendar-plan .wb-plan-num { color:var(--wb-accent); background:var(--wb-accent-soft); border-radius:8px; }
.wb-calendar-focus .wb-calendar-plan .wb-plan > h4 > span:first-of-type { white-space:normal !important; }
.wb-calendar-focus .wb-calendar-due > h3 {
  display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; margin:0; padding:15px var(--cal-pad); gap:8px; font-size:16px;
}
.wb-calendar-focus .wb-calendar-due > h3 span { color:var(--wb-ink-2); font-size:13px; font-weight:500; }
.wb-calendar-focus .wb-calendar-due > button {
  display:grid; grid-template-columns:9px minmax(0,1fr) fit-content(26%) 16px; align-items:center; gap:12px;
  width:100%; border:0; border-top:1px solid var(--wb-line-soft); background:none; color:inherit; font:inherit; text-align:start;
  padding:13px var(--cal-pad); cursor:pointer; white-space:normal; overflow-wrap:anywhere;
}
.wb-calendar-focus .wb-calendar-due > button:last-child { border-radius:0 0 16px 16px; }
.wb-calendar-focus .wb-calendar-due > button:hover { color:var(--wb-accent); background:var(--wb-sunk); }
.wb-calendar-focus .wb-calendar-due > button::before { content:""; width:9px; height:9px; border-radius:50%; background:var(--wb-unknown); }
.wb-calendar-focus .wb-calendar-due [data-priority=p0]::before { background:var(--wb-p0); }
.wb-calendar-focus .wb-calendar-due [data-priority=p1]::before { background:var(--wb-p1); }
.wb-calendar-focus .wb-calendar-due [data-priority=p2]::before { background:var(--wb-p2); }
.wb-calendar-focus .wb-calendar-due [data-priority=p3]::before { background:var(--wb-p3); }
.wb-calendar-focus .wb-calendar-due strong { display:block; font-weight:600; margin-bottom:4px; }
.wb-calendar-focus .wb-calendar-due span small { display:block; color:var(--wb-ink-3); font-size:12px; }
.wb-calendar-focus .wb-calendar-due button > :is(small,svg) { font-size:13px; color:var(--wb-ink-2); min-width:0; }
.wb-calendar-focus :is(.wb-calendar-empty-plan,.wb-calendar-due) > p { text-align:center; padding:18px 10px; margin:0; color:var(--wb-ink-3); }
@container wb-day-panel (max-width:560px) {
  .wb-calendar-focus .wb-calendar-day [data-day-tabs] .wb-seg { padding:5px; gap:4px; }
  .wb-calendar-focus .wb-calendar-day [data-day-tabs] svg { display:none; }
  .wb-calendar-focus .wb-calendar-day .wb-card .wb-segmented { max-width:100%; flex-wrap:wrap; }
  .wb-calendar-focus .wb-calendar-day .wb-card .wb-seg { white-space:normal; }
  .wb-calendar-focus .wb-calendar-day .wb-src { max-width:100%; overflow-wrap:anywhere; }
  .wb-calendar-focus .wb-calendar-due > button { gap:8px; }
}
@container wb-tasks (max-width:390px) {
  .wb-calendar-focus .wb-calendar-plan .wb-plan-focus { padding:11px 10px; }
  .wb-calendar-focus .wb-calendar-plan .wb-plan-focus [data-plan-row=view] { grid-template-columns:21px minmax(0,auto) minmax(0,auto) 1fr; }
  .wb-calendar-focus .wb-calendar-plan .wb-plan-tag { padding-inline:3px; white-space:normal; min-width:0; }
  .wb-calendar-focus .wb-calendar-plan .wb-plan-edit-row .wb-plan-edit-actions { flex-basis:100%; justify-content:flex-start; }
}
`
