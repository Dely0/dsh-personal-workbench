import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'

const require = createRequire(import.meta.url)
const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('#23: 客户端从 DSH 模块表取得 React 和 ReactDOM，加载时不依赖 React 18 私有字段', () => {
  const entries = []
  runInNewContext(code, { window: { __ModuleLoader__: { load: entry => entries.push(entry) } } })
  assert.equal(entries.length, 1)
  assert.equal(entries[0].id, '@dely0/dsh-personal-workbench')

  // 模拟 React 19 不再暴露旧版 internals。即使构建环境用 React 18，也能重现错误混装。
  const react = { ...require('react') }
  delete react.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const shared = new Map([
    ['react', react],
    ['react/jsx-runtime', require('react/jsx-runtime')],
    ['react-dom', require('react-dom')],
  ])
  const requested = new Set()
  const plugin = entries[0].factory(id => {
    assert.ok(shared.has(id), `不支持的外部模块 ${id}`)
    requested.add(id)
    return shared.get(id)
  })
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual(requested, new Set(shared.keys()))
  assert.equal(code.includes('ReactCurrentBatchConfig'), false)
})
