/**
 * 预设内的「管家个性设定」段落。
 *
 * 每次组装系统提示时重读一次 `persona.json`，所以用户在设置页保存后，下一条
 * 回复就按新人格说话，不需要重启；直接用编辑器改文件也是同理。
 *
 * 只有本包自带**不含个人信息**的出厂设定，别人的机器上第一次运行就是这个样子。
 */
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderPersonaText } from './persona-render.js'
import { readSettings } from './settings-store.js'

/** 预设内可编辑的「管家个性设定」段落。 */
export const name = 'fnos-butler-extra-persona'

/** 注册到当前 Agent 的 systemPrompt 服务上。 */
export const inject = ['systemPrompt']

const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ORDER = 100

/**
 * 读取设定并渲染段落；文件不存在时返回出厂设定的段落，读取失败时留空并记一条告警。
 * @param ctx - 插件上下文。
 * @param options - 文件路径覆盖项。
 * @returns Markdown 段落。
 */
function render(ctx, options) {
  try {
    const { settings, warning } = readSettings(options)
    if (warning !== null) ctx.logger?.warn?.(`fnos-butler: ${warning}`)
    return renderPersonaText(settings)
  } catch (error) {
    ctx.logger?.warn?.(`fnos-butler: 读取人格设定失败：${String(error)}`)
    return ''
  }
}

/**
 * 注册段落。`config.path` / `config.file` 可把设定文件指到别处（绝对路径，或相对本包目录）。
 * @param ctx - 插件上下文。
 * @param config - 行配置。
 */
export function apply(ctx, config = {}) {
  const order =
    typeof config.order === 'number' && Number.isFinite(config.order) ? config.order : DEFAULT_ORDER
  const relative = typeof config.path === 'string' && config.path.length > 0 ? config.path : undefined
  const file =
    relative === undefined
      ? undefined
      : relative.startsWith('/') || /^[A-Za-z]:[\\/]/u.test(relative)
        ? relative
        : `${PACKAGE_DIR}/${relative}`

  ctx.systemPrompt.section({
    name: 'fnos-butler:persona',
    order,
    text: () => render(ctx, file === undefined ? {} : { file }),
    interpolate: false,
  })
}
