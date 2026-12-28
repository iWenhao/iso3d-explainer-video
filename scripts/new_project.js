'use strict';
/* ============================================================
 * 从模板起一个新工程
 * 用法：node new_project.js --dir "D:/knowledge_video/第XX期" [--title "标题"] [--ep 2 --topic "减振软硬篇"]
 * 做的事：整份复制 assets/template 到目标目录（不覆盖已有文件），拷入并预接精修零件模块，传了 --ep 时写入 deliver_prefix.txt（如「第2期_减振软硬篇_」）供导出脚本自动带「第N期_」前缀，打印下一步。
 * ============================================================ */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const dir = arg('dir');
if (!dir) { console.error('要 --dir 目标目录'); process.exit(1); }
const title = arg('title', '等距 3D 讲解视频');
const ep = arg('ep', '');
const topic = arg('topic', '');
if (ep && /^\d+$/.test(String(ep))) {
  const prefix = '第' + String(ep) + '期_' + (topic ? topic + '_' : '');
  const pfPath = path.join(dir, 'deliver_prefix.txt');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(pfPath)) fs.writeFileSync(pfPath, prefix + '\n', 'utf8');
}

const src = path.resolve(__dirname, '../assets/template');
const dst = path.resolve(dir);
fs.mkdirSync(dst, { recursive: true });
fs.mkdirSync(path.join(dst, 'audio'), { recursive: true });

let copied = 0, skipped = 0;
/* 递归复制：模板里的子目录（若有子目录）也要带过去；已有文件不覆盖 */
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (f.endsWith('.bak') || f.includes('.bak_')) continue; // 防呆：任何临时备份文件都不拷进新工程
    const s = path.join(src, f), d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) { copyDir(s, d); continue; }
    if (fs.existsSync(d)) { skipped++; continue; }
    fs.copyFileSync(s, d);
    copied++;
  }
}
copyDir(src, dst);

/* 精修正本库自动注入（硬规则 29 机械零件 assets/parts/ + 硬规则 33 车模与精修模型 assets/cars/）：
 * 自动拷入目录下全部 .js（不覆盖已有文件），按依赖顺序（基础零件 → 其他 → 总成模型）在所有 HTML 的
 * engine.js 之前幂等预接 <script> 标签（不会把 precision_assemblies.js 排到 precision_parts.js 前面）。 */
function libPriority(f) {
  if (f === 'precision_parts.js' || f === 'car_parts.js') return 0;
  if (f === 'precision_assemblies.js' || f === 'car_models.js') return 80;
  return 50;
}
function listLibJs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort((a, b) => (libPriority(a) - libPriority(b)) || a.localeCompare(b));
}
const partsSrcDir = path.resolve(__dirname, '../assets/parts');
const carsSrcDir = path.resolve(__dirname, '../assets/cars');
const partJs = listLibJs(partsSrcDir), carJs = listLibJs(carsSrcDir);
let partsCopied = 0, carsCopied = 0, wiredHtml = 0;
for (const f of partJs) {
  const s = path.join(partsSrcDir, f), d = path.join(dst, f);
  if (!fs.existsSync(d)) { fs.copyFileSync(s, d); partsCopied++; }
}
for (const f of carJs) {
  const s = path.join(carsSrcDir, f), d = path.join(dst, f);
  if (!fs.existsSync(d)) { fs.copyFileSync(s, d); carsCopied++; }
}
const allLibJs = Array.from(new Set([...partJs, ...carJs])).sort((a, b) => (libPriority(a) - libPriority(b)) || a.localeCompare(b));
if (allLibJs.length) {
  for (const name of ['index.html', 'cover_h.html', 'cover_v.html', 'cover_b.html', 'cover_w.html']) {
    const p = path.join(dst, name);
    if (!fs.existsSync(p)) continue;
    let s = fs.readFileSync(p, 'utf8');
    const missing = allLibJs.filter(f => !s.includes(`src="${f}"`));
    if (!missing.length) continue;
    const tags = missing.map(f => `<script src="${f}"></script>`).join('\n') + '\n';
    const engMatch = s.match(/<script[^>]+src=["']engine\.js["'][^>]*>/);
    if (engMatch) s = s.replace(engMatch[0], tags + engMatch[0]);
    else if (s.includes('<script src="three.min.js"></script>')) s = s.replace('<script src="three.min.js"></script>', '<script src="three.min.js"></script>\n' + tags);
    else { console.warn('警告：' + name + ' 未找到 engine.js/three.min.js 引用，请手动引入精修库脚本'); continue; }
    fs.writeFileSync(p, s);
    wiredHtml++;
  }
}
const carsWiredHtml = wiredHtml;

const html = path.join(dst, 'index.html');
if (fs.existsSync(html)) {
  const s = fs.readFileSync(html, 'utf8').replace(/<title>[\s\S]*?<\/title>/, '<title>' + title + '</title>');
  fs.writeFileSync(html, s);
}

console.log(`已复制 ${copied} 个文件到 ${dst}` + (skipped ? `（跳过已存在的 ${skipped} 个）` : '') + `；精修机械库新增 ${partsCopied} 个文件、精修车模/模型库新增 ${carsCopied} 个文件，共 ${wiredHtml} 个 HTML 已预接全部正本库 <script>`);
console.log([
  '下一步（三阶段确认门 + 前置独立审查，详见 SKILL.md 与 references/qa-gates.md）：',
  '  1. 写内部 script.js 草稿（zh 上屏中文、en 底稿、say 按需锁音），跑 lint_script.js / lint_tts.js 到 exit 0，再派「文案审查 Agent」审到 P0/P1=0',
  '  2. 用 Skill 的 export_plain_script.js 导出纯文本口播稿 txt（只含标题/分段/编号 zh 句）+ 标题备选交用户确认（确认前不正式配音）',
  '  3. 用户确认文案后正式配音：默认豆包原生 C 快版（doubao_tts_ingest.js 录入 → doubao_tts_assemble.js 拼装；非豆包宿主 make_audio.js 兜底）→ 跑 audit_doubao_voice.js 并派「配音审查 Agent」专检定音',
  '  4. 按实测 timeline.json 写分镜表+进度条分段+抖音章节，过分镜审查 2A 后交用户确认分镜（确认前不写 shots.js）',
  '  5. 新建/大改模型先过「3D 模型独立审查 Agent」（核心大件加用户终验）→ 写 shots.js（第 1 段 chap 开篇、后续段起点 章N· + chap）→ node dump_shots.js && check_occlusion.js 到 exit 0 → 2B 代码复核',
  '  6. node audio.js（默认 Phonk，sfx.json 保持 []）→ node render.js --gl 2 --out "成片.mp4"（后台）→ 渲染完成后立即 node cover.js --gl 2 生成封面 JPG',
  '  7. 派「成片画面审查 Agent」一起审全镜 MP4 抽帧与全部封面 JPG（qa-gates.md 清单 F-Cover），P0/P1 清零后连同审查摘要交用户验收（后续单独改封面须复审封面）',
].join('\n'));
