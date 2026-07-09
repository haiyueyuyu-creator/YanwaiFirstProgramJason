import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPromptPayload,
  computeAffectState,
  createFallbackExpressions,
} from "../src/emotionCore.mjs";

describe("emotion core", () => {
  it("maps energetic inputs into a higher intensity affect state", () => {
    const state = computeAffectState({
      metaphor: "crack",
      words: "紧 / 不想解释 / 很吵",
      audio: { volume: 0.82, silenceRatio: 0.12, tempo: 0.78, attack: 0.6 },
      gesture: { speed: 0.74, openness: 0.22, stillness: 0.16 },
      touch: { speed: 0.68, pressure: 0.55, density: 0.8 },
    });

    assert.equal(state.metaphor, "crack");
    assert.ok(state.intensity > 0.65);
    assert.ok(state.tension > 0.6);
    assert.ok(state.withdrawal > 0.45);
    assert.ok(state.keywords.includes("很吵"));
  });

  it("creates three non-diagnostic fallback expression versions", () => {
    const state = computeAffectState({
      metaphor: "fog",
      words: "没事 / 其实不是没事",
      audio: { volume: 0.25, silenceRatio: 0.7, tempo: 0.2 },
      gesture: { speed: 0.15, openness: 0.28, stillness: 0.8 },
      touch: { speed: 0.2, pressure: 0.2, density: 0.25 },
    });

    const expressions = createFallbackExpressions(state);

    assert.match(expressions.self, /不是结论|慢慢/);
    assert.match(expressions.close, /安静|靠近/);
    assert.match(expressions.care, /低压力|表达环境/);
  });

  it("builds a compact AI prompt payload from multimodal state", () => {
    const state = computeAffectState({
      metaphor: "water",
      words: "想说但说不出",
      audio: { volume: 0.3, silenceRatio: 0.55, tempo: 0.3 },
      gesture: { speed: 0.2, openness: 0.5, stillness: 0.6 },
      touch: { speed: 0.3, pressure: 0.4, density: 0.3 },
    });

    const payload = buildPromptPayload(state);

    assert.equal(payload.metaphor, "water");
    assert.equal(payload.language, "zh-CN");
    assert.ok(payload.constraints.includes("不进行心理诊断"));
    assert.ok(payload.outputs.length === 3);
  });
});
