/**
 * 设置页与宿主之间的接口：读写「管家个性设定」。
 *
 * 浏览器面板不直接碰文件，也不在自己身上存一份文案，只调这一个接口：
 *   GET  /fnos-butler/persona
 *        → 当前设定 + 模板/档位/时区等选项 + 预览（面板据此渲染全部文案）
 *   POST /fnos-butler/persona  { action: 'preview' | 'save' | 'reset', settings? }
 *        → preview 只规范化后回渲染结果，不落盘；save 落盘；reset 恢复出厂
 *
 * 校验完全在宿主完成：面板传来的任何字段都先经 `normalizeSettings` 白名单化，
 * 才可能写进文件。即使面板被绕过（改 JS、直接发请求），落盘内容也只会是已知
 * 字段，长度与取值都有界。
 */
import {
  CLOCK_OPTIONS,
  DEFAULT_SETTINGS,
  EMOJI_OPTIONS,
  FIELD_LIMITS,
  LANGUAGE_OPTIONS,
  TEMPLATES,
  TONES,
  normalizeSettings,
  renderPersonaText,
  timeZoneOptions,
} from './persona-render.js'
import { readSettings, resetSettings, writeSettings } from './settings-store.js'
import { MAX_BODY_BYTES, PERSONA_PATH, UPDATE_PATH } from './protocol.js'
import { checkForUpdate } from './update-check.js'

/** 插件行名，用于加载诊断。 */
export const name = 'fnos-butler-persona-settings'

/**
 * 不声明静态依赖：`webServer` 在 CLI profile 里并不存在，写成必需依赖会让整行
 * 一直等在那里。改为在 `apply` 里用 `ctx.inject(['webServer'], …)`，服务出现时
 * 才激活，缺席时插件照常加载。
 */

/** 预览段落里的说明行。 */
const PREVIEW_PROVENANCE = '预览：设置页正在编辑的内容，保存后才会注入系统提示'

/**
 * 判断请求是否来自本站已登录的页面。
 *
 * 命名路由排在 SPA 之前，**不经过** `/api` 的浏览器认证，所以这里自己补一道：
 * 复用 `connection` 服务的 Host / Origin 围栏与 Cookie 校验，效果和 `/api` 一致。
 * 没有 `connection`（不是 Web 部署）时一律拒绝——宁可用不了，也不能让局域网里
 * 任意一台机器读写这份设定。
 * @param ctx - 插件上下文。
 * @param req - 传入请求。
 * @returns 拒绝时的 HTTP 状态码；允许访问时为 `undefined`。
 */
function rejection(ctx, req) {
  const connection = ctx.get('connection')
  if (connection === undefined || typeof connection.requestRejection !== 'function') return 401
  return connection.requestRejection(req)
}

/**
 * 发送一个 JSON 响应；设置接口的内容一律不缓存。
 * @param res - 响应对象。
 * @param status - HTTP 状态码。
 * @param body - 可序列化的响应体。
 */
function sendJson(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(payload.length),
    'cache-control': 'no-store',
  })
  res.end(payload)
}

/**
 * 读取并解析 JSON 请求体，带字节上限。
 * @param req - 传入请求。
 * @param maxBytes - 上限。
 * @returns 解析后的值。
 * @throws {Error} 超限、为空或不是合法 JSON 时。
 */
async function readJsonBody(req, maxBytes) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > maxBytes) throw new Error('请求体过大')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/**
 * 组装给设置页的完整载荷：当前设定、可选值、字段上限与预览。
 * 面板只依赖这里返回的文案，所以调整模板或措辞不需要重新构建客户端。
 * @param settings - 要渲染预览的设定；省略时读文件。
 * @param extra - 额外的顶层字段（例如 `ok`、`warning`）。
 * @returns 可直接序列化的对象。
 */
function payload(settings, extra = {}) {
  const state = settings === undefined ? readSettings() : { settings: normalizeSettings(settings) }
  const value = state.settings
  return {
    settings: value,
    ...(state.source === undefined ? {} : { source: state.source }),
    ...(state.warning === undefined ? {} : { warning: state.warning }),
    ...extra,
    templates: TEMPLATES,
    tones: TONES,
    emojiOptions: EMOJI_OPTIONS,
    languageOptions: LANGUAGE_OPTIONS,
    clockOptions: CLOCK_OPTIONS,
    timeZones: timeZoneOptions(value.timeZone),
    limits: FIELD_LIMITS,
    defaults: DEFAULT_SETTINGS,
    preview: renderPersonaText(value, PREVIEW_PROVENANCE),
  }
}

/**
 * 处理 `GET` / `POST /fnos-butler/persona`。
 * @param ctx - 插件上下文，用来做浏览器认证。
 * @param req - 传入请求。
 * @param res - 响应对象。
 */
async function handlePersona(ctx, req, res) {
  const blocked = rejection(ctx, req)
  if (blocked !== undefined) {
    return sendJson(res, blocked, { ok: false, error: blocked === 401 ? '未登录，请从 dsh web 打印的地址重新打开页面' : 'forbidden' })
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    try {
      return sendJson(res, 200, { ok: true, ...payload() })
    } catch (error) {
      return sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
    }
  }
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' })

  let body
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES)
  } catch (error) {
    return sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
  }

  const action = body?.action ?? 'save'
  try {
    if (action === 'preview') return sendJson(res, 200, { ok: true, ...payload(body.settings) })
    if (action === 'reset') {
      const saved = resetSettings()
      return sendJson(res, 200, { ok: true, ...payload(saved, { saved: true }) })
    }
    if (action !== 'save') return sendJson(res, 400, { ok: false, error: `未知动作：${String(action)}` })
    const saved = writeSettings(body?.settings ?? body)
    return sendJson(res, 200, { ok: true, ...payload(saved, { saved: true }) })
  } catch (error) {
    return sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
  }
}

/**
 * 处理 `GET /fnos-butler/update`：比对已装版本与仓库里的最新版本。
 *
 * 只读、无副作用，但每次都可能连外网，所以同样要求已登录的页面发起——
 * 不让局域网里任意一台机器拿它当代理去探测 GitHub 的可达性。
 * `?force=1` 跳过一分钟缓存（用户手动点了「检查更新」）。
 * @param ctx - 插件上下文，用来做浏览器认证。
 * @param req - 传入请求。
 * @param res - 响应对象。
 */
async function handleUpdate(ctx, req, res) {
  const blocked = rejection(ctx, req)
  if (blocked !== undefined) {
    return sendJson(res, blocked, { ok: false, error: blocked === 401 ? '未登录，请从 dsh web 打印的地址重新打开页面' : 'forbidden' })
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method not allowed' })

  const force = new URL(req.url ?? UPDATE_PATH, 'http://localhost').searchParams.get('force') === '1'
  try {
    return sendJson(res, 200, await checkForUpdate({ force }))
  } catch (error) {
    // 走到这里说明是意料外的错误；对外仍然收敛成「查不到」，不泄漏细节。
    return sendJson(res, 200, { ok: false, installed: '', reason: 'unreachable', detail: String(error?.message ?? error) })
  }
}

/**
 * 把路由挂到宿主；没有 webServer（CLI profile）时静默跳过。
 * @param ctx - 插件上下文。
 */
export function apply(ctx) {
  ctx.inject(['webServer'], (scoped) => {
    const webServer = scoped.webServer
    if (webServer === undefined || typeof webServer.register !== 'function') return
    scoped.effect(
      () => webServer.register({
        kind: 'exact',
        path: PERSONA_PATH,
        handler: (req, res) => handlePersona(ctx, req, res),
      }),
      'fnos-butler: persona settings route',
    )
    scoped.effect(
      () => webServer.register({
        kind: 'exact',
        path: UPDATE_PATH,
        handler: (req, res) => handleUpdate(ctx, req, res),
      }),
      'fnos-butler: update check route',
    )
  })
}
