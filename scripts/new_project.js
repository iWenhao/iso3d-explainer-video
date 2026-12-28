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

/* 精修 PBR 零件与总成库（硬规则 29）：自动拷入工程根目录并在 index.html 与所有封面页预接 <script>
 * 放在 three.min.js 之后、engine.js/rigs.js 之前；幂等（重复执行不重复插入标签，不覆盖已存在文件）。 */
const partsSrcDir = path.resolve(__dirname, '../assets/parts');
let partsCopied = 0, wiredHtml = 0;
if (fs.existsSync(partsSrcDir)) {
  for (const f of ['precision_parts.js', 'precision_assemblies.js']) {
    const s = path.join(partsSrcDir, f), d = path.join(dst, f);
    if (fs.existsSync(s) && !fs.existsSync(d)) { fs.copyFileSync(s, d); partsCopied++; }
  }
  const tags = '<script src="precision_parts.js"></script>\n<script src="precision_assemblies.js"></script>';
  for (const name of ['index.html', 'cover_h.html', 'cover_v.html', 'cover_b.html', 'cover_w.html']) {
    const p = path.join(dst, name);
    if (!fs.existsSync(p)) continue;
    let s = fs.readFileSync(p, 'utf8');
    if (s.includes('src="precision_parts.js"')) continue;
    if (!s.includes('<script src="three.min.js"></script>')) { console.warn('警告：' + name + ' 未找到 three.min.js 引用，请手动在 engine.js 前引入精修脚本'); continue; }
    s = s.replace('<script src="three.min.js"></script>', '<script src="three.min.js"></script>\n' + tags);
    fs.writeFileSync(p, s);
    wiredHtml++;
  }
}

/* 精修分件车模正本库（硬规则 33）：若 assets/cars/ 下有已验收的 .js 模块（如 car_parts.js / car_models.js），
 * 自动全部拷入工程根目录并在 three.min.js 之后、engine.js/rigs.js 之前幂等预接 <script>；目录为空或无 .js 时跳过。 */
const carsSrcDir = path.resolve(__dirname, '../assets/cars');
let carsCopied = 0, carsWiredHtml = 0;
if (fs.existsSync(carsSrcDir)) {
  const jsFiles = fs.readdirSync(carsSrcDir).filter(f => f.endsWith('.js')).sort();
  if (jsFiles.length) {
    for (const f of jsFiles) {
      const s = path.join(carsSrcDir, f), d = path.join(dst, f);
      if (!fs.existsSync(d)) { fs.copyFileSync(s, d); carsCopied++; }
    }
    const tags = jsFiles.map(f => `<script src="${f}"></script>`).join('\n');
    for (const name of ['index.html', 'cover_h.html', 'cover_v.html', 'cover_b.html', 'cover_w.html']) {
      const p = path.join(dst, name);
      if (!fs.existsSync(p)) continue;
      let s = fs.readFileSync(p, 'utf8');
      if (jsFiles.every(f => s.includes(`src="${f}"`))) continue;
      const anchor = '<script src="three.min.js"></script>';
      if (!s.includes(anchor)) { console.warn('警告：' + name + ' 未找到 three.min.js 引用，请手动引入精修车模库脚本'); continue; }
      // 若已插入机械精修件标签，放在机械精修件标签之后，仍保证在 engine.js/rigs.js 之前
      const partsBlock = '<script src="precision_parts.js"></script>\n<script src="precision_assemblies.js"></script>';
      if (s.includes(partsBlock)) s = s.replace(partsBlock, partsBlock + '\n' + tags);
      else s = s.replace(anchor, anchor + '\n' + tags);
      fs.writeFileSync(p, s);
      carsWiredHtml++;
    }
  }
}

const html = path.join(dst, 'index.html');
if (fs.existsSync(html)) {
  const s = fs.readFileSync(html, 'utf8').replace(/<title>[\s\S]*?<\/title>/, '<title>' + title + '</title>');
  fs.writeFileSync(html, s);
}

console.log(`已复制 ${copied} 个文件到 ${dst}` + (skipped ? `（跳过已存在的 ${skipped} 个）` : '') + `；精修库新增 ${partsCopied} 个文件、新接入 ${wiredHtml} 个 HTML（已预接 precision_parts/precision_assemblies）` + (carsCopied || carsWiredHtml ? `；车模正本库新增 ${carsCopied} 个文件、新接入 ${carsWiredHtml} 个 HTML` : ''));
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
