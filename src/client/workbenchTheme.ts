/** 六套配色限定在工作台内部，明暗跟随宿主 color-scheme。 */
export const WORKBENCH_THEME_CSS = `
.wb-app[data-wb-skin=blue], .wb-app .wb-skin-scene[data-wb-skin=blue]{
  --wb-canvas:#f4f7fb;--wb-accent-light:#1e56a0;--wb-primary:#2866bb;--wb-stroke-light:#3679d4;--wb-accent-dark:#87b8ff;--wb-banner-start:#182f4e;
  --wb-banner-mid:#285083;--wb-banner-end:#507fb6;--wb-sky-top:#598bc2;--wb-sky-mist:#b3d7f1;--wb-sky-glow:#fce1b5;--wb-ridge1:#9bbce1;
  --wb-ridge2:#729dcc;--wb-ridge3:#4e7eb4;--wb-ridge4:#365f97;--wb-ridge5:#284d7e;--wb-ridge6:#193963;--wb-ridge7:#112c50;
}
.wb-app[data-wb-skin=violet], .wb-app .wb-skin-scene[data-wb-skin=violet]{
  --wb-canvas:#f7f6fb;--wb-accent-light:#6042a0;--wb-primary:#7050b2;--wb-stroke-light:#8462cf;--wb-accent-dark:#bda4ff;--wb-banner-start:#33284f;
  --wb-banner-mid:#53417a;--wb-banner-end:#8265ac;--wb-sky-top:#8c7bc9;--wb-sky-mist:#dfc0f1;--wb-sky-glow:#ffd7b6;--wb-ridge1:#c0a2de;
  --wb-ridge2:#9d81c5;--wb-ridge3:#8063a9;--wb-ridge4:#655093;--wb-ridge5:#513e79;--wb-ridge6:#392b60;--wb-ridge7:#291d48;
}
.wb-app[data-wb-skin=slate], .wb-app .wb-skin-scene[data-wb-skin=slate]{
  --wb-canvas:#f5f6f8;--wb-accent-light:#40526b;--wb-primary:#475f7a;--wb-stroke-light:#587695;--wb-accent-dark:#b0c9e8;--wb-banner-start:#212b39;
  --wb-banner-mid:#394a60;--wb-banner-end:#64768a;--wb-sky-top:#768ba1;--wb-sky-mist:#d4dbe1;--wb-sky-glow:#f9e5cd;--wb-ridge1:#9baec3;
  --wb-ridge2:#7e93a8;--wb-ridge3:#607891;--wb-ridge4:#4b6079;--wb-ridge5:#374d65;--wb-ridge6:#263949;--wb-ridge7:#182635;
}
.wb-app[data-wb-skin=jade], .wb-app .wb-skin-scene[data-wb-skin=jade]{
  --wb-canvas:#f4f7f6;--wb-accent-light:#066b55;--wb-primary:#08775e;--wb-stroke-light:#108368;--wb-accent-dark:#6ddbb7;--wb-banner-start:#0a443e;
  --wb-banner-mid:#0c594d;--wb-banner-end:#227e68;--wb-sky-top:#1b7867;--wb-sky-mist:#8ac7a5;--wb-sky-glow:#d4d88e;--wb-ridge1:#6eb099;
  --wb-ridge2:#4b9783;--wb-ridge3:#317f6e;--wb-ridge4:#1f6e60;--wb-ridge5:#125548;--wb-ridge6:#0d453d;--wb-ridge7:#0a3936;
}
.wb-app[data-wb-skin=amber], .wb-app .wb-skin-scene[data-wb-skin=amber]{
  --wb-canvas:#faf7f4;--wb-accent-light:#924711;--wb-primary:#a15319;--wb-stroke-light:#bd6825;--wb-accent-dark:#ffb477;--wb-banner-start:#512d21;
  --wb-banner-mid:#774326;--wb-banner-end:#b46b36;--wb-sky-top:#d48648;--wb-sky-mist:#fbc083;--wb-sky-glow:#ffe1a5;--wb-ridge1:#e6a56b;
  --wb-ridge2:#ca8051;--wb-ridge3:#aa6039;--wb-ridge4:#904428;--wb-ridge5:#753520;--wb-ridge6:#512c20;--wb-ridge7:#3b2018;
}
.wb-app[data-wb-skin=rose], .wb-app .wb-skin-scene[data-wb-skin=rose]{
  --wb-canvas:#faf6f8;--wb-accent-light:#99385d;--wb-primary:#a73d63;--wb-stroke-light:#c25278;--wb-accent-dark:#ff9dbf;--wb-banner-start:#50233d;
  --wb-banner-mid:#783554;--wb-banner-end:#b95f7d;--wb-sky-top:#ce7991;--wb-sky-mist:#f9b4b9;--wb-sky-glow:#ffe3ba;--wb-ridge1:#e199a6;
  --wb-ridge2:#c5758e;--wb-ridge3:#a75273;--wb-ridge4:#8c405d;--wb-ridge5:#6d304d;--wb-ridge6:#50263e;--wb-ridge7:#3d1d30;
}
.wb-app[data-wb-skin] {
  --wb-accent: light-dark(var(--wb-accent-light), var(--wb-accent-dark));
  --wb-accent-soft: color-mix(in srgb, var(--wb-accent) 12%, transparent);
  --wb-accent-line: color-mix(in srgb, var(--wb-accent) 38%, transparent);
  --wb-series: light-dark(var(--wb-stroke-light), var(--wb-accent-dark));
  --wb-capacity: light-dark(color-mix(in srgb,var(--wb-series) 87%,var(--wb-surface)),color-mix(in srgb,var(--wb-series) 64%,var(--wb-surface)));
  --wb-bg-base: light-dark(var(--wb-canvas),color-mix(in srgb,#12161d 89%,var(--wb-banner-start)));
  --wb-surface: light-dark(#fff,#1c222c); --wb-sunk: light-dark(#f6f8fa,#242d39);
  --wb-ink-1: light-dark(#182334,#f0f3f9); --wb-ink-2: light-dark(#47566b,#c6cedb);
  --wb-ink-3: light-dark(#5c6b7e,#a0afc4); --wb-line: light-dark(#d9e0e9,#394658);
  --wb-line-soft: light-dark(#e9eef4,#2a3441); --wb-border: var(--wb-line); --wb-border-soft: var(--wb-line-soft);
  --wb-bg-layer-1: var(--wb-surface); --wb-bg-layer-2: var(--wb-surface); --wb-border-l1: var(--wb-line);
  --wb-label-primary: var(--wb-ink-1); --wb-label-secondary: var(--wb-ink-2); --wb-state-business-primary: var(--wb-accent);
  --wb-p0: light-dark(#ec725b,#f58673); --wb-p1: light-dark(#efb44d,#f6c15f);
  --wb-p2: light-dark(#269e84,#45ba9c); --wb-p3: light-dark(#92abc4,#91accb);
  --wb-unknown: light-dark(#76678b,#c7b3e2); --wb-warn: light-dark(#9f4716,#fbc177);
  --wb-danger: light-dark(#aa302a,#ff9f94); --wb-ok: light-dark(#086952,#6ddbb7);
  color:var(--wb-ink-1); background:var(--wb-bg-base);
}
.wb-app[data-wb-skin] .wb-btn.primary { background:var(--wb-primary); color:#fff; }
.wb-app[data-wb-skin] .wb-btn.primary:hover { background:color-mix(in srgb,var(--wb-primary) 87%,#000); }
.wb-app[data-wb-skin] .wb-btn.primary svg { color:inherit; }
.wb-app .wb-cap-bar i.unknown { background:var(--wb-unknown); }
.wb-app .wb-plan-act.done { color:var(--wb-ok); }
.wb-app .wb-plan-act.defer { color:var(--wb-warn); }
.wb-app .wb-plan-act.effort { color:var(--wb-accent); }
.wb-app :is(button, input, select, textarea):focus-visible { outline:2px solid var(--wb-accent); outline-offset:2px; }
`
