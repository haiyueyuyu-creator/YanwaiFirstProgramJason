# 《言外》Unspoken Forms

> 一套将声音、身体、触摸与碎片语言转译为计算水墨、生成式文本和情绪显影卡片的多模态交互系统。

## 项目简介

《言外》是一套基于多模态感知、实时视觉计算与生成式 AI 的非语言情绪显影系统。项目面向“说不清、说不出、不想解释”的表达情境，通过声音、身体、触摸轨迹、视觉意象与碎片语言，将难以直接言说的状态转化为计算水墨视觉、AI 辅助表达文本、静态海报与可导出的显影卡片。

本项目不进行心理诊断，也不替用户判断情绪类别。系统只提供一种可被用户确认、修改、保存和分享的表达媒介，并保留用户对自身状态的最终解释权。

## 核心问题

本项目关注的不是“如何识别情绪”，而是：

> 当语言暂时失效时，人还能如何通过身体、声音、触摸、停顿、颜色、意象和碎片文字表达自己？

因此，《言外》将表达理解为一种“显影”过程。系统不把用户归类为某种固定情绪，而是帮助模糊、未完成、难以说出口的状态逐渐浮现。

## 主要功能

### 1. 众口入口

进入网站时，用户会看到一面由不同嘴部素材组成的黑白“众口墙”。这些嘴以不同节奏进行开合动画，中央保留摄像头识别窗口。用户可以通过张嘴触发入口，也可以手动跳过。

### 2. 三种情绪视觉入口

系统提供三种视觉状态：

- **有光 / Luminous**：高饱和、外放、明度差强、扰动速度快。
- **平衡 / Balanced**：矿物色、温和、稳定、中等明度与速度。
- **沉入 / Submerged**：低饱和、内收、缓慢扩散、计算水墨暗房感。

### 3. 意象标签系统

不同状态对应不同意象，意象会影响最后生成的海报和显影卡片底版。

**有光：**

- 晨光
- 风
- 焰
- 海面
- 脉冲
- 开窗

**平衡：**

- 石
- 苔
- 月光
- 矿物
- 庭院
- 呼吸

**沉入：**

- 雾
- 水
- 裂缝
- 玻璃
- 潮湿房间
- 无法关闭的灯

### 4. WebGL 计算水墨视觉

项目使用 WebGL Fluid Simulation 构建实时流体视觉，并将其重新设计为“计算水墨暗房”的视觉语言。用户的触摸、声音和身体输入会改变流体的扰动、扩散、沉积与明度变化。

### 5. 身体输入

系统使用 MediaPipe 捕捉用户双手，并将身体行为转化为视觉扰动参数。

当前使用的参数包括：

- 双手距离：控制扰动范围。
- 手部速度：控制扰动强度。
- 手势开合：影响明度、饱和度和扩散感。
- 双手相对运动：影响聚散、拖拽和旋涡。
- 停顿时间：生成局部沉积和显影痕迹。

### 6. 声音输入

声音输入不做“叹气、哭泣、焦虑”等强分类判断，而是提取声音的声学特征，并转译为流体干预。

当前使用的声音特征包括：

- 音量
- 节奏变化
- 突发音
- 低频能量
- 高频能量
- 静默时长

### 7. 碎片语言与 AI 表达

用户不需要写完整句子，可以只输入几个词，例如：

```text
累 / 不想解释 / 很吵 / 没事 / 其实不是没事
```

系统会结合当前意象、视觉状态、声音参数、身体参数和碎片词，生成三种非诊断化表达文本：

- 给自己的版本
- 给亲近的人的版本
- 给老师、咨询师或照护者的版本

没有配置 API Key 时，系统会使用本地离线表达逻辑；配置 API 后，可以调用阿里云 DashScope 或 OpenAI 兼容接口。

### 8. 海报与显影卡片导出

系统最终会生成两张 PNG 图片：

1. **文字海报**  
   使用当前意象对应的海报底版，并排版 AI 生成的表达文字。

2. **显影卡片**  
   使用当前意象对应的暗房卡片底版，并叠加 WebGL 流体静帧、触摸 / 身体输入痕迹和 AI 表达文本。

## 技术栈

- HTML / CSS / JavaScript
- Node.js 本地服务
- WebGL Fluid Simulation
- MediaPipe Tasks Vision
- Web Audio API
- Canvas PNG Export
- Alibaba Cloud DashScope API
- OpenAI-compatible API fallback
- Node.js Test Runner

## 项目结构

```text
yanwai-unspoken-forms/
├─ assets/
│  ├─ darkroom-cards/       # 18 张意象暗房卡片底版
│  ├─ dynamic-posters/      # 18 张意象海报底版
│  └─ mouth-wall/           # 入口众口墙素材
├─ models/                  # 可选模型或演示资源
├─ src/
│  ├─ app.mjs               # 主界面、交互、导出逻辑
│  ├─ emotionCore.mjs       # 情绪参数、意象标签、离线表达与 AI payload
│  ├─ entryGate.mjs         # 众口入口与嘴部识别
│  ├─ fluidSim.mjs          # WebGL 流体视觉
│  └─ handInput.mjs         # MediaPipe 手部输入
├─ tests/
│  └─ emotionCore.test.mjs  # 核心逻辑测试
├─ index.html
├─ styles.css
├─ server.mjs
├─ project_summary.py
├─ NOTICE.md
├─ LICENSE
├─ .env.example
├─ .gitignore
├─ package.json
└─ README.md
```

更详细的文件说明见：

```text
docs/PROJECT_STRUCTURE.md
```

## 运行方式

### 1. 安装依赖

```bash
pnpm install
```

如果没有安装 `pnpm`，也可以使用：

```bash
npm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env`：

```bash
cp .env.example .env
```

然后填写：

```env
DASHSCOPE_API_KEY=replace_me
DASHSCOPE_MODEL=qwen-plus

# Optional fallback provider:
# OPENAI_API_KEY=your_openai_key_here
# OPENAI_MODEL=gpt-5.5
```

请不要把 `.env` 上传到 GitHub。项目已经在 `.gitignore` 中忽略 `.env`。

### 3. 启动本地服务

```bash
pnpm start
```

打开浏览器访问：

```text
http://localhost:5173/
```

### 4. 运行测试

```bash
pnpm test
```

## API 说明

后端接口 `/api/express` 用作本地 AI API 代理。

优先读取：

```text
DASHSCOPE_API_KEY
```

如果未配置阿里云 DashScope，也可以使用 OpenAI-compatible fallback。

如果没有任何 API Key，系统会自动切换到本地离线表达逻辑，保证 Demo 可以继续运行。

## 与 SIGGRAPH 方向的关系

本项目与以下方向具有较强关联：

- **Interactive Techniques**：身体、声音、触摸和碎片语言共同构成低压力输入方式。
- **Real-Time Visual Computing**：WebGL 流体模拟作为实时情绪显影材料。
- **Generative AI**：AI 作为表达协作者，而不是诊断者。
- **Cross-Modal Creativity**：声音变成扰动，停顿变成沉积，触摸变成痕迹，碎片词变成表达文本。
- **Art + Social Impact**：关注语言失效、弱表达、亲密沟通、照护沟通与技术伦理。

后续可延展方向包括：

- SIGGRAPH Art Gallery
- SIGGRAPH Emerging Technologies
- SIGGRAPH Art Papers
- ACM TEI
- ACM DIS
- CHI Late-Breaking Work
- Leonardo
- International Journal of Human-Computer Studies

## 项目伦理

《言外》不是医疗、心理咨询或治疗工具。它不提供心理诊断，不判断用户是否患有某种疾病，也不替用户定义自身状态。

项目遵循以下原则：

- 不使用诊断标签
- 不进行强制情绪分类
- 不宣称治疗效果
- 保留用户最终解释权
- AI 文本必须可修改、可删除、可拒绝

## 作者与分工

本项目为个人课程作品。

- **于海跃跃 / Haiyue Yu**
  - 项目概念与研究问题
  - 交互流程与用户体验设计
  - 视觉系统与计算水墨方向
  - Web 前端开发与界面实现
  - MediaPipe 身体感知与嘴部入口
  - Web Audio 声音特征映射
  - 生成式 AI 接入与表达逻辑
  - 海报、显影卡片与演示影片设计

院校：**中国传媒大学 动画与数字艺术学院**  
专业方向：**数字媒体艺术（网络与智能媒体设计方向）**

## 课程演示影片

课程提交影片建议命名为：

```text
言外_1080P.mp4
```

完整分镜、旁白、录制清单、片尾版权信息与导出参数见：

```text
docs/DEMO_VIDEO_PRODUCTION.md
```

## 第三方与素材说明

WebGL 流体部分改写自 Pavel Dobryakov 的开源项目：

- WebGL-Fluid-Simulation
- https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
- License: MIT

详细说明见：

```text
NOTICE.md
docs/CREDITS.md
```

`assets/` 中的视觉素材为本项目 Demo 使用素材。若将仓库公开发布，请确认所有图片素材具有可公开展示和传播的使用权。

## License

本仓库包含原创原型代码、项目视觉素材和改写的第三方代码。具体授权说明见：

```text
LICENSE
NOTICE.md
```
