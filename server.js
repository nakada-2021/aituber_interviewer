import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import fs from "fs";
import path from "path";
import open from "open";

// ログ関数
function log(message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

const app = express();
app.use(express.json());
app.use(express.static("public"));

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

// --- 多言語対応の設定 ---
const LANGUAGES = {
  ja: { code: 'ja', name: '日本語', flag: '🇯🇵' },
  zh: { code: 'zh', name: '中文', flag: '🇨🇳' },
  en: { code: 'en', name: 'English', flag: '🇺🇸' }
};

// --- In-memory state ---
let questionIdx = { ja: 0, zh: 0, en: 0 };
let questions = { ja: [], zh: [], en: [] };
let docs = { ja: "", zh: "", en: "" };
let currentLanguage = 'ja'; // デフォルト言語

// 多言語データファイルの読み込み
function loadLanguageData() {
  try {
    // 各言語の質問データを読み込み
    questions.ja = JSON.parse(fs.readFileSync("data/questions_ja.json", "utf-8"));
    questions.zh = JSON.parse(fs.readFileSync("data/questions_zh.json", "utf-8"));
    questions.en = JSON.parse(fs.readFileSync("data/questions_en.json", "utf-8"));
    
    // 各言語のドキュメントデータを読み込み
    docs.ja = fs.readFileSync("data/docs_ja.md", "utf-8");
    docs.zh = fs.readFileSync("data/docs_zh.md", "utf-8");
    docs.en = fs.readFileSync("data/docs_en.md", "utf-8");
    
    log(`Loaded ${questions.ja.length} JA, ${questions.zh.length} ZH, ${questions.en.length} EN questions`);
    log(`Loaded ${docs.ja.split('\n').length} JA, ${docs.zh.split('\n').length} ZH, ${docs.en.split('\n').length} EN document lines`);
  } catch (error) {
    log(`Error loading language data files: ${error.message}`);
    // フォールバックデータ（日本語）
    questions.ja = [
      {
        "id": "fallback",
        "text": "システムエラーが発生しました。データファイルを確認してください。",
        "hint": "エラー, システム"
      }
    ];
    questions.zh = [
      {
        "id": "fallback",
        "text": "系统错误发生。请检查数据文件。",
        "hint": "错误, 系统"
      }
    ];
    questions.en = [
      {
        "id": "fallback",
        "text": "System error occurred. Please check data files.",
        "hint": "error, system"
      }
      ];
    docs.ja = "# システムエラー\nデータファイルの読み込みに失敗しました。";
    docs.zh = "# 系统错误\n数据文件加载失败。";
    docs.en = "# System Error\nFailed to load data files.";
  }
}

// 初期データ読み込み
loadLanguageData();

// --- 言語設定管理 ---
app.post("/api/language", (req, res) => {
  try {
    const { language } = req.body || {};
    if (language && LANGUAGES[language]) {
      currentLanguage = language;
      log(`Language changed to: ${LANGUAGES[language].name}`);
      res.json({ ok: true, language: currentLanguage, languageInfo: LANGUAGES[language] });
    } else {
      res.status(400).json({ error: "invalid language" });
    }
  } catch (error) {
    log(`POST /api/language error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

app.get("/api/language", (req, res) => {
  try {
    res.json({ 
      currentLanguage, 
      languageInfo: LANGUAGES[currentLanguage],
      availableLanguages: LANGUAGES 
    });
  } catch (error) {
    log(`GET /api/language error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// --- Tiny pseudo-RAG (キーワード一致で抜粋) - 多言語対応 ---
function pseudoRAG(query, language = currentLanguage) {
  const lines = docs[language] ? docs[language].split("\n") : [];
  const q = query.toLowerCase();
  const scored = lines.map((l, i) => ({ 
    i, 
    l, 
    s: (l.toLowerCase().includes(q) ? 3 : 0) + (l.length < 160 ? 1 : 0) 
  }));
  return scored.filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map(x => `L${x.i+1}: ${x.l}`);
}

// --- AI処理の多言語対応 ---
function processWithAI(text, language = currentLanguage) {
  // 多言語AIプロンプトテンプレート
  const aiPrompts = {
    ja: {
      system: "あなたは経験豊富な面接官です。応募者の回答に対して、建設的で具体的なフィードバックを提供してください。",
      analysis: "回答を分析中です...",
      feedback: "良い回答ですね。さらに詳しく説明してください。",
      followUp: "その経験について、具体的にどのような課題がありましたか？",
      technical: "技術的な詳細について、もう少し詳しく説明できますか？",
      teamwork: "チームでの協力について、具体的な例を挙げてください。",
      improvement: "改善点について、具体的なアクションプランを考えていますか？"
    },
    zh: {
      system: "你是一位经验丰富的面试官。请对申请人的回答提供建设性和具体的反馈。",
      analysis: "正在分析回答...",
      feedback: "回答不错。请进一步详细说明。",
      followUp: "关于那个经历，具体有什么挑战吗？",
      technical: "关于技术细节，能更详细地说明吗？",
      teamwork: "关于团队合作，能举具体的例子吗？",
      improvement: "关于改进点，有具体的行动计划吗？"
    },
    en: {
      system: "You are an experienced interviewer. Please provide constructive and specific feedback on the candidate's response.",
      analysis: "Analyzing your response...",
      feedback: "Good answer. Please elaborate further.",
      followUp: "About that experience, what specific challenges did you face?",
      technical: "Regarding technical details, could you explain more specifically?",
      teamwork: "About teamwork, could you provide specific examples?",
      improvement: "Regarding areas for improvement, do you have specific action plans?"
    }
  };
  
  const prompts = aiPrompts[language] || aiPrompts.ja;
  
  // テキストの内容に基づいて適切なレスポンスを選択
  const lowerText = text.toLowerCase();
  
  // 言語別のキーワードマッチング
  const keywordResponses = {
    ja: {
      "こんにちは": prompts.feedback,
      "分析": prompts.analysis,
      "技術": prompts.technical,
      "チーム": prompts.teamwork,
      "改善": prompts.improvement,
      "経験": prompts.followUp
    },
    zh: {
      "你好": prompts.feedback,
      "分析": prompts.analysis,
      "技术": prompts.technical,
      "团队": prompts.teamwork,
      "改进": prompts.improvement,
      "经验": prompts.followUp
    },
    en: {
      "hello": prompts.feedback,
      "analyze": prompts.analysis,
      "technical": prompts.technical,
      "team": prompts.teamwork,
      "improve": prompts.improvement,
      "experience": prompts.followUp
    }
  };
  
  const keywords = keywordResponses[language] || keywordResponses.ja;
  
  // キーワードマッチング
  for (const [keyword, response] of Object.entries(keywords)) {
    if (lowerText.includes(keyword)) {
      return response;
    }
  }
  
  // デフォルトレスポンス
  return prompts.feedback;
}

// 高度なAI分析機能
function analyzeResponseWithAI(text, language = currentLanguage) {
  const analysisTemplates = {
    ja: {
      strengths: "強みとして以下が挙げられます：",
      areas: "改善の余地がある領域：",
      suggestions: "具体的な改善提案：",
      followUp: "次の質問として以下をお勧めします："
    },
    zh: {
      strengths: "优势包括：",
      areas: "有改进空间的领域：",
      suggestions: "具体改进建议：",
      followUp: "建议下一个问题："
    },
    en: {
      strengths: "Strengths include:",
      areas: "Areas for improvement:",
      suggestions: "Specific improvement suggestions:",
      followUp: "Recommended next question:"
    }
  };
  
  const templates = analysisTemplates[language] || analysisTemplates.ja;
  
  // テキストの長さと内容に基づく分析
  const wordCount = text.split(/\s+/).length;
  const hasTechnicalTerms = /技術|技术|technical|code|programming|開発|开发|development/i.test(text);
  const hasTeamTerms = /チーム|团队|team|協力|合作|collaboration/i.test(text);
  
  let analysis = "";
  
  if (wordCount < 20) {
    analysis += `${templates.areas}回答が短すぎます。具体的な例や詳細を追加してください。\n`;
  } else if (wordCount > 100) {
    analysis += `${templates.strengths}詳細な説明ができています。\n`;
  }
  
  if (hasTechnicalTerms) {
    analysis += `${templates.strengths}技術的な内容が含まれています。\n`;
  }
  
  if (hasTeamTerms) {
    analysis += `${templates.strengths}チームワークの視点があります。\n`;
  }
  
  if (!hasTechnicalTerms && !hasTeamTerms) {
    analysis += `${templates.suggestions}具体的な技術例やチーム経験を追加してください。\n`;
  }
  
  return analysis || templates.feedback;
}

// --- WebSocket broadcast helper ---
function broadcast(obj) {
  const msg = JSON.stringify(obj);
  let sentCount = 0;
  for (const c of wss.clients) {
    if (c.readyState === 1) {
      try {
        c.send(msg);
        sentCount++;
      } catch (error) {
        log(`WebSocket send error: ${error.message}`);
      }
    }
  }
  log(`Broadcasted to ${sentCount} clients (${currentLanguage}): ${obj.type}`);
}

// --- API ---
// 手動読み上げ（多言語対応）
app.post("/speak", (req, res) => {
  try {
    const { text, language, aiRequest } = req.body || {};
    if (!text) {
      log("POST /speak: No text provided");
      return res.status(400).json({ error: "no text" });
    }
    
    const lang = language || currentLanguage;
    log(`POST /speak (${lang}): "${text}"`);
    
    // AI処理を実行
    const aiResponse = processWithAI(text, lang);
    
    // 高度なAI分析も実行
    const detailedAnalysis = analyzeResponseWithAI(text, lang);
    
    // レスポンスデータを構築
    const responseData = {
      type: "speak", 
      text: aiResponse,
      originalText: text,
      language: lang,
      isAIProcessed: true,
      aiAnalysis: detailedAnalysis,
      timestamp: new Date().toISOString()
    };
    
    // AIリクエストの場合は詳細分析も含める
    if (aiRequest) {
      responseData.detailedResponse = {
        summary: aiResponse,
        analysis: detailedAnalysis,
        suggestions: generateFollowUpQuestions(text, lang)
      };
    }
    
    broadcast(responseData);
    
    res.json({ 
      ok: true, 
      aiResponse, 
      language: lang,
      analysis: detailedAnalysis,
      isAIRequest: aiRequest || false
    });
  } catch (error) {
    log(`POST /speak error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// 疑似 Slack Slash: /ask-next （次の質問）- 多言語対応
app.post("/events/ask-next", (req, res) => {
  try {
    const { language } = req.body || {};
    const lang = language || currentLanguage;
    
    if (!questions[lang] || questions[lang].length === 0) {
      return res.status(404).json({ error: "no questions available for this language" });
    }
    
    const item = questions[lang][questionIdx[lang] % questions[lang].length];
    questionIdx[lang]++;
    const context = pseudoRAG(item.hint || item.text, lang);
    
    log(`POST /events/ask-next (${lang}): Question ${questionIdx[lang]} - "${item.text}"`);
    
    broadcast({ 
      type: "question", 
      item, 
      context,
      language: lang,
      questionNumber: questionIdx[lang]
    });
    
    res.json({ ok: true, item, context, language: lang });
  } catch (error) {
    log(`POST /events/ask-next error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// 疑似 Slack Slash: /score （採点を付与）- 多言語対応
app.post("/events/score", (req, res) => {
  try {
    const { scores, notes, language } = req.body || {};
    const lang = language || currentLanguage;
    
    log(`POST /events/score (${lang}): ${JSON.stringify(scores)} - ${notes || "no notes"}`);
    
    // AIによる採点分析
    const aiScoreAnalysis = analyzeScoreWithAI(scores, lang);
    
    broadcast({ 
      type: "score", 
      scores: scores || {}, 
      notes: notes || "",
      language: lang,
      aiAnalysis: aiScoreAnalysis
    });
    
    res.json({ ok: true, aiAnalysis: aiScoreAnalysis });
  } catch (error) {
    log(`POST /events/score error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// AIによる採点分析
function analyzeScoreWithAI(scores, language = currentLanguage) {
  const analysisTemplates = {
    ja: {
      high: "素晴らしい結果です！技術力とチームワークの両方が高く評価されています。",
      medium: "良い結果です。さらなる改善の余地があります。",
      low: "改善が必要な領域があります。継続的な学習と実践をお勧めします。"
    },
    zh: {
      high: "结果很棒！技术能力和团队合作都得到了高度评价。",
      medium: "结果不错。还有进一步改进的空间。",
      low: "有些领域需要改进。建议持续学习和实践。"
    },
    en: {
      high: "Excellent results! Both technical skills and teamwork are highly rated.",
      medium: "Good results. There's room for further improvement.",
      low: "Some areas need improvement. Continuous learning and practice are recommended."
    }
  };
  
  const templates = analysisTemplates[language] || analysisTemplates.ja;
  
  // 平均スコアを計算
  const values = Object.values(scores).filter(v => typeof v === 'number');
  if (values.length === 0) return templates.medium;
  
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  
  if (average >= 4.5) return templates.high;
  if (average >= 3.5) return templates.medium;
  return templates.low;
}

// セッション終了→JSONレポートを生成（A4相当の要約はクライアント側で作ってPOSTしてくる想定）
app.post("/summary", (req, res) => {
  try {
    const payload = req.body || {};
    const out = `out_summary_${currentLanguage}_${Date.now()}.json`;
    fs.writeFileSync(out, JSON.stringify(payload, null, 2), "utf-8");
    log(`POST /summary (${currentLanguage}): Saved to ${out}`);
    res.json({ ok: true, saved: out, language: currentLanguage });
  } catch (error) {
    log(`POST /summary error: ${error.message}`);
    res.status(500).json({ error: "internal server error" });
  }
});

// WebSocket接続管理
wss.on("connection", (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  log(`WebSocket connected from ${clientIp}`);
  
  // 接続時に現在の言語設定を送信
  ws.send(JSON.stringify({
    type: "language_info",
    currentLanguage,
    languageInfo: LANGUAGES[currentLanguage]
  }));
  
  ws.on("close", () => {
    log(`WebSocket disconnected from ${clientIp}`);
  });
  
  ws.on("error", (error) => {
    log(`WebSocket error from ${clientIp}: ${error.message}`);
  });
});

// フォローアップ質問の生成
function generateFollowUpQuestions(text, language = currentLanguage) {
  const questionTemplates = {
    ja: {
      technical: "その技術について、具体的にどのような課題がありましたか？",
      team: "チームでの協力について、具体的な例を挙げてください。",
      challenge: "その課題を解決するために、どのようなアプローチを取りましたか？",
      learning: "その経験から学んだことは何ですか？",
      future: "今後、どのようにその経験を活かしたいですか？"
    },
    zh: {
      technical: "关于那个技术，具体有什么挑战吗？",
      team: "关于团队合作，能举具体的例子吗？",
      challenge: "为了解决那个挑战，采取了什么方法？",
      learning: "从那个经验中学到了什么？",
      future: "今后，想如何活用那个经验？"
    },
    en: {
      technical: "Regarding that technology, what specific challenges did you face?",
      team: "About teamwork, could you provide specific examples?",
      challenge: "To solve that challenge, what approach did you take?",
      learning: "What did you learn from that experience?",
      future: "How do you want to utilize that experience in the future?"
    }
  };
  
  const templates = questionTemplates[language] || questionTemplates.ja;
  
  // テキストの内容に基づいて適切な質問を選択
  const lowerText = text.toLowerCase();
  const questions = [];
  
  if (/技術|技术|technical|code|programming/i.test(lowerText)) {
    questions.push(templates.technical);
  }
  
  if (/チーム|团队|team|協力|合作/i.test(lowerText)) {
    questions.push(templates.team);
  }
  
  if (/課題|挑战|challenge|問題|问题|problem/i.test(lowerText)) {
    questions.push(templates.challenge);
  }
  
  if (/経験|经验|experience|学習|学习|learn/i.test(lowerText)) {
    questions.push(templates.learning);
  }
  
  // 最低1つは質問を追加
  if (questions.length === 0) {
    questions.push(templates.future);
  }
  
  return questions.slice(0, 2); // 最大2つの質問
}

const PORT = 5173;
httpServer.listen(PORT, async () => {
  log(`Server started on http://localhost:${PORT}`);
  log(`WebSocket server ready (Multi-language support: JA, ZH, EN)`);
  try { 
    await open(`http://localhost:${PORT}`); 
    log("Browser opened automatically");
  } catch (error) {
    log(`Failed to open browser: ${error.message}`);
  }
});
