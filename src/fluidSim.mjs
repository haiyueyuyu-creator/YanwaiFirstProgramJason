/*
 * Ink fluid renderer for Yanwai.
 * Adapted from Pavel Dobryakov's WebGL Fluid Simulation.
 * Original project: https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
 * License: MIT, copyright (c) 2017 Pavel Dobryakov.
 */

const CONFIG = {
  SIM_RESOLUTION: 128,
  DYE_RESOLUTION: 1024,
  DENSITY_DISSIPATION: 0.72,
  VELOCITY_DISSIPATION: 0.18,
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 18,
  CURL: 28,
  SPLAT_RADIUS: 0.22,
  SPLAT_FORCE: 5200,
};

const PALETTE = {
  deepInk: [0x10 / 255, 0x11 / 255, 0x13 / 255],
  charcoal: [0x29 / 255, 0x26 / 255, 0x26 / 255],
  stone: [0x5b / 255, 0x53 / 255, 0x4d / 255],
  warmGray: [0x74 / 255, 0x6a / 255, 0x61 / 255],
  paper: [0xce / 255, 0xcb / 255, 0xc4 / 255],
  mist: [0xf0 / 255, 0xf1 / 255, 0xed / 255],
  blood: [0x55 / 255, 0x35 / 255, 0x30 / 255],
  rust: [0x74 / 255, 0x4a / 255, 0x42 / 255],
  paleRed: [0xbb / 255, 0x7d / 255, 0x73 / 255],
  cyan: [0xd4 / 255, 0xf2 / 255, 0xef / 255],
};

const MODES = {
  light: {
    densityGain: 1.18,
    inkMix: 0.0,
    brightness: 1.16,
    contrast: 1.08,
    redMix: 0.0,
    cyanMix: 0.0,
    flow: 1.72,
    radius: 1.0,
    direct: 1,
    chromaMix: 1.0,
  },
  balance: {
    densityGain: 0.66,
    inkMix: 0.4,
    brightness: 0.92,
    contrast: 1.0,
    redMix: 0.2,
    cyanMix: 0.18,
    flow: 1.0,
    radius: 1.0,
    direct: 0,
    chromaMix: 0.24,
  },
  sink: {
    densityGain: 0.86,
    inkMix: 0.96,
    brightness: 0.78,
    contrast: 1.08,
    redMix: 0.55,
    cyanMix: 0.28,
    flow: 0.68,
    radius: 1.18,
    direct: 0,
    chromaMix: 0.06,
  },
};

export function createInkFluidSimulation(canvas) {
  const context = getWebGLContext(canvas);
  if (!context) return null;

  const { gl, ext } = context;
  let dye;
  let velocity;
  let divergence;
  let curl;
  let pressure;
  let lastTime = performance.now();
  let autoTimer = 0;
  let mode = "balance";
  let awakened = false;
  let autoDisturbance = false;
  let expressionEnergy = 0;
  let lastInteractionTime = 0;
  let lastDepositTime = 0;
  let lastAudioSplatTime = 0;
  let lastAudioDepositTime = 0;
  let pointerDown = false;
  let pointer = { x: 0.5, y: 0.5 };

  const baseVertexShader = compileShader(gl, gl.VERTEX_SHADER, `
    precision highp float;
    attribute vec2 aPosition;
    varying vec2 vUv;
    varying vec2 vL;
    varying vec2 vR;
    varying vec2 vT;
    varying vec2 vB;
    uniform vec2 texelSize;
    void main () {
      vUv = aPosition * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }
  `);

  const shaders = {
    clear: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      uniform sampler2D uTexture;
      uniform float value;
      void main () { gl_FragColor = value * texture2D(uTexture, vUv); }
    `),
    copy: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      uniform sampler2D uTexture;
      void main () { gl_FragColor = texture2D(uTexture, vUv); }
    `),
    splat: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      uniform sampler2D uTarget;
      uniform float aspectRatio;
      uniform vec3 color;
      uniform vec2 point;
      uniform float radius;
      void main () {
        vec2 p = vUv - point.xy;
        p.x *= aspectRatio;
        vec3 splat = exp(-dot(p, p) / radius) * color;
        vec3 base = texture2D(uTarget, vUv).xyz;
        gl_FragColor = vec4(base + splat, 1.0);
      }
    `),
    advection: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      uniform sampler2D uVelocity;
      uniform sampler2D uSource;
      uniform vec2 texelSize;
      uniform vec2 dyeTexelSize;
      uniform float dt;
      uniform float dissipation;
      vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
        vec2 st = uv / tsize - 0.5;
        vec2 iuv = floor(st);
        vec2 fuv = fract(st);
        vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
        vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
        vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
        vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
        return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
      }
      void main () {
      #ifdef MANUAL_FILTERING
        vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
        vec4 result = bilerp(uSource, coord, dyeTexelSize);
      #else
        vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
        vec4 result = texture2D(uSource, coord);
      #endif
        float decay = 1.0 + dissipation * dt;
        gl_FragColor = result / decay;
      }
    `, ext.supportLinearFiltering ? null : ["MANUAL_FILTERING"]),
    divergence: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uVelocity, vL).x;
        float R = texture2D(uVelocity, vR).x;
        float T = texture2D(uVelocity, vT).y;
        float B = texture2D(uVelocity, vB).y;
        vec2 C = texture2D(uVelocity, vUv).xy;
        if (vL.x < 0.0) L = -C.x;
        if (vR.x > 1.0) R = -C.x;
        if (vT.y > 1.0) T = -C.y;
        if (vB.y < 0.0) B = -C.y;
        gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
      }
    `),
    curl: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uVelocity, vL).y;
        float R = texture2D(uVelocity, vR).y;
        float T = texture2D(uVelocity, vT).x;
        float B = texture2D(uVelocity, vB).x;
        gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
      }
    `),
    vorticity: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      varying vec2 vL;
      varying vec2 vR;
      varying vec2 vT;
      varying vec2 vB;
      uniform sampler2D uVelocity;
      uniform sampler2D uCurl;
      uniform float curl;
      uniform float dt;
      void main () {
        float L = texture2D(uCurl, vL).x;
        float R = texture2D(uCurl, vR).x;
        float T = texture2D(uCurl, vT).x;
        float B = texture2D(uCurl, vB).x;
        float C = texture2D(uCurl, vUv).x;
        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
        force /= length(force) + 0.0001;
        force *= curl * C;
        force.y *= -1.0;
        vec2 vel = texture2D(uVelocity, vUv).xy + force * dt;
        gl_FragColor = vec4(min(max(vel, -1000.0), 1000.0), 0.0, 1.0);
      }
    `),
    pressure: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uPressure;
      uniform sampler2D uDivergence;
      void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        float divergence = texture2D(uDivergence, vUv).x;
        gl_FragColor = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
      }
    `),
    gradientSubtract: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      precision mediump sampler2D;
      varying highp vec2 vUv;
      varying highp vec2 vL;
      varying highp vec2 vR;
      varying highp vec2 vT;
      varying highp vec2 vB;
      uniform sampler2D uPressure;
      uniform sampler2D uVelocity;
      void main () {
        float L = texture2D(uPressure, vL).x;
        float R = texture2D(uPressure, vR).x;
        float T = texture2D(uPressure, vT).x;
        float B = texture2D(uPressure, vB).x;
        vec2 velocity = texture2D(uVelocity, vUv).xy;
        velocity.xy -= vec2(R - L, T - B);
        gl_FragColor = vec4(velocity, 0.0, 1.0);
      }
    `),
    display: compileShader(gl, gl.FRAGMENT_SHADER, `
      precision highp float;
      precision highp sampler2D;
      varying vec2 vUv;
      varying vec2 vL;
      varying vec2 vR;
      varying vec2 vT;
      varying vec2 vB;
      uniform sampler2D uTexture;
      uniform vec2 texelSize;
      uniform float time;
      uniform float densityGain;
      uniform float inkMix;
      uniform float brightness;
      uniform float contrast;
      uniform float redMix;
      uniform float cyanMix;
      uniform float directMode;
      uniform float chromaMix;
      uniform vec3 paperColor;
      uniform vec3 warmColor;
      uniform vec3 blackColor;
      uniform vec3 redColor;
      uniform vec3 cyanColor;
      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      void main () {
      vec3 dye = texture2D(uTexture, vUv).rgb;
        vec3 lc = texture2D(uTexture, vL).rgb;
        vec3 rc = texture2D(uTexture, vR).rgb;
        vec3 tc = texture2D(uTexture, vT).rgb;
        vec3 bc = texture2D(uTexture, vB).rgb;
        float density = clamp(length(dye) * densityGain, 0.0, 1.0);
        float edge = clamp(length(rc - lc) + length(tc - bc), 0.0, 1.0);
        if (directMode > 0.5) {
          if (density < 0.001) {
            gl_FragColor = vec4(vec3(0.0), 1.0);
            return;
          }
          float shade = clamp(dot(normalize(vec3(length(rc) - length(lc), length(tc) - length(bc), length(texelSize))), vec3(0.0, 0.0, 1.0)) + 0.78, 0.76, 1.08);
          vec3 vivid = dye * shade;
          vivid = max(1.055 * pow(max(vivid, vec3(0.0)), vec3(0.416666667)) - 0.055, vec3(0.0));
          vivid = (vivid - 0.5) * contrast + 0.5;
          vivid *= brightness;
          gl_FragColor = vec4(vivid, 1.0);
          return;
        }
        vec3 paper = paperColor;
        vec3 warm = warmColor;
        vec3 black = blackColor;
        vec3 red = redColor;
        vec3 cyan = cyanColor;
        vec2 p = vUv - 0.5;
        float vignette = smoothstep(0.92, 0.18, length(p * vec2(1.0, 0.86)));
        float grain = hash(vUv * vec2(1550.0, 1100.0) + time);
        float redSignal = smoothstep(0.08, 0.72, dye.r - max(dye.g, dye.b) * 0.7);
        float cyanSignal = smoothstep(0.14, 0.84, dye.b + dye.g - dye.r);
        vec3 color = mix(paper, warm, 0.18);
        color = mix(color, black, smoothstep(0.035, 0.74, density) * inkMix);
        color = mix(color, red, redSignal * redMix);
        color = mix(color, cyan, cyanSignal * cyanMix + edge * cyanMix * 0.56);
        vec3 pigment = dye / (max(dye.r, max(dye.g, dye.b)) + 0.001);
        pigment = mix(vec3(dot(pigment, vec3(0.299, 0.587, 0.114))), pigment, 0.62);
        color = mix(color, pigment, chromaMix * smoothstep(0.08, 0.72, density));
        color += (grain - 0.5) * 0.045;
        color *= 0.54 + vignette * 0.50;
        color = (color - 0.5) * contrast + 0.5;
        color *= brightness;
        gl_FragColor = vec4(color, clamp(0.9 + density * 0.1, 0.0, 1.0));
      }
    `),
  };

  const programs = Object.fromEntries(Object.entries(shaders).map(([name, shader]) => [name, new Program(gl, baseVertexShader, shader)]));
  const blit = createBlit(gl);

  function initFramebuffers() {
    const simRes = getResolution(CONFIG.SIM_RESOLUTION, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const dyeRes = getResolution(CONFIG.DYE_RESOLUTION, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const filtering = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;
    dye = dye
      ? resizeDoubleFBO(gl, programs.copy, blit, dye, dyeRes.width, dyeRes.height, ext.formatRGBA.internalFormat, ext.formatRGBA.format, ext.halfFloatTexType, filtering)
      : createDoubleFBO(gl, dyeRes.width, dyeRes.height, ext.formatRGBA.internalFormat, ext.formatRGBA.format, ext.halfFloatTexType, filtering);
    velocity = velocity
      ? resizeDoubleFBO(gl, programs.copy, blit, velocity, simRes.width, simRes.height, ext.formatRG.internalFormat, ext.formatRG.format, ext.halfFloatTexType, filtering)
      : createDoubleFBO(gl, simRes.width, simRes.height, ext.formatRG.internalFormat, ext.formatRG.format, ext.halfFloatTexType, filtering);
    divergence = createFBO(gl, simRes.width, simRes.height, ext.formatR.internalFormat, ext.formatR.format, ext.halfFloatTexType, gl.NEAREST);
    curl = createFBO(gl, simRes.width, simRes.height, ext.formatR.internalFormat, ext.formatR.format, ext.halfFloatTexType, gl.NEAREST);
    pressure = createDoubleFBO(gl, simRes.width, simRes.height, ext.formatR.internalFormat, ext.formatR.format, ext.halfFloatTexType, gl.NEAREST);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.floor(rect.width * dpr));
    const height = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      initFramebuffers();
    }
  }

  function step(dt) {
    gl.disable(gl.BLEND);
    programs.curl.bind();
    gl.uniform2f(programs.curl.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.curl.uniforms.uVelocity, velocity.read.attach(0));
    blit(curl);

    programs.vorticity.bind();
    gl.uniform2f(programs.vorticity.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.vorticity.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(programs.vorticity.uniforms.uCurl, curl.attach(1));
    gl.uniform1f(programs.vorticity.uniforms.curl, CONFIG.CURL);
    gl.uniform1f(programs.vorticity.uniforms.dt, dt);
    blit(velocity.write);
    velocity.swap();

    programs.divergence.bind();
    gl.uniform2f(programs.divergence.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.divergence.uniforms.uVelocity, velocity.read.attach(0));
    blit(divergence);

    programs.clear.bind();
    gl.uniform1i(programs.clear.uniforms.uTexture, pressure.read.attach(0));
    gl.uniform1f(programs.clear.uniforms.value, CONFIG.PRESSURE);
    blit(pressure.write);
    pressure.swap();

    programs.pressure.bind();
    gl.uniform2f(programs.pressure.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.pressure.uniforms.uDivergence, divergence.attach(0));
    for (let i = 0; i < CONFIG.PRESSURE_ITERATIONS; i += 1) {
      gl.uniform1i(programs.pressure.uniforms.uPressure, pressure.read.attach(1));
      blit(pressure.write);
      pressure.swap();
    }

    programs.gradientSubtract.bind();
    gl.uniform2f(programs.gradientSubtract.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.gradientSubtract.uniforms.uPressure, pressure.read.attach(0));
    gl.uniform1i(programs.gradientSubtract.uniforms.uVelocity, velocity.read.attach(1));
    blit(velocity.write);
    velocity.swap();

    programs.advection.bind();
    gl.uniform2f(programs.advection.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    if (!ext.supportLinearFiltering) gl.uniform2f(programs.advection.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(programs.advection.uniforms.uVelocity, velocityId);
    gl.uniform1i(programs.advection.uniforms.uSource, velocityId);
    gl.uniform1f(programs.advection.uniforms.dt, dt);
    gl.uniform1f(programs.advection.uniforms.dissipation, CONFIG.VELOCITY_DISSIPATION);
    blit(velocity.write);
    velocity.swap();

    if (!ext.supportLinearFiltering) gl.uniform2f(programs.advection.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
    gl.uniform1i(programs.advection.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(programs.advection.uniforms.uSource, dye.read.attach(1));
    gl.uniform1f(programs.advection.uniforms.dissipation, CONFIG.DENSITY_DISSIPATION);
    blit(dye.write);
    dye.swap();
  }

  function render() {
    const profile = MODES[mode] || MODES.balance;
    const colors = displayColors(mode);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    programs.display.bind();
    gl.uniform2f(programs.display.uniforms.texelSize, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight);
    gl.uniform1i(programs.display.uniforms.uTexture, dye.read.attach(0));
    gl.uniform1f(programs.display.uniforms.time, performance.now() * 0.001);
    gl.uniform1f(programs.display.uniforms.densityGain, profile.densityGain);
    gl.uniform1f(programs.display.uniforms.inkMix, profile.inkMix);
    gl.uniform1f(programs.display.uniforms.brightness, profile.brightness);
    gl.uniform1f(programs.display.uniforms.contrast, profile.contrast);
    gl.uniform1f(programs.display.uniforms.redMix, profile.redMix);
    gl.uniform1f(programs.display.uniforms.cyanMix, profile.cyanMix);
    gl.uniform1f(programs.display.uniforms.directMode, profile.direct);
    gl.uniform1f(programs.display.uniforms.chromaMix, profile.chromaMix);
    gl.uniform3f(programs.display.uniforms.paperColor, ...colors.paper);
    gl.uniform3f(programs.display.uniforms.warmColor, ...colors.warm);
    gl.uniform3f(programs.display.uniforms.blackColor, ...colors.black);
    gl.uniform3f(programs.display.uniforms.redColor, ...colors.red);
    gl.uniform3f(programs.display.uniforms.cyanColor, ...colors.cyan);
    blit(null);
  }

  function update(affect = {}) {
    resize();
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.016666);
    lastTime = now;
    autoTimer += dt;
    const recentlyTouched = now - lastInteractionTime < 2400;
    if (autoDisturbance) {
      const profile = MODES[mode] || MODES.balance;
      const inputFlow = Math.max(0.28, expressionEnergy);
      const tempo = autoTempo(mode);
      const interval = tempo.interval - Math.min(tempo.flex, inputFlow * 0.08);
      if (autoTimer > interval) {
        autoTimer = 0;
        const burstCount = tempo.bursts + (Math.random() < tempo.extraBurstChance ? 1 : 0);
        for (let i = 0; i < burstCount; i += 1) {
          ambientSplat(Math.min(1.15, ((affect.intensity ?? 0.42) * 0.22 + inputFlow) * profile.flow * tempo.force));
        }
        lastInteractionTime = now;
      }
    }
    if (awakened || recentlyTouched) step(dt);
    render();
    expressionEnergy *= 0.88;
  }

  function splat(x, y, dx, dy, color, radiusScale = 1) {
    programs.splat.bind();
    gl.uniform1i(programs.splat.uniforms.uTarget, velocity.read.attach(0));
    gl.uniform1f(programs.splat.uniforms.aspectRatio, canvas.width / canvas.height);
    gl.uniform2f(programs.splat.uniforms.point, x, y);
    gl.uniform3f(programs.splat.uniforms.color, dx, dy, 0);
    gl.uniform1f(programs.splat.uniforms.radius, correctRadius(CONFIG.SPLAT_RADIUS / 100 * radiusScale));
    blit(velocity.write);
    velocity.swap();

    gl.uniform1i(programs.splat.uniforms.uTarget, dye.read.attach(0));
    gl.uniform3f(programs.splat.uniforms.color, color[0], color[1], color[2]);
    blit(dye.write);
    dye.swap();
  }

  function ambientSplat(intensity = 0.45) {
    const profile = MODES[mode] || MODES.balance;
    const tempo = autoTempo(mode);
    const margin = mode === "light" ? 0.06 : 0.12;
    const x = margin + Math.random() * (1 - margin * 2);
    const y = margin + Math.random() * (1 - margin * 2);
    const angle = Math.random() * Math.PI * 2;
    const tangent = (Math.random() - 0.5) * Math.PI * 0.42;
    const force = CONFIG.SPLAT_FORCE * profile.flow * tempo.force * (mode === "light" ? 0.72 + intensity * 0.86 : 0.34 + intensity * 0.52);
    const radius = profile.radius * (mode === "light" ? 0.78 + Math.random() * 0.36 : 0.58 + intensity * 0.62);
    splat(x, y, Math.cos(angle + tangent) * force, Math.sin(angle - tangent) * force, pickInkColor(mode), radius);
  }

  function seedInk() {
    seedPlan(mode).forEach(([x, y, dx, dy, color, radius]) => {
      splat(x, y, dx * CONFIG.SPLAT_FORCE, dy * CONFIG.SPLAT_FORCE, color, radius);
    });
  }

  function setMode(nextMode) {
    mode = MODES[nextMode] ? nextMode : "balance";
    awakened = false;
    expressionEnergy = 0;
    initFramebuffers();
  }

  function setAutoDisturbance(enabled) {
    autoDisturbance = Boolean(enabled);
    awakened = autoDisturbance || awakened;
    expressionEnergy = autoDisturbance ? Math.max(expressionEnergy, 0.34) : 0;
    autoTimer = 0;
    if (autoDisturbance) lastInteractionTime = performance.now();
  }

  function disturbHands({ hands = [], energy = 0.2, spread = 0.5, openness = 0.5, stillness = 0, distanceDelta = 0, rotationDelta = 0 } = {}) {
    if (!hands.length) return;
    awakened = true;
    const now = performance.now();
    const profile = MODES[mode] || MODES.balance;
    const gestureEnergy = Math.min(1.2, Math.max(0, energy));
    const spreadAmount = clamp01(spread);
    const openAmount = clamp01(openness);
    const baseRadius = profile.radius * (0.38 + spreadAmount * 0.46 + openAmount * 0.12);
    const relationImpulse = Math.min(1, Math.abs(distanceDelta) * 7 + Math.abs(rotationDelta) * 2.6);
    let injected = false;
    hands.forEach((hand) => {
      const vx = hand.vx || 0;
      const vy = hand.vy || 0;
      const speed = Math.hypot(vx, vy);
      const motionImpulse = Math.min(1, speed * 32);
      const shouldDraw = speed > 0.0025 || relationImpulse > 0.06 || gestureEnergy > 0.12;
      if (shouldDraw) {
        const velocityGain = CONFIG.SPLAT_FORCE * profile.flow * (1.05 + gestureEnergy * 0.92);
        const dx = vx * velocityGain + distanceDelta * 920 + rotationDelta * 260;
        const dy = vy * velocityGain - distanceDelta * 680;
        const radius = baseRadius * (0.62 + motionImpulse * 0.72 + relationImpulse * 0.34);
        splat(hand.x, hand.y, dx, dy, pickInkColor(mode), radius);
        injected = true;
      }
    });
    if (hands.length >= 2) {
      const centerX = (hands[0].x + hands[1].x) * 0.5;
      const centerY = (hands[0].y + hands[1].y) * 0.5;
      const pull = Math.min(1, Math.abs(distanceDelta) * 6);
      if (pull > 0.05 || Math.abs(rotationDelta) > 0.035) {
        splat(centerX, centerY, distanceDelta * 1800, rotationDelta * 1200, pickInkColor(mode), baseRadius * (0.72 + pull * 0.42));
        injected = true;
      }
      if (stillness > 0.58 && now - lastDepositTime > 520) {
        splat(centerX, centerY, 0, 0, pickInkColor(mode), baseRadius * (0.34 + Math.min(1, stillness) * 0.28));
        lastDepositTime = now;
        injected = true;
      }
    } else if (stillness > 0.68 && now - lastDepositTime > 700) {
      const hand = hands[0];
      splat(hand.x, hand.y, 0, 0, pickInkColor(mode), baseRadius * 0.42);
      lastDepositTime = now;
      injected = true;
    }
    if (injected) {
      lastInteractionTime = now;
      expressionEnergy = Math.max(expressionEnergy, gestureEnergy);
    }
  }

  function disturbAudio({
    volume = 0,
    tempo = 0,
    attack = 0,
    brightness = 0.5,
    lowEnergy = 0,
    highEnergy = 0,
    silence = 0,
  } = {}) {
    const now = performance.now();
    const profile = MODES[mode] || MODES.balance;
    const impulse = Math.min(1, volume * 1.15 + tempo * 0.75 + attack * 0.9);
    const interval = Math.max(54, 210 - tempo * 120 - attack * 70);

    if (silence > 0.74 && now - lastAudioDepositTime > 880) {
      const x = 0.16 + Math.random() * 0.68;
      const y = 0.22 + Math.random() * 0.56;
      splat(x, y, 0, 0, pickAudioColor(mode, brightness, "silence"), profile.radius * (0.18 + silence * 0.18));
      lastAudioDepositTime = now;
      awakened = true;
      lastInteractionTime = now;
      expressionEnergy = Math.max(expressionEnergy, 0.12);
      return;
    }

    if (impulse < 0.05 || now - lastAudioSplatTime < interval) return;

    const count = 1 + (attack > 0.18 ? 1 : 0) + (tempo > 0.22 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const x = 0.1 + Math.random() * 0.8;
      const y = 0.18 + Math.random() * 0.64;
      const angle = Math.random() * Math.PI * 2;
      const bandBias = Math.max(-1, Math.min(1, highEnergy * 2.2 - lowEnergy * 1.65));
      const radius = profile.radius * (0.22 + impulse * 0.28 + lowEnergy * 0.34 - highEnergy * 0.08);
      const force = CONFIG.SPLAT_FORCE * profile.flow * (0.12 + impulse * 0.32 + attack * 0.26 + tempo * 0.16);
      const swirl = (brightness - 0.5) * Math.PI * 0.55 + bandBias * 0.4;
      splat(
        x,
        y,
        Math.cos(angle + swirl) * force,
        Math.sin(angle - swirl) * force,
        pickAudioColor(mode, brightness, attack > 0.16 ? "attack" : "voice"),
        Math.max(0.08, radius),
      );
    }

    lastAudioSplatTime = now;
    awakened = true;
    lastInteractionTime = now;
    expressionEnergy = Math.max(expressionEnergy, impulse * 0.35);
  }

  function toCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: 1 - (event.clientY - rect.top) / rect.height,
    };
  }

  function movePointer(event, downOnly = true) {
    if (downOnly && !pointerDown) return;
    const next = toCanvasPoint(event);
    const dx = (next.x - pointer.x) * CONFIG.SPLAT_FORCE;
    const dy = (next.y - pointer.y) * CONFIG.SPLAT_FORCE;
    pointer = next;
    awakened = true;
    lastInteractionTime = performance.now();
    expressionEnergy = Math.max(expressionEnergy, 0.42);
    splat(next.x, next.y, dx, dy, pickInkColor(mode), 0.95 * (MODES[mode]?.radius || 1));
  }

  canvas.addEventListener("pointerdown", (event) => {
    pointerDown = true;
    pointer = toCanvasPoint(event);
    canvas.setPointerCapture?.(event.pointerId);
    movePointer(event, false);
  });
  canvas.addEventListener("pointermove", movePointer);
  canvas.addEventListener("pointerup", (event) => {
    pointerDown = false;
    canvas.releasePointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointerleave", () => {
    pointerDown = false;
  });

  resize();
  return { resize, render: update, splat, setMode, disturbHands, disturbAudio, setAutoDisturbance };

  function correctRadius(radius) {
    return canvas.width / canvas.height > 1 ? radius * (canvas.width / canvas.height) : radius;
  }
}

function seedPlan(mode) {
  if (mode === "light") {
    return [
      [0.44, 0.42, -0.65, 0.36, generateVividColor(), 1.05],
      [0.62, 0.34, 0.58, -0.28, generateVividColor(), 0.95],
      [0.52, 0.56, -0.22, 0.72, generateVividColor(), 0.9],
      [0.68, 0.62, -0.58, 0.16, generateVividColor(), 0.9],
      [0.36, 0.64, 0.45, -0.40, generateVividColor(), 0.85],
      [0.52, 0.46, 0.2, 0.2, generateVividColor(), 0.72],
    ];
  }
  if (mode === "sink") {
    return [
      [0.50, 0.48, -0.45, 0.20, inkPigment("black"), 2.4],
      [0.48, 0.36, 0.25, -0.30, inkPigment("black"), 2.0],
      [0.56, 0.62, 0.35, 0.55, inkPigment("gray"), 1.8],
      [0.63, 0.57, -0.35, 0.20, inkPigment("red"), 0.85],
      [0.42, 0.52, 0.20, -0.45, inkPigment("mist"), 0.75],
      [0.54, 0.46, 0.1, 0.2, inkPigment("cyan"), 0.5],
    ];
  }
  return [
    [0.46, 0.38, -0.35, 0.18, inkPigment("mineralBlue"), 1.32],
    [0.58, 0.42, 0.28, -0.22, inkPigment("ochre"), 1.22],
    [0.52, 0.58, 0.25, 0.42, inkPigment("sage"), 1.18],
    [0.64, 0.60, -0.34, 0.16, inkPigment("mauve"), 1.02],
    [0.40, 0.64, 0.18, -0.34, inkPigment("amber"), 1.0],
    [0.54, 0.47, 0.1, 0.16, inkPigment("softCyan"), 0.84],
  ];
}

function displayColors(mode) {
  if (mode === "light") {
    return {
      paper: [0.78, 0.80, 0.86],
      warm: [0.96, 0.92, 0.76],
      black: [0.09, 0.08, 0.14],
      red: [1.0, 0.28, 0.42],
      cyan: [0.18, 0.92, 1.0],
    };
  }
  if (mode === "sink") {
    return {
      paper: [0.455, 0.416, 0.380],
      warm: [0.807, 0.796, 0.769],
      black: [0.018, 0.017, 0.017],
      red: [0.455, 0.290, 0.259],
      cyan: [0.831, 0.949, 0.937],
    };
  }
  return {
    paper: [0.785, 0.760, 0.720],
    warm: [0.925, 0.910, 0.875],
    black: [0.145, 0.140, 0.130],
    red: [0.710, 0.505, 0.445],
    cyan: [0.690, 0.835, 0.815],
  };
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function autoTempo(mode) {
  if (mode === "light") {
    return { interval: 0.14, flex: 0.07, force: 1.22, bursts: 2, extraBurstChance: 0.82 };
  }
  if (mode === "sink") {
    return { interval: 0.92, flex: 0.06, force: 0.48, bursts: 1, extraBurstChance: 0.08 };
  }
  return { interval: 0.46, flex: 0.12, force: 0.76, bursts: 1, extraBurstChance: 0.28 };
}

function pickAudioColor(mode = "balance", brightness = 0.5, eventType = "voice") {
  if (eventType === "silence") {
    if (mode === "light") return [0.9, 0.96, 1.18];
    if (mode === "balance") return [0.72, 0.82, 0.78];
    return [0.42, 0.4, 0.38];
  }

  if (mode === "light") {
    const hue = eventType === "attack" ? Math.random() : (0.52 + brightness * 0.28 + Math.random() * 0.12) % 1;
    const rgb = hsvToRgb(hue, 0.82 + brightness * 0.18, 0.94 + brightness * 0.12);
    return rgb.map((value) => value * (1.25 + brightness * 0.45));
  }

  if (mode === "balance") {
    if (brightness > 0.62) return inkPigment("softCyan");
    if (eventType === "attack") return inkPigment(Math.random() > 0.5 ? "amber" : "mauve");
    if (brightness < 0.34) return inkPigment("ochre");
    return inkPigment(Math.random() > 0.5 ? "mineralBlue" : "sage");
  }

  if (brightness > 0.6) return inkPigment("cyan");
  if (eventType === "attack") return inkPigment("red");
  return inkPigment(Math.random() > 0.34 ? "black" : "gray");
}

function pickInkColor(mode = "balance") {
  const roll = Math.random();
  if (mode === "light") {
    return generateVividColor();
  }
  if (mode === "balance") {
    if (roll < 0.18) return inkPigment("mineralBlue");
    if (roll < 0.36) return inkPigment("sage");
    if (roll < 0.54) return inkPigment("ochre");
    if (roll < 0.72) return inkPigment("mauve");
    if (roll < 0.88) return inkPigment("amber");
    return inkPigment("softCyan");
  }
  if (roll < 0.52) return inkPigment("black");
  if (roll < 0.76) return inkPigment("gray");
  if (roll < 0.91) return inkPigment("red");
  return inkPigment("cyan");
}

function inkPigment(kind) {
  if (kind === "black") return [2.95 + Math.random() * 1.1, 2.86 + Math.random() * 0.8, 2.74 + Math.random() * 0.72];
  if (kind === "gray") return [1.28 + Math.random() * 0.34, 1.18 + Math.random() * 0.28, 1.08 + Math.random() * 0.24];
  if (kind === "red") return [2.8 + Math.random() * 0.6, 0.54, 0.40];
  if (kind === "cyan") return [0.46, 1.65 + Math.random() * 0.45, 1.88 + Math.random() * 0.5];
  if (kind === "mineralBlue") return [0.78, 1.35 + Math.random() * 0.28, 1.42 + Math.random() * 0.3];
  if (kind === "sage") return [1.06, 1.32 + Math.random() * 0.3, 0.92];
  if (kind === "ochre") return [1.72, 1.22, 0.52];
  if (kind === "mauve") return [1.34, 0.82, 1.16];
  if (kind === "amber") return [1.88, 0.92, 0.46];
  if (kind === "softCyan") return [0.76, 1.46, 1.52];
  if (kind === "pink") return [2.65, 0.32, 1.24];
  if (kind === "blue") return [0.24, 0.72, 3.2];
  if (kind === "yellow") return [2.85, 2.25, 0.25];
  if (kind === "green") return [0.38, 2.4, 1.0];
  if (kind === "violet") return [1.46, 0.36, 2.8];
  return [0.9, 0.88, 0.82];
}

function generateVividColor() {
  const rgb = hsvToRgb(Math.random(), 1.0, 1.0);
  return rgb.map((value) => value * 1.55);
}

function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

function getWebGLContext(canvas) {
  const params = { alpha: true, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: true };
  let gl = canvas.getContext("webgl2", params);
  const isWebGL2 = Boolean(gl);
  if (!gl) gl = canvas.getContext("webgl", params) || canvas.getContext("experimental-webgl", params);
  if (!gl) return null;

  let halfFloat;
  let supportLinearFiltering;
  if (isWebGL2) {
    gl.getExtension("EXT_color_buffer_float");
    supportLinearFiltering = gl.getExtension("OES_texture_float_linear");
  } else {
    halfFloat = gl.getExtension("OES_texture_half_float");
    supportLinearFiltering = gl.getExtension("OES_texture_half_float_linear");
    if (!halfFloat) return null;
  }

  const halfFloatTexType = isWebGL2 ? gl.HALF_FLOAT : halfFloat.HALF_FLOAT_OES;
  const formatRGBA = isWebGL2
    ? getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatTexType)
    : getSupportedFormat(gl, gl.RGBA, gl.RGBA, halfFloatTexType);
  const formatRG = isWebGL2 ? getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatTexType) : formatRGBA;
  const formatR = isWebGL2 ? getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatTexType) : formatRGBA;
  if (!formatRGBA || !formatRG || !formatR) return null;

  gl.clearColor(0, 0, 0, 0);
  return { gl, ext: { formatRGBA, formatRG, formatR, halfFloatTexType, supportLinearFiltering } };
}

function getSupportedFormat(gl, internalFormat, format, type) {
  if (!supportRenderTextureFormat(gl, internalFormat, format, type)) {
    if (internalFormat === gl.R16F) return getSupportedFormat(gl, gl.RG16F, gl.RG, type);
    if (internalFormat === gl.RG16F) return getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type);
    return null;
  }
  return { internalFormat, format };
}

function supportRenderTextureFormat(gl, internalFormat, format, type) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
}

class Program {
  constructor(gl, vertexShader, fragmentShader) {
    this.gl = gl;
    this.program = gl.createProgram();
    gl.attachShader(this.program, vertexShader);
    gl.attachShader(this.program, fragmentShader);
    gl.bindAttribLocation(this.program, 0, "aPosition");
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(this.program) || "WebGL program link failed");
    }
    this.uniforms = getUniforms(gl, this.program);
  }

  bind() {
    this.gl.useProgram(this.program);
  }
}

function compileShader(gl, type, source, keywords) {
  const shader = gl.createShader(type);
  const prefix = keywords ? `${keywords.map((keyword) => `#define ${keyword}`).join("\n")}\n` : "";
  gl.shaderSource(shader, prefix + source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || "WebGL shader compile failed");
  }
  return shader;
}

function getUniforms(gl, program) {
  const uniforms = {};
  const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < uniformCount; i += 1) {
    const uniformName = gl.getActiveUniform(program, i).name;
    uniforms[uniformName] = gl.getUniformLocation(program, uniformName);
  }
  return uniforms;
}

function createBlit(gl) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  return (target, clear = false) => {
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    if (clear) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };
}

function createFBO(gl, width, height, internalFormat, format, type, param) {
  gl.activeTexture(gl.TEXTURE0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return {
    texture,
    fbo,
    width,
    height,
    texelSizeX: 1 / width,
    texelSizeY: 1 / height,
    attach(id) {
      gl.activeTexture(gl.TEXTURE0 + id);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      return id;
    },
  };
}

function createDoubleFBO(gl, width, height, internalFormat, format, type, param) {
  let fbo1 = createFBO(gl, width, height, internalFormat, format, type, param);
  let fbo2 = createFBO(gl, width, height, internalFormat, format, type, param);
  return {
    width,
    height,
    texelSizeX: fbo1.texelSizeX,
    texelSizeY: fbo1.texelSizeY,
    get read() { return fbo1; },
    set read(value) { fbo1 = value; },
    get write() { return fbo2; },
    set write(value) { fbo2 = value; },
    swap() {
      const temp = fbo1;
      fbo1 = fbo2;
      fbo2 = temp;
    },
  };
}

function resizeFBO(gl, copyProgram, blit, target, width, height, internalFormat, format, type, param) {
  const newFBO = createFBO(gl, width, height, internalFormat, format, type, param);
  copyProgram.bind();
  gl.uniform1i(copyProgram.uniforms.uTexture, target.attach(0));
  blit(newFBO);
  return newFBO;
}

function resizeDoubleFBO(gl, copyProgram, blit, target, width, height, internalFormat, format, type, param) {
  if (target.width === width && target.height === height) return target;
  target.read = resizeFBO(gl, copyProgram, blit, target.read, width, height, internalFormat, format, type, param);
  target.write = createFBO(gl, width, height, internalFormat, format, type, param);
  target.width = width;
  target.height = height;
  target.texelSizeX = 1 / width;
  target.texelSizeY = 1 / height;
  return target;
}

function getResolution(resolution, drawingWidth, drawingHeight) {
  const aspectRatio = drawingWidth / drawingHeight;
  const min = Math.round(resolution);
  const max = Math.round(resolution * Math.max(aspectRatio, 1 / aspectRatio));
  return drawingWidth > drawingHeight ? { width: max, height: min } : { width: min, height: max };
}
