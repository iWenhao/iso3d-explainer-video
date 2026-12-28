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
  '下一步：',
  '  1. 写 script.js（口播稿，一条一句，含中英字幕）',
  '  2. 先跑 Skill 的 lint_script.js / lint_tts.js 到 0 命中；默认用豆包原生 C 快版配音（scripts/doubao_tts_ingest.js 录入 → doubao_tts_assemble.js 拼装 timeline_data.js，非豆包环境才用 make_audio.js 兜底）',
  '  3. 写 shots.js（分镜，按句子挂镜头；第 1 段 chap 开篇、各段起点用 章N· + chap 对象名）与需要的 rigs.js 新资产',
  '  4. node dump_shots.js（含进度条分段机检）&& node sheet.js  → 抓帧并**打开图看**',
  '  5. 按新时间轴核对 audio/sfx.json 秒数，然后 node audio.js  → 配乐、音效、混音',
  '  6. node render.js --workers 4 --gl 2 --out "成片.mp4"（后台跑）',
  '  7. node cover.js --gl 2   → 封面',
].join('\n'));
