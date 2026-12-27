'use strict';
/* 导出阶段一给用户审稿用的「纯文本口播稿 .txt」（2026-12-27 用户拍板硬规则）。
 * 用法：
 *   node "<skill>/scripts/export_plain_script.js" <script.js路径或工程目录> [输出txt路径] [--title "视频标题"] [--out 输出txt路径]
 * 规则：
 *   - 只读 script.js 里的 zh（真正口播的字幕句），绝不输出 say 锁音同音字或 en 英文底稿；
 *   - 只写标题（可选）、简短分段名（【】内不口播）和连续编号的纯口播句（编号 = script 下标 + 1）；
 *   - 不写机检日志、来源表、结构指纹、配音参数或画面小注；
 *   - 分段按 script 出现顺序连续归组，不重排句子顺序；UTF-8 无 BOM 写入。
 * 退出码：0 成功，2 参数/文件/稿件格式错误。
 */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
let title = '';
let outOpt = '';
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--title') { title = argv[++i] || ''; }
  else if (a === '--out') { outOpt = argv[++i] || ''; }
  else pos.push(a);
}
if (!pos.length) {
  console.error('用法: node export_plain_script.js <script.js路径或目录> [输出txt路径] [--title "标题"]');
  process.exit(2);
}
let target = path.resolve(pos[0]);
let scriptFile = target;
if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
  scriptFile = path.join(target, 'script.js');
}
if (!fs.existsSync(scriptFile)) { console.error('找不到 script.js：' + scriptFile); process.exit(2); }

let S;
try {
  S = new Function('window', fs.readFileSync(scriptFile, 'utf8') + '\n;return window.SCRIPT;')({});
} catch (e) { console.error('解析 script.js 失败：' + e.message); process.exit(2); }
if (!Array.isArray(S) || !S.length) { console.error('script.js 里没有非空 window.SCRIPT 数组'); process.exit(2); }

for (let i = 0; i < S.length; i++) {
  if (!S[i] || typeof S[i].zh !== 'string' || !S[i].zh.trim()) {
    console.error(`第 ${i + 1} 句缺少非空 zh（纯文本口播稿只读 zh）`);
    process.exit(2);
  }
}

const outFile = path.resolve(outOpt || pos[1] || path.join(path.dirname(scriptFile), '纯文本口播稿.txt'));
const clean = t => String(t).replace(/\s*\n\s*/g, '').trim();

let out = '口播稿（纯文本审稿版）\n';
if (title) out += `标题：${title}\n`;
out += `\n（共 ${S.length} 句；【】内为分段标题，不口播。）\n\n`;

let lastScene = null;
S.forEach((s, i) => {
  const sc = String(s.scene || '正文').trim() || '正文';
  if (sc !== lastScene) {
    if (lastScene !== null) out += '\n';
    out += `【${sc}】\n`;
    lastScene = sc;
  }
  out += `${i + 1}. ${clean(s.zh)}\n`;
});

fs.writeFileSync(outFile, out, 'utf8');
const buf = fs.readFileSync(outFile);
if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) { console.error('写出文件意外带 BOM'); process.exit(1); }
const writtenLines = buf.toString('utf8').split(/\r?\n/).filter(l => /^\d+\. /.test(l));
if (writtenLines.length !== S.length) { console.error('行数自检失败'); process.exit(1); }
console.log(`已导出纯文本口播稿：${outFile}（共 ${S.length} 句，仅含 zh 纯口播句，无 say / en / 技术备注）`);
