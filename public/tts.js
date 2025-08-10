// TTS（音声合成）関連の機能
import { log } from './utils.js';
import { startMouth, stopMouth, speaking } from './live2d.js';

// 改善されたTTS（ブラウザ SpeechSynthesis）
export function speak(text, options = {}) {
  if (!window.speechSynthesis) { 
    alert("SpeechSynthesis 未対応"); 
    return; 
  }
  
  // 既存の音声を停止
  window.speechSynthesis.cancel();
  
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  utterance.rate = options.rate || 0.9; // 少しゆっくり
  utterance.pitch = options.pitch || 1.0;
  utterance.volume = options.volume || 1.0;
  
  // 音声開始時の処理
  utterance.onstart = () => {
    startMouth();
    speaking = true;
    
    // 質問文の場合は真剣な表情に
    if (options.isQuestion) {
      window.setExpression("serious");
    }
    
    log(`TTS start: "${text}"`);
  };
  
  // 音声終了時の処理
  utterance.onend = () => {
    stopMouth();
    speaking = false;
    
    // 質問文の場合は通常の表情に戻す
    if (options.isQuestion) {
      setTimeout(() => window.setExpression("neutral"), 1000);
    }
    
    log("TTS end");
  };
  
  // エラー処理
  utterance.onerror = (event) => {
    log(`TTS error: ${event.error}`);
    stopMouth();
    speaking = false;
    window.setExpression("neutral");
  };
  
  window.speechSynthesis.speak(utterance);
}

// 質問文の内容に応じた表情調整
export function adjustExpressionForQuestion(questionText) {
  const text = questionText.toLowerCase();
  
  // 質問文の内容に応じて表情を調整
  if (text.includes("障害") || text.includes("問題") || text.includes("失敗")) {
    window.setExpression("serious");
  } else if (text.includes("成功") || text.includes("達成") || text.includes("喜び")) {
    window.setExpression("happy");
  } else if (text.includes("対立") || text.includes("困難") || text.includes("挑戦")) {
    window.setExpression("determined");
  } else if (text.includes("技術") || text.includes("設計") || text.includes("実装")) {
    window.setExpression("focused");
  } else {
    window.setExpression("neutral");
  }
}

// 採点時の表情調整
export function adjustExpressionForScore(scores) {
  if (!scores || Object.keys(scores).length === 0) return;
  
  // 平均スコアを計算
  const values = Object.values(scores).filter(v => typeof v === 'number');
  if (values.length === 0) return;
  
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  
  // スコアに応じて表情を調整
  if (average >= 4.5) {
    window.setExpression("happy");
    setTimeout(() => window.setExpression("neutral"), 3000);
  } else if (average >= 3.5) {
    window.setExpression("neutral");
  } else if (average >= 2.5) {
    window.setExpression("sad");
    setTimeout(() => window.setExpression("neutral"), 3000);
  } else {
    window.setExpression("surprised");
    setTimeout(() => window.setExpression("neutral"), 3000);
  }
}
