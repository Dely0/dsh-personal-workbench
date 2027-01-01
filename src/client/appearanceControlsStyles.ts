import { SKIN_COLUMNS, SKIN_PANEL_WIDTH } from './workbenchAppearance.js'

export const APPEARANCE_CONTROLS_CSS = `
.wb-appearance, .wb-appearance-layout, .wb-appearance button {
  display:inline-flex; align-items:center; justify-content:center; box-sizing:border-box;
}
.wb-appearance { flex:none; gap:8px; line-height:1.4; font-size:13px; }
.wb-appearance button {
  font:inherit; color:var(--wb-ink-2); background:transparent; border:0; border-radius:7px;
  cursor:pointer; padding:0; white-space:nowrap;
}
.wb-appearance button:hover { color:var(--wb-accent); background:var(--wb-sunk); }
.wb-appearance button:focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px; }
.wb-appearance-layout { padding:2px; gap:2px; background:var(--wb-sunk); border:1px solid var(--wb-line); border-radius:10px; }
.wb-appearance-layout button { padding:3px 10px; min-height:26px; }
.wb-appearance-layout button[aria-pressed=true] {
  color:var(--wb-accent); background:var(--wb-surface); font-weight:650;
  box-shadow:0 1px 4px color-mix(in srgb, var(--wb-ink-1) 12%, transparent);
}
.wb-appearance .wb-skin-toggle { min-width:32px; min-height:32px; gap:6px; padding:0 6px; font-weight:550; }
.wb-skin-toggle[aria-expanded=true] { color:var(--wb-accent); background:var(--wb-sunk); }
.wb-skin-toggle svg { transform:rotate(90deg); }
.wb-skin-dot {
  width:18px; height:18px; flex:none; border-radius:50%; box-shadow:inset 0 0 0 1px var(--wb-line);
  background:linear-gradient(132deg,var(--wb-sky-mist),var(--wb-sky-top) 41%,var(--wb-ridge3) 42%,var(--wb-banner-mid));
}
.wb-appearance .wb-skin-issue, .wb-skin-note button {
  gap:4px; padding:3px 5px; min-height:26px; color:var(--wb-accent); text-decoration:underline; text-underline-offset:3px;
}
.wb-skin-panel {
  position:fixed; z-index:295; inset:auto; margin:0; box-sizing:border-box; width:min(${SKIN_PANEL_WIDTH}px,calc(100vw - 16px));
  max-height:calc(100dvh - 16px); overflow:auto; overscroll-behavior:contain; scrollbar-width:thin;
  color:var(--wb-ink-1); background:var(--wb-surface); border:1px solid var(--wb-line); border-radius:16px;
  padding:14px; box-shadow:0 12px 42px color-mix(in srgb, var(--wb-ink-1) 14%, transparent);
  text-align:left; font:inherit; white-space:normal;
}
.wb-skin-panel[hidden] { display:none; }
.wb-skin-heading, .wb-skin-note { display:flex; align-items:center; justify-content:space-between; gap:6px; }
.wb-skin-heading strong { font-size:14px; font-weight:650; }
.wb-skin-heading button { width:26px; height:26px; }
.wb-skin-grid { display:grid; grid-template-columns:repeat(${SKIN_COLUMNS},minmax(0,1fr)); gap:9px; margin:11px 0 14px; }
.wb-skin-grid .wb-skin-option {
  position:relative; flex-direction:column; gap:6px; padding:4px 4px 7px;
  border:1px solid var(--wb-line); border-radius:11px; white-space:normal; overflow-wrap:anywhere;
}
.wb-skin-grid .wb-skin-option:hover { border-color:var(--wb-ink-3); }
.wb-skin-grid .wb-skin-option[aria-pressed=true] {
  font-weight:650; color:var(--wb-accent); border-color:var(--wb-series); box-shadow:inset 0 0 0 1px var(--wb-series);
  background:color-mix(in srgb,var(--wb-series) 9%,var(--wb-surface));
}
.wb-skin-option svg { position:absolute; right:7px; top:7px; background:var(--wb-surface); color:var(--wb-accent); border-radius:50%; stroke-width:2; }
.wb-skin-scene {
  position:relative; width:100%; height:42px; border-radius:7px;
  background:radial-gradient(circle at 62% 46%,#fff2c9 0 6px,transparent 6.5px),
    linear-gradient(155deg,var(--wb-banner-mid),var(--wb-sky-top) 38%,var(--wb-sky-mist) 70%,var(--wb-sky-glow));
}
.wb-skin-scene::before, .wb-skin-scene::after {
  content:''; position:absolute; inset:0; border-radius:inherit; background:var(--wb-ridge3);
  clip-path:polygon(0 52%,21% 30%,40% 57%,51% 48%,77% 67%,100% 31%,100% 100%,0 100%);
}
.wb-skin-scene::after {
  background:linear-gradient(25deg,var(--wb-ridge7),var(--wb-ridge4));
  clip-path:polygon(0 48%,29% 65%,50% 87%,71% 82%,100% 53%,100% 100%,0 100%);
}
.wb-skin-note { color:var(--wb-ink-2); font-size:12px; border-top:1px solid var(--wb-line); padding-top:10px; }
@container wb-app (max-width:1000px) {
  .wb-appearance { gap:3px; font-size:12px; }
  .wb-appearance-layout button { padding-inline:6px; }
  .wb-skin-toggle .wb-skin-label, .wb-skin-toggle svg { display:none; }
}
@container wb-app (max-width:450px) {
  .wb-skin-grid { gap:7px; }
  .wb-skin-panel { padding:10px; }
  .wb-appearance .wb-skin-issue { padding-inline:1px; }
}
@media (max-height:360px) {
  .wb-skin-panel { padding:8px 10px; }
  .wb-skin-scene { height:26px; }
  .wb-skin-grid { gap:6px; margin:6px 0 8px; }
  .wb-skin-grid .wb-skin-option { gap:2px; padding-bottom:3px; }
  .wb-skin-note { padding-top:5px; }
}
`
