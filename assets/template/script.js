'use strict';
/* ============================================================
 * 口播稿：一条 = 一句配音（zh）+ 一句英文字幕（en）。
 * scene 只用于时间轴标注与音效分组。
 *
 * 【正式开工前整段替换本文件】——现在这份是管线自检用的演示稿。
 * 改完必须重跑 make_audio.js，否则时间轴和配音对不上。
 * ============================================================ */
window.SCRIPT = [
  { scene: '开篇', zh: '这是一条模板演示，用来确认渲染管线是通的。', en: 'This is a template demo to confirm the render pipeline works.' },
  { scene: '开篇', zh: '画面全部由代码绘制，没有用任何位图素材。', en: 'Every frame is drawn in code. No bitmap assets at all.' },
  { scene: '章1·三个镜头', zh: '每个镜头都挂在口播稿的句子上，不用手抄时间轴。', en: 'Each shot hangs on a script line, so no hand-copied timestamps.' },
  { scene: '章1·三个镜头', zh: '章节进度条会根据镜头名自动生成。', en: 'The chapter bar is derived from shot names automatically.' },
  { scene: '章1·三个镜头', zh: '需要新模型时，在资产库里加一个函数就行。', en: 'To add a model, just add a function to the rig library.' },
  { scene: '章2·检查', zh: '改完先抓帧看图，再渲染整片。', en: 'Grab frames and look at them before rendering the whole film.' },
  { scene: '章2·检查', zh: '整片渲染要几十分钟，放后台跑。', en: 'A full render takes tens of minutes, so run it in the background.' },
  { scene: '总结', zh: '确认无误后，把成片和封面交付给用户。', en: 'Once verified, hand over the film and the cover.' },
];
