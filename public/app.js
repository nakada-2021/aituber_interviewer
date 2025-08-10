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
