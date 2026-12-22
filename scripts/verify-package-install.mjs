// Run through `pnpm test:package-install` to build, pack and install in an
// independent directory using DSH's exotic-subdependency restriction.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { utils, write } from 'xlsx'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const build = JSON.parse(readFileSync(join(root, 'lib/build-info.json'), 'utf8'))
const output = join(root, '_local-build', `package-install-${build.buildId}`)
mkdirSync(output, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'workbench-package-install-'))
const pnpm = process.env.npm_execpath
assert.ok(pnpm && /pnpm/i.test(pnpm), 'Run with pnpm test:package-install')
const tarball = join(output, `${pkg.name.replace('@', '').replace('/', '-')}-${pkg.version}-${build.buildId}.tgz`)
const report = { version: pkg.version, buildId: build.buildId, tarball, node: process.version, checks: [] }
let succeeded = false

function run(args, cwd, logName, expectFailure = false) {
  const result = spawnSync(process.execPath, [pnpm, ...args], {
    cwd, encoding: 'utf8', timeout: 180000, windowsHide: true,
    env: { ...process.env, NODE_PATH: '', CI: 'true' },
  })
  const log = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  writeFileSync(join(output, `${logName}.log`), log)
  if (result.error) throw result.error
  if (!expectFailure) assert.equal(result.status, 0, `${logName} failed\n${log}`)
  return { status: result.status, log }
}

function project(name, dependency, nodeLinker = 'hoisted') {
  const path = join(temp, name)
  mkdirSync(path)
  writeFileSync(join(path, 'package.json'), JSON.stringify({
    name, version: '0.0.0', private: true, type: 'module', packageManager: pkg.packageManager,
    dependencies: dependency,
  }, null, 2))
  // DSH supplies its peer packages. This fixture tests plugin installation
  // and the Excel worker without installing or starting another DSH host.
  writeFileSync(join(path, 'pnpm-workspace.yaml'), [
    'blockExoticSubdeps: true', 'autoInstallPeers: false',
    'ignoreScripts: true', `nodeLinker: ${nodeLinker}`, '',
  ].join('\n'))
  const configuration = run(['config', 'get', 'blockExoticSubdeps'], path, `${name}-policy`)
  assert.equal(configuration.log.trim(), 'true')
  return path
}

try {
  report.pnpm = run(['--version'], root, 'pnpm-version').log.trim()
  run(['--config.ignoreScripts=true', 'pack', '--out', tarball], root, 'pack')

  // A negative control proves the restriction is enforced, independently of
  // whether an older broken development tarball is still on this machine.
  const control = join(temp, 'control-source')
  mkdirSync(control)
  writeFileSync(join(control, 'package.json'), JSON.stringify({
    name: 'workbench-exotic-dependency-control', version: '0.0.0',
    dependencies: { xlsx: pkg.devDependencies.xlsx },
  }))
  const controlTarball = join(temp, 'control.tgz')
  run(['--config.ignoreScripts=true', 'pack', '--out', controlTarball], control, 'control-pack')
  const blocked = project('blocked-control', { 'workbench-exotic-dependency-control': `file:${controlTarball.replaceAll('\\', '/')}` })
  const rejection = run(['install', '--no-frozen-lockfile'], blocked, 'control-install', true)
  assert.notEqual(rejection.status, 0)
  assert.match(rejection.log, /ERR_PNPM_EXOTIC_SUBDEP/)
  report.checks.push('URL subdependency rejected with ERR_PNPM_EXOTIC_SUBDEP')

  for (const mode of ['hoisted', 'isolated']) {
    const consumer = project(`consumer-${mode}`, { [pkg.name]: `file:${tarball.replaceAll('\\', '/')}` }, mode)
    run(['install', '--no-frozen-lockfile'], consumer, `${mode}-install`)
    const workbook = utils.book_new()
    utils.book_append_sheet(workbook, utils.aoa_to_sheet([['安装验证', '数量'], ['中文附件', 42]]), '需求')
    for (const format of ['xlsx', 'xls']) {
      writeFileSync(join(consumer, `fixture.${format}`), write(workbook, { bookType: format, type: 'buffer', compression: true }))
    }
    writeFileSync(join(consumer, 'verify.mjs'), `
      import assert from 'node:assert/strict'
      import { readFileSync } from 'node:fs'
      import { createRequire } from 'node:module'
      import { dirname, join } from 'node:path'
      import { pathToFileURL } from 'node:url'
      const require = createRequire(import.meta.url)
      const installed = dirname(require.resolve(${JSON.stringify(`${pkg.name}/package.json`)}))
      const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
      assert.equal(manifest.dependencies.xlsx, undefined)
      assert.throws(() => createRequire(join(installed, 'package.json')).resolve('xlsx'), { code: 'MODULE_NOT_FOUND' })
      assert.match(readFileSync(join(installed, 'LICENSE-SheetJS'), 'utf8'), /Apache License/)
      const build = JSON.parse(readFileSync(join(installed, 'lib/build-info.json'), 'utf8'))
      assert.equal(build.buildId, ${JSON.stringify(build.buildId)})
      const { extractSpreadsheetIsolated } = await import(pathToFileURL(join(installed, 'lib/api/spreadsheet-extraction.js')))
      for (const format of ['xlsx', 'xls']) {
        const result = await extractSpreadsheetIsolated(readFileSync('fixture.' + format))
        assert.match(result.content, /中文附件\\t42/)
        assert.equal(result.truncated, false)
      }
      console.log(JSON.stringify({ buildId: build.buildId, formats: ['xlsx', 'xls'], externalXlsx: false }))
    `)
    const parsed = spawnSync(process.execPath, ['verify.mjs'], {
      cwd: consumer, encoding: 'utf8', timeout: 30000, windowsHide: true,
      env: { ...process.env, NODE_PATH: '' },
    })
    writeFileSync(join(output, `${mode}-worker.log`), `${parsed.stdout ?? ''}\n${parsed.stderr ?? ''}`)
    assert.equal(parsed.status, 0, `${parsed.error ?? ''}\n${parsed.stdout}\n${parsed.stderr}`)
    copyFileSync(join(consumer, 'pnpm-lock.yaml'), join(output, `${mode}-pnpm-lock.yaml`))
    report.checks.push(`${mode} install with blockExoticSubdeps=true and XLSX/XLS worker passed`)
  }
  succeeded = true
  console.log(JSON.stringify({ ...report, passed: true }, null, 2))
} finally {
  writeFileSync(join(output, 'report.json'), `${JSON.stringify({ ...report, passed: succeeded }, null, 2)}\n`)
  // Only remove the temporary directory this process created.
  rmSync(temp, { recursive: true, force: true })
}
