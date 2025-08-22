const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const DATA_DIR = __dirname;
const SCORES_PATH = path.join(DATA_DIR, 'scores.json');

function readScores() {
  try {
    const raw = fs.readFileSync(SCORES_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (e) {
    return [];
  }
}

function writeScores(scores) {
  try {
    fs.writeFileSync(SCORES_PATH, JSON.stringify(scores, null, 2), 'utf8');
  } catch (e) {
    console.error('Write scores error:', e);
  }
}

function sanitizeName(name) {
  if (typeof name !== 'string') return 'Player';
  let n = name.trim();
  n = n.replace(/[\n\r\t]/g, ' ').slice(0, 20);
  if (!n) n = 'Player';
  return n;
}

app.get('/api/score', (req, res) => {
  const scores = readScores();
  scores.sort((a, b) => b.score - a.score || (a.date || 0) - (b.date || 0));
  res.json({ ok: true, top: scores.slice(0, 10) });
});

app.post('/api/score', (req, res) => {
  const { name, score } = req.body || {};
  const s = Number(score);
  if (!Number.isFinite(s) || s < 0) return res.status(400).json({ ok: false, error: 'invalid_score' });
  const safeName = sanitizeName(name);
  const scores = readScores();
  scores.push({ name: safeName, score: s, date: Date.now() });
  // Chỉ giữ top 100 để file nhỏ
  scores.sort((a, b) => b.score - a.score || (a.date || 0) - (b.date || 0));
  const limited = scores.slice(0, 100);
  writeScores(limited);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Leaderboard API đang chạy tại http://localhost:${PORT}`);
}); 