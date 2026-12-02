/**
 * 「检查更新」：比对本机已装版本与 GitHub 仓库里的最新版本。
 *
 * DSH 的插件管理器对 Git 安装的包不提供版本列表，也不显示更新角标
 * （`listVersions` 对 Git 来源直接返回 `not-updatable`，详情页的版本区块
 * 又只对 npm 包渲染）。所以更新只能由插件自己发现、由用户手动「卸载 →
 * 重装」完成。这个模块负责前半段：发现。
 *
 * 为什么在宿主做而不是浏览器：
 *   浏览器 fetch 外网要过 CORS 与页面的 CSP，NAS 上还常配代理；宿主是普通
 *   Node 进程，能直接读 `process.env.HTTPS_PROXY` 一类的环境，失败面更小。
 *
 * 网络不通是常态（NAS 在局域网里、GitHub 时好时坏），所以这里把「查不到」
 * 也当成一种正常结果返回，而不是抛错：界面安静地显示一句提示即可。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 包目录：已装版本从这里的 package.json 读。 */
const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))

/** 仓库坐标，与 package.json 的 repository 保持一致。 */
export const REPO = 'abon579/dsh-fnos-butler'

/** 默认分支。 */
const BRANCH = 'main'

/**
 * 最新版本的两个来源，按顺序尝试：
 *   1. `version.json` —— 仓库根目录的版本声明，可以附带更新说明；
 *   2. `package.json`  —— 兜底，省得两处版本号写岔了就被判成「已是最新」。
 */
const SOURCES = ['version.json', 'package.json']

/** 单次请求超时：GitHub 在国内经常很慢，给足时间但不至于卡住页面。 */
const TIMEOUT_MS = 8000

/** 结果缓存时间：同一个人反复点「检查更新」不重复打扰 GitHub。 */
const CACHE_MS = 60_000

/** 上一次查询的结果，`{ at, value }`。 */
let cache

/**
 * 读取本机已安装的版本号。
 * @returns 形如 `1.0.0` 的字符串；读不到时返回 `'0.0.0'`。
 */
export function installedVersion() {
  try {
    const manifest = JSON.parse(readFileSync(join(PACKAGE_DIR, 'package.json'), 'utf8'))
    return typeof manifest.version === 'string' ? manifest.version : '0.0.0'
  } catch {
    return '0.0.0'
  }
}

/**
 * 把版本号拆成可比较的段。
 * @param version - 形如 `1.2.3` 或 `1.2.3-rc.1` 的字符串。
 * @returns 数字段与预发布标识。
 */
function parseVersion(version) {
  const text = String(version).trim().replace(/^v/i, '')
  const [core, ...rest] = text.split('-')
  const numbers = core.split('.').map((part) => {
    const value = Number.parseInt(part, 10)
    return Number.isFinite(value) ? value : 0
  })
  while (numbers.length < 3) numbers.push(0)
  return { numbers, prerelease: rest.join('-') }
}

/**
 * 比较两个版本号。
 *
 * 只做检查更新够用的那部分语义：数字段逐位比较，预发布版本低于同号正式版。
 * 段数不足按 0 补齐，所以 `1.2` 与 `1.2.0` 相等。
 * @param a - 版本号。
 * @param b - 版本号。
 * @returns `1` 表示 a 更新，`-1` 表示 b 更新，`0` 表示相同。
 */
export function compareVersions(a, b) {
  const left = parseVersion(a)
  const right = parseVersion(b)
  for (let index = 0; index < 3; index += 1) {
    const diff = left.numbers[index] - right.numbers[index]
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  if (left.prerelease === right.prerelease) return 0
  if (left.prerelease === '') return 1
  if (right.prerelease === '') return -1
  return left.prerelease > right.prerelease ? 1 : -1
}

/**
 * 从 GitHub 读一个文件。
 *
 * 每次请求单独计时：`AbortSignal.timeout` 是绝对截止时间，几个请求共用一个信号
 * 会让后面的请求只剩前面用剩的时间，网络一慢就被判成超时。
 * @param file - 仓库里的文件名。
 * @param signal - 外部取消信号（可选）。
 * @returns 解析后的 JSON；读不到或不是 JSON 时返回 `undefined`。
 */
async function readRemote(file, signal) {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${file}`
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(url, {
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
    headers: {
      // 明确要原始内容，避免中间层返回 HTML 错误页。
      accept: 'application/json, text/plain, */*',
      'user-agent': 'dsh-fnos-butler-update-check',
    },
    redirect: 'follow',
  })
  if (!response.ok) return undefined
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * 查询有没有新版本。
 *
 * 返回值永远是「可以直接展示」的形状，不抛异常：
 *   - `{ ok: true, installed, latest, updateAvailable, notes?, url }`
 *   - `{ ok: false, installed, reason }` —— 网络不通、仓库还没发布、内容不认识
 * @param options - `force` 忽略缓存；`signal` 外部取消。
 * @returns 查询结果。
 */
export async function checkForUpdate(options = {}) {
  const installed = installedVersion()
  if (options.force !== true && cache !== undefined && Date.now() - cache.at < CACHE_MS) {
    return { ...cache.value, cached: true }
  }

  const signal = options.signal
  const url = `https://github.com/${REPO}`
  let latest
  let notes
  try {
    for (const file of SOURCES) {
      const manifest = await readRemote(file, signal)
      if (manifest === undefined) continue
      if (typeof manifest.version !== 'string' || manifest.version.length === 0) continue
      latest = manifest.version
      if (typeof manifest.notes === 'string' && manifest.notes.trim().length > 0) notes = manifest.notes.trim()
      break
    }
  } catch {
    // 超时、DNS、代理、TLS 证书……对用户都是同一件事：这台机器现在连不上 GitHub。
    return { ok: false, installed, reason: 'unreachable' }
  }

  if (latest === undefined) {
    return { ok: false, installed, reason: 'not-published' }
  }

  const comparison = compareVersions(latest, installed)
  const value = {
    ok: true,
    installed,
    latest,
    updateAvailable: comparison > 0,
    ...(notes === undefined ? {} : { notes }),
    url,
  }
  cache = { at: Date.now(), value }
  return value
}
