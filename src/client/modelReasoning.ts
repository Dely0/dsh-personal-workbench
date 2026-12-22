import type { ModelCatalogModel, ModelProviderGroup, QuickModelSelection } from './viewTypes.js'

/** 只接受当前模型目录中真实存在的强度，切换模型不会遗留旧模型的档位。 */
export function selectionForModel(provider: string, model: ModelCatalogModel, effortId = model.reasoning?.defaultEffort): QuickModelSelection {
  const effort = model.reasoning?.efforts.find((item) => item.id === effortId)
  return {
    provider, model: model.id, label: model.name,
    ...(effort ? { reasoningEffort: effort.id, effortLabel: effort.name } : {}),
  }
}

export function reasoningModel(groups: readonly ModelProviderGroup[], selection: { provider: string; model: string } | null) {
  const group = groups.find((item) => item.id === selection?.provider)
  const model = group?.models.find((item) => item.id === selection?.model)
  return group && model ? { provider: group.id, model } : null
}
