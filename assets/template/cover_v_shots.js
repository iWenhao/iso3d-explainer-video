'use strict';
/* ============================================================
 * 抖音竖版封面 3:4（1080×1440）。t 取负值，不进正片。
 * 封面只放一个大标题：标签 + 两行主标题 + 青绿短横，其余全部留白。
 * 不要加副标题、数据角标、小字——封面在信息流里只有拇指大，越干净越好看。
 * 【正式开工前替换文字与 rig】
 * ============================================================ */
drawProgress = function () {};
drawSubtitle = function () {};

shot({
  name: '封面·竖版', t0: -100, t1: -50, rig: 'car', trans: 'cut',
  update(rig, lt) { rig.userData.spin(lt, 2); },
  /* 竖幅很窄：模型放大并放在标题下方的中间带里，别掉到底部；zoom 要小到模型和落地影都不贴边（抓帧确认）。
   * target.y 增大 = 画面内容下移；zoom 放大后要同步调 target.y。 */
  cam() { return isoCam(32, 20, 40, [0, 2.75, 0], 2.4, 0.1); },
  draw(g) {
    tag(g, 72, 100, '一句话说明这条视频讲什么', { fs: 34, bg: C.teal, color: '#04231f' });
    /* 标题按语义断成两行，两行字号可以不同。展示字体见 fonts/README.md（毛笔 F.brush / 手写 F.hand） */
    txt(g, '主标题', 66, 420, { fs: 250, f: F.brush, color: C.ink });
    txt(g, '写在这里', 66, 650, { fs: 208, f: F.hand, color: C.ink });
    g.fillStyle = C.teal; g.fillRect(72, 700, 236, 11);
  },
});
