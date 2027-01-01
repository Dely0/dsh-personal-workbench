import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  LAYOUT_PREFERENCE, SKIN_PREFERENCE, readPreference, writePreference, retryPreference, skinKeyIndex,
  placeSkinPanel,
} from '../lib/client/workbenchAppearance.js'
import { APPEARANCE_CONTROLS_CSS } from '../lib/client/appearanceControlsStyles.js'
import { AppearanceControls } from '../lib/client/components/AppearanceControls.js'
import { useWorkbenchAppearance } from '../lib/client/hooks/useWorkbenchAppearance.js'
import { assertClientCount, read, stripComments } from './_clientSources.mjs'

const layoutKey = 'dsh-personal-workbench.layout.v1'
const skinKey = 'dsh-personal-workbench.skin.v1'
const skins = ['blue', 'violet', 'slate', 'jade', 'amber', 'rose']

function fixture(entries = []) {
  const values = new Map(entries)
  const writes = []
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { writes.push([key, value]); values.set(key, value) },
  }
  return { values, writes, storage, open: () => storage }
}

test('未选择、损坏或未知偏好回退经典版与雾蓝，不写默认值也不读取样稿偏好', () => {
  assert.equal(LAYOUT_PREFERENCE.key, layoutKey)
  assert.equal(SKIN_PREFERENCE.key, skinKey)
  const { open, values, writes } = fixture([['workbench-demo.skin.v1', 'rose']])
  for (const invalid of [null, '', 'FOCUS', 'focus ', ' jade', 'constructor', '__proto__', 'toString', 'null', '{}', 0]) {
    if (invalid !== null) { values.set(layoutKey, invalid); values.set(skinKey, invalid) }
    assert.deepEqual(readPreference(LAYOUT_PREFERENCE, open), { value: 'classic', issue: null })
    assert.deepEqual(readPreference(SKIN_PREFERENCE, open), { value: 'blue', issue: null })
  }
  assert.deepEqual(writes, [])
})

test('仅记住用户选中的那项，两种版式和六色可独立回读，同值不再写入', () => {
  const { open, values, writes } = fixture([['workbench-demo.skin.v1', 'violet']])
  for (const [field, choices] of [[LAYOUT_PREFERENCE, ['focus', 'classic']], [SKIN_PREFERENCE, skins]]) {
    for (const value of choices) {
      const saved = writePreference(field, value, open)
      assert.deepEqual(saved, { value, issue: null })
      assert.deepEqual(readPreference(field, open), saved)
      assert.deepEqual(writePreference(field, value, open), saved)
      assert.equal(retryPreference(field, saved, open), saved)
    }
  }
  assert.deepEqual(writes, [[layoutKey, 'focus'], [layoutKey, 'classic'], ...skins.map(skin => [skinKey, skin])])
  assert.throws(() => writePreference(SKIN_PREFERENCE, 'other', open), RangeError)
  assert.throws(() => writePreference(LAYOUT_PREFERENCE, 'rose', open), RangeError)
  assert.deepEqual([...values], [['workbench-demo.skin.v1', 'violet'], [layoutKey, 'classic'], [skinKey, 'rose']])
})

test('访问存储或读取失败后可以重读，不把回退色覆盖到本机', () => {
  const { open, writes } = fixture([[skinKey, 'amber']])
  const blocked = () => { throw new Error('SecurityError') }
  for (const denied of [blocked, () => ({ getItem: blocked, setItem: blocked })]) {
    const initial = readPreference(SKIN_PREFERENCE, denied)
    assert.deepEqual(initial, { value: 'blue', issue: 'read' })
    assert.deepEqual(retryPreference(SKIN_PREFERENCE, initial, open), { value: 'amber', issue: null })
    assert.deepEqual(writePreference(SKIN_PREFERENCE, 'jade', denied), { value: 'jade', issue: 'save' })
  }
  assert.deepEqual(writes, [])
})

test('写入失败只临时生效，重试保留另一项偏好与原存储，最后一次选择优先', () => {
  const { open, storage, writes, values } = fixture([[skinKey, 'rose']])
  const denied = () => ({ ...storage, setItem() { throw new Error('QuotaExceededError') } })
  const failed = writePreference(SKIN_PREFERENCE, 'jade', denied)
  assert.deepEqual(failed, { value: 'jade', issue: 'save' })
  assert.deepEqual(retryPreference(SKIN_PREFERENCE, failed, denied), failed)
  const changed = writePreference(SKIN_PREFERENCE, 'violet', denied)
  assert.equal(values.get(skinKey), 'rose')
  const layout = writePreference(LAYOUT_PREFERENCE, 'focus', denied)
  assert.equal(values.has(layoutKey), false)
  assert.deepEqual(retryPreference(LAYOUT_PREFERENCE, layout, open), { value: 'focus', issue: null })
  assert.deepEqual(retryPreference(SKIN_PREFERENCE, changed, open), { value: 'violet', issue: null })
  assert.deepEqual(writes, [[layoutKey, 'focus'], [skinKey, 'violet']])
})

test('三列色卡的方向键环绕，Home 与 End 定位，Enter 和 Esc 留给按钮与面板', () => {
  for (let i = 0; i < 6; i++) {
    assert.equal(skinKeyIndex(i, 'ArrowRight'), (i + 1) % 6)
    assert.equal(skinKeyIndex(i, 'ArrowLeft'), (i + 5) % 6)
    assert.equal(skinKeyIndex(i, 'ArrowDown'), (i + 3) % 6)
    assert.equal(skinKeyIndex(i, 'ArrowUp'), (i + 3) % 6)
    assert.equal(skinKeyIndex(i, 'Home'), 0)
    assert.equal(skinKeyIndex(i, 'End'), 5)
    for (const key of ['Enter', ' ', 'Escape', 'Tab']) assert.equal(skinKeyIndex(i, key), null)
  }
})

test('低矮窗口、侧栏和缩放可视区：入口右对齐，面板边界不越出工作台且留出滚动空间', () => {
  const anchor = { left: 1032, right: 1120, top: 50, bottom: 82 }
  const wide = { left: 0, right: 1440, top: 0, bottom: 900 }
  const app = { ...wide, left: 280, top: 32 }
  assert.deepEqual(placeSkinPanel(anchor, wide, app, 264), { left: 784, top: 88, width: 336, maxHeight: 264 })
  for (const [width, height] of [[320, 240], [390, 320], [838, 300], [1440, 390], [390, 844]]) {
    const viewport = { left: 270, top: 24, right: 280 + width, bottom: 32 + height }
    for (const y of [42, 100, viewport.bottom - 42]) {
      const trigger = { left: 306, right: 338, top: y, bottom: y + 32 }
      const pos = placeSkinPanel(trigger, viewport, app, 264)
      assert.ok(pos.left >= app.left + 8 && pos.top >= app.top + 8)
      assert.ok(pos.left + pos.width <= Math.min(viewport.right, app.right) - 8)
      assert.ok(pos.top + pos.maxHeight <= viewport.bottom - 8)
      assert.ok(pos.maxHeight >= 72 && pos.maxHeight <= 264)
    }
  }
  assert.match(APPEARANCE_CONTROLS_CSS, /grid-template-columns:repeat\(3,/)
  assert.match(APPEARANCE_CONTROLS_CSS, /\.wb-skin-panel\s*\{[^}]*overflow:auto/)
  assert.match(APPEARANCE_CONTROLS_CSS, /\.wb-appearance button:focus-visible/)
})

test('标题区提供版式按钮、带当前颜色的入口及六个色卡按钮，当前项唯一', () => {
  function Header() { return createElement(AppearanceControls, { appearance: useWorkbenchAppearance() }) }
  const initial = renderToStaticMarkup(createElement(Header))
  assert.match(initial, /aria-pressed="true"[^>]*>经典版/)
  assert.match(initial, /aria-pressed="false"[^>]*>新版/)
  assert.match(initial, /aria-expanded="false"/)
  assert.match(initial, /aria-label="换肤，当前为雾蓝"/)
  assert.equal((initial.match(/aria-pressed="true"/g) ?? []).length, 2)
  assert.equal((initial.match(/class="wb-skin-option"/g) ?? []).length, 6)
  for (const skin of skins) assert.ok(initial.includes(`data-wb-skin="${skin}"`))
  assert.doesNotMatch(initial, /读取失败|未保存|重试/)
  for (const issue of ['read', 'save']) {
    const appearance = { layout: 'focus', skin: 'rose', issue }
    const html = renderToStaticMarkup(createElement(AppearanceControls, { appearance }))
    assert.match(html, /aria-pressed="true"[^>]*>新版/)
    assert.match(html, /换肤，当前为蔷薇/)
    assert.match(html, issue === 'read' ? /读取失败/ : /未保存/)
    assert.match(html, /重试/)
  }
})

test('偏好逻辑不依赖浏览器或 React，组件不直接访问存储或修改宿主根节点', () => {
  const model = stripComments(read('src/client/workbenchAppearance.ts'))
  const controls = stripComments(read('src/client/components/AppearanceControls.tsx'))
  assert.doesNotMatch(model, /\b(?:window|document|localStorage|react)\b/)
  assert.doesNotMatch(controls, /localStorage|documentElement|document\.body/)
  assertClientCount(assert, /dsh-personal-workbench\.layout\.v1/g, 1, '版式键由偏好模块唯一持有')
  assertClientCount(assert, /dsh-personal-workbench\.skin\.v1/g, 1, '配色键由偏好模块唯一持有')
})
