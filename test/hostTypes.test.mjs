/**
 * AX-H02（批次2 H01）：**构建期类型源必须与运行时同一线**。
 *
 * ## 为什么要有这条判据
 *
 * 插件的 `peerDependencies` 声明的是"我兼容哪些宿主"；`devDependencies` 里那三个
 * `@deepseek-ai/*` 才是**编译时看到的 API**。两者长期不一致时会出现最讨厌的一类问题：
 * 类型检查全绿、代码也能构建，但用的是**运行时不一定存在**的签名 ——
 * 而 `tsconfig` 对宿主类型是 `unknown`/`any` 的地方它根本看不见（项目规范第 11 节）。
 *
 * 适配 DSH `0.4.0-rc.2` 时，构建类型源必须同步到整套 `0.4.0-rc.2` 包，
 * Cordis 必须落在宿主要求的 `~4.3.0` 线上，避免类型通过但运行时签名不一致。
 *
 * ## 判据的两面（只对齐一面就会出事）
 *
 * 1. **构建期**：devDeps 必须落在运行时那一线（0.4.0-rc.2 / cordis ~4.3.0）；
 * 2. **声明面不许收窄**：peer 区间**仍然要含老线**（`0.1.5-rc.1` / `0.1.0-rc.6`）——
 *    对齐类型源不等于放弃老宿主；老宿主靠运行时的能力探测（`ctx.get` / 可选服务）活着，
 *    不是靠类型。把 peer 收成只认 0.2 会让所有 0.1.x 用户被 DSH 的兼容性预检**静默禁用**。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const dev = pkg.devDependencies ?? {}
const peers = pkg.peerDependencies ?? {}

test('AX-H02: 构建期 DSH 类型源整套对齐到 0.4.0-rc.2', () => {
  for (const name of [
    '@deepseek-ai/dsh-commands',
    '@deepseek-ai/dsh-host-webserver',
    '@deepseek-ai/dsh-llm',
    '@deepseek-ai/dsh-scope',
    '@deepseek-ai/dsh-system-prompt',
    '@deepseek-ai/dsh-tools',
  ]) {
    const version = String(dev[name] ?? '')
    assert.equal(version, '0.4.0-rc.2', `${name} 必须对齐到 0.4.0-rc.2，当前：${version}`)
  }
})

test('AX-H02: cordis 的开发期类型必须对齐 DSH 0.4 的 ~4.3.0 要求', () => {
  const cordis = String(dev['@deepseek-ai/cordis'] ?? '')
  assert.equal(cordis, '~4.3.0', `devDependencies 必须与 DSH 0.4 的 cordis peer 区间一致，当前：${cordis}`)
})

test('AX-H02: 与宿主紧耦合的 timer 插件必须是精确版本（跟着宿主走，不许写成区间）', () => {
  const timer = String(dev['@deepseek-ai/cordis-plugin-timer'] ?? '')
  assert.equal(timer, '1.4.0', `timer 插件必须钉在 DSH 0.4 使用的 1.4.0，当前：${timer}`)
})

test('AX-H02: 对齐类型源**不许**收窄 peer 区间（老宿主仍要声明兼容）', () => {
  /**
   * 这一条是反面：只有"devDeps 对齐"这一面的话，顺手把 peer 收成 `^0.4.0-rc.2`
   * 也能全绿 —— 而那正是 v1.15.8 修过的那个事故（老用户被静默禁用）。
   */
  for (const [name, rangeExpect] of [
    ['@deepseek-ai/dsh-commands', '0.1.5-rc.1'],
    ['@deepseek-ai/dsh-host-webserver', '0.1.0-rc.6'],
    ['@deepseek-ai/dsh-scope', '0.1.0-rc.1'],
    ['@deepseek-ai/dsh-system-prompt', '0.1.0-rc.6'],
    ['@deepseek-ai/dsh-tools', '0.1.0-rc.6'],
  ]) {
    const range = String(peers[name] ?? '')
    assert.ok(range.includes(rangeExpect), `${name} 的 peer 区间必须仍含老线 ${rangeExpect}，当前：${range}`)
    assert.ok(range.includes('0.2.0-rc.1'), `${name} 的 peer 区间必须含新线 0.2.0-rc.1，当前：${range}`)
    assert.ok(range.includes('0.3.0-rc.2'), `${name} 的 peer 区间必须含 0.3.0-rc.2，当前：${range}`)
    assert.ok(range.includes('0.4.0-rc.0'), `${name} 的 peer 区间必须含 0.4.0-rc.0，当前：${range}`)
  }
})
