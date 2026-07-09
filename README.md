# 言外 / Unspoken Forms

> A multimodal affective translation system for non-verbal emotional expression.

《言外》是一套基于多模态感知、实时视觉计算与生成式 AI 的非语言情绪显影系统。它面向“说不清、说不出、不想解释”的表达情境，通过声音、身体、触摸轨迹、视觉意象与碎片语言，将难以直接言说的状态转译为计算水墨视觉、AI 表达文本、静态海报与可导出的显影卡片。

项目不进行心理诊断，也不替用户判断情绪类别。系统只提供一种可被用户确认、修改、保存和分享的表达媒介，并保留用户对自身状态的最终解释权。

## Project Statement

The project asks:

> When language temporarily fails, how else can a person express themself through body, sound, touch, pause, color, metaphor, and fragmented words?

Unspoken Forms treats expression as a process of exposure. It does not classify users into fixed emotional labels. Instead, it helps vague inner states become visible through interactive computation and poetic AI-assisted translation.

## Key Features

- **Mouth Gate Entrance**  
  A black-and-white animated “chorus of mouths” entrance. The user can open the system by mouth detection through the camera, or skip the entrance manually.

- **Three Affective Visual Modes**  
  - `Luminous / 有光`: high saturation, outward movement, strong brightness contrast.
  - `Balanced / 平衡`: mineral tones, moderate contrast, stable flow.
  - `Submerged / 沉入`: low saturation, ink-darkroom atmosphere, slower diffusion.

- **Metaphor System**  
  Eighteen visual metaphors are grouped by affective mode:
  - Luminous: 晨光、风、焰、海面、脉冲、开窗
  - Balanced: 石、苔、月光、矿物、庭院、呼吸
  - Submerged: 雾、水、裂缝、玻璃、潮湿房间、无法关闭的灯

- **WebGL Fluid Visual Layer**  
  Real-time fluid simulation adapted from Pavel Dobryakov’s WebGL Fluid Simulation, recolored into a computational ink and darkroom visual language.

- **Body Input**  
  MediaPipe-based hand/body interaction maps hand distance, movement speed, openness, relative movement, and stillness into fluid disturbance and trace deposition.

- **Audio Input**  
  Web Audio API extracts volume, attack, rhythm, low/high frequency energy, and silence duration. These signals influence the fluid field without performing rigid emotion classification.

- **Fragmented Text + AI Translation**  
  Users can enter short fragments instead of complete sentences. The system generates three non-diagnostic expression versions:
  - for oneself
  - for someone close
  - for a teacher, counselor, or caregiver

- **Poster and Darkroom Card Export**  
  The system exports two PNG images:
  - a metaphor-based poster with AI expression text
  - a darkroom exposure card containing the chosen metaphor background, WebGL fluid still frame, interaction traces, and AI text

## Technical Stack

- HTML / CSS / JavaScript
- Node.js local server
- WebGL Fluid Simulation
- MediaPipe Tasks Vision
- Web Audio API
- Canvas rendering and PNG export
- Alibaba Cloud DashScope compatible-mode API
- Optional OpenAI-compatible fallback
- Node test runner

## Repository Structure

```text
yanwai-unspoken-forms/
├─ assets/
│  ├─ darkroom-cards/       # 18 metaphor-based darkroom card backgrounds
│  ├─ dynamic-posters/      # 18 metaphor-based poster backgrounds
│  └─ mouth-wall/           # entrance mouth image assets
├─ models/                  # local model or demo assets if needed
├─ src/
│  ├─ app.mjs               # main UI, interaction, card/poster export logic
│  ├─ emotionCore.mjs       # affect parameters, fallback text, prompt payload
│  ├─ entryGate.mjs         # mouth entrance and MediaPipe face detection
│  ├─ fluidSim.mjs          # WebGL fluid renderer
│  └─ handInput.mjs         # MediaPipe hand/body input
├─ tests/
│  └─ emotionCore.test.mjs  # core affect and prompt tests
├─ index.html               # application shell
├─ styles.css               # visual system and layout
├─ server.mjs               # static server and AI API proxy
├─ project_summary.py       # repository summary helper
├─ NOTICE.md                # third-party attribution
├─ .env.example             # local API key template
├─ .gitignore
├─ package.json
└─ README.md
```

See [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) for a more detailed file-level explanation.

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

If `pnpm` is not available, use:

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Then edit `.env`:

```env
DASHSCOPE_API_KEY=replace_me
DASHSCOPE_MODEL=qwen-plus

# Optional fallback provider:
# OPENAI_API_KEY=your_openai_key_here
# OPENAI_MODEL=gpt-5.5
```

Do not commit `.env`. It is already ignored by `.gitignore`.

### 3. Run the local server

```bash
pnpm start
```

Open:

```text
http://localhost:5173/
```

### 4. Run tests

```bash
pnpm test
```

## AI API Behavior

The server endpoint `/api/express` works as a local proxy. It prefers Alibaba Cloud DashScope when `DASHSCOPE_API_KEY` or `ALIYUN_API_KEY` is configured. If no key is available, the frontend falls back to a local non-diagnostic expression generator.

API keys are never required to be hard-coded in frontend code.

## Design and Research Alignment

This project is aligned with several SIGGRAPH-adjacent directions:

- **Interactive Techniques**: body, sound, touch, and fragmented language as low-pressure input channels.
- **Real-Time Visual Computing**: WebGL fluid simulation as a real-time affective material.
- **Generative AI**: AI as an expression collaborator rather than a diagnostic authority.
- **Cross-Modal Creativity**: sound becomes disturbance, pause becomes deposition, touch becomes trace, fragments become text.
- **Art + Social Impact**: supporting non-verbal expression, weak expression, intimate communication, and care-oriented communication contexts.

Potential future submission or research directions:

- SIGGRAPH Art Gallery
- SIGGRAPH Emerging Technologies
- SIGGRAPH Art Papers
- ACM TEI
- ACM DIS
- CHI Late-Breaking Work
- Leonardo
- International Journal of Human-Computer Studies

## Ethics and Scope

Unspoken Forms is not a medical, psychological, or therapeutic product. It does not diagnose, classify, or evaluate the user’s mental health. It is an interactive art prototype and communication-support system.

Design principles:

- no diagnostic labels
- no forced emotional classification
- no claim of treatment effect
- user has final interpretive authority
- AI text must remain editable, optional, and discardable

## Credits and Attribution

The WebGL fluid layer is adapted from:

- Pavel Dobryakov, [WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation), MIT License

See [NOTICE.md](NOTICE.md) for attribution details.

Visual assets in `assets/` are project-specific demo assets prepared for this prototype. Before publishing the repository publicly, ensure that all image sources have appropriate usage rights.

## License

This repository contains original prototype code, project-specific visual assets, and adapted third-party code. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
