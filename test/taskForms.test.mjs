import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useTaskForms } from '../lib/client/hooks/useTaskForms.js'

/** 逐次渲染真实 hook。保留较早一轮的提交回调，在后续渲染中模拟慢请求返回。 */
function renderSteps(...steps) {
  let index = 0
  function TestForm() {
    const forms = useTaskForms()
    steps[index++](forms)
    return null
  }
  renderToStaticMarkup(createElement(TestForm))
  assert.equal(index, steps.length)
}

test('取消并重开新建弹窗后，旧创建回调不会关掉新表单', () => {
  let oldSuccess
  renderSteps(
    ({ actions }) => actions.toggleCreate(),
    ({ actions }) => {
      oldSuccess = actions.closeCreate
      actions.closeCreate()
    },
    ({ showForm, actions }) => {
      assert.equal(showForm, false)
      actions.toggleCreate()
    },
    () => oldSuccess(),
    ({ showForm, actions }) => {
      assert.equal(showForm, true)
      actions.closeCreate()
    },
    ({ showForm }) => assert.equal(showForm, false),
  )
})

test('即使重开同一父任务，旧回调也不能清掉子任务表单，换任务仍能关闭', () => {
  const parent = { id: 'a' }
  let oldSuccess, dismiss
  renderSteps(
    ({ actions }) => {
      dismiss = actions.dismissOnTaskChange
      actions.setSubtaskParent(parent)
    },
    ({ actions }) => {
      oldSuccess = () => actions.setSubtaskParent(null)
      actions.setSubtaskParent(null)
    },
    ({ actions }) => actions.setSubtaskParent(parent),
    () => oldSuccess(),
    ({ actions, subtaskParent }) => {
      assert.equal(subtaskParent, parent)
      actions.setSubtaskParent({ id: 'b' })
    },
    () => oldSuccess(),
    ({ actions, subtaskParent }) => {
      assert.equal(subtaskParent.id, 'b')
      assert.equal(actions.dismissOnTaskChange, dismiss)
      dismiss()
    },
    ({ subtaskParent }) => assert.equal(subtaskParent, null),
  )
})

test('普通重渲染不影响当前表单关闭，两个表单各自独立', () => {
  let success
  renderSteps(
    ({ actions }) => actions.toggleCreate(),
    ({ actions }) => {
      success = actions.closeCreate
      actions.setSubtaskParent({ id: 'x' })
    },
    () => success(),
    ({ showForm, subtaskParent, actions }) => {
      assert.equal(showForm, false)
      assert.equal(subtaskParent.id, 'x')
      actions.setSubtaskParent(null)
    },
    ({ subtaskParent }) => assert.equal(subtaskParent, null),
  )
})
