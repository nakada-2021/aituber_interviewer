// WebSocket関連の機能
import { log, updateStatus, currentLanguage } from './utils.js';
import { speak, adjustExpressionForQuestion, adjustExpressionForScore } from './tts.js';

// WebSocket接続
let ws = null;
const ctxEl = document.getElementById("ctx");

// WebSocket接続管理
export function connectWebSocket() {
  try {
    ws = new WebSocket(`ws://${window.location.host}`);
    
    ws.onopen = () => {
      log(`WebSocket接続完了 (${currentLanguage.name})`);
      updateStatus("WebSocket接続完了", "success");
    };
    
    ws.onclose = () => {
      log("WebSocket接続が閉じられました");
      updateStatus("WebSocket接続が閉じられました", "error");
    };
    
    ws.onerror = (error) => {
      log(`WebSocketエラー: ${error}`);
      updateStatus("WebSocketエラー", "error");
    };
    
    ws.onmessage = handleWebSocketMessage;
    
  } catch (error) {
    log(`WebSocket接続エラー: ${error.message}`);
    updateStatus("WebSocket接続エラー", "error");
  }
}

// WebSocketメッセージハンドラ
function handleWebSocketMessage(ev) {
  try {
    const data = JSON.parse(ev.data);
    log(`WebSocket受信 (${currentLanguage.name}): ${JSON.stringify(data)}`);
    
    switch (data.type) {
      case "speak":
        if (data.text) {
          // AI処理されたメッセージの場合
          if (data.isAIProcessed) {
            log(`AI応答 (${data.language}): ${data.text}`);
            
            // 詳細分析がある場合は表示
            if (data.detailedResponse) {
              log(`詳細分析: ${data.detailedResponse.analysis}`);
              if (data.detailedResponse.suggestions && data.detailedResponse.suggestions.length > 0) {
                log(`フォローアップ質問: ${data.detailedResponse.suggestions.join(', ')}`);
              }
            }
          }
          
          speak(data.text, { 
            isQuestion: data.isQuestion || false,
            lang: data.lang || data.language || currentLanguage.ttsLang
          });
        }
        break;
        
      case "question":
        if (data.text) {
          // 質問文の内容に応じて表情を調整
          adjustExpressionForQuestion(data.text);
          
          // 質問文として読み上げ
          speak(data.text, { 
            isQuestion: true,
            lang: data.lang || data.language || currentLanguage.ttsLang
          });
        }
        break;
        
      case "score":
        if (data.scores) {
          // 採点結果に応じて表情を調整
          adjustExpressionForScore(data.scores);
          
          // 採点結果を読み上げ（現在の言語で）
          const scoreText = getScoreText(data.scores);
          speak(scoreText, { 
            isQuestion: false,
            lang: currentLanguage.ttsLang
          });
          
          // AI分析がある場合は表示
          if (data.aiAnalysis) {
            log(`AI採点分析: ${data.aiAnalysis}`);
          }
        }
        break;
        
      case "language_info":
        // 言語情報の更新
        if (data.currentLanguage && data.languageInfo) {
          log(`サーバー言語設定: ${data.languageInfo.name} (${data.currentLanguage})`);
        }
        break;
        
      default:
        log(`未対応のメッセージタイプ: ${data.type}`);
    }
    
  } catch (error) {
    log(`WebSocketメッセージ処理エラー: ${error.message}`);
  }
}

// 採点結果を現在の言語でテキスト化
function getScoreText(scores) {
  const scoreMessages = {
    ja: {
      high: "素晴らしい結果です！",
      medium: "良い結果です。",
      low: "改善の余地があります。"
    },
    zh: {
      high: "结果很棒！",
      medium: "结果不错。",
      low: "还有改进空间。"
    },
    en: {
      high: "Excellent results!",
      medium: "Good results.",
      low: "There's room for improvement."
    }
  };
  
  const messages = scoreMessages[currentLanguage.code] || scoreMessages.ja;
  
  // 平均スコアを計算
  const values = Object.values(scores).filter(v => typeof v === 'number');
  if (values.length === 0) return messages.medium;
  
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  
  if (average >= 4.5) return messages.high;
  if (average >= 3.5) return messages.medium;
  return messages.low;
}

// WebSocketインスタンスを外部から取得可能にする
export function getWebSocket() {
  return ws;
}
