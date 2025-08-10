// メインアプリケーション
import { log, updateStatus } from './utils.js';
import { connectWebSocket } from './websocket.js';
import { initLive2D } from './live2d.js';
import { startRec, stopRec } from './recording.js';
import './ui.js';

// 初期化処理
async function initialize() {
  try {
    log("Initializing application...");
    updateStatus("初期化中...", "info");
    
    // Live2D初期化
    await initLive2D();
    
    // WebSocket接続
    connectWebSocket();
    
    log("Application initialized successfully");
    updateStatus("初期化完了", "success");
    
  } catch (error) {
    log(`Initialization failed: ${error.message}`);
    updateStatus("初期化失敗", "error");
  }
}

// 録画制御ボタンのイベントハンドラ
window.startRecording = function() {
  startRec();
};

window.stopRecording = function() {
  stopRec();
};

// アプリケーション開始
document.addEventListener('DOMContentLoaded', initialize);
