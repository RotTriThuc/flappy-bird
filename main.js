(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const DESIGN_WIDTH = 360;
  const DESIGN_HEIGHT = 640;

  const GRAVITY = 1800;
  const FLAP_VELOCITY = -450;
  const PIPE_SPEED_INITIAL = 160;
  const PIPE_SPEED_MAX = 260;
  const PIPE_SPAWN_INTERVAL = 1.25;
  const PIPE_GAP_INITIAL = 150;
  const PIPE_GAP_MIN = 120;
  const PIPE_WIDTH = 64;
  const GROUND_HEIGHT = 96;

  // Cấu hình API động
  function getStoredApiBase() {
    return localStorage.getItem("flappy_api") || "http://localhost:3000";
  }
  let apiBase = getStoredApiBase();

  let gameState = "menu"; // "menu"|"playing"|"gameover"|"paused"

  // Skins cơ bản và skin custom
  const BASE_SKINS = [
    { key: "classic", name: "Classic", body: "#ffeb3b", wing: "#f7d21e", beak: "#ff9800", eye: "#111" },
    { key: "red", name: "Ruby", body: "#ff6b6b", wing: "#ff3b3b", beak: "#ffad33", eye: "#111" },
    { key: "blue", name: "Azure", body: "#5bbcff", wing: "#2aa3ff", beak: "#ffad33", eye: "#101216" },
    { key: "green", name: "Lime", body: "#8fd14f", wing: "#6bbd2d", beak: "#ffb84d", eye: "#0b1521" },
    { key: "purple", name: "Amethyst", body: "#b388ff", wing: "#9657ff", beak: "#ffb84d", eye: "#0b1521" },
  ];
  function getStoredCustomSkin() {
    return {
      key: "custom",
      name: "Custom",
      body: localStorage.getItem("flappy_skin_custom_body") || "#ffeb3b",
      wing: localStorage.getItem("flappy_skin_custom_wing") || "#f7d21e",
      beak: localStorage.getItem("flappy_skin_custom_beak") || "#ff9800",
      eye: localStorage.getItem("flappy_skin_custom_eye") || "#111111",
    };
  }
  function setStoredCustomSkin(skin) {
    localStorage.setItem("flappy_skin_custom_body", skin.body);
    localStorage.setItem("flappy_skin_custom_wing", skin.wing);
    localStorage.setItem("flappy_skin_custom_beak", skin.beak);
    localStorage.setItem("flappy_skin_custom_eye", skin.eye);
  }
  function getSkins() { return [...BASE_SKINS, getStoredCustomSkin()]; }
  function getSkinIndexByKey(key) {
    const skins = getSkins();
    let idx = skins.findIndex(s => s.key === key);
    if (idx < 0) idx = 0;
    return idx;
  }
  let skinIndex = getSkinIndexByKey(localStorage.getItem("flappy_skin"));

  const bird = { x: DESIGN_WIDTH * 0.32, y: DESIGN_HEIGHT * 0.45, radius: 14, velocityY: 0, angle: 0 };

  let pipes = [];
  let timeSinceLastPipe = 0;
  let groundOffset = 0;
  let score = 0;
  let best = Number(localStorage.getItem("flappy_best") || 0);
  let pipeSpeed = PIPE_SPEED_INITIAL;
  let pipeGap = PIPE_GAP_INITIAL;
  let lastTimestamp = 0;

  // Leaderboard
  let leaderboard = [];
  let apiAvailable = false;
  let playerName = localStorage.getItem("flappy_name") || "";

  // Âm thanh
  let audioCtx = null;
  let masterVolume = Number(localStorage.getItem("flappy_volume") || 0.9);
  let muted = localStorage.getItem("flappy_muted") === "1" ? true : false;

  function ensureAudio() { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } }

  function envGain(node, { attack = 0.005, decay = 0.08, sustain = 0.5, release = 0.05, duration = 0.12 }) {
    const now = audioCtx.currentTime;
    const g = node.gain;
    const peak = Math.max(0.001, masterVolume * (muted ? 0 : 1));
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(peak, now + attack);
    g.linearRampToValueAtTime(peak * sustain, now + attack + decay);
    g.setValueAtTime(peak * sustain, now + duration);
    g.linearRampToValueAtTime(0, now + duration + release);
  }

  function tone({ freq = 700, type = "sine", duration = 0.12 }) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq; envGain(gain, { duration });
    osc.connect(gain).connect(audioCtx.destination);
    const now = audioCtx.currentTime; osc.start(now); osc.stop(now + duration + 0.08);
  }
  function chord(freqs, opts = {}) { for (const f of freqs) tone({ freq: f, type: opts.type || "triangle", duration: opts.duration || 0.12 }); }
  function glide({ start = 900, end = 300, duration = 0.18, type = "sawtooth" }) {
    if (!audioCtx) return; const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
    envGain(gain, { duration }); osc.type = type; osc.frequency.setValueAtTime(start, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, end), audioCtx.currentTime + duration);
    osc.connect(gain).connect(audioCtx.destination); const now = audioCtx.currentTime; osc.start(now); osc.stop(now + duration + 0.05);
  }
  const sfx = {
    flap: () => { ensureAudio(); tone({ freq: 820, type: "square", duration: 0.08 }); },
    score: () => { ensureAudio(); chord([540, 675], { type: "triangle", duration: 0.1 }); },
    hit: () => { ensureAudio(); glide({ start: 600, end: 120, duration: 0.2, type: "sawtooth" }); },
    start: () => { ensureAudio(); chord([440, 660, 880], { type: "sine", duration: 0.12 }); },
    pause: () => { ensureAudio(); tone({ freq: 440, type: "sine", duration: 0.06 }); },
  };

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.floor(DESIGN_WIDTH * dpr);
    canvas.height = Math.floor(DESIGN_HEIGHT * dpr);
    canvas.style.width = "";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resizeCanvas); resizeCanvas();

  function clear() {
    const g = ctx.createLinearGradient(0, 0, 0, DESIGN_HEIGHT);
    g.addColorStop(0, "#8dd9ff"); g.addColorStop(0.65, "#c3f1ff"); g.addColorStop(1, "#ffffff");
    ctx.fillStyle = g; ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
  }
  function drawBackgroundDecor() {
    ctx.globalAlpha = 0.3; ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 4; i++) {
      const y = 40 + i * 90;
      const x = (i * 90 + (performance.now() / 50) % (DESIGN_WIDTH + 200)) - 200;
      ctx.beginPath(); ctx.ellipse(x + 30, y + 10, 26, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 54, y, 34, 20, 0, 0, Math.PI * 2); ctx.ellipse(x + 80, y + 10, 24, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    } ctx.globalAlpha = 1;
  }
  function drawGround(dt) {
    groundOffset = (groundOffset + pipeSpeed * dt) % 32; const y = DESIGN_HEIGHT - GROUND_HEIGHT;
    ctx.fillStyle = "#8b5a2b"; ctx.fillRect(0, y, DESIGN_WIDTH, GROUND_HEIGHT);
    ctx.fillStyle = "#5ac75a"; ctx.fillRect(0, y, DESIGN_WIDTH, 16);
    ctx.fillStyle = "#7a4f24";
    for (let x = -groundOffset; x < DESIGN_WIDTH; x += 32) { ctx.fillRect(x, y + 18, 16, 6); ctx.fillRect(x + 8, y + 32, 12, 6); ctx.fillRect(x + 20, y + 46, 16, 6);} }
  function drawPipe(x, topHeight, gap) {
    const topY = 0; const bottomY = topHeight + gap; const pipeBodyColor = "#33aa33"; const pipeLipColor = "#2b8f2b";
    ctx.fillStyle = pipeBodyColor; ctx.fillRect(x, topY, PIPE_WIDTH, topHeight); ctx.fillStyle = pipeLipColor; ctx.fillRect(x - 4, topHeight - 18, PIPE_WIDTH + 8, 18);
    const bottomHeight = DESIGN_HEIGHT - GROUND_HEIGHT - bottomY; ctx.fillStyle = pipeBodyColor; ctx.fillRect(x, bottomY, PIPE_WIDTH, bottomHeight); ctx.fillStyle = pipeLipColor; ctx.fillRect(x - 4, bottomY, PIPE_WIDTH + 8, 18);
  }
  function drawBird() {
    const skin = getSkins()[skinIndex];
    ctx.save(); ctx.translate(bird.x, bird.y); ctx.rotate(bird.angle);
    ctx.fillStyle = skin.body; ctx.beginPath(); ctx.ellipse(0, 0, bird.radius + 2, bird.radius, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(-2, -3, bird.radius - 2, bird.radius - 4, -0.3, 0, Math.PI * 2); ctx.stroke();
    const wingY = Math.sin(performance.now() / 100) * 3; ctx.fillStyle = skin.wing; ctx.beginPath(); ctx.ellipse(-4, wingY, 10, 6, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(6, -4, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = skin.eye; ctx.beginPath(); ctx.arc(7, -4, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = skin.beak; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(24, 3); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawTextCentered(text, y, size = 28, color = "#0b1521", shadow = true) {
    ctx.save(); ctx.font = `bold ${size}px system-ui, -apple-system, Segoe UI, Roboto, Arial`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (shadow) { ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillText(text, DESIGN_WIDTH / 2 + 2, y + 2); }
    ctx.fillStyle = color; ctx.fillText(text, DESIGN_WIDTH / 2, y); ctx.restore();
  }
  function drawSmallTextLeft(text, x, y, size = 13, color = "#0b1521") {
    ctx.save(); ctx.font = `600 ${size}px system-ui, -apple-system, Segoe UI, Roboto, Arial`; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
  }

  function resetGame(soft = false) {
    pipes = []; timeSinceLastPipe = 0; groundOffset = 0; score = soft ? score : 0;
    bird.x = DESIGN_WIDTH * 0.32; bird.y = DESIGN_HEIGHT * 0.45; bird.velocityY = 0; bird.angle = 0; pipeSpeed = PIPE_SPEED_INITIAL; pipeGap = PIPE_GAP_INITIAL;
  }

  function flap() {
    ensureAudio();
    if (gameState === "menu") { resetGame(); gameState = "playing"; sfx.start(); sfx.flap(); return; }
    if (gameState === "playing") { bird.velocityY = FLAP_VELOCITY; sfx.flap(); return; }
    if (gameState === "gameover") { resetGame(); gameState = "playing"; sfx.flap(); return; }
  }
  function togglePause() { if (gameState === "playing") { gameState = "paused"; sfx.pause(); } else if (gameState === "paused") { gameState = "playing"; sfx.pause(); } }
  function cycleSkin(dir = 1) {
    const skins = getSkins(); skinIndex = (skinIndex + dir + skins.length) % skins.length; localStorage.setItem("flappy_skin", skins[skinIndex].key);
    // Cập nhật select nếu đang mở
    const sel = document.getElementById("skinSelect"); if (sel) sel.value = skins[skinIndex].key;
    updateCustomRowVisibility();
  }
  function adjustVolume(delta) { masterVolume = Math.max(0, Math.min(1, masterVolume + delta)); localStorage.setItem("flappy_volume", String(masterVolume)); }
  function toggleMute() { muted = !muted; localStorage.setItem("flappy_muted", muted ? "1" : "0"); }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if ([" ", "spacebar", "arrowup", "w"].includes(key) || key === " ") { e.preventDefault(); flap(); }
    else if (key === "p") { e.preventDefault(); togglePause(); }
    else if (key === "r" && gameState === "gameover") { e.preventDefault(); resetGame(); gameState = "playing"; }
    else if (key === "s") { e.preventDefault(); cycleSkin(1); }
    else if (key === "]") { e.preventDefault(); adjustVolume(+0.1); }
    else if (key === "[") { e.preventDefault(); adjustVolume(-0.1); }
    else if (key === "m") { e.preventDefault(); toggleMute(); }
  });
  window.addEventListener("pointerdown", (e) => { e.preventDefault(); flap(); }, { passive: false });

  function circleRectCollide(cx, cy, radius, rx, ry, rw, rh) {
    const nearestX = Math.max(rx, Math.min(cx, rx + rw)); const nearestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nearestX; const dy = cy - nearestY; return dx * dx + dy * dy < radius * radius;
  }

  function update(dt) {
    if (gameState !== "playing") return;
    pipeSpeed = Math.min(PIPE_SPEED_MAX, pipeSpeed + 4 * dt); pipeGap = Math.max(PIPE_GAP_MIN, pipeGap - 3 * dt);
    bird.velocityY += GRAVITY * dt; bird.y += bird.velocityY * dt; const targetAngle = Math.max(-0.35, Math.min(1.2, bird.velocityY / 600)); bird.angle += (targetAngle - bird.angle) * Math.min(1, dt * 10);
    timeSinceLastPipe += dt; if (timeSinceLastPipe >= PIPE_SPAWN_INTERVAL) { timeSinceLastPipe = 0; const maxTop = DESIGN_HEIGHT - GROUND_HEIGHT - 60 - pipeGap; const topHeight = 40 + Math.random() * Math.max(1, maxTop - 40); pipes.push({ x: DESIGN_WIDTH + 20, topHeight, gap: pipeGap, scored: false }); }
    for (const p of pipes) { p.x -= pipeSpeed * dt; if (!p.scored && p.x + PIPE_WIDTH < bird.x) { p.scored = true; score += 1; if (score > best) { best = score; localStorage.setItem("flappy_best", String(best)); } sfx.score(); } }
    if (pipes.length && pipes[0].x + PIPE_WIDTH < -40) pipes.shift();
    const groundY = DESIGN_HEIGHT - GROUND_HEIGHT; if (bird.y + bird.radius >= groundY) { bird.y = groundY - bird.radius; gameOver(); return; }
    for (const p of pipes) { const collideTop = circleRectCollide(bird.x, bird.y, bird.radius, p.x, 0, PIPE_WIDTH, p.topHeight); const bottomY = p.topHeight + p.gap; const bottomH = DESIGN_HEIGHT - GROUND_HEIGHT - bottomY; const collideBottom = circleRectCollide(bird.x, bird.y, bird.radius, p.x, bottomY, PIPE_WIDTH, bottomH); if (collideTop || collideBottom) { gameOver(); return; } }
  }

  async function fetchLeaderboard() {
    try {
      const res = await fetch(`${apiBase}/api/score`, { cache: "no-store" }); if (!res.ok) throw new Error("bad status");
      const data = await res.json(); if (data && data.ok) { leaderboard = data.top || []; apiAvailable = true; }
    } catch (e) { apiAvailable = false; }
  }
  async function submitScore(name, s) {
    try {
      const res = await fetch(`${apiBase}/api/score`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, score: s }) });
      if (res.ok) await fetchLeaderboard();
    } catch {}
  }

  function gameOver() {
    sfx.hit(); gameState = "gameover";
    if (apiAvailable && score > 0) {
      setTimeout(async () => {
        if (!playerName) {
          try {
            const input = prompt("Nhập tên để lưu bảng xếp hạng:", "Player");
            if (input === null) return; const name = String(input).trim().slice(0, 20) || "Player";
            playerName = name; localStorage.setItem("flappy_name", name); await submitScore(name, score);
          } catch {}
        } else {
          await submitScore(playerName, score);
        }
      }, 50);
    }
  }

  function renderHUD(dt) {
    drawTextCentered(String(score), 52, 40, "#0b1521");
    const skins = getSkins(); const volPct = Math.round(masterVolume * 100);
    drawSmallTextLeft(`Skin: ${skins[skinIndex].name}  [S] đổi`, 8, 8, 12, "#0b1521");
    drawSmallTextLeft(`${muted ? "Tắt" : "Âm"}: ${volPct}%  [ [ ] điều chỉnh | M tắt ]`, 8, 24, 12, "#0b1521");
    if (apiAvailable && leaderboard && leaderboard.length) {
      const startY = 86; drawSmallTextLeft("Top 10 (online)", 8, startY, 12, "#0b1521");
      const maxRows = Math.min(10, leaderboard.length);
      for (let i = 0; i < maxRows; i++) { const e = leaderboard[i]; const line = `${String(i + 1).padStart(2, " ")}. ${e.name.slice(0, 10).padEnd(10, " ")}: ${e.score}`; drawSmallTextLeft(line, 8, startY + 16 + i * 14, 12, "#0b1521"); }
    } else { drawSmallTextLeft("Bảng xếp hạng: chạy server hoặc đặt API URL (⚙️)", 8, 86, 12, "#0b1521"); }
  }

  function render(dt) {
    clear(); drawBackgroundDecor();
    for (const p of pipes) drawPipe(p.x, p.topHeight, p.gap); drawBird(); drawGround(dt); renderHUD(dt);
    if (gameState === "menu") {
      drawTextCentered("Flappy Bird", DESIGN_HEIGHT * 0.30, 36);
      drawTextCentered("[Space]/Chạm: chơi • [P] tạm dừng", DESIGN_HEIGHT * 0.39, 16);
      drawTextCentered(`Kỷ lục: ${best}`, DESIGN_HEIGHT * 0.455, 16);
      drawTextCentered("Mở ⚙️ để cài đặt: tên, skin, API online", DESIGN_HEIGHT * 0.52, 14);
    } else if (gameState === "paused") {
      drawTextCentered("TẠM DỪNG", DESIGN_HEIGHT * 0.40, 34); drawTextCentered("Nhấn [P] để tiếp tục", DESIGN_HEIGHT * 0.50, 18);
    } else if (gameState === "gameover") {
      drawTextCentered("THUA RỒI!", DESIGN_HEIGHT * 0.34, 36, "#b00020");
      drawTextCentered(`Điểm: ${score}  •  Kỷ lục: ${best}`, DESIGN_HEIGHT * 0.43, 18);
      if (apiAvailable) drawTextCentered("Điểm sẽ tự lưu nếu đã có tên trong ⚙️", DESIGN_HEIGHT * 0.50, 14);
      drawTextCentered("[Space]/chạm để chơi lại • [R] chơi lại", DESIGN_HEIGHT * 0.57, 14);
    }
  }

  function loop(ts) {
    if (!lastTimestamp) lastTimestamp = ts; let dt = (ts - lastTimestamp) / 1000; lastTimestamp = ts; dt = Math.min(dt, 1 / 30);
    if (gameState !== "paused") update(dt); render(dt); requestAnimationFrame(loop);
  }

  // UI cài đặt
  const btnSettings = document.getElementById("btnSettings");
  const panel = document.getElementById("panel");
  const nameInput = document.getElementById("nameInput");
  const apiInput = document.getElementById("apiInput");
  const skinSelect = document.getElementById("skinSelect");
  const customSkinRow = document.getElementById("customSkin");
  const bodyColor = document.getElementById("bodyColor");
  const wingColor = document.getElementById("wingColor");
  const beakColor = document.getElementById("beakColor");
  const eyeColor = document.getElementById("eyeColor");
  const btnSave = document.getElementById("btnSave");

  function syncSettingsUI() {
    nameInput.value = playerName;
    apiInput.value = apiBase || "";
    skinSelect.innerHTML = "";
    for (const s of getSkins()) {
      const opt = document.createElement("option"); opt.value = s.key; opt.textContent = s.name; skinSelect.appendChild(opt);
    }
    const skins = getSkins(); if (skinIndex >= skins.length) skinIndex = 0; skinSelect.value = skins[skinIndex].key;
    const c = getStoredCustomSkin(); bodyColor.value = c.body; wingColor.value = c.wing; beakColor.value = c.beak; eyeColor.value = c.eye;
    updateCustomRowVisibility();
  }
  function updateCustomRowVisibility() {
    const isCustom = skinSelect.value === "custom" || getSkins()[skinIndex].key === "custom";
    customSkinRow.hidden = !isCustom;
  }

  btnSettings.addEventListener("click", () => { const open = panel.getAttribute("aria-hidden") === "false"; panel.setAttribute("aria-hidden", open ? "true" : "false"); if (!open) syncSettingsUI(); });
  skinSelect.addEventListener("change", () => {
    const key = skinSelect.value; const skins = getSkins(); const idx = skins.findIndex(s => s.key === key); if (idx >= 0) { skinIndex = idx; localStorage.setItem("flappy_skin", key); }
    updateCustomRowVisibility();
  });
  for (const el of [bodyColor, wingColor, beakColor, eyeColor]) {
    el.addEventListener("input", () => { if (skinSelect.value !== "custom") return; const next = { key: "custom", name: "Custom", body: bodyColor.value, wing: wingColor.value, beak: beakColor.value, eye: eyeColor.value }; setStoredCustomSkin(next); });
  }
  btnSave.addEventListener("click", async () => {
    playerName = String(nameInput.value || "").trim().slice(0, 20);
    localStorage.setItem("flappy_name", playerName);
    const nextApi = String(apiInput.value || "").trim(); if (nextApi && nextApi !== apiBase) { apiBase = nextApi; localStorage.setItem("flappy_api", apiBase); await fetchLeaderboard(); }
    if (skinSelect.value === "custom") { const next = { key: "custom", name: "Custom", body: bodyColor.value, wing: wingColor.value, beak: beakColor.value, eye: eyeColor.value }; setStoredCustomSkin(next); localStorage.setItem("flappy_skin", "custom"); skinIndex = getSkinIndexByKey("custom"); }
    panel.setAttribute("aria-hidden", "true");
  });

  // Khởi chạy
  resetGame(); fetchLeaderboard(); requestAnimationFrame(loop);
})(); 