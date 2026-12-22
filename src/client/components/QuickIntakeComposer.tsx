import { useI18n } from '../i18n.js'
import type { ClipboardEvent } from 'react'

export type QuickIntakeComposerProps = {
  title: string
  description: string
  includeSubtasks: boolean
  onTitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onIncludeSubtasksChange: (value: boolean) => void
  onPasteAttachments: (event: ClipboardEvent<HTMLDivElement>) => void
}

/** 快速录入的核心字段。AI 会继续对话澄清，最终内容仍通过任务草稿确认。 */
export function QuickIntakeComposer({
  title, description, includeSubtasks, onTitleChange, onDescriptionChange, onIncludeSubtasksChange, onPasteAttachments,
}: QuickIntakeComposerProps): JSX.Element {
  const { t } = useI18n()
  return (
    <div className="wb-intake-composer" onPaste={onPasteAttachments}>
      <label className="wb-field">
        <span>{t('任务标题')}</span>
        <input
          data-autofocus
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={t('标题可选')}
        />
      </label>
      <label className="wb-field">
        <span>{t('需求与目标')}</span>
        <textarea
          rows={5}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          placeholder={t('描述任务背景、目标或约束')}
        />
      </label>
      <label className="wb-intake-breakdown">
        <input
          type="checkbox"
          checked={includeSubtasks}
          onChange={(event) => onIncludeSubtasksChange(event.target.checked)}
        />
        <span>{t('同时拆成子任务')}</span>
      </label>
    </div>
  )
}
