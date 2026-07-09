const DEFAULT_VISION_BASES = [
  "/node_modules/@mediapipe/tasks-vision",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35",
  "https://unpkg.com/@mediapipe/tasks-vision@0.10.35",
];

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

export function createHandInput({
  stageVideo,
  controlVideo,
  stageCanvas,
  controlCanvas,
  modelAssetPath = "/models/hand_landmarker.task",
  visionBases = DEFAULT_VISION_BASES,
  onStatus = () => {},
  onUpdate = () => {},
  onError = () => {},
}) {
  const stageCtx = stageCanvas.getContext("2d");
  const controlCtx = controlCanvas.getContext("2d");
  let handLandmarker = null;
  let stream = null;
  let running = false;
  let previousHands = new Map();
  let previousPair = null;
  let previousAverageOpenness = 0.5;

  async function start() {
    if (running) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("当前浏览器不支持摄像头权限");
    running = true;
    onStatus({ phase: "requesting-camera", message: "等待摄像头授权" });
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    syncVideoStream(stream);
    await Promise.all([stageVideo.play(), controlVideo.play()]);

    onStatus({ phase: "loading-mediapipe", message: "正在加载 MediaPipe Hands" });
    const { vision, base } = await loadMediaPipeVision(visionBases);
    const resolver = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
    handLandmarker = await vision.HandLandmarker.createFromOptions(resolver, {
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
    });

    onStatus({ phase: "ready", message: "MediaPipe 双手识别已启动" });
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    previousHands = new Map();
    previousPair = null;
  }

  async function loadMediaPipeVision(bases) {
    let lastError = null;
    for (const base of bases) {
      try {
        const vision = await import(`${base}/vision_bundle.mjs`);
        return { vision, base };
      } catch (error) {
        lastError = error;
        onStatus({ phase: "loading-fallback", message: "识别库加载失败，正在尝试备用源" });
      }
    }
    throw lastError || new Error("MediaPipe 识别库无法加载");
  }

  function syncVideoStream(nextStream) {
    stageVideo.srcObject = nextStream;
    controlVideo.srcObject = nextStream;
    stageVideo.classList.add("active");
    controlVideo.classList.add("active");
  }

  function loop() {
    if (!running) return;
    try {
      if (!stageVideo.videoWidth) {
        requestAnimationFrame(loop);
        return;
      }
      const result = handLandmarker.detectForVideo(stageVideo, performance.now());
      const landmarks = result.landmarks || [];
      const handednesses = result.handednesses || [];
      drawRecognitionWindow(landmarks);
      const handState = buildHandState(landmarks, handednesses);
      onUpdate(handState);
    } catch (error) {
      onError(error);
    }
    requestAnimationFrame(loop);
  }

  function buildHandState(landmarks, handednesses) {
    const hands = landmarks.map((hand, index) => {
      const label = handednesses[index]?.[0]?.categoryName || `hand-${index}`;
      return describeHand(hand, label);
    });
    const averageVelocity = average(hands.map((hand) => hand.speed));
    const averageOpenness = average(hands.map((hand) => hand.openness));
    const opennessDelta = averageOpenness - previousAverageOpenness;
    previousAverageOpenness = averageOpenness || previousAverageOpenness;
    let handDistance = averageOpenness;
    let handDistanceDelta = 0;
    let angleDelta = 0;
    let angle = 0;
    if (hands.length >= 2) {
      const pair = describeHandPair(hands[0], hands[1], previousPair);
      handDistance = pair.distance;
      handDistanceDelta = pair.distanceDelta;
      angleDelta = pair.angleDelta;
      angle = pair.angle;
      previousPair = { distance: pair.distance, angle: pair.angle };
    } else {
      previousPair = null;
    }
    const stillnessDuration = hands.length ? Math.max(...hands.map((hand) => hand.stillnessDuration)) : 0;
    const expressionEnergy = Math.min(
      1.5,
      averageVelocity * 0.45 +
      Math.abs(handDistanceDelta) * 2.4 +
      Math.abs(opennessDelta) * 0.9 +
      Math.abs(angleDelta) * 0.18
    );

    const currentKeys = new Set(hands.map((hand) => hand.key));
    for (const key of previousHands.keys()) {
      if (!currentKeys.has(key)) previousHands.delete(key);
    }

    return {
      hands,
      handDistance,
      handDistanceDelta,
      angle,
      angleDelta,
      averageVelocity,
      averageOpenness,
      opennessDelta,
      stillnessDuration,
      expressionEnergy,
      detected: hands.length,
    };
  }

  function describeHand(hand, label) {
    const palm = palmCenter(hand);
    const key = label;
    const previous = previousHands.get(key);
    const vx = previous ? palm.x - previous.x : 0;
    const vy = previous ? palm.y - previous.y : 0;
    const speed = Math.min(1, Math.hypot(vx, vy) * 18);
    const isStill = speed < 0.025;
    const stillnessDuration = isStill ? (previous?.stillnessDuration || 0) + 1 / 60 : 0;
    const openness = handOpenness(hand);
    const next = {
      key,
      label,
      x: palm.x,
      y: palm.y,
      vx,
      vy,
      speed,
      openness,
      stillnessDuration,
      landmarks: hand,
    };
    previousHands.set(key, next);
    return next;
  }

  function palmCenter(hand) {
    const points = [hand[0], hand[5], hand[9], hand[13], hand[17]];
    const rawX = average(points.map((point) => point.x));
    const rawY = average(points.map((point) => point.y));
    return {
      x: 1 - rawX,
      y: 1 - rawY,
    };
  }

  function handOpenness(hand) {
    const wrist = hand[0];
    const middle = hand[9];
    const palmScale = Math.max(0.035, distance(wrist, middle));
    const fingertips = [4, 8, 12, 16, 20].map((index) => hand[index]);
    const spread = average(fingertips.map((point) => distance(wrist, point)));
    const fingerFan = distance(hand[4], hand[20]);
    return Math.min(1, (spread / (palmScale * 2.55)) * 0.72 + (fingerFan / (palmScale * 2.35)) * 0.28);
  }

  function describeHandPair(left, right, previous) {
    const dx = right.x - left.x;
    const dy = right.y - left.y;
    const distanceValue = Math.min(1, Math.hypot(dx, dy) * 1.35);
    const angle = Math.atan2(dy, dx);
    let distanceDelta = 0;
    let angleDelta = 0;
    if (previous) {
      distanceDelta = distanceValue - previous.distance;
      angleDelta = angle - previous.angle;
      if (angleDelta > Math.PI) angleDelta -= Math.PI * 2;
      if (angleDelta < -Math.PI) angleDelta += Math.PI * 2;
    }
    return { distance: distanceValue, distanceDelta, angle, angleDelta };
  }

  function drawRecognitionWindow(hands) {
    for (const [targetCanvas, targetCtx] of [[controlCanvas, controlCtx], [stageCanvas, stageCtx]]) {
      targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      if (stageVideo.videoWidth) {
        targetCtx.save();
        targetCtx.filter = "grayscale(1) contrast(1.28) brightness(0.72)";
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(stageVideo, -targetCanvas.width, 0, targetCanvas.width, targetCanvas.height);
        targetCtx.restore();
      }
      targetCtx.fillStyle = "rgba(0,0,0,0.18)";
      targetCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      targetCtx.strokeStyle = "rgba(238,229,209,0.32)";
      targetCtx.strokeRect(10, 10, targetCanvas.width - 20, targetCanvas.height - 20);
      drawSkeletons(targetCtx, targetCanvas, hands);
    }
  }

  function drawSkeletons(targetCtx, targetCanvas, hands) {
    targetCtx.lineCap = "round";
    targetCtx.lineJoin = "round";
    for (const hand of hands) {
      targetCtx.strokeStyle = "rgba(164,244,235,0.95)";
      targetCtx.fillStyle = "rgba(240,241,237,0.98)";
      targetCtx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = hand[a];
        const pb = hand[b];
        targetCtx.beginPath();
        targetCtx.moveTo((1 - pa.x) * targetCanvas.width, pa.y * targetCanvas.height);
        targetCtx.lineTo((1 - pb.x) * targetCanvas.width, pb.y * targetCanvas.height);
        targetCtx.stroke();
      }
      for (const point of hand) {
        targetCtx.beginPath();
        targetCtx.arc((1 - point.x) * targetCanvas.width, point.y * targetCanvas.height, 4, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }
  }

  return { start, stop };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}
