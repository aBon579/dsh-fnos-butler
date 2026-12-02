/**
 * 随包携带 fnos-cli 技能。
 *
 * `vendor/fnos-cli` 是上游 MIT 许可的技能包（fnnas-labs/fnos-cli-skill），原样
 * 打包进来，这样装上插件就自带设备管理能力，不用用户另外装一遍。
 *
 * 为什么不用 `skill-filesystem` 的 `customSkillDirs`：
 *   那个配置项只接受**绝对路径**，而包被装到哪里由 DSH 决定
 *   （`profiles/<name>/node_modules/@abon579/dsh-fnos-butler`），没法在
 *   `cordis.patch.yml` 里写死。想在 YAML 里算路径就得用 `!!js`，但那个表达式是
 *   用 `new Function` + `eval` 求值的，`import.meta` 在里面是语法错误、会直接
 *   让 profile 启动失败，`require.resolve` 也解析不到本包。
 *
 *   这个模块本身是 ESM，`import.meta.url` 在这里真实可用，所以用它定位
 *   `vendor/fnos-cli` 最稳：包装到哪，路径就跟到哪。
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 包根目录。 */
const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))

/** 随包技能目录。 */
const SKILL_DIR = join(PACKAGE_DIR, 'vendor', 'fnos-cli')

/** 技能清单文件。 */
const SKILL_FILE = join(SKILL_DIR, 'SKILL.md')

/**
 * 解析 SKILL.md 的 YAML front matter。
 *
 * 只取 `name` 与 `description` 这两个标量，够注册用；不引入 YAML 依赖，
 * 因为上游格式固定（两个字段，description 用双引号包裹）。
 * @param text - SKILL.md 全文。
 * @returns `{ name, description }`；解析不出时返回 `undefined`。
 */
function parseFrontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (match === null) return undefined
  const fields = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^(name|description):\s*(.*)$/.exec(line)
    if (pair === null) continue
    let value = pair[2].trim()
    // 去掉包裹的双引号，处理基本的 \" 转义。
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\"/g, '"')
    }
    fields[pair[1]] = value
  }
  return fields.name === undefined || fields.description === undefined ? undefined : fields
}

/** 一个插件实例只需读一次磁盘。 */
let cached

/**
 * 读取随包技能。
 * @returns `{ name, description, content, path }`；文件缺失时返回 `undefined`。
 */
async function loadSkill() {
  if (cached !== undefined) return cached
  let text
  try {
    text = await readFile(SKILL_FILE, 'utf8')
  } catch {
    // 包不完整（例如只装了部分文件）时不报错，静默降级为「没有随包技能」。
    return undefined
  }
  const meta = parseFrontMatter(text)
  if (meta === undefined) return undefined
  cached = { name: meta.name, description: meta.description, content: text, path: SKILL_FILE }
  return cached
}

/**
 * 把随包技能注册进技能目录。
 *
 * 上游技能正文里写的是相对路径（`scripts/fnos-cli`），所以要把真实目录告诉
 * 模型，否则它会照着相对路径乱猜。这里通过 `whenToUse` 补一句绝对路径说明。
 * @param ctx - 插件上下文。
 */
export function apply(ctx) {
  ctx.inject(['skills'], (scoped) => {
    const skills = scoped.skills
    if (skills === undefined || typeof skills.register !== 'function') return
    scoped.effect(() => {
      // register 是同步的，但读文件是异步的：读到之后再注册。
      // 用 disposed 标记避免卸载后才完成注册。
      let disposed = false
      let undo

      void loadSkill().then((skill) => {
        if (disposed || skill === undefined) return
        // 上游正文用相对路径（scripts/fnos-cli）指代启动器，模型照着猜会跑错地方。
        // 把绝对路径追加到正文里，模型就能直接用。
        const launcher = join(SKILL_DIR, 'scripts', 'fnos-cli')
        const content = `${skill.content}\n\n## 本机路径（插件随包安装）\n\n` +
          `本技能随「飞牛管家」插件安装，目录是：\`${SKILL_DIR}\`\n\n` +
          `启动器用绝对路径：\`${launcher}\`（macOS/Linux）、` +
          `\`${join(SKILL_DIR, 'scripts', 'fnos-cli.cmd')}\`（Windows）、` +
          `\`${join(SKILL_DIR, 'scripts', 'fnos-cli.ps1')}\`（PowerShell）。\n\n` +
          '调用时请使用上面的绝对路径，不要用相对路径。\n\n' +
          '### 缓存目录\n\n' +
          '启动器首次运行要往「当前用户的系统缓存目录」写一份 CLI，默认是 ' +
          '`$XDG_CACHE_HOME/fnos-cli`，未设该变量时是 `$HOME/.cache/fnos-cli`。\n\n' +
          '**在受限沙箱里 `$HOME` 可能不可写**，此时启动器会以\n' +
          '`Cannot create runtime directory: ...` 失败。这不是技能坏了，换个可写目录即可：\n\n' +
          '```bash\n' +
          'XDG_CACHE_HOME="$PWD/.cache" <启动器绝对路径> --version\n' +
          '```\n\n' +
          '确认能跑之后，后续调用都带上同一个 `XDG_CACHE_HOME`，避免重复下载。'
        undo = skills.register({
          name: skill.name,
          description: skill.description,
          content,
          path: skill.path,
          source: 'bundled',
          provider: 'fnos-butler',
          // 上游正文全是相对链接（entries/xxx.md、reference/xxx.md），
          // 不给 resourceBase 的话模型不知道去哪里找这些文件。
          resourceBase: { kind: 'directory', path: SKILL_DIR },
        })
      })

      return () => {
        disposed = true
        if (undo !== undefined) undo()
      }
    }, 'fnos-butler: bundled fnos-cli skill')
  })
}

export const name = 'fnos-butler-bundled-skill'
