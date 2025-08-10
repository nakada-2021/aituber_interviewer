// WebSocket関連の機能
import { log, updateStatus } from './utils.js';
import { speak, adjustExpressionForQuestion, adjustExpressionForScore } from './tts.js';

// WebSocket接続
let ws = null;
const ctxEl = document.getElementById("ctx");

// WebSocket接続管理
export function connectWebSocket() {
  try {
    ws = new WebSocket(`ws://${location.host}`);
    
    ws.onopen = () => {
      log("WebSocket connected");
      updateStatus("WebSocket接続済み", "success");
    };
    
    ws.onclose = () => {
      log("WebSocket disconnected, attempting to reconnect...");
      updateStatus("WebSocket切断、再接続中...", "warning");
      setTimeout(connectWebSocket, 3000);
    };
    
    ws.onerror = (error) => {
      log(`WebSocket error: ${error.message || "Unknown error"}`);
      updateStatus("WebSocketエラー", "error");
    };
    
    ws.onmessage = handleWebSocketMessage;
  } catch (error) {
    log(`WebSocket connection failed: ${error.message}`);
    setTimeout(connectWebSocket, 5000);
  }
}

// WebSocketメッセージハンドラ
function handleWebSocketMessage(ev) {
  try {
    const m = JSON.parse(ev.data);
    if(m.type === "speak"){
      log("/speak → " + m.text);
      speak(m.text, { isQuestion: false });
    } else if(m.type === "question"){
      log(`/ask-next → ${m.item.text}`);
      
      // 質問文の場合は真剣な表情で読み上げ
      speak(m.item.text, { 
        isQuestion: true, 
        rate: 0.85, // 質問文は少しゆっくり
        pitch: 1.05 // 少し高めの声
      });
      
      // コンテキスト表示
      ctxEl.innerText = (m.context || []).join("\n");
      
      // 質問文の内容に応じて表情を調整
      adjustExpressionForQuestion(m.item.text);
      
    } else if(m.type === "score"){
      log("/score → " + JSON.stringify(m.scores) + (m.notes? `\nnotes: ${m.notes}`: ""));
      
      // 採点時は評価に応じた表情
      adjustExpressionForScore(m.scores);
    }
  } catch (error) {
    log(`Failed to parse WebSocket message: ${error.message}`);
  }
}

// WebSocketインスタンスを外部から取得可能にする
export function getWebSocket() {
  return ws;
}
