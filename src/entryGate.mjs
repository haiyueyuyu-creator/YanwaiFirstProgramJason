const VISION_BASES = [
  "/node_modules/@mediapipe/tasks-vision",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35",
  "https://unpkg.com/@mediapipe/tasks-vision@0.10.35",
];

const FACE_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task";

const MOUTH_ASSETS = [
  { file: "958a938b956c2624b8de6b25103a1595.png", kind: "infant", mouthY: 0.62, mouthH: 0.25 },
  { file: "b930db8a14cb29344ef775792c167ca0.png", kind: "human", mouthY: 0.67, mouthH: 0.16 },
  { file: "f92e7e38b24bcf5d303d339355ccbe70.png", kind: "human", mouthY: 0.66, mouthH: 0.15 },
  { file: "646a7cb714a67474c4f667c84c26ae4e.png", kind: "stone", mouthY: 0.67, mouthH: 0.14 },
  { file: "185390504aff6d8caf8f086c04bfd71a.png", kind: "oracle", mouthY: 0.52, mouthH: 0.18 },
  { file: "9c52eb57fbc22b5a5969c4fb682fd709.png", kind: "animal", mouthY: 0.63, mouthH: 0.22 },
  { file: "21de042431df2c9f48fb51e8807ee30a.png", kind: "animal", mouthY: 0.81, mouthH: 0.12 },
  { file: "891b4b2806cb566cba6ce2632a028992.png", kind: "mask", mouthY: 0.72, mouthH: 0.2 },
  { file: "8515651814487f60fe589557c59bb880.png", kind: "cinema", mouthY: 0.36, mouthH: 0.16 },
  { file: "a33b8a52cc08270b3a352c80f1b55c2a.png", kind: "medical", mouthY: 0.49, mouthH: 0.34 },
  { file: "a643ec28efdddad2e9f3f41bbbf57c13.png", kind: "xray", mouthY: 0.42, mouthH: 0.2 },
];

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

async function loadVision() {
  let lastError = null;
  for (const base of VISION_BASES) {
    try {
      const vision = await import(`${base}/vision_bundle.mjs`);
      return { vision, base };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("MediaPipe vision bundle 加载失败");
}

function mouthOpenRatio(face) {
  const upper = face[13];
  const lower = face[14];
  const left = face[61];
  const right = face[291];
  if (!upper || !lower || !left || !right) return 0;
  return distance(upper, lower) / Math.max(0.001, distance(left, right));
}

function cropMouth(video, canvas, face, ratio) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  if (!face?.length) return;

  const xs = [61, 291, 78, 308, 13, 14].map((index) => face[index]?.x || 0.5);
  const ys = [61, 291, 78, 308, 13, 14].map((index) => face[index]?.y || 0.5);
  const minX = Math.max(0, Math.min(...xs) - 0.18);
  const maxX = Math.min(1, Math.max(...xs) + 0.18);
  const minY = Math.max(0, Math.min(...ys) - 0.16);
  const maxY = Math.min(1, Math.max(...ys) + 0.18);
  const sx = minX * video.videoWidth;
  const sy = minY * video.videoHeight;
  const sw = (maxX - minX) * video.videoWidth;
  const sh = (maxY - minY) * video.videoHeight;

  ctx.save();
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, width, height);
  ctx.restore();

  ctx.strokeStyle = ratio > 0.28 ? "rgba(184,231,224,0.9)" : "rgba(238,230,214,0.36)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(width / 2, height / 2, width * 0.34, height * (0.12 + ratio * 0.28), 0, 0, Math.PI * 2);
  ctx.stroke();
}

function createMouthWall(container) {
  if (!container || container.children.length) return;
  for (let i = 0; i < 54; i += 1) {
    const asset = MOUTH_ASSETS[i % MOUTH_ASSETS.length];
    const tile = document.createElement("div");
    tile.className = `mouth-tile image-mouth kind-${asset.kind} variant-${i % 8}`;
    tile.style.setProperty("--delay", `${-(i % 13) * 0.19}s`);
    tile.style.setProperty("--dur", `${2.2 + (i % 7) * 0.23}s`);
    tile.style.setProperty("--scale", `${0.92 + (i % 5) * 0.035}`);
    tile.style.setProperty("--blur", `${i % 9 === 0 ? 1.2 : 0}px`);
    tile.style.setProperty("--tilt", `${-7 + (i % 15)}deg`);
    tile.style.setProperty("--open", `${0.65 + (i % 6) * 0.12}`);
    tile.style.setProperty("--mouth-y", `${asset.mouthY * 100}%`);
    tile.style.setProperty("--mouth-h", `${asset.mouthH * 100}%`);
    tile.dataset.kind = asset.kind;
    const src = `/assets/mouth-wall/${asset.file}`;
    const upper = document.createElement("span");
    upper.className = "mouth-photo mouth-photo-upper";
    upper.style.backgroundImage = `url("${src}")`;
    const lower = document.createElement("span");
    lower.className = "mouth-photo mouth-photo-lower";
    lower.style.backgroundImage = `url("${src}")`;
    const base = document.createElement("span");
    base.className = "mouth-photo mouth-photo-base";
    base.style.backgroundImage = `url("${src}")`;
    const gap = document.createElement("span");
    gap.className = "mouth-photo-gap";
    const label = document.createElement("span");
    label.className = "mouth-label";
    label.textContent = asset.kind.toUpperCase();
    tile.appendChild(base);
    tile.appendChild(upper);
    tile.appendChild(lower);
    tile.appendChild(gap);
    tile.appendChild(label);
    container.appendChild(tile);
  }
}

export function createEntryGate() {
  const gate = document.querySelector("#entryGate");
  if (!gate) return { start() {}, close() {} };

  const wall = document.querySelector("#mouthWall");
  const video = document.querySelector("#entryCamera");
  const canvas = document.querySelector("#entryFaceCanvas");
  const startBtn = document.querySelector("#entryStartBtn");
  const skipBtn = document.querySelector("#entrySkipBtn");
  const status = document.querySelector("#entryStatus");
  const progress = document.querySelector("#entryProgress");
  let landmarker = null;
  let stream = null;
  let running = false;
  let openFrames = 0;

  createMouthWall(wall);

  function setStatus(text) {
    if (status) status.textContent = text;
  }

  function close() {
    running = false;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    gate.classList.add("is-hidden");
  }

  async function start() {
    if (running) return;
    running = true;
    startBtn.disabled = true;
    setStatus("正在请求摄像头权限...");
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 720, height: 540 }, audio: false });
    video.srcObject = stream;
    await video.play();

    setStatus("正在加载嘴部识别模型...");
    const { vision, base } = await loadVision();
    const resolver = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
    landmarker = await vision.FaceLandmarker.createFromOptions(resolver, {
      baseOptions: {
        modelAssetPath: FACE_MODEL_URL,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numFaces: 1,
    });

    setStatus("把嘴对准中央窗口，张开嘴进入言外。");
    requestAnimationFrame(loop);
  }

  function loop() {
    if (!running || !landmarker) return;
    if (!video.videoWidth) {
      requestAnimationFrame(loop);
      return;
    }
    const result = landmarker.detectForVideo(video, performance.now());
    const face = result.faceLandmarks?.[0];
    const ratio = face ? mouthOpenRatio(face) : 0;
    cropMouth(video, canvas, face, ratio);
    openFrames = ratio > 0.28 ? openFrames + 1 : Math.max(0, openFrames - 2);
    const unlock = Math.min(1, openFrames / 24);
    if (progress) progress.style.width = `${Math.round(unlock * 100)}%`;
    if (face) setStatus(ratio > 0.28 ? "保持张嘴，众口正在静止..." : "检测到嘴部。张开嘴进入言外。");
    else setStatus("等待检测到嘴部。");
    if (unlock >= 1) {
      setStatus("进入言外。");
      close();
      return;
    }
    requestAnimationFrame(loop);
  }

  startBtn?.addEventListener("click", () => {
    start().catch((error) => {
      running = false;
      startBtn.disabled = false;
      setStatus(`入口识别启动失败：${error.message}。可以暂时跳过进入。`);
    });
  });
  skipBtn?.addEventListener("click", close);

  return { start, close };
}
