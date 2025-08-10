// UI制御関連の機能
import { log } from './utils.js';
import { speak, adjustExpressionForQuestion } from './tts.js';

// テスト用質問文読み上げ機能
window.testQuestion = function(questionText) {
  log(`Testing question: ${questionText}`);
  
  // 質問文の内容に応じて表情を調整
  adjustExpressionForQuestion(questionText);
  
  // 質問文として読み上げ
  speak(questionText, { 
    isQuestion: true, 
    rate: 0.85, // 質問文は少しゆっくり
    pitch: 1.05 // 少し高めの声
  });
};

// UIボタンのイベントハンドラ
document.addEventListener('DOMContentLoaded', () => {
  // 質問要求ボタン
  document.getElementById("btnAsk").onclick = async () => {
    try {
      const response = await fetch("/events/ask-next", { method: "POST" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      log("Next question requested successfully");
    } catch (error) {
      log(`Failed to request next question: ${error.message}`);
    }
  };

  // 手動読み上げボタン
  document.getElementById("btnSpeak").onclick = async () => {
    try {
      const text = document.getElementById("inputText").value.trim();
      if (!text) {
        log("No text provided for speech");
        return;
      }
      const response = await fetch("/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      log("Speech request sent successfully");
    } catch (error) {
      log(`Failed to send speech request: ${error.message}`);
    }
  };

  // 採点ボタン
  document.getElementById("btnScore").onclick = async () => {
    try {
      const scores = document.getElementById("scoreJson").value.trim();
      let obj = {};
      try {
        obj = JSON.parse(scores || "{}");
      } catch (parseError) {
        log(`Invalid JSON format: ${parseError.message}`);
        return;
      }
      const response = await fetch("/events/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scores: obj, notes: "mock notes" })
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      log("Score submitted successfully");
    } catch (error) {
      log(`Failed to submit score: ${error.message}`);
    }
  };

  // 録画ボタン
  document.getElementById("btnStartRec").onclick = () => {
    window.startRecording();
  };
  
  document.getElementById("btnStopRec").onclick = () => {
    window.stopRecording();
  };
});

// ページ離脱時のクリーンアップ
window.addEventListener("beforeunload", () => {
  // タイマーのクリーンアップ
  if (window.mouthTimer) clearInterval(window.mouthTimer);
  if (window.blinkTimer) clearInterval(window.blinkTimer);
  if (window.expressionTimer) clearInterval(window.expressionTimer);
  
  // 音声合成の停止
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  
  // サマリーの保存（任意）
  try {
    const payload = {
      endedAt: new Date().toISOString(),
      meta: { candidateId: "mock-123" },
      summary: {
        scores: { tech_fit: 4, teamwork: 5 },
        notes: "mock summary"
      }
    };
    
    // 非同期でサマリーを保存（ページ離脱時なので結果は確認できない）
    fetch("/summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).catch(() => {}); // エラーは無視
    
    log("Summary saved and timers cleaned up");
  } catch (error) {
    log(`Failed to save summary: ${error.message}`);
  }
});
