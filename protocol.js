/**
 * 宿主与浏览器共用的接口常量。
 *
 * 零依赖、无副作用：`settings.js` 直接 import；浏览器 bundle 里内联同样的字面量
 * （客户端 bundle 不能 import 宿主模块）。改这里的值时，`client.js` 顶部那组
 * 常量要一起改。
 */

/** 人格设定的接口路径：GET 读取、POST 预览/保存/恢复。 */
export const PERSONA_PATH = '/fnos-butler/persona'

/** 检查更新的接口路径：GET 比对已装版本与仓库里的最新版本。 */
export const UPDATE_PATH = '/fnos-butler/update'

/** 请求体上限（字节）：一份设定最多几 KB，留足余量。 */
export const MAX_BODY_BYTES = 64 * 1024

/** POST 支持的动作。 */
export const ACTIONS = Object.freeze(['preview', 'save', 'reset'])
