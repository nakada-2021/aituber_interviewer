// メインアプリケーション
import { log, updateStatus, restoreLanguage } from './utils.js';
import { connectWebSocket } from './websocket.js';
import { initLive2D } from './live2d.js';
import { startRec, stopRec } from './recording.js';
import './ui.js'; // UIイベントハンドラをロード

// 初期化処理
async function initialize() {
  try {
    log("Initializing application...");
    updateStatus("初期化中...", "info");

    // 保存された言語設定を復元
    restoreLanguage();
    
    await initLive2D();
    connectWebSocket();

    log("Application initialized successfully");
    updateStatus("初期化完了", "success");

  } catch (error) {
    log(`Initialization failed: ${error.message}`);
    updateStatus("初期化失敗", "error");
  }
}

// 録画制御ボタンのイベントハンドラをグローバルに公開
window.startRecording = function() { startRec(); };
window.stopRecording = function() { stopRec(); };

// アプリケーション開始
document.addEventListener('DOMContentLoaded', initialize);
