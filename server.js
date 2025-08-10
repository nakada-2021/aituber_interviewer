import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import fs from "fs";
import path from "path";
import open from "open";

const app = express();
app.use(express.json());
app.use(express.static("public"));

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

// --- In-memory state ---
let questionIdx = 0;
const questions = JSON.parse(fs.readFileSync("data/questions.json", "utf-8"));
const docs = fs.readFileSync("data/docs.md", "utf-8");

// --- Tiny pseudo-RAG (キーワード一致で抜粋) ---
function pseudoRAG(query) {
  const lines = docs.split("\n");
  const q = query.toLowerCase();
  const scored = lines.map((l, i) => ({ i, l, s: (l.toLowerCase().includes(q) ? 3 : 0) + (l.length < 160 ? 1 : 0) }));
  return scored.filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map(x => `L${x.i+1}: ${x.l}`);
}

// --- WebSocket broadcast helper ---
function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const c of wss.clients) {
    if (c.readyState === 1) c.send(msg);
  }
}

// --- API ---
// 手動読み上げ
app.post("/speak", (req, res) => {
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: "no text" });
  broadcast({ type: "speak", text });
  res.json({ ok: true });
});

// 疑似 Slack Slash: /ask-next （次の質問）
app.post("/events/ask-next", (req, res) => {
  const item = questions[questionIdx % questions.length];
  questionIdx++;
  const context = pseudoRAG(item.hint || item.text);
  broadcast({ type: "question", item, context });
  res.json({ ok: true, item, context });
});

// 疑似 Slack Slash: /score （採点を付与）
app.post("/events/score", (req, res) => {
  const { scores, notes } = req.body || {};
  broadcast({ type: "score", scores: scores || {}, notes: notes || "" });
  res.json({ ok: true });
});

// セッション終了→JSONレポートを生成（A4相当の要約はクライアント側で作ってPOSTしてくる想定）
app.post("/summary", (req, res) => {
  const payload = req.body || {};
  const out = `out_summary_${Date.now()}.json`;
  fs.writeFileSync(out, JSON.stringify(payload, null, 2), "utf-8");
  res.json({ ok: true, saved: out });
});

const PORT = 5173;
httpServer.listen(PORT, async () => {
  console.log(`Server on http://localhost:${PORT}`);
  try { await open(`http://localhost:${PORT}`); } catch {}
});
