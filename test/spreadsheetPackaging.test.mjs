import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { utils, write } from 'xlsx'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('安装依赖不含 URL 或其他非 registry 依赖，SheetJS 仅用于构建', () => {
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, specifier] of Object.entries(pkg[field] ?? {})) {
      assert.doesNotMatch(specifier, /(?:https?:|git[+:]|github:|file:|link:|workspace:)/i, `${field}.${name}`)
    }
  }
  assert.equal(pkg.dependencies.xlsx, undefined)
  assert.equal(pkg.devDependencies.xlsx, 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz')
})

test('SheetJS 版权和许可全文随解析产物发布', () => {
  assert.ok(pkg.files.includes('LICENSE-SheetJS'))
  assert.equal(
    readFileSync(new URL('../LICENSE-SheetJS', import.meta.url), 'utf8').replaceAll('\r\n', '\n'),
    readFileSync(new URL('../node_modules/xlsx/LICENSE', import.meta.url), 'utf8').replaceAll('\r\n', '\n'),
  )
  const bundle = readFileSync(new URL('../lib/api/spreadsheet-text.js', import.meta.url), 'utf8')
  assert.match(bundle, /SheetJS CE 0\.20\.3, Copyright \(C\) 2013-present SheetJS/)
  assert.match(bundle, /LICENSE-SheetJS/)
})

test('独立目录中仅复制两个解析产物即可读取 XLSX/XLS，无需 xlsx 运行时依赖', () => {
  const directory = mkdtempSync(join(tmpdir(), 'workbench-spreadsheet-bundle-'))
  try {
    writeFileSync(join(directory, 'package.json'), '{"type":"module"}\n')
    for (const name of ['spreadsheet-text.js', 'spreadsheet-worker.js']) {
      copyFileSync(new URL(`../lib/api/${name}`, import.meta.url), join(directory, name))
    }
    const book = utils.book_new()
    utils.book_append_sheet(book, utils.aoa_to_sheet([['独立安装', 42]]), '需求')
    for (const format of ['xlsx', 'xls']) writeFileSync(join(directory, `fixture.${format}`), write(book, { bookType: format, type: 'buffer' }))
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict'
      import { readFileSync } from 'node:fs'
      import { Worker } from 'node:worker_threads'
      import { createRequire } from 'node:module'
      assert.throws(() => createRequire(import.meta.url).resolve('xlsx'), { code: 'MODULE_NOT_FOUND' })
      for (const format of ['xlsx', 'xls']) {
        const result = await new Promise((resolve, reject) => {
          const worker = new Worker(new URL('./spreadsheet-worker.js', import.meta.url), {
            workerData: readFileSync('fixture.' + format), execArgv: [],
          })
          worker.once('message', resolve)
          worker.once('error', reject)
          worker.once('exit', () => reject(new Error('Worker exited without a result')))
        })
        assert.match(result.content, /独立安装\\t42/)
        assert.equal(result.truncated, false)
      }
    `], { cwd: directory, encoding: 'utf8', timeout: 15000, env: { ...process.env, NODE_PATH: '' } })
    assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
