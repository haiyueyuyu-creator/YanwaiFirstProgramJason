import { buildPromptPayload, computeAffectState, createFallbackExpressions } from "./emotionCore.mjs";
import { createEntryGate } from "./entryGate.mjs";
import { createInkFluidSimulation } from "./fluidSim.mjs";
import { createHandInput } from "./handInput.mjs";

const canvas = document.querySelector("#inkCanvas");
const ctx = canvas.getContext("2d");
const fluidCanvas = document.querySelector("#fluidCanvas");
const cardCanvas = document.querySelector("#cardCanvas");
const cardCtx = cardCanvas.getContext("2d");
const posterCanvas = document.querySelector("#posterCanvas");
const posterCtx = posterCanvas.getContext("2d");
const wordInput = document.querySelector("#wordInput");
const languageSelect = document.querySelector("#languageSelect");
const audioBtn = document.querySelector("#audioBtn");
const bodyBtn = document.querySelector("#bodyBtn");
const generateBtn = document.querySelector("#generateBtn");
const exportBtn = document.querySelector("#exportBtn");
const exportPosterBtn = document.querySelector("#exportPosterBtn");
const projectionBtn = document.querySelector("#projectionBtn");
const stageBodyBtn = document.querySelector("#stageBodyBtn");
const selfDisturbBtn = document.querySelector("#selfDisturbBtn");
const selfDisturbControlBtn = document.querySelector("#selfDisturbControlBtn");
const stageAudioBtn = document.querySelector("#stageAudioBtn");
const apiKeyInput = document.querySelector("#apiKeyInput");
const stageVideo = document.querySelector("#cameraPreview");
const stageTrack = document.querySelector("#trackingCanvas");
const stageTrackCtx = stageTrack.getContext("2d");
const controlVideo = document.querySelector("#controlCameraPreview");
const controlTrack = document.querySelector("#controlTrackingCanvas");
const controlTrackCtx = controlTrack.getContext("2d");
const recognitionCaption = document.querySelector("#recognitionCaption");
const showRecognitionInput = document.querySelector("#showRecognitionInput");
const motionSensitivityInput = document.querySelector("#motionSensitivityInput");
const volumeMeter = document.querySelector("#volumeMeter");
const silenceMeter = document.querySelector("#silenceMeter");
const aiStatus = document.querySelector("#aiStatus");
const bodyStatus = document.querySelector("#bodyStatus");
const metaphorChips = document.querySelector("#metaphorChips");
const moodButtons = document.querySelectorAll("[data-mood]");
const stepTabs = document.querySelectorAll("[data-step-target]");
const stepPanels = document.querySelectorAll("[data-step-panel]");
const stepNextButtons = document.querySelectorAll("[data-step-next]");
const stepMoodButtons = document.querySelectorAll("[data-step-mood]");
const handCursorNodes = Array.from(document.querySelectorAll("[data-hand-cursor]"));
let handInput = null;
let audioInput = null;
let activeInputMode = "none";
let cardRenderQueued = false;

const outputNodes = {
  self: document.querySelector("#selfText"),
  close: document.querySelector("#closeText"),
  care: document.querySelector("#careText"),
};

const LANGUAGE_LABELS = {
  "zh-CN": "中文",
  "en-US": "English",
  bilingual: "中文 + English",
};

const METAPHOR_GROUPS = {
  light: [
    ["dawn", "晨光"],
    ["wind", "风"],
    ["flame", "焰"],
    ["sea", "海面"],
    ["pulse", "脉冲"],
    ["window", "开窗"],
  ],
  balance: [
    ["stone", "石"],
    ["moss", "苔"],
    ["moonlight", "月光"],
    ["mineral", "矿物"],
    ["courtyard", "庭院"],
    ["breath", "呼吸"],
  ],
  sink: [
    ["fog", "雾"],
    ["water", "水"],
    ["crack", "裂缝"],
    ["glass", "玻璃"],
    ["room", "潮湿房间"],
    ["light", "无法关闭的灯"],
  ],
};

const DARKROOM_CARD_ASSETS = {
  fog: "/assets/darkroom-cards/01_fog_darkroom_card.png",
  water: "/assets/darkroom-cards/02_water_darkroom_card.png",
  crack: "/assets/darkroom-cards/03_crack_darkroom_card.png",
  glass: "/assets/darkroom-cards/04_glass_darkroom_card.png",
  room: "/assets/darkroom-cards/05_damp-room_darkroom_card.png",
  light: "/assets/darkroom-cards/06_light-that-cannot-be-turned-off_darkroom_card.png",
  dawn: "/assets/darkroom-cards/07_morning-light_darkroom_card.png",
  wind: "/assets/darkroom-cards/08_wind_darkroom_card.png",
  flame: "/assets/darkroom-cards/09_flame_darkroom_card.png",
  sea: "/assets/darkroom-cards/10_sea-surface_darkroom_card.png",
  pulse: "/assets/darkroom-cards/11_pulse_darkroom_card.png",
  window: "/assets/darkroom-cards/12_opening-window_darkroom_card.png",
  stone: "/assets/darkroom-cards/13_stone_darkroom_card.png",
  moss: "/assets/darkroom-cards/14_moss_darkroom_card.png",
  moonlight: "/assets/darkroom-cards/15_moonlight_darkroom_card.png",
  mineral: "/assets/darkroom-cards/16_mineral_darkroom_card.png",
  courtyard: "/assets/darkroom-cards/17_courtyard_darkroom_card.png",
  breath: "/assets/darkroom-cards/18_breathing_darkroom_card.png",
};

const DYNAMIC_POSTER_ASSETS = {
  fog: "/assets/dynamic-posters/01_fog_dynamic_poster.png",
  water: "/assets/dynamic-posters/02_water_dynamic_poster.png",
  crack: "/assets/dynamic-posters/03_crack_dynamic_poster.png",
  glass: "/assets/dynamic-posters/04_glass_dynamic_poster.png",
  room: "/assets/dynamic-posters/05_damp-room_dynamic_poster.png",
  light: "/assets/dynamic-posters/06_light-that-cannot-be-turned-off_dynamic_poster.png",
  dawn: "/assets/dynamic-posters/07_morning-light_dynamic_poster.png",
  wind: "/assets/dynamic-posters/08_wind_dynamic_poster.png",
  flame: "/assets/dynamic-posters/09_flame_dynamic_poster.png",
  sea: "/assets/dynamic-posters/10_sea-surface_dynamic_poster.png",
  pulse: "/assets/dynamic-posters/11_pulse_dynamic_poster.png",
  window: "/assets/dynamic-posters/12_opening-window_dynamic_poster.png",
  stone: "/assets/dynamic-posters/13_stone_dynamic_poster.png",
  moss: "/assets/dynamic-posters/14_moss_dynamic_poster.png",
  moonlight: "/assets/dynamic-posters/15_moonlight_dynamic_poster.png",
  mineral: "/assets/dynamic-posters/16_mineral_dynamic_poster.png",
  courtyard: "/assets/dynamic-posters/17_courtyard_dynamic_poster.png",
  breath: "/assets/dynamic-posters/18_breathing_dynamic_poster.png",
};

const CARD_VISUAL_WINDOW = { x: 302, y: 263, width: 635, height: 956 };
const darkroomCardCache = new Map();
const posterCache = new Map();

function currentLanguage() {
  return languageSelect?.value || "zh-CN";
}

function languageInstruction(language = currentLanguage()) {
  if (language === "en-US") return "Please generate all output text in English.";
  if (language === "bilingual") return "Please generate bilingual output. Put Chinese first, then English.";
  return "请使用中文生成所有输出文本。";
}

function showStep(step) {
  stepPanels.forEach((panel) => panel.classList.toggle("active", panel.dataset.stepPanel === step));
  stepTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.stepTarget === step));
  document.body.dataset.step = step;
  if (step === "card") renderOutputs();
  setTimeout(resizeCanvas, 40);
}

function renderMetaphorChips(mood = document.body.dataset.mood || "balance") {
  const group = METAPHOR_GROUPS[mood] || METAPHOR_GROUPS.balance;
  const selected = group.some(([key]) => key === state.metaphor) ? state.metaphor : group[0][0];
  state.metaphor = selected;
  metaphorChips.replaceChildren(...group.map(([key, label]) => {
    const button = document.createElement("button");
    button.className = `chip${key === selected ? " active" : ""}`;
    button.dataset.metaphor = key;
    button.type = "button";
    button.textContent = label;
    return button;
  }));
}

function setMood(mood) {
  document.body.dataset.mood = mood;
  moodButtons.forEach((node) => node.classList.toggle("active", node.dataset.mood === mood));
  stepMoodButtons.forEach((node) => node.classList.toggle("active", node.dataset.stepMood === mood));
  renderMetaphorChips(mood);
  fluidRenderer?.setMode?.(mood);
  renderOutputs();
}

function createLocalizedFallbackExpressions(affect, language = currentLanguage()) {
  const fallback = createFallbackExpressions(affect);
  if (language === "zh-CN") return fallback;

  const words = affect.keywords.length ? affect.keywords.join(" / ") : "these feelings that are not yet sentences";
  const metaphor = affect.metaphorLabel || affect.metaphor || "fog";
  const english = {
    self: `I can place ${words} here for now. This is not a diagnosis or a conclusion; it is only a state becoming visible, like ${metaphor}. I do not have to explain it immediately.`,
    close: "I may not be able to say this completely yet. Please stay with me gently, listen to the unfinished parts, and do not rush to interpret them for me.",
    care: "This expression suggests a need for low-pressure communication. Please allow pauses, images, sounds, or keywords to continue the expression, and avoid quick judgment or diagnostic labeling.",
  };

  if (language === "en-US") return english;
  return {
    self: `${fallback.self}\n\n${english.self}`,
    close: `${fallback.close}\n\n${english.close}`,
    care: `${fallback.care}\n\n${english.care}`,
  };
}

const state = {
  metaphor: "fog",
  audio: { volume: 0, silenceRatio: 0.55, tempo: 0, attack: 0, brightness: 0.5, lowEnergy: 0, highEnergy: 0 },
  gesture: { speed: 0, openness: 0.5, stillness: 0.75 },
  touch: { speed: 0, pressure: 0, density: 0 },
  particles: [],
  strokes: [],
  handTraces: [],
  handDeposits: [],
  cardMarks: [],
  previousHandTracePoints: new Map(),
  bodyPoints: [],
  expressions: null,
  affect: null,
  lastPointer: null,
  fluidPointer: { x: 0.5, y: 0.5, strength: 0 },
  spectrum: Array.from({ length: 144 }, () => 0),
  dust: Array.from({ length: 900 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    seed: i * 29.713,
    r: 0.35 + Math.random() * 2.3,
    a: 0.025 + Math.random() * 0.16,
  })),
  smoke: Array.from({ length: 240 }, (_, i) => ({
    seed: i * 13.71,
    radius: 20 + Math.random() * 150,
    angle: Math.random() * Math.PI * 2,
    alpha: 0.04 + Math.random() * 0.2,
    stretch: 0.55 + Math.random() * 1.6,
  })),
};

function archiveCardMark(mark) {
  state.cardMarks.push({
    mood: document.body.dataset.mood || "balance",
    metaphor: state.metaphor,
    time: performance.now(),
    ...mark,
  });
  if (state.cardMarks.length > 900) state.cardMarks.splice(0, state.cardMarks.length - 900);
  queueCardRender();
}

function visibleInteractionElement() {
  const fluidRect = fluidCanvas.getBoundingClientRect();
  if (fluidRect.width > 1 && fluidRect.height > 1) return fluidCanvas;
  return canvas;
}

function interactionSize() {
  const rect = visibleInteractionElement().getBoundingClientRect();
  return {
    width: Math.max(1, rect.width),
    height: Math.max(1, rect.height),
  };
}

function archiveCardTrace(x, y, px, py, speed = 0.25, source = "touch", side = "neutral") {
  const { width, height } = interactionSize();
  archiveCardMark({
    type: "trace",
    x: x / width,
    y: y / height,
    px: px / width,
    py: py / height,
    speed: Math.max(0, Math.min(1, speed)),
    source,
    side,
  });
}

function archiveCardDeposit(x, y, radius, strength = 0.45, source = "body", side = "neutral") {
  const { width, height } = interactionSize();
  archiveCardMark({
    type: "deposit",
    x: x / width,
    y: y / height,
    radius: radius / Math.max(width, height),
    strength: Math.max(0, Math.min(1, strength)),
    source,
    side,
  });
}

function queueCardRender() {
  if (document.body.dataset.step !== "card" || cardRenderQueued) return;
  cardRenderQueued = true;
  requestAnimationFrame(() => {
    cardRenderQueued = false;
    renderOutputs();
  });
}

function resizeCanvas() {
  const rect = visibleInteractionElement().getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (fluidRenderer) fluidRenderer.resize();
}

function pointerPosition(event) {
  const rect = (event.currentTarget || visibleInteractionElement()).getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function addParticle(x, y, force = 1, source = "touch") {
  const metaphorHues = {
    dawn: 42,
    wind: 164,
    flame: 12,
    sea: 194,
    pulse: 182,
    window: 205,
    stone: 42,
    moss: 108,
    moonlight: 210,
    mineral: 176,
    courtyard: 82,
    breath: 188,
    water: 184,
    crack: 8,
    glass: 196,
  };
  const hue = metaphorHues[state.metaphor] ?? 34;
  state.particles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * force * 2.2,
    vy: (Math.random() - 0.5) * force * 1.7 - 0.1,
    life: 0.7 + Math.random() * 0.5,
    size: 1.2 + Math.random() * 26 * force,
    hue,
    source,
  });
  if (state.particles.length > 1800) state.particles.splice(0, state.particles.length - 1800);
}

function addInkBloom(x, y, force = 1) {
  for (let i = 0; i < 60 * force; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * 96 * force;
    state.particles.push({
      x: x + Math.cos(angle) * radius,
      y: y + Math.sin(angle) * radius,
      vx: Math.cos(angle) * Math.random() * 0.25,
      vy: Math.sin(angle) * Math.random() * 0.2,
      life: 0.45 + Math.random() * 0.65,
      size: 7 + Math.random() * 100 * force,
      hue: 28,
      source: "ink",
    });
  }
}

function handlePointer(event) {
  const pos = pointerPosition(event);
  const { width, height } = interactionSize();
  state.fluidPointer.x = pos.x / width;
  state.fluidPointer.y = 1 - pos.y / height;
  state.fluidPointer.strength = Math.min(1, state.fluidPointer.strength + 0.18);
  const last = state.lastPointer || pos;
  const dist = Math.hypot(pos.x - last.x, pos.y - last.y);
  const speed = Math.min(1, dist / 44);
  state.touch.speed = state.touch.speed * 0.7 + speed * 0.3;
  state.touch.pressure = event.pressure ? Math.min(1, event.pressure) : Math.min(1, 0.25 + speed * 0.75);
  state.touch.density = Math.min(1, state.touch.density + 0.02);
  state.strokes.push({ x: pos.x, y: pos.y, px: last.x, py: last.y, life: 1, speed });
  archiveCardTrace(pos.x, pos.y, last.x, last.y, speed, "touch");
  for (let i = 0; i < 12 + speed * 26; i++) addParticle(pos.x, pos.y, 0.35 + speed, "touch");
  state.lastPointer = pos;
}

function attachPointerArchive(surface) {
  surface.addEventListener("pointerdown", (event) => {
    surface.setPointerCapture?.(event.pointerId);
    state.lastPointer = pointerPosition(event);
    handlePointer(event);
  });
  surface.addEventListener("pointermove", (event) => {
    if (event.buttons || event.pointerType === "touch") handlePointer(event);
  });
  surface.addEventListener("pointerup", () => {
    state.lastPointer = null;
  });
  surface.addEventListener("pointercancel", () => {
    state.lastPointer = null;
  });
}

attachPointerArchive(canvas);
attachPointerArchive(fluidCanvas);

metaphorChips.addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  metaphorChips.querySelectorAll(".chip").forEach((item) => item.classList.remove("active"));
  chip.classList.add("active");
  state.metaphor = chip.dataset.metaphor;
  renderOutputs();
});

function resetAudioState() {
  state.audio.volume = 0;
  state.audio.silenceRatio = 0.55;
  state.audio.tempo = 0;
  state.audio.attack = 0;
  state.audio.brightness = 0.5;
  state.audio.lowEnergy = 0;
  state.audio.highEnergy = 0;
  volumeMeter.value = 0;
  silenceMeter.value = state.audio.silenceRatio;
}

function averageBand(data, startRatio, endRatio) {
  const start = Math.max(0, Math.floor(data.length * startRatio));
  const end = Math.min(data.length, Math.max(start + 1, Math.floor(data.length * endRatio)));
  let sum = 0;
  for (let i = start; i < end; i++) sum += data[i];
  return sum / Math.max(1, end - start) / 255;
}

function stopAudio(message = "声音输入已关闭。") {
  if (!audioInput) return;
  cancelAnimationFrame(audioInput.frameId);
  audioInput.stream.getTracks().forEach((track) => track.stop());
  audioInput.audioContext.close?.();
  audioInput = null;
  resetAudioState();
  audioBtn.textContent = "开启声息";
  audioBtn.disabled = false;
  if (stageAudioBtn) {
    stageAudioBtn.classList.remove("active");
    stageAudioBtn.disabled = false;
    stageAudioBtn.querySelector("small").textContent = "影响流体 / 无可视化层";
  }
  aiStatus.textContent = message;
}

async function startAudio() {
  if (audioInput) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("当前浏览器不支持麦克风权限");
  audioBtn.textContent = "请求麦克风...";
  if (stageAudioBtn) stageAudioBtn.querySelector("small").textContent = "请求麦克风...";
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const audioContext = new AudioContext();
  await audioContext.resume();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  audioContext.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);
  audioInput = {
    stream,
    audioContext,
    analyser,
    data,
    frameId: 0,
    lastLoud: performance.now(),
    lastVolume: 0,
  };

  function tick() {
    if (!audioInput) return;
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((sum, value) => sum + value, 0) / data.length / 255;
    const lowEnergy = averageBand(data, 0.01, 0.16);
    const midEnergy = averageBand(data, 0.16, 0.48);
    const highEnergy = averageBand(data, 0.48, 0.92);
    const attack = Math.max(0, avg - audioInput.lastVolume);
    const delta = Math.abs(avg - audioInput.lastVolume);
    const brightness = Math.min(1, highEnergy / Math.max(0.035, lowEnergy + midEnergy + highEnergy));
    audioInput.lastVolume = avg;
    if (avg > 0.032 || attack > 0.022) audioInput.lastLoud = performance.now();
    state.audio.volume = state.audio.volume * 0.82 + avg * 0.18;
    state.audio.tempo = state.audio.tempo * 0.88 + Math.min(1, delta * 20) * 0.12;
    state.audio.attack = state.audio.attack * 0.78 + Math.min(1, attack * 24) * 0.22;
    state.audio.lowEnergy = state.audio.lowEnergy * 0.82 + lowEnergy * 0.18;
    state.audio.highEnergy = state.audio.highEnergy * 0.82 + highEnergy * 0.18;
    state.audio.brightness = state.audio.brightness * 0.82 + brightness * 0.18;
    state.audio.silenceRatio = Math.min(1, (performance.now() - audioInput.lastLoud) / 5500);
    fluidRenderer?.disturbAudio?.({
      volume: state.audio.volume,
      tempo: state.audio.tempo,
      attack: state.audio.attack,
      brightness: state.audio.brightness,
      lowEnergy: state.audio.lowEnergy,
      highEnergy: state.audio.highEnergy,
      silence: state.audio.silenceRatio,
    });
    for (let i = 0; i < state.spectrum.length; i++) {
      const index = Math.floor((i / state.spectrum.length) * data.length);
      state.spectrum[i] = state.spectrum[i] * 0.72 + (data[index] / 255) * 0.28;
    }
    volumeMeter.value = state.audio.volume;
    silenceMeter.value = state.audio.silenceRatio;
    audioInput.frameId = requestAnimationFrame(tick);
  }

  tick();
  audioBtn.textContent = "关闭声息";
  audioBtn.disabled = false;
  if (stageAudioBtn) {
    stageAudioBtn.classList.add("active");
    stageAudioBtn.disabled = false;
    stageAudioBtn.querySelector("small").textContent = "正在影响流体 / 点击关闭";
  }
  aiStatus.textContent = "声音输入已接入：只影响 WebGL 流体。";
}

function toggleAudio() {
  if (audioInput) {
    stopAudio();
    return;
  }
  startAudio().catch((error) => {
    stopAudio("");
    audioBtn.textContent = "重新启动声音";
    if (stageAudioBtn) {
      stageAudioBtn.disabled = false;
      stageAudioBtn.querySelector("small").textContent = "授权失败 / 点击重试";
    }
    aiStatus.textContent = `声音启动失败：${error.message}`;
  });
}

audioBtn.addEventListener("click", () => {
  toggleAudio();
});

stageAudioBtn?.addEventListener("click", () => {
  toggleAudio();
});

function parseExpressionJson(text) {
  const raw = String(text || "").trim();
  const jsonText = raw.match(/\{[\s\S]*\}/)?.[0] || raw;
  const parsed = JSON.parse(jsonText);
  return {
    ...(typeof parsed.self === "string" ? { self: parsed.self.trim() } : {}),
    ...(typeof parsed.close === "string" ? { close: parsed.close.trim() } : {}),
    ...(typeof parsed.care === "string" ? { care: parsed.care.trim() } : {}),
  };
}

function syncVideoStream(stream) {
  stageVideo.srcObject = stream;
  controlVideo.srcObject = stream;
  stageVideo.classList.add("active");
  controlVideo.classList.add("active");
}

function updateHandCursors(hands) {
  const rect = fluidCanvas.getBoundingClientRect();
  handCursorNodes.forEach((node, index) => {
    const hand = hands[index];
    if (!hand) {
      node.classList.remove("is-visible");
      return;
    }
    const x = rect.left + hand.x * rect.width;
    const y = rect.top + (1 - hand.y) * rect.height;
    const scale = 0.78 + Math.min(0.55, hand.openness * 0.32 + hand.speed * 0.42);
    node.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale.toFixed(2)})`;
    node.classList.add("is-visible");
  });
}

function hideHandCursors() {
  handCursorNodes.forEach((node) => node.classList.remove("is-visible"));
}

function recordHandTraces(hands, handState) {
  const { width, height } = interactionSize();
  const activeKeys = new Set();
  const spread = Math.max(0.08, handState.handDistance || 0.35);
  hands.forEach((hand, index) => {
    const key = hand.key || hand.label || `hand-${index}`;
    activeKeys.add(key);
    const x = hand.x * width;
    const y = (1 - hand.y) * height;
    const previous = state.previousHandTracePoints.get(key);
    const speed = Math.min(1, hand.speed ?? handState.averageVelocity ?? 0);
    const openness = Math.min(1, hand.openness ?? handState.averageOpenness ?? 0.5);
    const stillness = Math.min(1, (hand.stillnessDuration || 0) / 1.4);
    const side = index % 2 === 0 ? "cool" : "warm";
    if (previous) {
      const distance = Math.hypot(x - previous.x, y - previous.y);
      if (distance > 1.8 || speed > 0.018) {
        state.handTraces.push({
          x,
          y,
          px: previous.x,
          py: previous.y,
          cx: (x + previous.x) * 0.5 + (Math.random() - 0.5) * 18 * spread,
          cy: (y + previous.y) * 0.5 + (Math.random() - 0.5) * 18 * spread,
          speed,
          openness,
          spread,
          side,
          life: 1,
        });
        archiveCardTrace(x, y, previous.x, previous.y, speed, "body", side);
      }
    }
    if (stillness > 0.32 && (!previous || performance.now() - (previous.depositAt || 0) > 360)) {
      state.handDeposits.push({
        x,
        y,
        radius: 18 + spread * 64 + stillness * 46,
        side,
        stillness,
        openness,
        life: 1,
      });
      archiveCardDeposit(x, y, 18 + spread * 64 + stillness * 46, stillness, "body", side);
      state.previousHandTracePoints.set(key, { x, y, depositAt: performance.now() });
    } else {
      state.previousHandTracePoints.set(key, { x, y, depositAt: previous?.depositAt || 0 });
    }
  });
  for (const key of state.previousHandTracePoints.keys()) {
    if (!activeKeys.has(key)) state.previousHandTracePoints.delete(key);
  }
  if (state.handTraces.length > 520) state.handTraces.splice(0, state.handTraces.length - 520);
  if (state.handDeposits.length > 90) state.handDeposits.splice(0, state.handDeposits.length - 90);
}

function setActiveInputMode(mode) {
  activeInputMode = mode;
  document.body.classList.toggle("body-active", mode === "body");
  document.body.classList.toggle("self-disturbing", mode === "self");
  stageBodyBtn?.classList.toggle("active", mode === "body");
  selfDisturbBtn?.classList.toggle("active", mode === "self");
  selfDisturbControlBtn?.classList.toggle("active", mode === "self");
  fluidRenderer?.setAutoDisturbance?.(mode === "self");
  if (selfDisturbControlBtn) selfDisturbControlBtn.textContent = mode === "self" ? "关闭扰动" : "开启扰动";
  if (selfDisturbBtn) {
    selfDisturbBtn.querySelector("small").textContent = mode === "self" ? "显影中 / 色彩体感" : "持续流动 / 色彩体感";
  }
  if (mode !== "body") {
    hideHandCursors();
    stageTrackCtx.clearRect(0, 0, stageTrack.width, stageTrack.height);
    controlTrackCtx.clearRect(0, 0, controlTrack.width, controlTrack.height);
  }
  resizeCanvas();
  setTimeout(resizeCanvas, 80);
}

function stopBodyInputView() {
  handInput?.stop?.();
  syncVideoStream(new MediaStream());
  stageVideo.classList.remove("active");
  controlVideo.classList.remove("active");
  bodyBtn.disabled = false;
  if (stageBodyBtn) stageBodyBtn.disabled = false;
  bodyBtn.textContent = "开启识别";
  if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = "MediaPipe 双手扰动";
  bodyStatus.textContent = "身体输入未启动";
  recognitionCaption.textContent = "等待授权摄像头";
}

async function startHandInputModule() {
  setActiveInputMode("body");
  bodyBtn.textContent = "请求摄像头...";
  if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = "请求摄像头...";
  if (!handInput) {
    handInput = createHandInput({
      stageVideo,
      controlVideo,
      stageCanvas: stageTrack,
      controlCanvas: controlTrack,
      onStatus: ({ phase, message }) => {
        recognitionCaption.textContent = message;
        bodyStatus.textContent = `身体输入：${message}`;
        if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = phase === "ready" ? "等待双手进入画面" : message;
      },
      onUpdate: (handState) => {
        const {
          hands,
          detected,
          handDistance,
          handDistanceDelta,
          angleDelta,
          averageVelocity,
          averageOpenness,
          stillnessDuration,
          expressionEnergy,
        } = handState;
        if (!detected) {
          state.gesture.speed *= 0.94;
          state.gesture.stillness = state.gesture.stillness * 0.9 + 0.1;
          state.bodyPoints = [];
          state.previousHandTracePoints.clear();
          hideHandCursors();
          bodyStatus.textContent = "身体输入：等待手部进入画面";
          if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = "等待双手进入画面";
          recognitionCaption.textContent = "未检测到手部，请靠近识别窗口";
          return;
        }
        updateHandCursors(hands);
        recordHandTraces(hands, handState);
        state.fluidPointer.x = hands[0].x;
        state.fluidPointer.y = hands[0].y;
        state.fluidPointer.strength = Math.min(1, state.fluidPointer.strength + 0.1 + averageVelocity * 0.36);
        state.bodyPoints = hands.flatMap((hand) => [0, 4, 8, 12, 16, 20].map((index) => ({
          x: (1 - hand.landmarks[index].x) * canvas.clientWidth,
          y: hand.landmarks[index].y * canvas.clientHeight,
        }))).slice(0, 12);
        state.gesture.speed = state.gesture.speed * 0.72 + averageVelocity * 0.28;
        state.gesture.openness = state.gesture.openness * 0.82 + averageOpenness * 0.18;
        state.gesture.stillness = state.gesture.stillness * 0.86 + Math.min(1, stillnessDuration / 1.4) * 0.14;
        fluidRenderer?.disturbHands?.({
          hands,
          energy: expressionEnergy,
          spread: handDistance,
          openness: averageOpenness,
          stillness: Math.min(1, stillnessDuration / 1.4),
          distanceDelta: handDistanceDelta,
          rotationDelta: angleDelta,
        });
        for (const hand of hands) {
          if (hand.speed > 0.02 || stillnessDuration > 0.45) {
            const x = hand.x * canvas.clientWidth;
            const y = (1 - hand.y) * canvas.clientHeight;
            for (let i = 0; i < 4 + averageVelocity * 18; i++) addParticle(x, y, 0.45 + averageVelocity, "body");
          }
        }
        const statusText = `${detected} 手 · 距离 ${(handDistance * 100).toFixed(0)} · 速度 ${(averageVelocity * 100).toFixed(0)} · 能量 ${(expressionEnergy * 100).toFixed(0)}`;
        bodyStatus.textContent = `身体输入：${statusText}`;
        recognitionCaption.textContent = `手部显影中 · ${statusText}`;
        if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = statusText;
      },
      onError: (error) => {
        recognitionCaption.textContent = `身体输入错误：${error.message}`;
      },
    });
  }
  await handInput.start();
  bodyBtn.textContent = "MediaPipe 已启动";
  bodyBtn.disabled = true;
  if (stageBodyBtn) {
    stageBodyBtn.classList.add("active");
    stageBodyBtn.disabled = true;
  }
}

async function loadMediaPipeVision() {
  const bases = [
    "/node_modules/@mediapipe/tasks-vision",
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35",
    "https://unpkg.com/@mediapipe/tasks-vision@0.10.35",
  ];
  for (const base of bases) {
    try {
      const vision = await import(`${base}/vision_bundle.mjs`);
      return { vision, base };
    } catch {
      recognitionCaption.textContent = "识别库加载失败，尝试备用源...";
    }
  }
  throw new Error("MediaPipe 识别库无法加载");
}

async function startBodyTracking() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("当前浏览器不支持摄像头权限");
  bodyBtn.textContent = "请求摄像头...";
  recognitionCaption.textContent = "等待摄像头授权";
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
  syncVideoStream(stream);
  await Promise.all([stageVideo.play(), controlVideo.play()]);

  const { vision, base } = await loadMediaPipeVision();
  const resolver = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
  const handLandmarker = await vision.HandLandmarker.createFromOptions(resolver, {
    baseOptions: {
      modelAssetPath: "/models/hand_landmarker.task",
      delegate: "CPU",
    },
    runningMode: "VIDEO",
    numHands: 1,
  });

  bodyBtn.textContent = "MediaPipe 已启动";
  bodyBtn.disabled = true;
  recognitionCaption.textContent = "识别窗口已启动，请把手放入画面";
  let previous = null;

  function loop() {
    const result = handLandmarker.detectForVideo(stageVideo, performance.now());
    const hand = result.landmarks?.[0];
    drawRecognitionWindow(hand);
    if (hand) {
      const wrist = hand[0];
      const middle = hand[9];
      const thumb = hand[4];
      const pinky = hand[20];
      const x = (1 - middle.x) * canvas.clientWidth;
      const y = middle.y * canvas.clientHeight;
      state.fluidPointer.x = x / Math.max(1, canvas.clientWidth);
      state.fluidPointer.y = 1 - y / Math.max(1, canvas.clientHeight);
      state.fluidPointer.strength = Math.min(1, state.fluidPointer.strength + 0.08 + speed * 0.3);
      state.bodyPoints = [0, 4, 8, 12, 16, 20].map((index) => ({
        x: (1 - hand[index].x) * canvas.clientWidth,
        y: hand[index].y * canvas.clientHeight,
      }));
      const open = Math.min(1, Math.hypot(thumb.x - pinky.x, thumb.y - pinky.y) * 4.2);
      const speed = previous ? Math.min(1, Math.hypot(middle.x - previous.x, middle.y - previous.y) * 18) : 0;
      state.gesture.speed = state.gesture.speed * 0.74 + speed * 0.26;
      state.gesture.openness = state.gesture.openness * 0.82 + open * 0.18;
      state.gesture.stillness = state.gesture.stillness * 0.86 + (1 - speed) * 0.14;
      if (Math.hypot(wrist.x - middle.x, wrist.y - middle.y) > 0.08) {
        for (let i = 0; i < 10 + speed * 22; i++) addParticle(x, y, 0.65 + speed, "body");
      }
      previous = middle;
      bodyStatus.textContent = `身体输入：开合 ${(open * 100).toFixed(0)} · 速度 ${(speed * 100).toFixed(0)}`;
      recognitionCaption.textContent = `手部识别中 · 开合 ${(open * 100).toFixed(0)} · 速度 ${(speed * 100).toFixed(0)}`;
    } else {
      state.gesture.speed *= 0.94;
      bodyStatus.textContent = "身体输入：等待手部进入画面";
      recognitionCaption.textContent = "未检测到手部，请靠近识别窗口";
    }
    requestAnimationFrame(loop);
  }

  loop();
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function describeHand(hand, previousMiddle) {
  const middle = hand[9];
  const wrist = hand[0];
  const thumb = hand[4];
  const index = hand[8];
  const pinky = hand[20];
  const palmScale = Math.max(0.035, Math.hypot(middle.x - wrist.x, middle.y - wrist.y));
  const openness = Math.min(1, (
    Math.hypot(thumb.x - wrist.x, thumb.y - wrist.y) +
    Math.hypot(index.x - wrist.x, index.y - wrist.y) +
    Math.hypot(pinky.x - wrist.x, pinky.y - wrist.y)
  ) / (palmScale * 7.2));
  const vx = previousMiddle ? (middle.x - previousMiddle.x) : 0;
  const vy = previousMiddle ? (middle.y - previousMiddle.y) : 0;
  const speed = Math.min(1, Math.hypot(vx, vy) * 18);
  return {
    x: 1 - middle.x,
    y: 1 - middle.y,
    vx: -vx,
    vy: -vy,
    speed,
    openness,
  };
}

function describeHandPair(left, right, previousPair) {
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const distance = Math.min(1, Math.hypot(dx, dy) * 1.35);
  const angle = Math.atan2(dy, dx);
  let distanceDelta = 0;
  let rotationDelta = 0;
  if (previousPair) {
    distanceDelta = distance - previousPair.distance;
    rotationDelta = angle - previousPair.angle;
    if (rotationDelta > Math.PI) rotationDelta -= Math.PI * 2;
    if (rotationDelta < -Math.PI) rotationDelta += Math.PI * 2;
  }
  return { distance, distanceDelta, angle, rotationDelta };
}

async function startBodyTrackingV2() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("当前浏览器不支持摄像头权限");
  document.body.classList.add("body-active");
  bodyBtn.textContent = "请求摄像头...";
  if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = "请求摄像头...";
  recognitionCaption.textContent = "等待摄像头授权";
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
  syncVideoStream(stream);
  await Promise.all([stageVideo.play(), controlVideo.play()]);

  const { vision, base } = await loadMediaPipeVision();
  const resolver = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
  const handLandmarker = await vision.HandLandmarker.createFromOptions(resolver, {
    baseOptions: {
      modelAssetPath: "/models/hand_landmarker.task",
      delegate: "CPU",
    },
    runningMode: "VIDEO",
    numHands: 2,
  });

  bodyBtn.textContent = "MediaPipe 已启动";
  if (stageBodyBtn) {
    stageBodyBtn.classList.add("active");
    stageBodyBtn.querySelector("small").textContent = "双手识别已启动";
  }
  bodyBtn.disabled = true;
  if (stageBodyBtn) stageBodyBtn.disabled = true;
  recognitionCaption.textContent = "识别窗口已启动，请把双手放入画面";
  let previousHands = [];
  let previousPair = null;

  function loop() {
    const result = handLandmarker.detectForVideo(stageVideo, performance.now());
    const hands = result.landmarks || [];
    drawRecognitionWindow(hands);
    if (hands.length) {
      const features = hands.map((hand, index) => describeHand(hand, previousHands[index]));
      const avgSpeed = average(features.map((hand) => hand.speed));
      const avgOpen = average(features.map((hand) => hand.openness));
      const stillness = Math.max(0, 1 - avgSpeed * 1.25);
      let spread = avgOpen;
      let distanceDelta = 0;
      let rotationDelta = 0;
      if (features.length >= 2) {
        const pair = describeHandPair(features[0], features[1], previousPair);
        spread = pair.distance;
        distanceDelta = pair.distanceDelta;
        rotationDelta = pair.rotationDelta;
        previousPair = { distance: pair.distance, angle: pair.angle };
      } else {
        previousPair = null;
      }
      const opennessChange = Math.abs(avgOpen - state.gesture.openness);
      const expressionEnergy = Math.min(1.5, avgSpeed * 0.45 + Math.abs(distanceDelta) * 2.4 + opennessChange * 0.9 + Math.abs(rotationDelta) * 0.18);
      recordHandTraces(features, {
        handDistance: spread,
        averageVelocity: avgSpeed,
        averageOpenness: avgOpen,
      });
      state.fluidPointer.x = features[0].x;
      state.fluidPointer.y = features[0].y;
      state.fluidPointer.strength = Math.min(1, state.fluidPointer.strength + 0.08 + avgSpeed * 0.3);
      state.bodyPoints = hands.flatMap((hand) => [0, 4, 8, 12, 16, 20].map((index) => ({
        x: (1 - hand[index].x) * canvas.clientWidth,
        y: hand[index].y * canvas.clientHeight,
      }))).slice(0, 12);
      state.gesture.speed = state.gesture.speed * 0.72 + avgSpeed * 0.28;
      state.gesture.openness = state.gesture.openness * 0.82 + avgOpen * 0.18;
      state.gesture.stillness = state.gesture.stillness * 0.86 + stillness * 0.14;
      fluidRenderer?.disturbHands?.({
        hands: features,
        energy: expressionEnergy,
        spread,
        openness: avgOpen,
        stillness,
        distanceDelta,
        rotationDelta,
      });
      for (const hand of features) {
        if (hand.speed > 0.02 || stillness > 0.7) {
          const x = hand.x * canvas.clientWidth;
          const y = (1 - hand.y) * canvas.clientHeight;
          for (let i = 0; i < 4 + avgSpeed * 18; i++) addParticle(x, y, 0.45 + avgSpeed, "body");
        }
      }
      previousHands = hands.map((hand) => hand[9]);
      bodyStatus.textContent = `身体输入：${hands.length} 手 · 开合 ${(avgOpen * 100).toFixed(0)} · 能量 ${(expressionEnergy * 100).toFixed(0)}`;
      if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = `${hands.length} 手 · 能量 ${(expressionEnergy * 100).toFixed(0)}`;
      recognitionCaption.textContent = `手部显影中 · ${hands.length} 手 · 距离 ${(spread * 100).toFixed(0)} · 速度 ${(avgSpeed * 100).toFixed(0)}`;
    } else {
      state.gesture.speed *= 0.94;
      previousHands = [];
      previousPair = null;
      state.previousHandTracePoints.clear();
      bodyStatus.textContent = "身体输入：等待手部进入画面";
      if (stageBodyBtn) stageBodyBtn.querySelector("small").textContent = "等待双手进入画面";
      recognitionCaption.textContent = "未检测到手部，请靠近识别窗口";
    }
    requestAnimationFrame(loop);
  }

  loop();
}

bodyBtn.addEventListener("click", () => {
  startHandInputModule().catch((error) => {
    bodyBtn.textContent = "启动运动感知";
    bodyStatus.textContent = `MediaPipe 鏈惎鍔細${error.message}`;
    recognitionCaption.textContent = "MediaPipe 失败，点击可尝试摄像头运动感知兜底";
    startMotionFallback().catch((fallbackError) => {
      recognitionCaption.textContent = `身体输入失败：${fallbackError.message}`;
    });
  });
});
stageBodyBtn?.addEventListener("click", () => {
  bodyBtn.click();
});
function toggleSelfDisturbance() {
  const nextMode = activeInputMode === "self" ? "none" : "self";
  if (nextMode === "self") {
    stopBodyInputView();
    setActiveInputMode("self");
    bodyStatus.textContent = "自我扰动：色彩与流体正在持续显影";
  } else {
    setActiveInputMode("none");
    bodyStatus.textContent = "身体输入未启动";
  }
}
selfDisturbBtn?.addEventListener("click", toggleSelfDisturbance);
selfDisturbControlBtn?.addEventListener("click", toggleSelfDisturbance);

async function startMotionFallback() {
  const stream = stageVideo.srcObject || (await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false }));
  syncVideoStream(stream);
  await Promise.all([stageVideo.play(), controlVideo.play()]);
  const motionCanvas = document.createElement("canvas");
  const motionCtx = motionCanvas.getContext("2d", { willReadFrequently: true });
  motionCanvas.width = 96;
  motionCanvas.height = 72;
  let previousFrame = null;
  bodyBtn.textContent = "运动感知已启动";
  bodyBtn.disabled = true;

  function loop() {
    if (!stageVideo.videoWidth) {
      requestAnimationFrame(loop);
      return;
    }
    motionCtx.drawImage(stageVideo, 0, 0, motionCanvas.width, motionCanvas.height);
    const frame = motionCtx.getImageData(0, 0, motionCanvas.width, motionCanvas.height);
    let sum = 0;
    let cx = 0;
    let cy = 0;
    if (previousFrame) {
      for (let i = 0; i < frame.data.length; i += 16) {
        const diff =
          Math.abs(frame.data[i] - previousFrame.data[i]) +
          Math.abs(frame.data[i + 1] - previousFrame.data[i + 1]) +
          Math.abs(frame.data[i + 2] - previousFrame.data[i + 2]);
        if (diff > 45) {
          const pixel = i / 4;
          const x = pixel % motionCanvas.width;
          const y = Math.floor(pixel / motionCanvas.width);
          sum += diff;
          cx += x * diff;
          cy += y * diff;
        }
      }
    }
    previousFrame = frame;
    const sensitivity = Number(motionSensitivityInput.value || 1);
    const motion = Math.min(1, (sum / 180000) * sensitivity);
    if (sum > 0) {
      const x = (1 - cx / sum / motionCanvas.width) * canvas.clientWidth;
      const y = (cy / sum / motionCanvas.height) * canvas.clientHeight;
      state.gesture.speed = state.gesture.speed * 0.7 + motion * 0.3;
      state.gesture.openness = state.gesture.openness * 0.9 + Math.min(1, 0.3 + motion) * 0.1;
      state.gesture.stillness = state.gesture.stillness * 0.82 + (1 - motion) * 0.18;
      state.bodyPoints = [
        { x, y: y - 120 },
        { x: x - 70, y: y - 40 },
        { x: x + 62, y: y - 30 },
        { x: x - 20, y: y + 50 },
        { x: x - 84, y: y + 145 },
        { x: x + 84, y: y + 120 },
      ];
      for (let i = 0; i < 8 + motion * 30; i++) addParticle(x, y, 0.8 + motion, "body");
      bodyStatus.textContent = `身体输入：运动感知兜底 · 强度 ${(motion * 100).toFixed(0)}`;
      recognitionCaption.textContent = `运动感知兜底 · 强度 ${(motion * 100).toFixed(0)}`;
    }
    drawRecognitionWindow(null);
    requestAnimationFrame(loop);
  }

  loop();
}

function drawRecognitionWindow(hand) {
  const handsToDraw = Array.isArray(hand?.[0]) ? hand : hand ? [hand] : [];
  document.querySelector(".recognition-window")?.classList.toggle("is-hidden", !showRecognitionInput.checked);
  stageTrack.style.display = document.body.classList.contains("body-active") ? "block" : stageTrack.style.display;
  for (const [targetCanvas, targetCtx] of [
    [controlTrack, controlTrackCtx],
    [stageTrack, stageTrackCtx],
  ]) {
    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.save();
    targetCtx.filter = "grayscale(1) contrast(1.25) brightness(0.72)";
    targetCtx.scale(-1, 1);
    targetCtx.drawImage(stageVideo, -targetCanvas.width, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.restore();
    targetCtx.filter = "none";
    targetCtx.fillStyle = "rgba(0,0,0,0.18)";
    targetCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.strokeStyle = "rgba(238,229,209,0.32)";
    targetCtx.strokeRect(10, 10, targetCanvas.width - 20, targetCanvas.height - 20);
    if (!handsToDraw.length) continue;
    targetCtx.strokeStyle = "rgba(164,244,235,0.95)";
    targetCtx.fillStyle = "rgba(240,241,237,0.98)";
    targetCtx.lineWidth = 2;
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [0, 5], [5, 6], [6, 7], [7, 8],
      [0, 9], [9, 10], [10, 11], [11, 12],
      [0, 13], [13, 14], [14, 15], [15, 16],
      [0, 17], [17, 18], [18, 19], [19, 20],
    ];
    for (const visibleHand of handsToDraw) {
      for (const [a, b] of connections) {
        const pa = visibleHand[a];
        const pb = visibleHand[b];
        targetCtx.beginPath();
        targetCtx.moveTo((1 - pa.x) * targetCanvas.width, pa.y * targetCanvas.height);
        targetCtx.lineTo((1 - pb.x) * targetCanvas.width, pb.y * targetCanvas.height);
        targetCtx.stroke();
      }
      for (const point of visibleHand) {
        targetCtx.beginPath();
        targetCtx.arc((1 - point.x) * targetCanvas.width, point.y * targetCanvas.height, 4, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  }
}

function drawInk() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const affect = computeAffectState({
    metaphor: state.metaphor,
    words: wordInput.value,
    audio: state.audio,
    gesture: state.gesture,
    touch: state.touch,
  });
  state.affect = affect;
  state.fluidPointer.strength *= 0.94;
  fluidRenderer?.render(affect);

  ctx.clearRect(0, 0, width, height);

  requestAnimationFrame(drawInk);
}

function createFluidRenderer(targetCanvas) {
  const gl = targetCanvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_intensity;
    uniform float u_tension;
    uniform float u_softness;
    uniform float u_volume;
    uniform vec2 u_pointer;
    uniform float u_pointerStrength;

    mat2 rot(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.54;
      for (int i = 0; i < 6; i++) {
        v += a * noise(p);
        p = rot(0.58) * p * 2.03 + vec2(13.1, 7.7);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = v_uv;
      vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
      vec2 p = (uv - 0.5) * aspect;
      vec2 m = (u_pointer - 0.5) * aspect;

      float t = u_time * 0.08;
      vec2 warpedP = p;
      warpedP.x += 0.10 * sin(p.y * 5.0 + t * 1.7);
      warpedP.y += 0.07 * sin(p.x * 4.0 - t * 1.2);
      float d = length(warpedP * vec2(0.86, 1.18));
      float pointer = exp(-length(p - m) * (5.0 - u_pointerStrength * 2.0)) * u_pointerStrength;
      float swirl = atan(warpedP.y, warpedP.x) + sin(d * 8.0 - t * 3.0) * (0.9 + u_tension) + pointer * 3.0;
      float radius = d * (2.2 - u_intensity * 0.5) - t * 0.35;
      vec2 q = vec2(cos(swirl), sin(swirl)) * radius + warpedP * (2.2 + u_volume * 4.0);

      float ink = fbm(q * 2.1 + vec2(t, -t * 0.6));
      ink += 0.55 * fbm(q * 4.2 - vec2(t * 1.5, t));
      ink += pointer * 0.8;
      float vertical = smoothstep(0.86, 0.12, length((p - vec2(0.02, -0.02)) * vec2(0.72, 1.28)));
      float upperWisp = smoothstep(0.52, 0.0, length((p - vec2(0.08, 0.22)) * vec2(0.5, 1.6)));
      float lowerDrop = smoothstep(0.46, 0.0, length((p - vec2(0.12, -0.28)) * vec2(0.62, 1.0)));
      float body = clamp(vertical + upperWisp * 0.45 + lowerDrop * 0.5, 0.0, 1.0);
      float cloud = smoothstep(0.42 - u_intensity * 0.13, 0.86, ink) * body;
      float veil = smoothstep(0.18, 0.88, fbm(p * 6.0 + t)) * body * 0.22;
      float edge = smoothstep(0.82, 0.16, d);

      vec3 paper = vec3(0.42, 0.39, 0.34);
      vec3 blackInk = vec3(0.015, 0.014, 0.013);
      vec3 ash = vec3(0.70, 0.66, 0.58);
      vec3 cinnabar = vec3(0.58, 0.12, 0.08);
      vec3 color = mix(paper, blackInk, cloud * (0.88 + u_tension * 0.22));
      color = mix(color, ash, veil * u_softness);

      float redArc = abs(length((p - vec2(0.06, -0.13)) * vec2(1.0, 1.9)) - 0.38);
      float red = smoothstep(0.018, 0.0, redArc) * smoothstep(-0.15, 0.42, p.x) * (0.22 + u_tension * 0.36);
      color = mix(color, cinnabar, red);

      float grain = hash(uv * u_resolution + u_time);
      color += (grain - 0.5) * 0.045;
      float alpha = clamp((cloud * 0.84 + veil * 0.32 + red * 0.42) * edge + pointer * 0.18, 0.0, 0.94);
      gl_FragColor = vec4(color, alpha);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "WebGL shader compile failed");
    }
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "WebGL shader link failed");
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const locations = {
    position: gl.getAttribLocation(program, "a_position"),
    resolution: gl.getUniformLocation(program, "u_resolution"),
    time: gl.getUniformLocation(program, "u_time"),
    intensity: gl.getUniformLocation(program, "u_intensity"),
    tension: gl.getUniformLocation(program, "u_tension"),
    softness: gl.getUniformLocation(program, "u_softness"),
    volume: gl.getUniformLocation(program, "u_volume"),
    pointer: gl.getUniformLocation(program, "u_pointer"),
    pointerStrength: gl.getUniformLocation(program, "u_pointerStrength"),
  };

  function resize() {
    const rect = targetCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    targetCanvas.width = Math.floor(rect.width * dpr);
    targetCanvas.height = Math.floor(rect.height * dpr);
    gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);
  }

  function render(affect) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(locations.position);
    gl.vertexAttribPointer(locations.position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(locations.resolution, targetCanvas.width, targetCanvas.height);
    gl.uniform1f(locations.time, performance.now() * 0.001);
    gl.uniform1f(locations.intensity, affect.intensity);
    gl.uniform1f(locations.tension, affect.tension);
    gl.uniform1f(locations.softness, affect.softness);
    gl.uniform1f(locations.volume, state.audio.volume);
    gl.uniform2f(locations.pointer, state.fluidPointer.x, state.fluidPointer.y);
    gl.uniform1f(locations.pointerStrength, state.fluidPointer.strength);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  resize();
  return { resize, render };
}

const fluidRenderer = createInkFluidSimulation(fluidCanvas);
createEntryGate();

function drawPaperBase(width, height, affect) {
  ctx.clearRect(0, 0, width, height);
  const paper = ctx.createLinearGradient(0, 0, width, height);
  paper.addColorStop(0, "rgba(238,229,209,0.035)");
  paper.addColorStop(0.42, "rgba(0,0,0,0.01)");
  paper.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  const vignette = ctx.createRadialGradient(width * 0.52, height * 0.48, width * 0.08, width * 0.52, height * 0.5, width * 0.76);
  vignette.addColorStop(0, `rgba(238,229,209,${0.018 + affect.softness * 0.025})`);
  vignette.addColorStop(0.54, `rgba(0,0,0,${0.015 + affect.withdrawal * 0.03})`);
  vignette.addColorStop(1, "rgba(0,0,0,0.24)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawCentralInkMass(width, height, affect) {
  const cx = width * 0.52;
  const cy = height * 0.47;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, width * 0.34);
  core.addColorStop(0, "rgba(0,0,0,0.5)");
  core.addColorStop(0.28, "rgba(0,0,0,0.34)");
  core.addColorStop(0.62, "rgba(0,0,0,0.1)");
  core.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.ellipse(cx + width * 0.03, cy + height * 0.04, width * 0.22, height * 0.36, -0.24, 0, Math.PI * 2);
  ctx.fill();

  for (const smoke of state.smoke) {
    const a = smoke.angle + performance.now() * 0.00005 * (0.6 + smoke.stretch);
    const r = smoke.radius * (0.65 + affect.intensity * 0.75);
    const x = cx + Math.cos(a) * r * 1.26 + Math.sin(smoke.seed) * 44;
    const y = cy + Math.sin(a * 1.38) * r * 0.78 + Math.cos(smoke.seed) * 38;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 50 + smoke.radius * smoke.stretch);
    g.addColorStop(0, `rgba(0,0,0,${smoke.alpha + affect.tension * 0.09})`);
    g.addColorStop(0.46, `rgba(0,0,0,${smoke.alpha * 0.44})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 78 + smoke.radius * smoke.stretch, 30 + smoke.radius * 0.43, a * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const d of state.dust) {
    const pull = 1 - Math.min(1, Math.hypot(d.x - 0.53, d.y - 0.5) * 1.7);
    if (pull <= 0 && Math.random() > 0.012) continue;
    const wobble = Math.sin(performance.now() * 0.00025 + d.seed) * 0.006 * (0.5 + affect.intensity);
    const x = (d.x + wobble) * width;
    const y = (d.y + Math.cos(d.seed) * 0.003) * height;
    ctx.fillStyle = `rgba(238,229,209,${d.a * (0.05 + pull * 1.2 + affect.intensity * 0.2)})`;
    ctx.beginPath();
    ctx.arc(x, y, d.r * (0.5 + pull * 1.9), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawSmokeTendrils(width, height, affect);
  drawDryBrushEdges(width, height, affect);
}

function drawDryBrushEdges(width, height, affect) {
  const t = performance.now() * 0.00012;
  const strokes = [
    { x: 0.34, y: 0.34, sx: 0.38, sy: 0.16, rot: 0.12 },
    { x: 0.61, y: 0.32, sx: 0.3, sy: 0.12, rot: -0.75 },
    { x: 0.64, y: 0.62, sx: 0.34, sy: 0.15, rot: 0.55 },
    { x: 0.43, y: 0.73, sx: 0.28, sy: 0.1, rot: -0.15 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (const s of strokes) {
    for (let band = 0; band < 12; band++) {
      ctx.beginPath();
      for (let i = 0; i < 140; i++) {
        const f = i / 139;
        const rough = Math.sin(f * Math.PI * 8 + band * 1.7 + t) * 0.012;
        const lx = (f - 0.5) * s.sx;
        const ly = Math.sin(f * Math.PI * 1.3 + band * 0.35) * s.sy + rough + (band - 6) * 0.004;
        const x = width * (s.x + Math.cos(s.rot) * lx - Math.sin(s.rot) * ly);
        const y = height * (s.y + Math.sin(s.rot) * lx + Math.cos(s.rot) * ly);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(0,0,0,${0.025 + affect.tension * 0.018})`;
      ctx.lineWidth = 0.7 + band * 0.06;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSmokeTendrils(width, height, affect) {
  const t = performance.now() * 0.00016;
  const paths = [
    { ox: 0.48, oy: 0.3, len: 0.26, amp: 0.07, rot: -0.8 },
    { ox: 0.62, oy: 0.34, len: 0.28, amp: 0.08, rot: 0.55 },
    { ox: 0.39, oy: 0.56, len: 0.24, amp: 0.06, rot: 2.8 },
    { ox: 0.58, oy: 0.68, len: 0.24, amp: 0.09, rot: 1.2 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (const path of paths) {
    for (let strand = 0; strand < 7; strand++) {
      ctx.beginPath();
      for (let i = 0; i < 150; i++) {
        const f = i / 149;
        const curl = Math.sin(f * Math.PI * 3.0 + strand * 0.9 + t) * path.amp;
        const drift = Math.cos(f * Math.PI * 5.0 + strand) * 0.018;
        const localX = f * path.len;
        const localY = curl + drift;
        const x = width * (path.ox + Math.cos(path.rot) * localX - Math.sin(path.rot) * localY);
        const y = height * (path.oy + Math.sin(path.rot) * localX + Math.cos(path.rot) * localY);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(0,0,0,${0.035 + affect.tension * 0.025})`;
      ctx.lineWidth = 0.8 + strand * 0.18;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawInkCalligraphy(width, height, affect) {
  const t = performance.now() * 0.00018;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (let layer = 0; layer < 18; layer++) {
    ctx.beginPath();
    for (let i = 0; i < 260; i++) {
      const f = i / 259;
      const sweep = Math.sin(f * Math.PI * (1.7 + layer * 0.04) + layer * 0.35 + t) * (height * (0.05 + layer * 0.004));
      const curl = Math.cos(f * Math.PI * 5.8 + layer) * height * 0.014;
      const x = width * (0.18 + f * 0.68);
      const y = height * (0.47 + Math.sin(f * Math.PI * 2.1 + layer * 0.12) * 0.09) + sweep + curl;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(0,0,0,${0.08 + layer * 0.006})`;
    ctx.lineWidth = 0.45 + layer * 0.035;
    ctx.stroke();
  }

  ctx.restore();
}

function drawInkSplatter(width, height, affect) {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  const clusters = [
    [0.63, 0.39, 82, 0.3],
    [0.76, 0.18, 52, 0.42],
    [0.56, 0.72, 46, 0.24],
    [0.33, 0.46, 30, 0.14],
  ];
  for (const [cx, cy, count, alpha] of clusters) {
    for (let i = 0; i < count; i++) {
      const n = Math.sin(i * 91.7 + cx * 13.0) * 10000;
      const m = Math.sin(i * 43.3 + cy * 17.0) * 10000;
      const x = width * cx + (n - Math.floor(n) - 0.5) * width * 0.18;
      const y = height * cy + (m - Math.floor(m) - 0.5) * height * 0.18;
      const r = 0.45 + ((Math.sin(i * 17.1) * 0.5 + 0.5) ** 2.6) * 12;
      ctx.fillStyle = `rgba(0,0,0,${alpha * (0.45 + Math.random() * 0.35)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 96; i++) {
    const n = Math.sin(i * 71.13 + 4.5) * 10000;
    const m = Math.sin(i * 19.91 + 1.2) * 10000;
    const x = width * 0.56 + (n - Math.floor(n) - 0.5) * width * 0.18;
    const y = height * 0.46 + (m - Math.floor(m) - 0.5) * height * 0.16;
    const r = 0.35 + (Math.sin(i * 8.43) * 0.5 + 0.5) * 2.0;
    ctx.fillStyle = `rgba(238,229,209,${0.06 + affect.softness * 0.12})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTouchStrokes(affect) {
  state.touch.density *= 0.996;
  state.strokes = state.strokes.filter((stroke) => {
    stroke.life -= 0.008;
    ctx.beginPath();
    ctx.moveTo(stroke.px, stroke.py);
    ctx.lineTo(stroke.x, stroke.y);
    ctx.lineWidth = 1 + stroke.speed * 20 + affect.intensity * 8;
    ctx.strokeStyle = `rgba(238,229,209,${stroke.life * (0.08 + affect.softness * 0.12)})`;
    ctx.shadowBlur = 24;
    ctx.shadowColor = `rgba(159,45,36,${stroke.life * 0.45})`;
    ctx.stroke();
    ctx.shadowBlur = 0;
    return stroke.life > 0;
  });
}

function drawHandTraces(affect) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  state.handDeposits = state.handDeposits.filter((deposit) => {
    deposit.life -= 0.0045;
    const alpha = deposit.life * (0.08 + deposit.stillness * 0.26 + affect.intensity * 0.08);
    const radius = deposit.radius * (1.0 + (1 - deposit.life) * 0.32);
    const gradient = ctx.createRadialGradient(deposit.x, deposit.y, radius * 0.08, deposit.x, deposit.y, radius);
    if (deposit.side === "warm") {
      gradient.addColorStop(0, `rgba(116,74,66,${alpha * 0.9})`);
      gradient.addColorStop(0.45, `rgba(16,17,19,${alpha * 0.6})`);
    } else {
      gradient.addColorStop(0, `rgba(212,242,239,${alpha * 0.72})`);
      gradient.addColorStop(0.38, `rgba(16,17,19,${alpha * 0.52})`);
    }
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(deposit.x, deposit.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = `rgba(240,241,237,${alpha * deposit.openness * 0.55})`;
    ctx.beginPath();
    ctx.arc(deposit.x + radius * 0.12, deposit.y - radius * 0.08, Math.max(1.5, radius * 0.045), 0, Math.PI * 2);
    ctx.fill();
    return deposit.life > 0;
  });

  state.handTraces = state.handTraces.filter((trace) => {
    trace.life -= 0.012;
    const speedAlpha = 0.18 + trace.speed * 0.58;
    const openAlpha = 0.35 + trace.openness * 0.45;
    const alpha = trace.life * speedAlpha * openAlpha;
    const width = 1.2 + trace.spread * 8 + trace.speed * 18;
    ctx.globalCompositeOperation = "screen";
    ctx.shadowBlur = 16 + trace.speed * 28;
    ctx.shadowColor = trace.side === "warm"
      ? `rgba(187,125,115,${alpha * 0.82})`
      : `rgba(212,242,239,${alpha * 0.72})`;
    ctx.strokeStyle = trace.side === "warm"
      ? `rgba(187,125,115,${alpha})`
      : `rgba(240,241,237,${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(trace.px, trace.py);
    ctx.quadraticCurveTo(trace.cx, trace.cy, trace.x, trace.y);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "multiply";
    ctx.strokeStyle = `rgba(0,0,0,${trace.life * (0.025 + trace.speed * 0.05)})`;
    ctx.lineWidth = Math.max(0.6, width * 0.28);
    ctx.beginPath();
    ctx.moveTo(trace.px, trace.py);
    ctx.quadraticCurveTo(trace.cx, trace.cy, trace.x, trace.y);
    ctx.stroke();

    if (trace.speed > 0.08 && Math.random() < 0.36) {
      ctx.globalCompositeOperation = "screen";
      const fleckCount = 2 + Math.floor(trace.speed * 8);
      for (let i = 0; i < fleckCount; i += 1) {
        const f = Math.random();
        const x = trace.px + (trace.x - trace.px) * f + (Math.random() - 0.5) * width * 5;
        const y = trace.py + (trace.y - trace.py) * f + (Math.random() - 0.5) * width * 5;
        ctx.fillStyle = `rgba(240,241,237,${trace.life * 0.16})`;
        ctx.beginPath();
        ctx.arc(x, y, 0.8 + Math.random() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return trace.life > 0;
  });
  ctx.restore();
}

function drawAudioWave(width, height, affect) {
  const y = height * 0.54;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = `rgba(238,229,209,${0.24 + affect.intensity * 0.42})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const count = 220;
  for (let i = 0; i < count; i++) {
    const x = (i / (count - 1)) * width;
    const specIndex = Math.floor((i / count) * state.spectrum.length);
    const value = state.spectrum[specIndex] || (Math.sin(i * 0.34 + performance.now() * 0.001) * 0.035 + 0.04);
    const envelope = 0.28 + Math.sin((i / count) * Math.PI) * 0.95;
    const amp = value * envelope * (190 + affect.intensity * 230);
    ctx.moveTo(x, y - amp);
    ctx.lineTo(x, y + amp * 0.56);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < state.spectrum.length; i++) {
    const x = (i / (state.spectrum.length - 1)) * width;
    const value = state.spectrum[i] || 0.03;
    const waveY = y + Math.sin(i * 0.22 + performance.now() * 0.0016) * (28 + value * 95);
    if (i === 0) ctx.moveTo(x, waveY);
    else ctx.lineTo(x, waveY);
  }
  ctx.strokeStyle = `rgba(238,229,209,${0.16 + affect.softness * 0.16})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawBodyConstellation(affect) {
  const fallback = [
    { x: canvas.clientWidth * 0.47, y: canvas.clientHeight * 0.28 },
    { x: canvas.clientWidth * 0.41, y: canvas.clientHeight * 0.36 },
    { x: canvas.clientWidth * 0.39, y: canvas.clientHeight * 0.46 },
    { x: canvas.clientWidth * 0.52, y: canvas.clientHeight * 0.63 },
    { x: canvas.clientWidth * 0.45, y: canvas.clientHeight * 0.75 },
    { x: canvas.clientWidth * 0.61, y: canvas.clientHeight * 0.45 },
  ];
  const points = state.bodyPoints.length >= 3 ? state.bodyPoints : fallback;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = `rgba(220,252,248,${state.bodyPoints.length ? 0.32 + affect.intensity * 0.22 : 0.12})`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  [0, 2, 4, 5, 3, 1, 0, 4].forEach((pointIndex, i) => {
    const p = points[pointIndex];
    if (!p) return;
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, state.bodyPoints.length ? 5 + affect.intensity * 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle = state.bodyPoints.length ? "rgba(204,255,250,0.9)" : "rgba(204,255,250,0.45)";
    ctx.shadowBlur = 20;
    ctx.shadowColor = "rgba(154,216,211,0.85)";
    ctx.fill();
  }
  ctx.restore();
}

function drawRedTrace(width, height, affect) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const t = performance.now() * 0.00035;
  for (let line = 0; line < 3; line++) {
    ctx.strokeStyle = `rgba(174,42,32,${0.08 + affect.tension * 0.2 - line * 0.02})`;
    ctx.lineWidth = 1 + affect.tension * 2.2 - line * 0.2;
    ctx.beginPath();
    for (let i = 0; i < 160; i++) {
      const f = i / 159;
      const x = width * (0.43 + f * 0.34);
      const y = height * (0.73 - Math.sin(f * Math.PI + t + line * 0.22) * 0.16 - f * 0.23) + line * 10;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(width, height, affect, inkOnly = false) {
  state.particles = state.particles.filter((p) => {
    if (inkOnly && p.source !== "ink" && p.source !== "ambient") return p.life > 0;
    p.life -= 0.006 + affect.tension * 0.004;
    p.vx += (Math.random() - 0.5) * 0.025;
    p.vy += (Math.random() - 0.5) * 0.02 - affect.withdrawal * 0.004;
    p.x += p.vx;
    p.y += p.vy;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0, p.size * p.life), 0, Math.PI * 2);
    const alpha = p.life * (p.source === "ink" ? 0.055 : 0.018);
    const light = p.source === "ink" ? 7 : 18;
    ctx.fillStyle = `hsla(${p.hue}, ${p.source === "ink" ? 12 : 42}%, ${light}%, ${alpha})`;
    ctx.fill();
    return p.life > 0 && p.x > -100 && p.x < width + 100 && p.y > -100 && p.y < height + 100;
  });
}

function drawInterfaceMarks(width, height, affect) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(238,229,209,0.3)";
  ctx.lineWidth = 1;
  const x = width * 0.045;
  const start = height * 0.2;
  for (let i = 0; i < 6; i++) {
    const y = start + i * 44;
    ctx.beginPath();
    if (i % 2 === 0) ctx.arc(x, y, 7, -Math.PI * 0.4, Math.PI * 1.2);
    else {
      ctx.moveTo(x - 6, y - 8);
      ctx.lineTo(x - 6, y + 8);
      ctx.moveTo(x - 1, y - 6);
      ctx.lineTo(x - 1, y + 6);
      ctx.moveTo(x + 4, y - 4);
      ctx.lineTo(x + 4, y + 4);
    }
    ctx.stroke();
  }
  ctx.restore();
}

async function generateExpressions() {
  const affect = computeAffectState({
    metaphor: state.metaphor,
    words: wordInput.value,
    audio: state.audio,
    gesture: state.gesture,
    touch: state.touch,
  });
  state.affect = affect;
  const language = currentLanguage();
  const fallback = createLocalizedFallbackExpressions(affect, language);
  aiStatus.textContent = "正在调用 AI 表达接口...";
  try {
    const apiKey = apiKeyInput.value.trim();
    if (apiKey) sessionStorage.setItem("yanwai_api_key", apiKey);
    const response = await fetch("/api/express", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ai-provider": "dashscope",
        ...(apiKey ? { "x-ai-key": apiKey } : {}),
      },
      body: JSON.stringify({
        payload: {
          ...buildPromptPayload(affect),
          language,
          languageLabel: LANGUAGE_LABELS[language],
          languageInstruction: languageInstruction(language),
        },
        provider: "dashscope",
        apiKey,
      }),
    });
    const data = await response.json();
    if (data.ok && data.text) {
      const parsed = parseExpressionJson(data.text);
      state.expressions = { ...fallback, ...parsed };
      aiStatus.textContent = `已使用 ${data.provider || "AI"} 生成表达文本。`;
    } else {
      state.expressions = fallback;
      aiStatus.textContent = /API_KEY is not set|not set/i.test(data.reason || "")
        ? "没有检测到 API Key：当前使用离线表达引擎。"
        : `AI API 未完成：${data.reason || "返回格式异常"}，已切换离线表达。`;
    }
  } catch (error) {
    state.expressions = fallback;
    aiStatus.textContent = `AI API 未完成：${error.message}，已使用离线表达引擎。`;
  }
  renderExpressions();
  renderOutputs();
}

function renderExpressions() {
  const baseAffect = state.affect || computeAffectState({});
  const expressions = state.expressions || createLocalizedFallbackExpressions(baseAffect, currentLanguage());
  outputNodes.self.textContent = expressions.self;
  outputNodes.close.textContent = expressions.close;
  outputNodes.care.textContent = expressions.care;
}

function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const chars = String(text).split("");
  let line = "";
  for (const char of chars) {
    const test = line + char;
    if (context.measureText(test).width > maxWidth && line) {
      context.fillText(line, x, y);
      line = char;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) context.fillText(line, x, y);
  return y + lineHeight;
}

function wrapTextClamped(context, text, x, y, maxWidth, lineHeight, maxY) {
  const chars = String(text).split("");
  let line = "";
  for (let i = 0; i < chars.length; i += 1) {
    const test = line + chars[i];
    if (context.measureText(test).width > maxWidth && line) {
      if (y + lineHeight > maxY) {
        context.fillText(`${line.slice(0, Math.max(0, line.length - 2))}...`, x, y);
        return maxY;
      }
      context.fillText(line, x, y);
      line = chars[i];
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line && y <= maxY) context.fillText(line, x, y);
  return y + lineHeight;
}

function expressionLabels(language = currentLanguage()) {
  if (language === "en-US") {
    return {
      self: "For myself",
      close: "For someone close",
      care: "For a caregiver / teacher",
      posterTitle: "Unspoken Translation",
    };
  }
  return {
    self: "给自己",
    close: "给亲近的人",
    care: "给照护者 / 老师",
    posterTitle: language === "bilingual" ? "Unspoken Translation / 言外转译" : "言外转译",
  };
}

function cardMoodLabel() {
  const mood = document.body.dataset.mood || "balance";
  if (mood === "light") return "有光 / Luminous";
  if (mood === "sink") return "沉入 / Submerged";
  return "平衡 / Balanced";
}

function drawCardPanel(x, y, width, height, alpha = 0.2) {
  cardCtx.save();
  cardCtx.fillStyle = `rgba(8, 7, 6, ${alpha})`;
  cardCtx.strokeStyle = "rgba(238,229,209,0.16)";
  cardCtx.lineWidth = 1;
  cardCtx.beginPath();
  cardCtx.roundRect(x, y, width, height, 12);
  cardCtx.fill();
  cardCtx.stroke();
  cardCtx.restore();
}

function drawCardMetric(label, value, x, y, width) {
  const safeValue = Math.max(0, Math.min(1, Number(value) || 0));
  cardCtx.save();
  cardCtx.fillStyle = "rgba(238,229,209,0.7)";
  cardCtx.font = "18px Microsoft YaHei, Arial, sans-serif";
  cardCtx.fillText(label, x, y);
  cardCtx.fillStyle = "rgba(238,229,209,0.12)";
  cardCtx.fillRect(x, y + 12, width, 6);
  const gradient = cardCtx.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, "rgba(116,74,66,0.75)");
  gradient.addColorStop(0.58, "rgba(206,188,180,0.85)");
  gradient.addColorStop(1, "rgba(212,242,239,0.92)");
  cardCtx.fillStyle = gradient;
  cardCtx.fillRect(x, y + 12, width * safeValue, 6);
  cardCtx.fillStyle = "rgba(238,229,209,0.52)";
  cardCtx.font = "14px Arial, sans-serif";
  cardCtx.fillText(safeValue.toFixed(2), x + width - 38, y);
  cardCtx.restore();
}

function drawCardTexture() {
  cardCtx.save();
  cardCtx.globalAlpha = 0.18;
  for (let i = 0; i < 760; i += 1) {
    const x = 46 + Math.random() * 808;
    const y = 46 + Math.random() * 1108;
    const a = 0.08 + Math.random() * 0.14;
    cardCtx.fillStyle = `rgba(238,229,209,${a})`;
    cardCtx.fillRect(x, y, Math.random() * 1.4, Math.random() * 1.4);
  }
  cardCtx.restore();
}

function darkroomCardImage(metaphor) {
  const src = DARKROOM_CARD_ASSETS[metaphor];
  if (!src) return null;
  if (darkroomCardCache.has(src)) return darkroomCardCache.get(src);
  const image = new Image();
  image.decoding = "async";
  image.onload = () => renderOutputs();
  image.src = src;
  darkroomCardCache.set(src, image);
  return image;
}

function posterImage(metaphor) {
  const src = DYNAMIC_POSTER_ASSETS[metaphor];
  if (!src) return null;
  if (posterCache.has(src)) return posterCache.get(src);
  const image = new Image();
  image.decoding = "async";
  image.onload = () => renderOutputs();
  image.src = src;
  posterCache.set(src, image);
  return image;
}

function drawCoverFromSource(source, x, y, width, height) {
  if (!source?.width || !source?.height) return;
  const sourceRatio = source.width / source.height;
  const targetRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = source.width;
  let sh = source.height;
  if (sourceRatio > targetRatio) {
    sw = source.height * targetRatio;
    sx = (source.width - sw) / 2;
  } else {
    sh = source.width / targetRatio;
    sy = (source.height - sh) / 2;
  }
  cardCtx.drawImage(source, sx, sy, sw, sh, x, y, width, height);
}

function drawCoverToContext(context, source, x, y, width, height) {
  if (!source?.width || !source?.height) return;
  const sourceRatio = source.width / source.height;
  const targetRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = source.width;
  let sh = source.height;
  if (sourceRatio > targetRatio) {
    sw = source.height * targetRatio;
    sx = (source.width - sw) / 2;
  } else {
    sh = source.width / targetRatio;
    sy = (source.height - sh) / 2;
  }
  context.drawImage(source, sx, sy, sw, sh, x, y, width, height);
}

function cardTraceColor(mark, alpha = 1) {
  if (mark.side === "warm") return `rgba(184, 96, 86, ${alpha})`;
  if (mark.side === "cool") return `rgba(212, 242, 239, ${alpha})`;
  if (mark.mood === "light") return `rgba(240, 241, 237, ${alpha})`;
  if (mark.mood === "sink") return `rgba(22, 20, 18, ${alpha})`;
  return `rgba(206, 188, 180, ${alpha})`;
}

function drawCardFluidSnapshot(x, y, width, height, affect) {
  fluidRenderer?.render?.(affect);
  const visualSource = fluidCanvas.width && fluidCanvas.height ? fluidCanvas : canvas;
  if (!visualSource.width || !visualSource.height) return;
  cardCtx.save();
  cardCtx.beginPath();
  cardCtx.rect(x, y, width, height);
  cardCtx.clip();
  cardCtx.globalAlpha = 0.48 + affect.intensity * 0.16;
  cardCtx.globalCompositeOperation = document.body.dataset.mood === "sink" ? "multiply" : "screen";
  drawCoverFromSource(visualSource, x, y, width, height);
  cardCtx.globalCompositeOperation = "source-over";
  cardCtx.globalAlpha = 1;
  const veil = cardCtx.createLinearGradient(x, y, x, y + height);
  veil.addColorStop(0, "rgba(0,0,0,0.1)");
  veil.addColorStop(0.52, "rgba(0,0,0,0.02)");
  veil.addColorStop(1, "rgba(0,0,0,0.22)");
  cardCtx.fillStyle = veil;
  cardCtx.fillRect(x, y, width, height);
  cardCtx.restore();
}

function drawCardExpressionText(expressions, language) {
  const labels = expressionLabels(language);
  const panelX = 760;
  const panelY = 1266;
  const panelW = 360;
  const panelH = 278;
  cardCtx.save();
  cardCtx.fillStyle = "rgba(4,4,4,0.52)";
  cardCtx.strokeStyle = "rgba(238,229,209,0.22)";
  cardCtx.lineWidth = 1;
  cardCtx.fillRect(panelX, panelY, panelW, panelH);
  cardCtx.strokeRect(panelX, panelY, panelW, panelH);
  cardCtx.fillStyle = "rgba(212,242,239,0.78)";
  cardCtx.font = "18px Arial, Microsoft YaHei, sans-serif";
  cardCtx.fillText("AI Expression", panelX + 24, panelY + 38);
  cardCtx.fillStyle = "rgba(238,229,209,0.86)";
  cardCtx.font = "17px Microsoft YaHei, Arial, sans-serif";
  let y = panelY + 76;
  y = wrapTextClamped(cardCtx, `${labels.self}：${expressions.self}`, panelX + 24, y, panelW - 48, 24, panelY + 142) + 10;
  y = wrapTextClamped(cardCtx, `${labels.close}：${expressions.close}`, panelX + 24, y, panelW - 48, 24, panelY + 210) + 10;
  wrapTextClamped(cardCtx, `${labels.care}：${expressions.care}`, panelX + 24, y, panelW - 48, 24, panelY + panelH - 20);
  cardCtx.restore();
}

function renderImageBasedCard(affect, expressions, language) {
  const background = darkroomCardImage(state.metaphor);
  if (!background?.complete || !background.naturalWidth) return false;

  cardCtx.clearRect(0, 0, cardCanvas.width, cardCanvas.height);
  cardCtx.drawImage(background, 0, 0, cardCanvas.width, cardCanvas.height);

  const { x, y, width, height } = CARD_VISUAL_WINDOW;
  drawCardFluidSnapshot(x, y, width, height, affect);
  drawCardTraceArchive(x, y, width, height, affect);

  cardCtx.save();
  cardCtx.strokeStyle = "rgba(238,229,209,0.36)";
  cardCtx.lineWidth = 1.1;
  cardCtx.strokeRect(x, y, width, height);
  cardCtx.fillStyle = "rgba(0,0,0,0.18)";
  cardCtx.fillRect(x, y + height - 34, width, 34);
  cardCtx.fillStyle = "rgba(238,229,209,0.58)";
  cardCtx.font = "14px Arial, Microsoft YaHei, sans-serif";
  cardCtx.fillText(`trace archive / ${state.cardMarks.length} marks / ${new Date().toLocaleString("zh-CN")}`, x + 18, y + height - 13);
  cardCtx.restore();
  drawCardExpressionText(expressions, language);
  return true;
}

function renderPoster() {
  const affect = state.affect || computeAffectState({
    metaphor: state.metaphor,
    words: wordInput.value,
    audio: state.audio,
    gesture: state.gesture,
    touch: state.touch,
  });
  const language = currentLanguage();
  const expressions = state.expressions || createLocalizedFallbackExpressions(affect, language);
  const background = posterImage(state.metaphor);

  posterCtx.fillStyle = "#080706";
  posterCtx.fillRect(0, 0, posterCanvas.width, posterCanvas.height);
  if (background?.complete && background.naturalWidth) {
    posterCtx.drawImage(background, 0, 0, posterCanvas.width, posterCanvas.height);
  }

  const labels = expressionLabels(language);
  posterCtx.save();
  posterCtx.fillStyle = "rgba(0,0,0,0.42)";
  posterCtx.fillRect(92, 1190, 896, 430);
  posterCtx.strokeStyle = "rgba(238,229,209,0.22)";
  posterCtx.strokeRect(92, 1190, 896, 430);

  posterCtx.fillStyle = "rgba(212,242,239,0.82)";
  posterCtx.font = "26px Arial, Microsoft YaHei, sans-serif";
  posterCtx.fillText(labels.posterTitle, 132, 1244);
  posterCtx.fillStyle = "rgba(238,229,209,0.84)";
  posterCtx.font = "23px Microsoft YaHei, Arial, sans-serif";
  let y = 1306;
  y = wrapTextClamped(posterCtx, `${labels.self}：${expressions.self}`, 132, y, 816, 34, 1396) + 18;
  y = wrapTextClamped(posterCtx, `${labels.close}：${expressions.close}`, 132, y, 816, 34, 1496) + 18;
  wrapTextClamped(posterCtx, `${labels.care}：${expressions.care}`, 132, y, 816, 34, 1592);

  posterCtx.fillStyle = "rgba(238,229,209,0.46)";
  posterCtx.font = "18px Arial, Microsoft YaHei, sans-serif";
  posterCtx.fillText(`${cardMoodLabel()} / ${affect.metaphorLabel} / ${new Date().toLocaleDateString("zh-CN")}`, 132, 1664);
  posterCtx.restore();
}

function renderOutputs() {
  renderPoster();
  renderCard();
}

function drawCardTraceArchive(x, y, width, height, affect) {
  cardCtx.save();
  cardCtx.beginPath();
  cardCtx.rect(x, y, width, height);
  cardCtx.clip();

  const marks = state.cardMarks.slice(-520);
  if (!marks.length) {
    cardCtx.fillStyle = "rgba(238,229,209,0.08)";
    cardCtx.font = "18px Microsoft YaHei, Arial, sans-serif";
    cardCtx.fillText("等待触摸 / 身体痕迹显影", x + 28, y + height - 30);
    cardCtx.restore();
    return;
  }

  cardCtx.globalCompositeOperation = "multiply";
  for (const mark of marks) {
    if (mark.type !== "deposit") continue;
    const cx = x + mark.x * width;
    const cy = y + mark.y * height;
    const radius = Math.max(16, mark.radius * Math.max(width, height) * 1.45);
    const gradient = cardCtx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
    gradient.addColorStop(0, `rgba(0,0,0,${0.14 + mark.strength * 0.22})`);
    gradient.addColorStop(0.45, `rgba(0,0,0,${0.045 + affect.tension * 0.035})`);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    cardCtx.fillStyle = gradient;
    cardCtx.beginPath();
    cardCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    cardCtx.fill();
  }

  cardCtx.lineCap = "round";
  cardCtx.lineJoin = "round";
  for (const mark of marks) {
    if (mark.type !== "trace") continue;
    const sx = x + mark.px * width;
    const sy = y + mark.py * height;
    const ex = x + mark.x * width;
    const ey = y + mark.y * height;
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5;
    const bend = Math.sin((mark.time || 0) * 0.01) * (8 + mark.speed * 18);

    cardCtx.globalCompositeOperation = "screen";
    cardCtx.shadowBlur = 10 + mark.speed * 22;
    cardCtx.shadowColor = cardTraceColor(mark, 0.4);
    cardCtx.strokeStyle = cardTraceColor(mark, 0.36 + mark.speed * 0.44);
    cardCtx.lineWidth = 2.2 + mark.speed * 14;
    cardCtx.beginPath();
    cardCtx.moveTo(sx, sy);
    cardCtx.quadraticCurveTo(midX + bend, midY - bend * 0.6, ex, ey);
    cardCtx.stroke();

    cardCtx.globalCompositeOperation = "multiply";
    cardCtx.shadowBlur = 0;
    cardCtx.strokeStyle = `rgba(0,0,0,${0.045 + mark.speed * 0.07})`;
    cardCtx.lineWidth = 0.8 + mark.speed * 3.4;
    cardCtx.beginPath();
    cardCtx.moveTo(sx, sy);
    cardCtx.quadraticCurveTo(midX + bend, midY - bend * 0.6, ex, ey);
    cardCtx.stroke();
  }

  cardCtx.globalCompositeOperation = "screen";
  for (let i = 0; i < Math.min(140, marks.length); i += 1) {
    const mark = marks[(i * 17) % marks.length];
    const px = x + mark.x * width + Math.sin(i * 12.31) * (4 + (mark.speed || mark.strength || 0.2) * 24);
    const py = y + mark.y * height + Math.cos(i * 9.77) * (4 + (mark.speed || mark.strength || 0.2) * 20);
    const r = 0.55 + ((Math.sin(i * 5.19) * 0.5 + 0.5) ** 2) * 2.8;
    cardCtx.fillStyle = cardTraceColor(mark, 0.08 + (mark.speed || mark.strength || 0.2) * 0.1);
    cardCtx.beginPath();
    cardCtx.arc(px, py, r, 0, Math.PI * 2);
    cardCtx.fill();
  }

  cardCtx.restore();
}

function renderCard() {
  const affect = state.affect || computeAffectState({
    metaphor: state.metaphor,
    words: wordInput.value,
    audio: state.audio,
    gesture: state.gesture,
    touch: state.touch,
  });
  const language = currentLanguage();
  const expressions = state.expressions || createLocalizedFallbackExpressions(affect, language);
  if (renderImageBasedCard(affect, expressions, language)) return;
  const labels = language === "en-US"
    ? {
        self: "For myself",
        close: "For someone close",
        care: "For a caregiver / teacher",
        metaphor: "Metaphor",
        keywords: "Keywords",
        empty: "Not entered",
        metrics: ["Intensity", "Tension", "Blankness"],
        archive: "Affective Exposure Card",
      }
    : {
        self: "给自己",
        close: "给亲近的人",
        care: "给照护者 / 老师",
        metaphor: "意象",
        keywords: "关键词",
        empty: "未输入",
        metrics: ["显影强度", "情绪张力", "留白程度"],
        archive: "情绪显影卡",
      };

  cardCtx.fillStyle = "#090807";
  cardCtx.fillRect(0, 0, cardCanvas.width, cardCanvas.height);

  const paper = cardCtx.createLinearGradient(46, 46, 854, 1154);
  paper.addColorStop(0, "#8a8377");
  paper.addColorStop(0.34, "#5c554d");
  paper.addColorStop(0.68, "#28231f");
  paper.addColorStop(1, "#0b0908");
  cardCtx.fillStyle = paper;
  cardCtx.fillRect(46, 46, 808, 1108);
  drawCardTexture();

  cardCtx.save();
  cardCtx.fillStyle = "rgba(85,35,30,0.38)";
  cardCtx.fillRect(46, 46, 808, 150);
  cardCtx.fillStyle = "rgba(212,242,239,0.12)";
  cardCtx.fillRect(46, 196, 808, 1);
  cardCtx.restore();

  cardCtx.save();
  cardCtx.strokeStyle = "rgba(238,229,209,0.28)";
  cardCtx.lineWidth = 1.2;
  cardCtx.strokeRect(46, 46, 808, 1108);
  cardCtx.strokeStyle = "rgba(238,229,209,0.08)";
  cardCtx.strokeRect(62, 62, 776, 1076);
  cardCtx.restore();

  const visualSource = fluidCanvas.width && fluidCanvas.height ? fluidCanvas : canvas;
  if (visualSource.width && visualSource.height) {
    const sourceRatio = visualSource.width / visualSource.height;
    const targetRatio = 716 / 382;
    let sx = 0;
    let sy = 0;
    let sw = visualSource.width;
    let sh = visualSource.height;
    if (sourceRatio > targetRatio) {
      sw = visualSource.height * targetRatio;
      sx = (visualSource.width - sw) / 2;
    } else {
      sh = visualSource.width / targetRatio;
      sy = (visualSource.height - sh) / 2;
    }
    cardCtx.drawImage(visualSource, sx, sy, sw, sh, 92, 226, 716, 382);
  }
  cardCtx.fillStyle = "rgba(0,0,0,0.18)";
  cardCtx.fillRect(92, 226, 716, 382);
  drawCardTraceArchive(92, 226, 716, 382, affect);
  cardCtx.fillStyle = "rgba(0,0,0,0.08)";
  cardCtx.fillRect(92, 226, 716, 382);
  cardCtx.strokeStyle = "rgba(238,229,209,0.28)";
  cardCtx.strokeRect(92, 226, 716, 382);

  cardCtx.fillStyle = "#eee5d1";
  cardCtx.font = "58px KaiTi, STKaiti, serif";
  cardCtx.fillText("言外", 80, 122);
  cardCtx.font = "19px Arial, sans-serif";
  cardCtx.fillStyle = "#9ad8d3";
  cardCtx.fillText("Unspoken Forms", 80, 153);
  cardCtx.fillStyle = "rgba(238,229,209,0.64)";
  cardCtx.font = "16px Arial, Microsoft YaHei, sans-serif";
  cardCtx.fillText(`${labels.archive} / ${LANGUAGE_LABELS[language]} / ${cardMoodLabel()}`, 80, 178);
  cardCtx.fillText(`NO. ${Date.now().toString().slice(-8)}`, 668, 178);

  drawCardPanel(92, 636, 716, 146, 0.24);
  cardCtx.fillStyle = "rgba(238,229,209,0.78)";
  cardCtx.font = "20px Microsoft YaHei, Arial, sans-serif";
  cardCtx.fillText(`${labels.metaphor}：${affect.metaphorLabel}`, 118, 676);
  cardCtx.fillText(`${labels.keywords}：${affect.keywords.join(" / ") || labels.empty}`, 118, 716);
  drawCardMetric(labels.metrics[0], affect.intensity, 118, 762, 170);
  drawCardMetric(labels.metrics[1], affect.tension, 352, 762, 170);
  drawCardMetric(labels.metrics[2], affect.withdrawal, 586, 762, 170);

  drawCardPanel(92, 812, 716, 270, 0.3);
  cardCtx.fillStyle = "#eee5d1";
  cardCtx.font = "20px Microsoft YaHei, Arial, sans-serif";
  let y = 852;
  y = wrapTextClamped(cardCtx, `${labels.self}：${expressions.self}`, 118, y, 656, 30, 928) + 12;
  y = wrapTextClamped(cardCtx, `${labels.close}：${expressions.close}`, 118, y, 656, 30, 1012) + 12;
  wrapTextClamped(cardCtx, `${labels.care}：${expressions.care}`, 118, y, 656, 30, 1062);

  cardCtx.fillStyle = "rgba(238,229,209,0.48)";
  cardCtx.font = "16px Arial, sans-serif";
  cardCtx.fillText(new Date().toLocaleString("zh-CN"), 80, 1128);
  cardCtx.fillText("Generated by Yanwai / Non-diagnostic affective translation", 438, 1128);
}

generateBtn.addEventListener("click", generateExpressions);
stepTabs.forEach((tab) => {
  tab.addEventListener("click", () => showStep(tab.dataset.stepTarget));
});
stepNextButtons.forEach((button) => {
  button.addEventListener("click", () => showStep(button.dataset.stepNext));
});
stepMoodButtons.forEach((button) => {
  button.addEventListener("click", () => setMood(button.dataset.stepMood || "balance"));
});
languageSelect?.addEventListener("change", () => {
  state.expressions = null;
  renderExpressions();
  renderOutputs();
  aiStatus.textContent = `输出语言已切换为：${LANGUAGE_LABELS[currentLanguage()]}`;
});
showRecognitionInput.addEventListener("change", () => {
  document.querySelector(".recognition-window")?.classList.toggle("is-hidden", !showRecognitionInput.checked);
});
exportBtn.addEventListener("click", () => {
  renderOutputs();
  const a = document.createElement("a");
  a.download = `yanwai-card-${Date.now()}.png`;
  a.href = cardCanvas.toDataURL("image/png");
  a.click();
});
exportPosterBtn.addEventListener("click", () => {
  renderOutputs();
  const a = document.createElement("a");
  a.download = `yanwai-poster-${Date.now()}.png`;
  a.href = posterCanvas.toDataURL("image/png");
  a.click();
});
projectionBtn.addEventListener("click", () => {
  document.body.classList.toggle("projection");
  setTimeout(resizeCanvas, 50);
});
moodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setMood(button.dataset.mood || "balance");
  });
});

window.addEventListener("resize", resizeCanvas);
apiKeyInput.value = sessionStorage.getItem("yanwai_api_key") || "";
showStep("state");
setMood("balance");
resizeCanvas();
renderExpressions();
renderOutputs();
drawInk();

