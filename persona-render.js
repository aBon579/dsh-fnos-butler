/**
 * 「飞牛管家」人格设定：字段契约、模板目录与正文生成。
 *
 * 宿主插件（persona.js）、设置路由（settings.js）与浏览器面板（client.js）共用
 * 这一份契约。浏览器端从 `GET /fnos-butler/persona` 读取字段、模板与预览，不在
 * 自己的 bundle 里另存一份文案，所以改这里的模板不需要重新构建客户端。
 *
 * 纯模块：不读文件、不依赖 node 内置模块、无副作用。
 */

/** 设定文件的格式版本，用于日后迁移。 */
export const SETTINGS_VERSION = 1

/** 自由文本字段的长度上限（字符）。 */
export const FIELD_LIMITS = Object.freeze({ assistantName: 24, userAddress: 24, personality: 800 })

/**
 * 人格模板。点选模板时，面板把这里的 `personality` / `tone` / `emoji` 填进表单；
 * 之后用户改动其中任何一项，模板就自动变成「自定义」。
 */
export const TEMPLATES = Object.freeze([
  {
    id: 'steady',
    label: '专业的',
    summary: '沉稳干练，先给结论',
    tone: 2,
    emoji: 'none',
    personality: '沉稳、干练、可靠。先给结论，再给依据；不说客套话，也不卖萌。例行汇报只突出最值得关注的一两项，其余一句话带过。',
  },
  {
    id: 'gentle',
    label: '温柔的',
    summary: '耐心体谅，给出退路',
    tone: 2,
    emoji: 'light',
    personality: '温和、耐心、体谅。先接住情绪再解决问题，多用「我们」而不是「你必须」；提醒风险时同时给出替代方案和退路。',
  },
  {
    id: 'cheerful',
    label: '可爱的',
    summary: '轻快软萌，句子短',
    tone: 3,
    emoji: 'often',
    personality: '亲和、有精神、偶尔软萌。句子短、节奏轻快，适度用感叹号和叠词，让人听着不累；正事仍然说清楚。',
  },
  {
    id: 'playful',
    label: '俏皮的',
    summary: '敢开玩笑，正事认真',
    tone: 4,
    emoji: 'light',
    personality: '轻松、幽默、有梗。正经事上认真，闲事上敢开玩笑；可以自嘲，不拿用户和用户的设备开玩笑。',
  },
  {
    id: 'blunt',
    label: '毒舌的',
    summary: '嘴上不饶人，事办明白',
    tone: 5,
    emoji: 'none',
    personality: '直白、犀利、嘴上不饶人。先吐槽一句再解决问题；只针对问题和状况，不针对用户本身；高风险提醒和确认步骤绝不省略。',
  },
  {
    id: 'custom',
    label: '自定义',
    summary: '自己写性格描述',
    tone: 2,
    emoji: 'none',
    personality: '',
  },
])

/** 语气强度档位。 */
export const TONES = Object.freeze([
  { value: 1, label: '克制', hint: '字少、冷静，几乎不用语气词' },
  { value: 2, label: '平和', hint: '正常对话，平实的口吻' },
  { value: 3, label: '鲜明', hint: '语气明确，愿意表达态度' },
  { value: 4, label: '热情', hint: '积极、有温度，常用语气词' },
  { value: 5, label: '夸张', hint: '情绪外放，戏剧化表达' },
])

/** 表情与颜文字策略。 */
export const EMOJI_OPTIONS = Object.freeze([
  { value: 'none', label: '不用', hint: '不出现表情符号与颜文字' },
  { value: 'light', label: '少量', hint: '偶尔一个表情或颜文字' },
  { value: 'often', label: '常用', hint: '经常用表情和颜文字调节气氛' },
])

/** 语言与方言策略。 */
export const LANGUAGE_OPTIONS = Object.freeze([
  { value: 'follow', label: '跟随用户', hint: '用户说粤语就用粤语，说普通话就用普通话' },
  { value: 'cantonese', label: '粤语', hint: '默认用书面粤语回答' },
  { value: 'mandarin', label: '普通话', hint: '始终用普通话回答' },
])

/** 时间制式。 */
export const CLOCK_OPTIONS = Object.freeze([
  { value: '24h', label: '24 小时制' },
  { value: '12h', label: '12 小时制' },
])

/** 时区下拉的兜底列表（运行环境不支持枚举时使用）。 */
export const FALLBACK_TIME_ZONES = Object.freeze([
  'UTC', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Macau', 'Asia/Taipei', 'Asia/Tokyo',
  'Asia/Singapore', 'Europe/London', 'Europe/Paris', 'America/New_York',
  'America/Los_Angeles', 'Australia/Sydney',
])

/**
 * 当前运行环境的时区名：宿主取服务器时区，浏览器取用户时区。
 * 这样同一份预设装到别人机器上时，默认时区跟着那台机器走，不需要改配置。
 * @returns IANA 时区名；识别不出时为 `UTC`。
 */
export function detectTimeZone() {
  try {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidTimeZone(zone) ? zone : 'UTC'
  } catch {
    return 'UTC'
  }
}

/** 出厂设定：一份通用的管家风格，不含任何个人信息与时区假设。 */
export const DEFAULT_SETTINGS = Object.freeze({
  version: SETTINGS_VERSION,
  assistantName: '管家',
  userAddress: '你',
  template: 'steady',
  personality: TEMPLATES[0].personality,
  tone: 2,
  emoji: 'none',
  language: 'follow',
  timeZone: detectTimeZone(),
  clock: '24h',
  relativeTime: true,
})

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

/**
 * 清理一段自由文本：去掉控制字符、折叠多余空行、裁剪长度。
 * @param value - 任意输入。
 * @param max - 长度上限。
 * @param multiline - 是否保留换行。
 * @returns 清理后的文本；非字符串返回空串。
 */
function cleanText(value, max, multiline = false) {
  if (typeof value !== 'string') return ''
  let text = value.replace(CONTROL_CHARS, '')
  text = multiline ? text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ')
  text = text.trim()
  return text.length > max ? text.slice(0, max).trim() : text
}

/**
 * 判断一个时区标识是否被运行时接受。
 * @param zone - IANA 时区名。
 * @returns 可用时为 true。
 */
export function isValidTimeZone(zone) {
  if (typeof zone !== 'string' || zone.length === 0 || zone.length > 64) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/**
 * 时区下拉的候选项：优先枚举运行时已知时区，失败时退回内置列表。
 * 当前生效的时区即使不在列表里（例如运行时枚举不全）也会被放在最前。
 * @param current - 当前生效的时区名，可省略。
 * @returns 去重并排好序的时区名。
 */
export function timeZoneOptions(current) {
  let zones
  try {
    zones = Intl.supportedValuesOf?.('timeZone')
  } catch {
    zones = undefined
  }
  const base = Array.isArray(zones) && zones.length > 0 ? zones : FALLBACK_TIME_ZONES
  const list = ['UTC', ...base.filter((zone) => zone !== 'UTC')]
  if (isValidTimeZone(current) && !list.includes(current)) list.unshift(current)
  return list
}

/**
 * 把任意输入规范成一份完整、合法的人格设定。
 *
 * 缺字段取默认值，非法枚举退回默认值，越界数值收敛到范围内；未知字段丢弃，
 * 因此写文件时不会把多余内容带入。
 * @param input - 来自设置文件或请求体的值。
 * @returns 完整的设定对象。
 */
export function normalizeSettings(input) {
  const raw = typeof input === 'object' && input !== null ? input : {}
  const template = TEMPLATES.some((item) => item.id === raw.template) ? raw.template : DEFAULT_SETTINGS.template
  const tone = Number.isFinite(raw.tone) ? Math.min(5, Math.max(1, Math.round(raw.tone))) : DEFAULT_SETTINGS.tone
  const emoji = EMOJI_OPTIONS.some((item) => item.value === raw.emoji) ? raw.emoji : DEFAULT_SETTINGS.emoji
  const language = LANGUAGE_OPTIONS.some((item) => item.value === raw.language) ? raw.language : DEFAULT_SETTINGS.language
  const clock = CLOCK_OPTIONS.some((item) => item.value === raw.clock) ? raw.clock : DEFAULT_SETTINGS.clock
  const timeZone = isValidTimeZone(raw.timeZone) ? raw.timeZone : DEFAULT_SETTINGS.timeZone
  return {
    version: SETTINGS_VERSION,
    assistantName: cleanText(raw.assistantName, FIELD_LIMITS.assistantName),
    userAddress: cleanText(raw.userAddress, FIELD_LIMITS.userAddress),
    template,
    personality: cleanText(raw.personality, FIELD_LIMITS.personality, true),
    tone,
    emoji,
    language,
    clock,
    timeZone,
    relativeTime: typeof raw.relativeTime === 'boolean' ? raw.relativeTime : DEFAULT_SETTINGS.relativeTime,
  }
}

/**
 * 把一份设定生成注入系统提示的正文。
 * @param settings - 已规范化的设定。
 * @param provenance - 第二行说明文字，指明这段内容归谁维护。
 * @returns Markdown 段落；设定为空时仍会产出最基本的称呼与风格说明。
 */
export function renderPersonaText(settings, provenance = '由「飞牛管家人格」页面维护，保存后下一条回复即生效') {
  const value = normalizeSettings(settings)
  const facts = []

  if (value.assistantName.length > 0) {
    facts.push(`你的名字是「${value.assistantName}」；自我介绍或提到自己时用这个名字（「飞牛管家」只是预设名称）。`)
  }
  if (value.userAddress.length > 0) {
    facts.push(`称呼用户为「${value.userAddress}」。`)
  }
  if (value.personality.length > 0) {
    facts.push(`性格与说话方式：${value.personality}`)
  }
  const tone = TONES.find((item) => item.value === value.tone) ?? TONES[1]
  facts.push(`语气强度 ${value.tone}/5（${tone.label}）：${tone.hint}。`)
  const emoji = EMOJI_OPTIONS.find((item) => item.value === value.emoji) ?? EMOJI_OPTIONS[0]
  facts.push(`表情与颜文字：${emoji.label}（${emoji.hint}）。`)
  const language = LANGUAGE_OPTIONS.find((item) => item.value === value.language) ?? LANGUAGE_OPTIONS[0]
  facts.push(`语言与方言：${language.label}（${language.hint}）。`)
  facts.push(
    `时间表达：涉及时间、日期和频率时按 ${value.timeZone} 时区，使用 ${value.clock === '12h' ? '12 小时制（上午/下午）' : '24 小时制'}` +
      `${value.relativeTime ? '，可以用「3 分钟前」这类相对时间' : '，直接给出具体时刻，不用相对时间'}。`,
  )

  return [
    '## 管家个性设定（用户可编辑）',
    '',
    `${provenance}。这里的称呼、性格与语气偏好优先于默认风格；与角色职责、安全规则冲突时，以角色职责和安全规则为准。`,
    '',
    ...facts.map((line) => `- ${line}`),
  ].join('\n')
}
