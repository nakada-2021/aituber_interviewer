// UI制御関連の機能
import { log, currentLanguage, LANGUAGES, setLanguage, detectLanguage, generateAIPrompt } from './utils.js';
import { speak, adjustExpressionForQuestion } from './tts.js';

// LLMプロバイダー管理
let currentLLMProvider = 'local';
let llmProviders = {};

// LLMプロバイダー情報を取得
async function fetchLLMProviders() {
  try {
    const response = await fetch('/api/llm/providers');
    if (response.ok) {
      const data = await response.json();
      llmProviders = data.providers;
      updateLLMProviderUI();
    }
  } catch (error) {
    log(`LLMプロバイダー情報の取得に失敗: ${error.message}`);
  }
}

// LLMプロバイダーを変更
async function changeLLMProvider(providerKey) {
  try {
    const response = await fetch('/api/llm/provider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: providerKey })
    });
    
    if (response.ok) {
      const data = await response.json();
      currentLLMProvider = providerKey;
      log(`LLMプロバイダーを変更: ${data.providerInfo.name}`);
      updateLLMProviderUI();
    }
  } catch (error) {
    log(`LLMプロバイダーの変更に失敗: ${error.message}`);
  }
}

// LLMプロバイダーUIを更新
function updateLLMProviderUI() {
  const container = document.getElementById('llmProviderSelector');
  if (!container) return;
  
  container.innerHTML = '';
  
  Object.entries(llmProviders).forEach(([key, provider]) => {
    const button = document.createElement('button');
    button.className = `llm-provider-btn ${provider.isCurrent ? 'active' : ''}`;
    button.onclick = () => changeLLMProvider(key);
    
    const statusIcon = provider.available ? '🟢' : '🔴';
    const currentIcon = provider.isCurrent ? '⭐' : '';
    
    button.innerHTML = `
      ${statusIcon} ${provider.name} ${currentIcon}
      <br><small>${provider.type}</small>
    `;
    
    container.appendChild(button);
  });
}

// LLMステータスを更新
async function updateLLMStatus() {
  try {
    const response = await fetch('/api/llm/status');
    if (response.ok) {
      const data = await response.json();
      const statusElement = document.getElementById('llmStatus');
      if (statusElement && data.currentProvider) {
        statusElement.innerHTML = `
          <strong>現在のLLM:</strong> ${data.currentProvider.name} (${data.currentProvider.type})
        `;
      }
    }
  } catch (error) {
    log(`LLMステータスの更新に失敗: ${error.message}`);
  }
}

// 多言語対応のテスト質問文
const TEST_QUESTIONS = {
  ja: {
    tech: "技術的な課題にどのように取り組みましたか？",
    team: "チームでの対立をどのように解決しましたか？",
    success: "プロジェクトの成功体験を教えてください"
  },
  zh: {
    tech: "您是如何应对技术挑战的？",
    team: "您是如何解决团队冲突的？",
    success: "请分享项目成功的经验"
  },
  en: {
    tech: "How did you approach technical challenges?",
    team: "How did you resolve team conflicts?",
    success: "Please share your project success experience"
  }
};

// 多言語対応のUIテキスト
const UI_TEXTS = {
  ja: {
    inputPlaceholder: "手動で読み上げるテキスト（日本語・中国語・英語対応）",
    scorePlaceholder: '{"tech_fit":4, "teamwork":5}',
    techBtn: "🔧 技術質問",
    teamBtn: "👥 チーム質問",
    successBtn: "🎉 成功質問",
    languageDetected: "言語検出: ",
    aiProcessing: "AI処理中...",
    aiResponse: "AI応答: ",
    noTextError: "テキストが入力されていません",
    requestSent: "リクエスト送信完了",
    requestFailed: "リクエスト失敗: ",
    scoreSubmitted: "採点送信完了",
    scoreFailed: "採点送信失敗: ",
    questionRequested: "次の質問を要求しました",
    questionFailed: "質問要求失敗: "
  },
  zh: {
    inputPlaceholder: "手动朗读文本（支持日语・中文・英语）",
    scorePlaceholder: '{"tech_fit":4, "teamwork":5}',
    techBtn: "🔧 技术问题",
    teamBtn: "👥 团队问题",
    successBtn: "🎉 成功经验",
    languageDetected: "语言检测: ",
    aiProcessing: "AI处理中...",
    aiResponse: "AI回复: ",
    noTextError: "未输入文本",
    requestSent: "请求发送完成",
    requestFailed: "请求失败: ",
    scoreSubmitted: "评分提交完成",
    scoreFailed: "评分提交失败: ",
    questionRequested: "已请求下一个问题",
    questionFailed: "问题请求失败: "
  },
  en: {
    inputPlaceholder: "Text to read aloud manually (Supports Japanese, Chinese, English)",
    scorePlaceholder: '{"tech_fit":4, "teamwork":5}',
    techBtn: "🔧 Tech Question",
    teamBtn: "👥 Team Question",
    successBtn: "🎉 Success Story",
    languageDetected: "Language detected: ",
    aiProcessing: "AI processing...",
    aiResponse: "AI response: ",
    noTextError: "No text provided",
    requestSent: "Request sent successfully",
    requestFailed: "Request failed: ",
    scoreSubmitted: "Score submitted successfully",
    scoreFailed: "Score submission failed: ",
    questionRequested: "Next question requested",
    questionFailed: "Question request failed: "
  }
};

// テスト用質問文読み上げ機能（多言語対応）
window.testQuestion = function(questionType) {
  const questions = TEST_QUESTIONS[currentLanguage.code] || TEST_QUESTIONS.ja;
  const questionText = questions[questionType] || questions.tech;
  
  log(`Testing question (${currentLanguage.name}): ${questionText}`);
  
  // 質問文の内容に応じて表情を調整
  adjustExpressionForQuestion(questionText);
  
  // 質問文として読み上げ
  speak(questionText, { 
    isQuestion: true, 
    rate: 0.85, // 質問文は少しゆっくり
    pitch: 1.05 // 少し高めの声
  });
};

// 言語切り替え機能
window.switchLanguage = function(langCode) {
  setLanguage(langCode);
  
  // 言語切り替え後にサンプルテキストを更新
  updateSampleTexts();
};

// サンプルテキストの更新
function updateSampleTexts() {
  const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
  
  // プレースホルダーテキストを更新
  const inputText = document.getElementById("inputText");
  const scoreJson = document.getElementById("scoreJson");
  if (inputText) inputText.placeholder = texts.inputPlaceholder;
  if (scoreJson) scoreJson.placeholder = texts.scorePlaceholder;
  
  // ボタンテキストを更新
  const techBtn = document.querySelector('[data-test="tech"]');
  const teamBtn = document.querySelector('[data-test="team"]');
  const successBtn = document.querySelector('[data-test="success"]');
  
  if (techBtn) techBtn.textContent = texts.techBtn;
  if (teamBtn) teamBtn.textContent = texts.teamBtn;
  if (successBtn) successBtn.textContent = texts.successBtn;
}

// 言語検出結果の表示
function showLanguageDetection(text) {
  const detectedLang = detectLanguage(text);
  const langNames = { ja: '日本語', zh: '中文', en: 'English' };
  const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
  
  log(`${texts.languageDetected}${langNames[detectedLang]} (${detectedLang})`);
  return detectedLang;
}

// AIリクエスト処理
async function processAIRequest(text, detectedLang) {
  const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
  
  try {
    // AI処理中の表示
    log(texts.aiProcessing);
    
    const response = await fetch("/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        text, 
        language: detectedLang,
        aiRequest: true 
      })
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const result = await response.json();
    log(`${texts.aiResponse}${result.aiResponse || '処理完了'}`);
    
    return result;
  } catch (error) {
    log(`${texts.requestFailed}${error.message}`);
    throw error;
  }
}

// UIボタンのイベントハンドラ
document.addEventListener('DOMContentLoaded', () => {
  // 質問要求ボタン
  document.getElementById("btnAsk").onclick = async () => {
    try {
      const response = await fetch("/events/ask-next", { method: "POST" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(texts.questionRequested);
    } catch (error) {
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(`${texts.questionFailed}${error.message}`);
    }
  };

  // 手動読み上げボタン（AI処理対応）
  document.getElementById("btnSpeak").onclick = async () => {
    try {
      const text = document.getElementById("inputText").value.trim();
      if (!text) {
        const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
        log(texts.noTextError);
        return;
      }
      
      // 言語検出と表示
      const detectedLang = showLanguageDetection(text);
      
      // AIリクエスト処理
      await processAIRequest(text, detectedLang);
      
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(texts.requestSent);
    } catch (error) {
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(`${texts.requestFailed}${error.message}`);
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
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(texts.scoreSubmitted);
    } catch (error) {
      const texts = UI_TEXTS[currentLanguage.code] || UI_TEXTS.ja;
      log(`${texts.scoreFailed}${error.message}`);
    }
  };

  // 録画ボタン
  document.getElementById("btnStartRec").onclick = () => {
    window.startRecording();
  };
  
  document.getElementById("btnStopRec").onclick = () => {
    window.stopRecording();
  };
  
  // 初期化時にサンプルテキストを更新
  updateSampleTexts();
  
  // LLMプロバイダー情報を読み込み
  fetchLLMProviders();
  updateLLMStatus();
  
  // LLMステータスを定期的に更新
  setInterval(updateLLMStatus, 30000); // 30秒ごとに更新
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
