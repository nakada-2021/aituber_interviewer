import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import fs from "fs";
import path from "path";
import open from "open";

// ログ関数
function log(message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

const app = express();
app.use(express.json());
app.use(express.static("public"));

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

// --- In-memory state ---
let questionIdx = 0;
let questions = [];
let docs = "";

// データファイルの読み込み
try {
  questions = JSON.parse(fs.readFileSync("data/questions.json", "utf-8"));
  docs = fs.readFileSync("data/docs.md", "utf-8");
  log(`Loaded ${questions.length} questions and ${docs.split('\n').length} document lines`);
} catch (error) {
  log(`Error loading data files: ${error.message}`);
  // フォールバックデータ
  questions = [
    {
      "id": "fallback",
      "text": "システムエラーが発生しました。データファイルを確認してください。",
      "hint": "エラー, システム"
    }
  ];
  docs = "# システムエラー\nデータファイルの読み込みに失敗しました。";
}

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
  let sentCount = 0;
  for (const c of wss.clients) {
    if (c.readyState === 1) {
      try {
        c.send(msg);
        sentCount++;
      } catch (error) {
        log(`WebSocket send error: ${error.message}`);
      }
    }
  }
  log(`Broadcasted to ${sentCount} clients: ${obj.type}`);
}

// --- API ---
// 手動読み上げ
app.post("/speak", (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text) {
      log("POST /speak: No text provided");
      return res.status(400).json({ error: "no text" });
    }
    log(`POST /speak: "${text}"`);
    broadcast({ type: "speak", text });
    res.json({ ok: true });
  } catch (error) {
    log(`POST /speak error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// 疑似 Slack Slash: /ask-next （次の質問）
app.post("/events/ask-next", (req, res) => {
  try {
    const item = questions[questionIdx % questions.length];
    questionIdx++;
    const context = pseudoRAG(item.hint || item.text);
    log(`POST /events/ask-next: Question ${questionIdx} - "${item.text}"`);
    broadcast({ type: "question", item, context });
    res.json({ ok: true, item, context });
  } catch (error) {
    log(`POST /events/ask-next error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// 疑似 Slack Slash: /score （採点を付与）
app.post("/events/score", (req, res) => {
  try {
    const { scores, notes } = req.body || {};
    log(`POST /events/score: ${JSON.stringify(scores)} - ${notes || "no notes"}`);
    broadcast({ type: "score", scores: scores || {}, notes: notes || "" });
    res.json({ ok: true });
  } catch (error) {
    log(`POST /events/score error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// セッション終了→JSONレポートを生成（A4相当の要約はクライアント側で作ってPOSTしてくる想定）
app.post("/summary", (req, res) => {
  try {
    const payload = req.body || {};
    const out = `out_summary_${Date.now()}.json`;
    fs.writeFileSync(out, JSON.stringify(payload, null, 2), "utf-8");
    log(`POST /summary: Saved to ${out}`);
    res.json({ ok: true, saved: out });
  } catch (error) {
    log(`POST /summary error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// WebSocket接続管理
wss.on("connection", (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  log(`WebSocket connected from ${clientIp}`);
  
  ws.on("close", () => {
    log(`WebSocket disconnected from ${clientIp}`);
  });
  
  ws.on("error", (error) => {
    log(`WebSocket error from ${clientIp}: ${error.message}`);
  });
});

const PORT = 5173;
httpServer.listen(PORT, async () => {
  log(`Server started on http://localhost:${PORT}`);
  log(`WebSocket server ready`);
  try { 
    await open(`http://localhost:${PORT}`); 
    log("Browser opened automatically");
  } catch (error) {
    log(`Failed to open browser: ${error.message}`);
  }
});
