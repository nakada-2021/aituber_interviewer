// TTS（音声合成）関連の機能
import { log, currentLanguage } from './utils.js';
import { startMouth, stopMouth, speaking } from './live2d.js';

// 多言語対応のTTS（ブラウザ SpeechSynthesis）
export function speak(text, options = {}) {
  if (!window.speechSynthesis) { 
    alert("SpeechSynthesis 未対応"); 
    return; 
  }
  
  // 既存の音声を停止
  window.speechSynthesis.cancel();
  
  const utterance = new SpeechSynthesisUtterance(text);
  
  // 現在の言語設定に基づいてTTS言語を設定
  utterance.lang = options.lang || currentLanguage.ttsLang;
  
  // 言語別の音声設定
  const voiceSettings = getVoiceSettings(currentLanguage.code);
  utterance.rate = options.rate || voiceSettings.rate;
  utterance.pitch = options.pitch || voiceSettings.pitch;
  utterance.volume = options.volume || 1.0;
  
  // 音声開始時の処理
  utterance.onstart = () => {
    startMouth();
    speaking = true;
    
    // 質問文の場合は真剣な表情に
    if (options.isQuestion) {
      window.setExpression("serious");
    }
    
    log(`TTS start (${currentLanguage.name}): "${text}"`);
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

// 言語別の音声設定
function getVoiceSettings(langCode) {
  const settings = {
    ja: { rate: 0.9, pitch: 1.0 },
    zh: { rate: 0.8, pitch: 1.1 },
    en: { rate: 0.85, pitch: 1.0 }
  };
  return settings[langCode] || settings.ja;
}

// 質問文の内容に応じた表情調整（多言語対応）
export function adjustExpressionForQuestion(questionText) {
  const text = questionText.toLowerCase();
  
  // 各言語のキーワードで表情を調整
  const keywords = {
    ja: {
      serious: ["障害", "問題", "失敗", "困難", "課題"],
      happy: ["成功", "達成", "喜び", "成果", "解決"],
      determined: ["対立", "困難", "挑戦", "克服", "努力"],
      focused: ["技術", "設計", "実装", "分析", "検討"]
    },
    zh: {
      serious: ["障碍", "问题", "失败", "困难", "课题"],
      happy: ["成功", "达成", "喜悦", "成果", "解决"],
      determined: ["对立", "困难", "挑战", "克服", "努力"],
      focused: ["技术", "设计", "实现", "分析", "考虑"]
    },
    en: {
      serious: ["problem", "issue", "failure", "difficulty", "challenge"],
      happy: ["success", "achievement", "joy", "result", "solution"],
      determined: ["conflict", "difficulty", "challenge", "overcome", "effort"],
      focused: ["technology", "design", "implementation", "analysis", "consideration"]
    }
  };
  
  const currentKeywords = keywords[currentLanguage.code] || keywords.ja;
  
  // キーワードに基づいて表情を設定
  if (currentKeywords.serious.some(keyword => text.includes(keyword))) {
    window.setExpression("serious");
  } else if (currentKeywords.happy.some(keyword => text.includes(keyword))) {
    window.setExpression("happy");
  } else if (currentKeywords.determined.some(keyword => text.includes(keyword))) {
    window.setExpression("determined");
  } else if (currentKeywords.focused.some(keyword => text.includes(keyword))) {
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
