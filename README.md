# 匠心 · 乔家大院《囍院悬梁案》（Three.js r187 全 3D 古建悬疑推理）

![乔家大院：囍院悬梁案 海报](./docs/images/poster.png)

一款以 **1:1 晋商大院三维建筑结构（83 间房落、六座主院、80 米长街、140 米屋顶更道、四堂与乔家花园）** 为真实舞台的古建悬疑推理游戏。  
玩家扮演民国侦探，通过实地勘验、古建物理实验、提风灯夜巡与 X 光全院掀顶透视，破解北二正房反锁悬梁奇案。

- **在线直接试玩（魔搭创空间 Static）**：https://www.modelscope.cn/studios/xxy3529771497/qiao-architect-murder
- **AI+∞ 开发者创作大赛创作手记与演示视频**：https://www.modelscope.cn/posts/439401

---

## 核心特色与玩法

- **Three.js r187 实时 3D 古建渲染管线**（[mobile/shell/three-adapter.js](./mobile/shell/three-adapter.js)）
  - 接入四象限实物材质图集 `surface.jpg`（青砖墙缝、青石地砖、老榆木、屋瓦砾面）与屏幕空间 `dFdx/dFdy` 凹凸法线
  - `2048×2048` 实时日光 PCF 阴影、白昼 / 黑夜巡防 / 3D 骤雨湿地反光切换、手持风灯动态点光源
  - 支持在封面一键预挂载自定义 Blender `.glb` 3D 角色模型（`GLTFLoader`）
- **10 大古建物理与营造机关**
  1. **百寿照壁**：`0°` 与 `±48°` 视线射线遮挡盲区实测
  2. **北一院「连升三级」**：高门槛与外倾石阶 3D 骤雨排水实验
  3. **北二院重楼悬梁**：四梁八柱抬梁式木构逐层勘验与高处红痕定位
  4. **北三院单坡屋顶**：“肥水不流外人田”单坡集水与西明沟滤网清掏
  5. **南二院四合斗院**：敲击木柱、青石柱础与空心假石墩 + 回音隔声实验
  6. **乔家祠堂**：双「囍」中轴摆院与夜巡灯柱盲窗推演
  7. **德兴堂**：犀牛望月镜底座「暗闩 → 穿带木栓 → 燕尾斜榫」无钉拆榫
  8. **保元堂**：开南窗关北窗制造九龙灯烟道热空气拔风显影草图
  9. **宁守堂**：万人球凸曲面镜多向校标锁定北便门黑影
  10. **乔家花园**：五块梯形拱券石与拱心石挤压合龙 + 暗渠水闸开启
- **三视角切换 & X 光掀顶复盘**：`院中漫游` / `140m 屋顶更道` / `全院俯瞰 X 光掀顶` 串联完整作案路径，集齐 12 项证物完成四轮公堂质证。

---

## 实机画面

| 东大门实景 & 3D 模型挂载 | 雨夜长街与手提风灯点光源 | 全院 X 光掀顶路线复盘 |
| :---: | :---: | :---: |
| ![东大门实景](./docs/images/east-gate.png) | ![雨夜长街](./docs/images/night-rain.png) | ![全院X光透视](./docs/images/xray-overview.png) |

---

## 目录结构

```text
qiao-courtyard-3d/
├── core/             # 核心游戏逻辑、83间建筑坐标与网格数据、10大机关、Canvas2D UI 及自动化测试
├── mobile/           # 跨端独立版（Web / Android WebView / Three.js r187 渲染适配层 + 离线打包脚本）
│   ├── shell/        # index.html / mobile.js / three-adapter.js / three-vendor.js 源码
│   ├── src/          # Three.js esbuild 入口
│   ├── web/          # 打包后的纯静态 HTML5 产物（仅 18 个文件，可直接静态部署）
│   ├── android/      # Android 原生外壳工程（Gradle）
│   └── QiaoJiangxin.apk
└── docs/images/      # 宣传海报与实机截图
```

---

## 本地运行与构建

### 1. 运行核心单元测试（需 Node.js 20+）
```bash
cd core
node --test tests/architect-murder.test.js tests/character-space.test.js tests/snow-ui-touch.test.js
```

### 2. 重新打包 Web / 手机独立版静态文件
```bash
cd mobile
npm install
node build-web.cjs
```

### 3. 本地电脑 / 手机浏览器直接试玩
```bash
cd mobile
node lan.cjs
```
启动后按照终端打印的局域网 URL，用电脑浏览器或手机横屏浏览器访问即可试玩（无需微信环境）。
