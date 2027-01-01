/** 知识库与点子共用详情区。阅读区与原列表各自滚动，窄屏直接复用同一份正文。 */
const reader = '.wb-app[data-wb-layout=focus][data-wb-view=knowledge]'
const readerDrawer = `
${reader} .wb-nav { flex:1 1 auto; padding-inline:12px; }
${reader} .wb-detail[data-detail=closed] { display:none; }
${reader} .wb-detail[data-detail=open] { position:absolute; z-index:40; inset:0 0 0 auto; width:min(100%,580px); background:var(--wb-surface); box-shadow:var(--wb-sh-2); padding:12px; }
${reader} .wb-detail-back { display:inline-flex; margin-bottom:10px; }
`

export const LIBRARY_LAYOUT_CSS = `
.wb-app .wb-idea-open { border:0; background:none; padding:0; text-align:start; color:inherit; font-family:inherit; cursor:pointer; }
.wb-app .wb-idea-title.wb-idea-open { padding-right:26px; }
.wb-app .wb-kb-row:focus-visible { outline:2px solid var(--wb-accent); outline-offset:-2px; }
.wb-app .wb-kb-bar, .wb-app .wb-kb-pages { flex-wrap:wrap; }
.wb-app .wb-kb-bar .wb-kb-search { flex:1 1 165px; }
.wb-app .wb-kb-bar > *, .wb-app .wb-kb-pager > * { max-width:100%; }
.wb-app:is([data-wb-view=knowledge],[data-wb-view=ideas]) .wb-detail { overflow-wrap:anywhere; }
.wb-app:is([data-wb-view=knowledge],[data-wb-view=ideas]) .wb-detail .wb-card > div { flex-wrap:wrap; }
.wb-app:is([data-wb-view=knowledge],[data-wb-view=ideas]) .wb-detail :is(.wb-form label, input, select, textarea, .wb-btn, h4) { min-width:0; max-width:100%; }
.wb-app:is([data-wb-view=knowledge],[data-wb-view=ideas]) .wb-detail .wb-btn { white-space:normal; overflow-wrap:anywhere; }
.wb-app .wb-kb-tg, .wb-app .wb-kb-chip { max-width:100%; overflow-wrap:anywhere; white-space:normal; }
.wb-app[data-wb-view=ideas] .wb-nav .wb-segmented { flex-wrap:wrap; max-width:100%; }
.wb-app[data-wb-view=ideas] .wb-idea-card2 { min-width:0; overflow-wrap:anywhere; }
.wb-app[data-wb-layout=focus][data-wb-view=knowledge] .wb-nav { flex:0 0 clamp(334px,39%,600px); border-right:0 !important; padding-right:6px; }
.wb-app[data-wb-layout=focus][data-wb-view=knowledge] .wb-detail { padding:22px clamp(16px,2cqi,34px); }
.wb-app[data-wb-layout=focus][data-wb-view=knowledge] .wb-detail .wb-card { padding:clamp(16px,2.3cqi,38px); border-color:var(--wb-line); box-shadow:none; line-height:1.85; }
.wb-app[data-wb-layout=focus][data-wb-view=knowledge] .wb-card h4 { font-size:21px; line-height:1.4; flex-basis:180px !important; border:0; padding:0; }
.wb-app :is(.wb-library,.wb-ideas-focus) h1 { margin:0; font-size:24px; font-weight:680; letter-spacing:-.02em; }
.wb-app :is(.wb-library,.wb-ideas-focus) h2 { display:flex; flex-wrap:wrap; align-items:center; margin:0; font-size:16px; gap:9px; overflow-wrap:anywhere; }
.wb-app :is(.wb-library,.wb-ideas-focus) h2 span { font-size:12px; border-radius:24px; padding:2px 9px; color:var(--wb-accent); background:var(--wb-accent-soft); }
.wb-library { background:var(--wb-surface); border:1px solid var(--wb-line); border-radius:16px; padding:16px; }
.wb-library h1 { padding-bottom:14px; }
.wb-library .wb-tabs { padding-block:5px; border:0; }
.wb-library .wb-tab { padding:6px 8px; border-radius:8px; border:0; }
.wb-library .wb-tab.on { background:var(--wb-accent-soft); color:var(--wb-accent); }
.wb-library .wb-kb-tags { padding-bottom:6px; }
.wb-library .wb-kb-tag { padding:5px 10px; font-size:12px; }
.wb-library h2 { padding-top:14px; border-top:1px solid var(--wb-line-soft); }
.wb-library .wb-kb-list { margin:8px -8px 0; }
.wb-library .wb-kb-row { position:relative; border-radius:9px; padding:14px 10px; align-items:baseline; flex-wrap:wrap; gap:6px; }
.wb-library .wb-kb-dot-sm { display:none; }
.wb-library .wb-kb-body { flex-basis:165px; }
.wb-library .wb-kb-title { font-size:15px; font-weight:620; white-space:normal; overflow-wrap:anywhere; }
.wb-library .wb-kb-sum { font-size:13px; margin-block:5px; }
.wb-library .wb-kb-row.sel .wb-kb-title { color:var(--wb-accent); }
.wb-library .wb-kb-tg { font-size:12px; }
.wb-ideas-focus { max-width:1480px; margin-inline:auto; padding:6px clamp(0px,1.6cqi,26px); }
.wb-shelf-heading, .wb-shelf-search { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
.wb-shelf-heading { margin-bottom:18px; }
.wb-shelf-heading h1 { margin-right:auto !important; }
.wb-shelf { display:grid; grid-template-columns:220px minmax(0,1fr); align-items:start; gap:22px; }
.wb-folders { display:grid; grid-template-columns:minmax(0,1fr); gap:5px; padding:12px; background:var(--wb-surface); border:1px solid var(--wb-line); border-radius:14px; }
.wb-app .wb-folders h2 { color:var(--wb-ink-3); border-top:1px solid var(--wb-line-soft); font-size:13px; padding:14px 10px 6px; margin-top:4px; }
.wb-shelf-folder { display:flex; gap:3px; align-items:center; min-width:0; }
.wb-folders button { display:flex; align-items:center; padding:10px; border:0; border-radius:9px; font:inherit; text-align:left; color:var(--wb-ink-2); background:transparent; gap:8px; min-width:0; overflow-wrap:anywhere; cursor:pointer; }
.wb-folders button:hover { background:var(--wb-sunk); }
.wb-folders button[aria-pressed=true] { background:var(--wb-accent-soft); color:var(--wb-accent); font-weight:620; }
.wb-folders button span { margin-inline-start:auto; font-size:12px; font-variant-numeric:tabular-nums; }
.wb-folders button svg { flex:none; }
.wb-shelf-folder button:first-child { flex:1; }
.wb-shelf-folder .wb-folder-info { flex:none; justify-content:center; width:29px; padding:7px 2px; font-size:11px; }
.wb-shelf-search input { flex:1 1 150px; padding:10px 14px; }
.wb-shelf-results h2 { padding:17px 0 12px; }
.wb-shelf-results h2 small { margin-left:auto; color:var(--wb-ink-2); }
.wb-app .wb-shelf .wb-idea-cards { grid-template-columns:repeat(auto-fill,minmax(min(100%,264px),1fr)); gap:16px; }
.wb-app .wb-shelf .wb-idea-card2 { padding:20px; gap:13px; border:1px solid var(--wb-line); border-radius:15px; box-shadow:none; }
.wb-shelf .wb-idea-card2:is(:hover,:focus-within,.sel,.picked) { border-color:var(--wb-accent-line); box-shadow:var(--wb-sh-2); }
.wb-shelf .wb-idea-title { font-size:16px; line-height:1.55; }
.wb-shelf .wb-idea-sum2 { font-size:14px; color:var(--wb-ink-2); }
.wb-card-folders { display:flex; gap:6px; flex-wrap:wrap; }
.wb-card-folders span { padding:3px 8px; border-radius:7px; background:var(--wb-sunk); color:var(--wb-ink-2); font-size:12px; }
.wb-shelf .wb-idea-foot2 { border-top:1px solid var(--wb-line-soft); padding-top:10px; }
.wb-shelf .wb-idea-pick[aria-pressed=true] { color:var(--wb-surface); }
@container wb-app (max-width:940px) {
  .wb-shelf { grid-template-columns:minmax(0,1fr); gap:14px; }
  .wb-folders { display:flex; flex-wrap:wrap; align-items:center; }
  .wb-app .wb-folders h2 { border:0; padding:5px; margin:0; }
  .wb-folders button { padding:7px; font-size:13px; }
}
@container wb-app (max-width:740px) { ${readerDrawer} }
@media (max-height:380px) { ${readerDrawer} }
/* 在窄屏打开后放大仍可 Esc 返回。关闭时自然恢复双栏。 */
${readerDrawer.replaceAll(reader, reader + ':has(.wb-detail[data-reader-drawer])')}
@container wb-app (max-width:610px) {
  .wb-app .wb-ideas-focus { padding:0; }
  .wb-folders { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:3px; padding:8px; }
  .wb-folders h2 { grid-column:1/-1; }
  .wb-shelf-folder svg { display:none; }
  .wb-shelf-heading h1 { flex-basis:100%; }
  .wb-app .wb-shelf .wb-idea-card2 { padding:16px; }
  .wb-library { padding:12px; }
  .wb-app[data-wb-view=ideas] :is(.wb-folder-grid,.wb-idea-cards) { grid-template-columns:minmax(0,1fr); }
  .wb-app[data-wb-view=ideas] .wb-idea-crumb { flex-wrap:wrap; }
  .wb-app:is([data-wb-view=knowledge],[data-wb-view=ideas]) .wb-detail .wb-form { grid-template-columns:minmax(0,1fr); }
}
`
