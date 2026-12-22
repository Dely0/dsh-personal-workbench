import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'tsdown'
import { utils, write } from 'xlsx'
import config from './build.config.mjs'
import { discoverBrowser } from '../../verify/browser.mjs'
import { launchDebugBrowser } from '../../verify/cdp.mjs'
import { makeQuickAttachmentRoutes } from '../../../lib/api/routes/quick-attachments.js'

// 独立浏览器 + 真实组件/Hook/附件路由。会话驱动采用内存替身，不连接 DSH 或模型服务。
const output = fileURLToPath(new URL('../../../_local-build/ai-dialogs/', import.meta.url))
await mkdir(output, { recursive: true })
await build({ ...config, config: false })
const attachmentRoute = makeQuickAttachmentRoutes()[0]
const server = createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/workbench/quick-attachments/')) {
      await new Promise((resolve) => setTimeout(resolve, 400))
      return attachmentRoute.handler(req, res)
    }
    if (req.url === '/fixture.js') { res.setHeader('content-type', 'text/javascript'); return res.end(await readFile(`${output}/fixture.iife.js`)) }
    if (req.url.startsWith('/api/')) {
      const body = req.url.includes('/skills') ? { available: false, skills: [] }
        : req.url.includes('memory-context') ? { context: '' }
          : req.url.includes('/ai-sessions') ? { session: { sessionId: 'existing-session' } }
            : req.url.includes('/personas/bind') ? { binding: null } : { ok: true }
      res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(body))
    }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>')
  } catch (error) { res.statusCode = 500; res.end(String(error)) }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let browser
const checks = []
try {
  const discovered = discoverBrowser()
  assert.equal(discovered.ok, true, discovered.reason)
  browser = await launchDebugBrowser({ browserPath: discovered.path, tmpRoot: `${output}/browser-temp` })
  await browser.goto(`http://127.0.0.1:${server.address().port}`)
  const waitFor = (expression) => browser.waitFor(`return ${expression};`)
  await waitFor('window.fixture?.log.ready === true')
  const evaluate = async (expression) => browser.evaluate(expression)
  const click = async (selector) => {
    const point = await evaluate(`const e=document.querySelector(${JSON.stringify(selector)}); if(!e) throw Error('Missing ${selector}'); e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};`)
    await browser.clickAt(point.x, point.y)
  }
  const chooseEffort = async (value) => {
    await evaluate(`const e=document.querySelector('select[aria-label="思考强度"]'); e.value=${JSON.stringify(value)}; e.dispatchEvent(new Event('change',{bubbles:true})); return true;`)
    await waitFor(`document.querySelector('select[aria-label="思考强度"]').value === ${JSON.stringify(value)}`)
  }
  const screenshot = async (name) => {
    const { data } = await browser.cdp.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(`${output}/${name}.png`, Buffer.from(data, 'base64'))
  }
  const dimensions = async (width, height, theme = 'light') => {
    await browser.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await evaluate(`document.documentElement.style.colorScheme=${JSON.stringify(theme)}; return true;`)
  }
  const open = async (mode) => { await evaluate(`window.fixture.open(${JSON.stringify(mode)}); return true;`); await waitFor('!!document.querySelector(".wb-ai-dialog")') }
  const cancel = async () => { await click('.wb-dialog-foot .wb-btn'); await waitFor('!document.querySelector(".wb-ai-dialog")') }
  const layout = async () => {
    const measured = await evaluate(`const d=document.querySelector('.wb-ai-dialog'), b=d.querySelector('.wb-dialog-body'), f=d.querySelector('.wb-dialog-foot'), r=d.getBoundingClientRect(), fr=f.getBoundingClientRect(); return {horizontal:b.scrollWidth>b.clientWidth+1, left:r.left, right:r.right, top:r.top, bottom:r.bottom, footer:fr.bottom<=innerHeight, width:innerWidth, height:innerHeight, name:d.getAttribute('aria-labelledby')};`)
    assert.equal(measured.horizontal, false, JSON.stringify(measured))
    assert.ok(measured.left >= 0 && measured.right <= measured.width + 1 && measured.top >= 0 && measured.bottom <= measured.height + 1 && measured.footer, JSON.stringify(measured))
    assert.ok(measured.name)
  }
  const attach = async (files) => {
    await evaluate(`const input=document.querySelector('.wb-attachments input'); const transfer=new DataTransfer(); ${files.map(({ name, type = '', data }) => `transfer.items.add(new File([Uint8Array.from(atob(${JSON.stringify(data)}),c=>c.charCodeAt(0))],${JSON.stringify(name)},{type:${JSON.stringify(type)}}));`).join('')} input.files=transfer.files; input.dispatchEvent(new Event('change',{bubbles:true})); return true;`)
    if (files.some((file) => !file.type?.startsWith('image/'))) {
      await waitFor('!!document.querySelector(".wb-attachment-status")')
      assert.equal(await evaluate('return document.querySelector(".wb-dialog-foot .primary").disabled'), true)
    }
    await waitFor('!document.querySelector(".wb-attachment-status")')
  }
  const markdown = { name: '验收需求.md', data: Buffer.from('# 验收资料\n需要支持中文附件与表格。').toString('base64') }
  const image = { name: '示意图.png', type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' }
  const workbook = utils.book_new(); utils.book_append_sheet(workbook, utils.aoa_to_sheet([['需求', '数量'], ['支持Excel', 4]]), '验收')
  const excel = { name: '验收清单.xlsx', data: write(workbook, { bookType: 'xlsx', type: 'buffer' }).toString('base64') }

  await dimensions(1440, 1000)
  await click('#opener')
  await waitFor('document.activeElement?.matches(".wb-intake-composer input")')
  await attach([markdown, excel, image])
  assert.equal(await evaluate('return document.querySelectorAll(".wb-quick-attach-item").length'), 3)
  await click('.wb-model-picker')
  await waitFor('!!document.querySelector(".wb-model-menu")')
  const menu = await evaluate(`const r=document.querySelector('.wb-model-menu').getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};`)
  assert.ok(menu.top >= 0 && menu.bottom <= 1000 && menu.left >= 0 && menu.right <= 1440)
  await browser.clickByText('推理模型', '.wb-model-option')
  await chooseEffort('high')
  await layout()
  await screenshot('intake-light')
  await chooseEffort('')
  assert.equal(await evaluate('return document.querySelector("select[aria-label=思考强度]").value'), '')
  await chooseEffort('high')
  await click('.wb-dialog-foot .primary')
  await waitFor('window.fixture.log.prompts.length === 1')
  let sent = await evaluate('return {parts:window.fixture.log.prompts.at(-1),model:window.fixture.log.selections.at(-1)}')
  assert.equal(sent.model.reasoningEffort, 'high')
  assert.equal(sent.parts[0].type, 'image')
  assert.match(sent.parts.at(-1).text, /需要支持中文附件与表格/)
  assert.match(sent.parts.at(-1).text, /支持Excel/)
  checks.push('智能录入的真实附件路由、图片正文、思考强度与发送透传')

  for (const [index, mode] of ['execute', 'consult', 'breakdown'].entries()) {
    await dimensions(index === 1 ? 390 : 1080, index === 2 ? 500 : 900, index === 0 ? 'dark' : 'light')
    await open(mode)
    assert.equal(await evaluate('return document.querySelectorAll(".wb-quick-attach-item").length'), 0)
    await attach([markdown, image])
    await chooseEffort(index === 0 ? 'low' : 'high')
    await layout()
    if (index < 2) await screenshot(`${mode}-${index === 0 ? 'dark' : 'narrow'}`)
    await click('.wb-dialog-foot .primary')
    await waitFor(`window.fixture.log.prompts.length === ${index + 2}`)
    sent = await evaluate('return {parts:window.fixture.log.prompts.at(-1),model:window.fixture.log.selections.at(-1)}')
    assert.equal(sent.model.reasoningEffort, index === 0 ? 'low' : 'high')
    assert.equal(sent.parts[0].type, 'image')
    assert.match(sent.parts.at(-1).text, /需要支持中文附件与表格/)
    checks.push(`${mode} 的附件和最新模型快照发送`)
  }

  await dimensions(390, 680)
  await open('execute')
  await click('.wb-model-picker')
  await browser.clickByText('普通模型', '.wb-model-option')
  assert.equal(await evaluate('return document.querySelector("select[aria-label=思考强度]").disabled'), true)
  await click('.wb-model-picker')
  await browser.clickByText('推理模型', '.wb-model-option')
  assert.equal(await evaluate('return document.querySelector("select[aria-label=思考强度]").value'), 'medium')
  await attach([markdown])
  await cancel()
  await open('consult')
  assert.equal(await evaluate('return document.querySelectorAll(".wb-quick-attach-item").length'), 0)
  await click('.wb-ai-options > summary')
  await layout()
  await evaluate(`const files=new DataTransfer(); files.items.add(new File(['拖入的需求'], '拖入.md')); document.querySelector('.wb-attachments').dispatchEvent(new DragEvent('drop',{dataTransfer:files,bubbles:true,cancelable:true})); return true;`)
  await waitFor('document.querySelectorAll(".wb-quick-attach-item").length === 1')
  await evaluate(`const files=new DataTransfer(); files.items.add(new File(['粘贴的需求'], '粘贴.md')); document.querySelector('.wb-ai-form textarea').dispatchEvent(new ClipboardEvent('paste',{clipboardData:files,bubbles:true,cancelable:true})); return true;`)
  await waitFor('document.querySelectorAll(".wb-quick-attach-item").length === 2')
  await click('.wb-quick-attach-remove')
  assert.equal(await evaluate('return document.querySelectorAll(".wb-quick-attach-item").length'), 1)
  await cancel()
  checks.push('切模型清除旧档位，取消后无附件泄漏，窄屏折叠区无溢出')
  checks.push('解析中禁用提交，拖放、粘贴与移除附件均生效')

  await open('execute')
  await click('.wb-model-picker')
  await browser.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await browser.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor('!document.querySelector(".wb-model-menu") && !!document.querySelector(".wb-ai-dialog")')
  await cancel()

  await open('plan')
  await chooseEffort('high')
  const count = await evaluate('return window.fixture.log.prompts.length')
  await click('.wb-dialog-foot .primary')
  await waitFor(`window.fixture.log.prompts.length === ${count + 1}`)
  checks.push('修改思考强度后不会因复用已有会话而吞掉选择')

  for (const mode of ['review', 'report', 'idea_association', 'idea_brainstorm', 'knowledge_doc']) {
    await open(mode)
    await attach([markdown])
    await chooseEffort('low')
    const before = await evaluate('return window.fixture.log.prompts.length')
    await click('.wb-dialog-foot .primary')
    await waitFor(`window.fixture.log.prompts.length === ${before + 1}`)
    const latest = await evaluate('return {parts:window.fixture.log.prompts.at(-1),model:window.fixture.log.selections.at(-1)}')
    assert.equal(latest.model.reasoningEffort, 'low')
    assert.match(latest.parts.at(-1).text, /需要支持中文附件与表格/)
  }
  checks.push('复盘、报告、点子关联、头脑风暴与知识总结的附件和思考强度发送')

  await dimensions(1080, 900)
  await click('#opener')
  await browser.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await browser.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor('!document.querySelector(".wb-ai-dialog") && document.activeElement?.id === "opener"')
  checks.push('打开时聚焦主输入，Escape 关闭后恢复触发按钮焦点')
  await click('#opener')
  await attach([markdown])
  await click('.wb-dialog-close')
  await click('#opener')
  assert.equal(await evaluate('return document.querySelectorAll(".wb-quick-attach-item").length'), 0)
  await cancel()
  checks.push('录入关闭后清理附件，新任务无旧附件残留')
  assert.deepEqual(browser.pageErrors, [])
  const report = { browser: discovered.source, checks, screenshots: ['intake-light.png', 'execute-dark.png', 'consult-narrow.png'], desktopDSH: false }
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  if (browser) console.error(JSON.stringify({ errors: browser.pageErrors, console: browser.consoleLines, page: await browser.evaluate('return document.body.innerText') }, null, 2))
  throw error
} finally {
  if (browser) await browser.close()
  await new Promise((resolve) => server.close(resolve))
}
