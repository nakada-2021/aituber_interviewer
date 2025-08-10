// ユーティリティ関数
export const logs = document.getElementById("logs");
export const statusBadge = document.getElementById("statusBadge");

// 言語設定
export const LANGUAGES = {
  JA: { code: 'ja', name: '日本語', flag: '🇯🇵', ttsLang: 'ja-JP' },
  ZH: { code: 'zh', name: '中文', flag: '🇨🇳', ttsLang: 'zh-CN' },
  EN: { code: 'en', name: 'English', flag: '🇺🇸', ttsLang: 'en-US' }
};

export let currentLanguage = LANGUAGES.JA;

// 言語検出機能
export function detectLanguage(text) {
  if (!text || text.trim().length === 0) return 'ja';
  
  const japaneseChars = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/;
  const chineseChars = /[\u4E00-\u9FAF]/;
  const englishChars = /[a-zA-Z]/;
  
  let jpCount = 0, zhCount = 0, enCount = 0;
  
  for (let char of text) {
    if (japaneseChars.test(char)) jpCount++;
    else if (chineseChars.test(char)) zhCount++;
    else if (englishChars.test(char)) enCount++;
  }
  
  if (jpCount > 0) return 'ja';
  if (zhCount > 0) return 'zh';
  if (enCount > 0) return 'en';
  
  return 'ja'; // デフォルト
}

// AIリクエスト用の多言語プロンプト生成
export function generateAIPrompt(text, detectedLang) {
  const prompts = {
    ja: {
      system: "あなたは経験豊富な面接官です。応募者の回答に対して、建設的で具体的なフィードバックを提供してください。",
      user: `以下の回答に対して、面接官として適切なフィードバックを日本語で提供してください：\n\n${text}`,
      response: "面接官としてのフィードバック："
    },
    zh: {
      system: "你是一位经验丰富的面试官。请对申请人的回答提供建设性和具体的反馈。",
      user: `请作为面试官对以下回答提供适当的反馈（用中文）：\n\n${text}`,
      response: "面试官反馈："
    },
    en: {
      system: "You are an experienced interviewer. Please provide constructive and specific feedback on the candidate's response.",
      user: `As an interviewer, please provide appropriate feedback on the following response:\n\n${text}`,
      response: "Interviewer feedback:"
    }
  };
  
  const lang = detectedLang || 'ja';
  return prompts[lang] || prompts.ja;
}

// 言語切り替え
export function setLanguage(langCode) {
  const lang = Object.values(LANGUAGES).find(l => l.code === langCode);
  if (lang) {
    currentLanguage = lang;
    updateLanguageUI();
    log(`Language changed to: ${lang.name}`);
    
    // ローカルストレージに保存
    localStorage.setItem('preferredLanguage', langCode);
  }
}

// 言語UI更新
function updateLanguageUI() {
  const langButtons = document.querySelectorAll('.lang-btn');
  langButtons.forEach(btn => {
    const langCode = btn.dataset.lang;
    if (langCode === currentLanguage.code) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

// 保存された言語設定を復元
export function restoreLanguage() {
  const savedLang = localStorage.getItem('preferredLanguage');
  if (savedLang) {
    setLanguage(savedLang);
  }
}

// ステータス更新
export function updateStatus(message, type = "info") {
  if (statusBadge) {
    statusBadge.textContent = message;
    statusBadge.className = `status ${type}`;
  }
}

// ログ出力
export function log(s) { 
  if (logs) {
    logs.innerText = `[${new Date().toLocaleTimeString()}] ${s}\n` + logs.innerText; 
  }
}
