/** 图表随实际栏宽排布。皮肤与明暗模式均由工作台传入的主题变量决定。 */
export const DASHBOARD_CSS = `
.wb-chart-toggle {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px; cursor: pointer;
  padding: 8px 13px; min-height: 35px; background: var(--wb-surface); color: var(--wb-ink-2);
  border: 1px solid var(--wb-line); border-radius: 8px; box-shadow: var(--wb-sh-1);
  font: inherit; font-size: 13px; line-height: 1.35; font-weight: 550; white-space: nowrap;
}
.wb-chart-toggle:hover { color: var(--wb-accent); background: var(--wb-sunk); }
.wb-chart-toggle:focus-visible { outline: 3px solid var(--wb-series); outline-offset: 3px; }
.wb-chart-icon { flex: none; width: 15px; height: 15px; }
.wb-chart-rail[hidden] { display: none; }
.wb-chart-rail {
  container: wb-charts / inline-size; min-width: 0; color: var(--wb-ink-1);
  font-size: 13px; line-height: 1.55; font-variant-numeric: tabular-nums;
}
.wb-chart-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.wb-chart-card {
  min-width: 0; container: wb-chart / inline-size; padding: 20px 22px 21px;
  background: var(--wb-surface); border: 1px solid var(--wb-line); border-radius: 16px;
  box-shadow: var(--wb-sh-1); overflow-wrap: anywhere;
}
.wb-chart-head {
  display: flex; gap: 2px 8px; flex-wrap: wrap; align-items: center; justify-content: space-between;
  margin-bottom: 19px; color: var(--wb-ink-3); font-size: 12px;
}
.wb-chart-head h2 { margin: 0; font-size: 15px; font-weight: 660; color: var(--wb-ink-1); }
.wb-chart-head b { color: var(--wb-accent); font-weight: 650; }
.wb-chart-empty {
  display: grid; justify-items: center; gap: 10px; padding: 25px 5px;
  text-align: center; color: var(--wb-ink-3);
}
.wb-chart-empty .wb-chart-icon { width: 35px; height: 35px; }
.wb-chart-note {
  grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 7px; padding: 0 4px;
  font-size: 12px; line-height: 1.7; color: var(--wb-ink-3);
}
.wb-chart-note .wb-chart-icon { width: 17px; height: 17px; margin-top: 2px; }

.wb-chart-priorities {
  display: grid; grid-template-columns: 41% minmax(0, 1fr); gap: 8%; align-items: center; padding: 4px 0 2px;
}
.wb-chart-ring { position: relative; width: 100%; max-width: 148px; justify-self: center; aspect-ratio: 1; }
.wb-chart-ring svg { display: block; width: 100%; transform: rotate(-90deg); }
.wb-chart-center {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  flex-direction: column; line-height: 1.3;
}
.wb-chart-center b { font-size: 27px; letter-spacing: -.7px; font-weight: 690; }
.wb-chart-center span { margin-top: 3px; font-size: 12px; color: var(--wb-ink-3); }
.wb-chart-legend, .wb-chart-bars {
  width: 100%; min-width: 0; border-collapse: collapse; font: inherit; color: var(--wb-ink-2);
}
.wb-chart-legend th, .wb-chart-bars th { text-align: left; padding: 0 6px 0 0; font-weight: 400; }
.wb-chart-legend td, .wb-chart-bars td { text-align: right; padding: 0; color: var(--wb-ink-1); }
.wb-chart-legend tr + tr > * { padding-top: 12px; }
.wb-chart-legend span { display: flex; align-items: center; gap: 8px; }
.wb-chart-legend i { width: 9px; height: 9px; flex: none; border-radius: 50%; }
.wb-chart-legend b { font-weight: 600; white-space: nowrap; }
.wb-chart-bars b { font-weight: 620; font-size: 14px; }
.wb-chart-bars tr + tr:not([aria-hidden]) > * { padding-top: 16px; }
.wb-chart-track { height: 10px; border-radius: 4px; margin-top: 8px; overflow: hidden; background: var(--wb-sunk); }
.wb-chart-track i { height: 100%; display: block; border-radius: inherit; background: var(--wb-series); }
.wb-chart-track[data-kind=capacity] i { background: var(--wb-capacity); }

.wb-chart-trend { display: block; width: 100%; height: auto; max-height: 165px; overflow: visible; }
.wb-chart-tick { font-size: clamp(11px, 29px - 5.5cqi, 18px); fill: var(--wb-ink-3); }
.wb-chart-value { font: 600 clamp(12px, 31px - 5.8cqi, 19.5px) 'Segoe UI', sans-serif; fill: var(--wb-ink-2); }
.wb-chart-sr {
  position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden;
  white-space: nowrap; clip-path: inset(50%);
}

@container wb-charts (max-width: 330px) {
  .wb-chart-card { padding: 18px; }
  .wb-chart-priorities { grid-template-columns: 42% minmax(0, 1fr); gap: 7%; }
}
@container wb-charts (min-width: 565px) {
  .wb-chart-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .wb-chart-card:nth-child(3) { grid-column: 1 / -1; }
  .wb-chart-card { padding: 14px; }
  .wb-chart-head { gap: 2px 6px; margin-bottom: 12px; }
  .wb-chart-head h2 { font-size: 14px; }
  .wb-chart-trend { margin-top: 6px; }
}
@container wb-charts (min-width: 715px) {
  .wb-chart-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .wb-chart-card:nth-child(3) { grid-column: auto; }
}
@container wb-chart (max-width: 288px) {
  .wb-chart-priorities { grid-template-columns: 42% minmax(0, 1fr); gap: 5%; }
  .wb-chart-legend { font-size: 12px; }
  .wb-chart-legend span { gap: 5px; }
  .wb-chart-legend tr + tr > * { padding-top: 7px; }
  .wb-chart-center b { font-size: 20px; }
  .wb-chart-center span { font-size: 11px; }
}
/* 窄卡保留首日、月初的完整日期。读屏表始终逐日标出年月日。 */
@container wb-chart (max-width: 240px) {
  .wb-chart-month { display: none; }
}
@container wb-chart (max-width: 195px) {
  .wb-chart-priorities { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .wb-chart-ring { max-width: 108px; }
}
@container wb-today (max-width: 600px) {
  .wb-chart-toggle { font-size: 12px; min-height: 31px; padding: 6px 10px; }
  .wb-chart-grid { gap: 10px; }
  .wb-chart-card { padding: 16px 18px; }
  .wb-chart-head { margin-bottom: 12px; }
  .wb-chart-head h2 { font-size: 14px; }
  .wb-chart-ring { max-width: 108px; }
  .wb-chart-center b { font-size: 20px; }
  .wb-chart-center span { font-size: 11px; }
  .wb-chart-legend tr + tr > * { padding-top: 8px; }
}
`
