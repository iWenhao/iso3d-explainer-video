'use strict';
/* ============================================================
 * 从模板起一个新工程
 * 用法：node new_project.js --dir "D:/knowledge_video/第XX期" [--title "标题"]
 * 做的事：整份复制 assets/template 到目标目录（不覆盖已有文件），打印下一步。
 * ============================================================ */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const dir = arg('dir');
if (!dir) { console.error('要 --dir 目标目录'); process.exit(1); }
const title = arg('title', '等距 3D 讲解视频');

const src = path.resolve(__dirname, '../assets/template');
const dst = path.resolve(dir);
fs.mkdirSync(dst, { recursive: true });
fs.mkdirSync(path.join(dst, 'audio'), { recursive: true });

let copied = 0, skipped = 0;
/* 递归复制：模板里的子目录（fonts/ 字体包）也要带过去；已有文件不覆盖 */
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
const html = path.join(dst, 'index.html');
if (fs.existsSync(html)) {
  const s = fs.readFileSync(html, 'utf8').replace(/<title>[\s\S]*?<\/title>/, '<title>' + title + '</title>');
  fs.writeFileSync(html, s);
}

console.log(`已复制 ${copied} 个文件到 ${dst}` + (skipped ? `（跳过已存在的 ${skipped} 个）` : ''));
console.log([
  '下一步：',
  '  1. 写 script.js（口播稿，一条一句，含中英字幕）',
  '  2. 先跑 Skill 的 lint_script.js / lint_tts.js 到 0 命中；cd 工程目录 && npm install && node make_audio.js --rate +16% --gap 0.14  → 生成配音与时间轴',
  '  3. 写 shots.js（分镜，按句子挂镜头；第 1 段 chap 开篇、各段起点用 章N· + chap 对象名）与需要的 rigs.js 新资产',
  '  4. node dump_shots.js（含进度条分段机检）&& node sheet.js  → 抓帧并**打开图看**',
  '  5. 按新时间轴核对 audio/sfx.json 秒数，然后 node audio.js  → 配乐、音效、混音',
  '  6. node render.js --workers 4 --gl 2 --out "成片.mp4"（后台跑）',
  '  7. node cover.js --gl 2   → 封面',
].join('\n'));
