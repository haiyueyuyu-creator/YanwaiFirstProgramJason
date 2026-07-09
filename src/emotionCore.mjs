const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number(value) || 0));

const METAPHOR_LABELS = {
  dawn: "晨光",
  wind: "风",
  flame: "焰",
  sea: "海面",
  pulse: "脉冲",
  window: "开窗",
  stone: "石",
  moss: "苔",
  moonlight: "月光",
  mineral: "矿物",
  courtyard: "庭院",
  breath: "呼吸",
  fog: "雾",
  water: "水",
  crack: "裂缝",
  glass: "玻璃",
  room: "潮湿房间",
  light: "无法关闭的灯",
};

const SHARP_METAPHORS = new Set(["crack", "glass", "light", "flame", "pulse", "window"]);
const SOFT_METAPHORS = new Set(["water", "fog", "wind", "sea", "moss", "moonlight", "breath"]);

export function splitKeywords(words = "") {
  return String(words)
    .split(/[\/,，、\n\s]+/g)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function computeAffectState(input = {}) {
  const audio = input.audio || {};
  const gesture = input.gesture || {};
  const touch = input.touch || {};
  const keywords = splitKeywords(input.words);
  const metaphor = input.metaphor || "fog";

  const audioEnergy = clamp((audio.volume || 0) * 0.44 + (audio.tempo || 0) * 0.2 + (audio.attack || 0) * 0.2 + (1 - (audio.silenceRatio ?? 0.55)) * 0.16);
  const touchEnergy = clamp((touch.speed || 0) * 0.45 + (touch.pressure || 0) * 0.2 + (touch.density || 0) * 0.35);
  const bodyEnergy = clamp((gesture.speed || 0) * 0.55 + (1 - (gesture.openness ?? 0.5)) * 0.25 + (1 - (gesture.stillness || 0)) * 0.2);
  const wordWeight = clamp(keywords.length / 7);

  const intensity = clamp(audioEnergy * 0.28 + touchEnergy * 0.34 + bodyEnergy * 0.24 + wordWeight * 0.14);
  const withdrawal = clamp(
    (audio.silenceRatio || 0) * 0.32 +
      (1 - (gesture.openness ?? 0.5)) * 0.3 +
      (gesture.stillness || 0) * 0.18 +
      (keywords.some((word) => /不想|没事|解释|算了|别问|安静|累|关掉/.test(word)) ? 0.18 : 0),
  );
  const tension = clamp(
    intensity * 0.48 +
      (touch.density || 0) * 0.18 +
      (audio.attack || 0) * 0.14 +
      (SHARP_METAPHORS.has(metaphor) ? 0.18 : 0) +
      (keywords.some((word) => /吵|紧|热|乱|急|烦|解释|没事/.test(word)) ? 0.14 : 0),
  );
  const softness = clamp(1 - tension * 0.52 - intensity * 0.16 + (SOFT_METAPHORS.has(metaphor) ? 0.2 : 0));

  return {
    metaphor,
    metaphorLabel: METAPHOR_LABELS[metaphor] || metaphor,
    keywords,
    rawWords: String(input.words || "").trim(),
    intensity,
    withdrawal,
    tension,
    softness,
    audio: {
      volume: clamp(audio.volume),
      silenceRatio: clamp(audio.silenceRatio),
      tempo: clamp(audio.tempo),
      attack: clamp(audio.attack),
      brightness: clamp(audio.brightness ?? 0.5),
      lowEnergy: clamp(audio.lowEnergy),
      highEnergy: clamp(audio.highEnergy),
    },
    gesture: {
      speed: clamp(gesture.speed),
      openness: clamp(gesture.openness ?? 0.5),
      stillness: clamp(gesture.stillness),
    },
    touch: {
      speed: clamp(touch.speed),
      pressure: clamp(touch.pressure),
      density: clamp(touch.density),
    },
  };
}

export function createFallbackExpressions(state) {
  const words = state.keywords.length ? `“${state.keywords.join("、")}”` : "这些还没有变成句子的感受";
  const metaphor = state.metaphorLabel || "雾";
  const strong = state.intensity > 0.62 || state.tension > 0.62;
  const quiet = state.withdrawal > 0.58;
  const soft = state.softness > 0.55;

  return {
    self: strong
      ? `我先把${words}放在这里。它不是结论，也不是诊断，只是一种正在显影的状态：像${metaphor}一样靠近，又还没有准备好被完整说出。我可以慢慢来。`
      : `我允许${words}暂时不用变成完整句子。这不是结论，它只是像${metaphor}一样浮现；我可以先看见它，而不是立刻解释它。`,
    close: quiet
      ? "我现在可能不太能把话说完整，但我希望你可以安静地靠近一点，先陪我待一会儿，不急着追问。"
      : soft
        ? "我有一些感受正在整理。你可以先听我用不完整的方式表达，等我准备好，再一起把它说清楚。"
        : "我现在的感受有点密、有点难展开。如果可以，请先给我一点空间，也请相信我不是不想沟通，只是还在找合适的说法。",
    care: "当前表达呈现出较高的非语言表达需求。建议提供低压力、低打断的表达环境，允许对方通过停顿、图像、声音或关键词继续表达，避免过快解释、评价或替对方下结论。",
  };
}

export function buildPromptPayload(state) {
  return {
    language: "zh-CN",
    task: "生成非诊断化的情绪表达文本",
    metaphor: state.metaphor,
    metaphorLabel: state.metaphorLabel,
    keywords: state.keywords,
    rawWords: state.rawWords,
    affect: {
      intensity: Number(state.intensity.toFixed(2)),
      withdrawal: Number(state.withdrawal.toFixed(2)),
      tension: Number(state.tension.toFixed(2)),
      softness: Number(state.softness.toFixed(2)),
    },
    multimodalSignals: {
      audio: state.audio,
      gesture: state.gesture,
      touch: state.touch,
    },
    constraints: [
      "不进行心理诊断",
      "不使用疾病标签",
      "不替用户下结论",
      "保留用户最终解释权",
      "语气克制、温柔、清晰",
      "允许诗性，但不能空泛",
    ],
    outputs: ["给自己的版本", "给亲近的人的版本", "给照护者/老师/咨询师的版本"],
  };
}
