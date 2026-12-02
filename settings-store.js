/**
 * 「飞牛管家」人格设定的落盘层。
 *
 * 一份 JSON 文件，**刻意放在包目录之外**（`$DSH_HOME/fnos-butler/persona.json`），
 * 原因很实际：插件更新时会先整体删除旧版本再装新的，设定如果留在包目录里就会
 * 跟着一起被删掉。搬到数据目录后，升级、卸载、重装都不会碰它。
 *
 * 位置不硬编码：`DSH_HOME` 环境变量优先，否则退回 `~/.dsh`（与
 * `@deepseek-ai/dsh-home-paths` 的解析顺序一致，但本包不依赖它——它不在
 * profile 的模块解析路径里）。测试或特殊部署可以用 `file` 选项指定别处。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_SETTINGS, normalizeSettings, renderPersonaText } from './persona-render.js'

/** 本包目录（跟随安装位置，不写死）。 */
const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))

/**
 * 解析 DSH 数据根目录。
 *
 * 与宿主一致：显式环境变量优先，空值视为未设置，最后退回 `~/.dsh`。
 * @returns 数据根目录的绝对路径。
 */
function resolveDataHome() {
  const configured = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : ''
  return configured.length > 0 ? configured : join(homedir(), '.dsh')
}

/** 本插件的私有数据目录（包目录之外，更新时不会被替换）。 */
export const DATA_DIR = join(resolveDataHome(), 'fnos-butler')

/** 设定文件路径。 */
export const SETTINGS_FILE = join(DATA_DIR, 'persona.json')

/** 旧版纯文本人格文件；只作为首次迁移的来源，不再写入。 */
export const LEGACY_FILE = join(DATA_DIR, 'persona.md')

/**
 * 老版本把设定放在包目录里，这两个常量只用于一次性迁移。
 * 千万不能省：用户升级到本版本时，设定还在旧位置。
 */
const PACKAGE_LEGACY_FILE = join(PACKAGE_DIR, 'persona.json')
const PACKAGE_LEGACY_MD = join(PACKAGE_DIR, 'persona.md')

/** 说明这段内容归谁维护。 */
const PROVENANCE = '以下内容由「飞牛管家」预设在本机维护，用户可在「飞牛管家人格」页面修改'

/**
 * 解析实际使用的文件路径。
 * @param options - 可选的 `file`（绝对路径）与 `legacyFile`。
 * @returns 设定文件与旧文件的绝对路径。
 */
function resolvePaths(options = {}) {
  const file = typeof options.file === 'string' && options.file.length > 0 ? options.file : SETTINGS_FILE
  const legacyFile =
    typeof options.legacyFile === 'string' && options.legacyFile.length > 0
      ? options.legacyFile
      : file === SETTINGS_FILE
        ? LEGACY_FILE
        : join(dirname(file), 'persona.md')
  return { file, legacyFile }
}

/**
 * 从旧版 persona.md 里取出正文：去掉标题行、来源说明行与 HTML 注释。
 * @param legacyFile - 旧文件路径。
 * @returns 正文；文件不存在或读不到时为空串。
 */
function readLegacyBody(legacyFile) {
  let raw
  try {
    raw = readFileSync(legacyFile, 'utf8')
  } catch {
    return ''
  }
  return raw
    .replace(/<!--[\s\S]*?-->/gu, '')
    .split('\n')
    .map((line) => line.trim())
    // 标题行（`# …`）、渲染段落自带的标题与来源说明都不属于正文。
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('以下内容'))
    .join('\n')
    .trim()
}

/**
 * 把老版本留在包目录里的设定搬到数据目录。
 *
 * 只在「新位置还没有文件、旧位置有文件」时动作，因此幂等；失败静默降级，
 * 不阻塞读取。这一步很关键：插件更新会替换整个包目录，不搬就会丢设定。
 * @param file - 新位置路径。
 * @returns 迁移来源的描述，没有可迁移的内容时为 `null`。
 */
function migrateFromPackageDir(file) {
  if (existsSync(file)) return null
  if (existsSync(PACKAGE_LEGACY_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(PACKAGE_LEGACY_FILE, 'utf8'))
      writeSettings(parsed, { file })
      return 'file'
    } catch {
      return null
    }
  }
  if (existsSync(PACKAGE_LEGACY_MD)) {
    const body = readLegacyBody(PACKAGE_LEGACY_MD)
    if (body.length > 0) {
      try {
        writeSettings({ ...DEFAULT_SETTINGS, template: 'custom', personality: body }, { file })
        return 'legacy'
      } catch {
        return null
      }
    }
  }
  return null
}

/**
 * 读取当前生效的人格设定。
 *
 * 优先级：数据目录的 persona.json → 迁移过来的旧设定 → 出厂默认。任何读取或
 * 解析失败都退回下一级，并把原因带回去，供设置页显示。
 * @param options - 见 {@link resolvePaths}。
 * @returns `{ settings, source, warning }`；`source` 为 `file` / `legacy` / `default`。
 */
export function readSettings(options = {}) {
  const { file, legacyFile } = resolvePaths(options)
  // 老版本把设定留在包目录里，先搬走再读；只在新位置为空时发生一次。
  if (file === SETTINGS_FILE && typeof options.file !== 'string') migrateFromPackageDir(file)
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      return { settings: normalizeSettings(parsed), source: 'file', warning: null }
    } catch (error) {
      return {
        settings: normalizeSettings(DEFAULT_SETTINGS),
        source: 'default',
        warning: `persona.json 无法解析，已回退到出厂设定：${String(error?.message ?? error)}`,
      }
    }
  }
  const legacy = readLegacyBody(legacyFile)
  if (legacy.length > 0) {
    return {
      settings: normalizeSettings({ ...DEFAULT_SETTINGS, template: 'custom', personality: legacy }),
      source: 'legacy',
      warning: null,
    }
  }
  return { settings: normalizeSettings(DEFAULT_SETTINGS), source: 'default', warning: null }
}

/**
 * 写入人格设定。先写临时文件再改名，避免写一半被打断留下坏文件。
 * @param input - 任意形状的设定，写入前会规范化。
 * @param options - 见 {@link resolvePaths}。
 * @returns 真正落盘的设定。
 */
export function writeSettings(input, options = {}) {
  const { file } = resolvePaths(options)
  const settings = normalizeSettings(input)
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
  renameSync(temp, file)
  return settings
}

/**
 * 恢复出厂设定：直接覆盖写入默认值。
 * @param options - 见 {@link resolvePaths}。
 * @returns 写入后的设定。
 */
export function resetSettings(options = {}) {
  return writeSettings(DEFAULT_SETTINGS, options)
}

/**
 * 生成注入系统提示的完整段落。
 * @param options - 见 {@link resolvePaths}。
 * @returns Markdown 段落。
 */
export function renderPersonaSection(options = {}) {
  const { settings } = readSettings(options)
  return renderPersonaText(settings, PROVENANCE)
}
