# Live2D Interview Mock — RAG + Slack-like UI + Recording (Minimal)

> シンプルに **1コマンドで起動**できるモックです。実運用ではTTS/APIや認証などを差し替えてください。

## 構成
```
./
├─ package.json
├─ server.js            # Express + WebSocket（/speak, /events, 疑似RAG）
├─ config/
│   └─ llm-config.json # LLM設定（プロバイダー、モデル、プロンプト）
├─ src/
│   └─ llm/
│       └─ llm-manager.js # LLM管理（環境変数ベース）
├─ data/
│   ├─ docs.md          # RAG用ダミー社内ドキュメント
│   ├─ questions_ja.json # 日本語面接台本
│   ├─ questions_zh.json # 中国語面接台本
│   └─ questions_en.json # 英語面接台本
└─ public/
    ├─ index.html       # Live2D + UI
    └─ app.js           # フロントロジック（TTS, Live2D, 録画）
```

## 使い方

### 1. 依存インストール
```bash
npm i
```

### 2. 環境変数設定（オプション）
LLMプロバイダーとモデルを環境変数で指定できます：

```bash
# Ollamaを使用する場合（デフォルト）
export LLM_PROVIDER=ollama
export LLM_MODEL=llama2:7b

# OpenAIを使用する場合
export LLM_PROVIDER=openai
export LLM_MODEL=gpt-3.5-turbo
# export OPENAI_API_KEY=your_api_key_here

# Anthropicを使用する場合
export LLM_PROVIDER=anthropic
export LLM_MODEL=claude-3-sonnet-20240229
# export ANTHROPIC_API_KEY=your_api_key_here

# Google Geminiを使用する場合
export LLM_PROVIDER=google
export LLM_MODEL=gemini-pro
# export GOOGLE_API_KEY=your_api_key_here
```

### 3. 起動
```bash
npm run dev
```

### 4. ブラウザで http://localhost:5173 を開く

---

## package.json
```json
{
  "name": "live2d-interview-mock",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node server.js"
  },
  "dependencies": {
    "express": "^4.19.2",
    "ws": "^8.18.0",
    "open": "^10.1.0"
  }
}
```

---

## server.js
```js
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
```

---

## data/docs.md（ダミー社内ドキュメント）
```md
# 開発スタック方針
- バックエンド: Go 1.22 / Clean Architecture / GORM / MySQL 8
- フロント: Vue 3 + Vite + TypeScript / Pinia / Vuetify
- インフラ: AWS (ECS Fargate, RDS, ElastiCache, OpenSearch)
- CI/CD: GitHub Actions / Terraform / OPA / Trivy

# 価値観（行動指標）
- オーナーシップ: Issueを自ら立て、合意形成→着地まで主導
- 顧客中心: 運用負荷/顧客影響を優先して技術判断
- 学習共有: 失敗学習を週1ナレッジに記録（KPT）

# 面接ガイド（禁止）
- 年齢、家族構成、出身、宗教、健康などの属性質問は禁止。
- 候補者の私生活・政治信条に関連する質問は禁止。

# 給与レンジ
- SRE / Backend SE: 8M - 12M JPY（スキルと責務に応じて）
```

---

## data/questions.json（面接台本・例）
```json
[
  {
    "id": "q1",
    "text": "直近6ヶ月の障害対応で、あなたが主導した事例をSTARで教えてください。",
    "hint": "障害対応, ロールバック, 影響範囲"
  },
  {
    "id": "q2",
    "text": "Goでの並行処理設計の方針と、DB接続プール設定の考え方を説明してください。",
    "hint": "Go 並行処理, 接続プール"
  },
  {
    "id": "q3",
    "text": "レビューで対立が起きた時の具体的な言動と、合意形成までのプロセスを教えてください。",
    "hint": "合意形成, レビュー, オーナーシップ"
  }
]
```

---

## public/index.html
```html
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Live2D Interview Mock</title>
  <style>
    body { margin:0; font-family: ui-sans-serif, system-ui; background:#0b1020; color:#f3f5ff; }
    header { padding:12px 16px; background:#121735; position:sticky; top:0; z-index:10; }
    .wrap { display:grid; grid-template-columns: 3fr 2fr; gap:12px; padding:12px; height: calc(100vh - 56px); }
    .panel { background:#121735; border:1px solid #202750; border-radius:12px; padding:12px; overflow:auto; }
    .row { display:flex; gap:8px; align-items:center; margin:8px 0; }
    button { background:#2a5fff; color:white; border:none; padding:8px 12px; border-radius:8px; cursor:pointer; }
    button.secondary { background:#233; }
    textarea, input { width:100%; background:#0e1328; color:#dfe6ff; border:1px solid #243058; border-radius:8px; padding:8px; }
    .live2d { width:100%; height:100%; background:#0a0f24; display:flex; align-items:center; justify-content:center; position:relative; }
    canvas { border-radius:12px; }
    .ctx { font-size:12px; color:#a7b1d6; white-space:pre-wrap; }
    .logs { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:12px; }
    .rec { position:absolute; top:10px; left:10px; padding:2px 6px; border-radius:6px; background:#a00; color:#fff; display:none; }
  </style>
  <!-- CDN: Pixi + pixi-live2d-display v4 -->
  <script src="https://unpkg.com/pixi.js@7/dist/pixi.min.js"></script>
  <script src="https://unpkg.com/pixi-live2d-display@4"></script>
</head>
<body>
  <header>
    <strong>Live2D Interview Mock</strong>
  </header>
  <div class="wrap">
    <div class="panel live2d">
      <div class="rec" id="recBadge">● REC</div>
      <div id="stage"></div>
    </div>
    <div class="panel">
      <div class="row">
        <button id="btnAsk">/ask-next</button>
        <button class="secondary" id="btnSpeak">/speak</button>
        <input id="inputText" placeholder="手動で読み上げるテキスト" />
      </div>
      <div class="row">
        <input id="scoreJson" placeholder='{"tech_fit":4, "teamwork":5}' />
        <button id="btnScore">/score</button>
      </div>
      <div class="row">
        <button id="btnStartRec">録画開始</button>
        <button class="secondary" id="btnStopRec">録画停止</button>
      </div>
      <h4>質問のコンテキスト（疑似RAG）</h4>
      <div class="ctx" id="ctx"></div>
      <h4>ログ</h4>
      <div class="logs" id="logs"></div>
    </div>
  </div>
  <script type="module" src="./app.js"></script>
</body>
</html>
```

---

## public/app.js
```js
// WebSocket
const ws = new WebSocket(`ws://${location.host}`);
const logs = document.getElementById("logs");
const ctxEl = document.getElementById("ctx");
function log(s){ logs.innerText = `[${new Date().toLocaleTimeString()}] ${s}\n` + logs.innerText; }

// Live2D（pixi-live2d-display）
let app, model, mouthTimer=null, speaking=false;
(async function initLive2D(){
  const view = document.getElementById("stage");
  app = new PIXI.Application({ width: view.clientWidth, height: view.clientHeight, backgroundAlpha:0, antialias:true, resolution:window.devicePixelRatio });
  view.appendChild(app.view);
  // ★サンプルモデル（任意のLive2D .model3.jsonに差し替え）
  // 例として public に model ディレクトリを置いて: /model/haru/haru.model3.json
  const modelURL = "/model/haru/haru.model3.json"; // ←自前モデルに変更してください
  try {
    model = await PIXI.live2d.Live2DModel.from(modelURL);
    model.scale.set(0.35);
    model.position.set(app.view.width*0.55, app.view.height*0.95);
    model.anchor.set(0.5, 1.0);
    app.stage.addChild(model);
    log("Live2D model loaded.");
  } catch(e){
    log("Live2D load failed: " + e.message);
  }

  window.addEventListener("resize", () => {
    app.renderer.resize(view.clientWidth, view.clientHeight);
    if(model){ model.position.set(app.view.width*0.55, app.view.height*0.95); }
  });
})();

// 超簡易TTS（ブラウザ SpeechSynthesis）
function speak(text){
  if(!window.speechSynthesis){ alert("SpeechSynthesis 未対応"); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = 1.0; u.pitch = 1.0; u.volume = 1.0;
  u.onstart = ()=>{ startMouth(); speaking=true; log("TTS start"); };
  u.onend = ()=>{ stopMouth(); speaking=false; log("TTS end"); };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// 口パク（疑似：喋っている間、正弦波でParamMouthOpenYを動かす）
function startMouth(){
  if(!model) return;
  const start = performance.now();
  mouthTimer = setInterval(()=>{
    const t = (performance.now()-start)/1000;
    const v = (Math.sin(t*8)+1)/2; // 0..1
    model.internalModel.coreModel.setParameterValueById("ParamMouthOpenY", v);
  }, 16);
}
function stopMouth(){
  if(mouthTimer){ clearInterval(mouthTimer); mouthTimer=null; }
  if(model){ model.internalModel.coreModel.setParameterValueById("ParamMouthOpenY", 0); }
}

// 録画（Canvas + Mic? → モックではCanvasのみ録画）
let mediaRecorder, chunks=[];
const recBadge = document.getElementById("recBadge");
async function startRec(){
  const stream = app.view.captureStream(60);
  mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  chunks = [];
  mediaRecorder.ondataavailable = (e)=>{ if(e.data.size>0) chunks.push(e.data); };
  mediaRecorder.onstop = ()=>{
    const blob = new Blob(chunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `interview_${Date.now()}.webm`; a.click();
    URL.revokeObjectURL(url);
  };
  mediaRecorder.start();
  recBadge.style.display = "inline-block";
  log("REC start");
}
function stopRec(){
  if(mediaRecorder && mediaRecorder.state !== "inactive"){ mediaRecorder.stop(); }
  recBadge.style.display = "none";
  log("REC stop");
}

// WebSocketハンドラ
ws.onmessage = (ev)=>{
  const m = JSON.parse(ev.data);
  if(m.type === "speak"){
    log("/speak → " + m.text);
    speak(m.text);
  } else if(m.type === "question"){
    log(`/ask-next → ${m.item.text}`);
    speak(m.item.text);
    ctxEl.innerText = (m.context || []).join("\n");
  } else if(m.type === "score"){
    log("/score → " + JSON.stringify(m.scores) + (m.notes? `\nnotes: ${m.notes}`: ""));
  }
};

// UIボタン
document.getElementById("btnAsk").onclick = async ()=>{
  await fetch("/events/ask-next", { method:"POST" });
};

document.getElementById("btnSpeak").onclick = async ()=>{
  const text = document.getElementById("inputText").value.trim();
  if(!text) return;
  await fetch("/speak", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ text }) });
};

document.getElementById("btnScore").onclick = async ()=>{
  const scores = document.getElementById("scoreJson").value.trim();
  let obj = {};
  try { obj = JSON.parse(scores || "{}"); } catch {}
  await fetch("/events/score", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ scores: obj, notes: "mock notes" }) });
};

// 録画ボタン
document.getElementById("btnStartRec").onclick = startRec;
(document.getElementById("btnStopRec").onclick = stopRec);

// 終了時：ダミーのサマリJSONを生成して保存（任意）
window.addEventListener("beforeunload", async ()=>{
  const payload = { endedAt: new Date().toISOString(), meta: { candidateId: "mock-123" }, summary: { scores: { tech_fit:4, teamwork:5 }, notes: "mock summary" } };
  await fetch("/summary", { method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(payload) });
});
```

---

## 補足と差し替えポイント
- **TTS**：モックは `SpeechSynthesis`。実運用は **Azure/Polly/ElevenLabs** に差し替え、WebAudioで`<audio>`ストリームを `canvasStream + audioStream` に合成して録画へ。
- **録音（音声込み）**：
  ```js
  // 実運用例（概念）：
  const canvasStream = app.view.captureStream(60);
  const audioCtx = new AudioContext();
  const src = audioCtx.createMediaElementSource(audioEl); // TTS音声
  const dest = audioCtx.createMediaStreamDestination();
  src.connect(dest); src.connect(audioCtx.destination);
  const mixed = new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  new MediaRecorder(mixed, { mimeType:"video/webm" });
  ```
- **Live2Dモデル**：`public/model/haru/haru.model3.json` を自前アセットに差し替え。
- **RAG**：`pseudoRAG()` はダミーです。LangChain/LlamaIndex + e5/bge埋め込みに置換してください。
- **Slashコマンド**：`/events/ask-next` と `/events/score` が疑似。Slackに繋ぐ場合は**署名検証**と**Slash登録**を追加。

---

## 次ステップ（実用化）
1) TTSをAzureに切替（SSML + viseme）→ 口形をvisemeで制御。
2) ドキュメント索引：FAISS/Milvusに`docs/`を投入、RAG回答を質問生成にフィード。
3) サーバサイド録画：LiveKit Egressで自動保存（S3）。
4) 学習：ログから SFT→DPO を夜間バッチ（Axolotl/TRL）。
