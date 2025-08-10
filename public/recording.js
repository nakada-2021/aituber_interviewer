// 録画関連の機能
import { log, updateStatus } from './utils.js';
import { app } from './live2d.js';

// 録画関連の変数
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;

// 録画開始
export async function startRec() {
  if (isRecording) {
    log("Already recording");
    return;
  }
  
  try {
    // Canvasのストリームを取得（Live2Dの表示内容）
    const canvas = app.view;
    const stream = canvas.captureStream(30); // 30fps
    
    // 録画設定
    const options = {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 5000000 // 5Mbps
    };
    
    // フォールバック設定
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = 'video/webm;codecs=vp8';
    }
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = 'video/webm';
    }
    
    mediaRecorder = new MediaRecorder(stream, options);
    recordedChunks = [];
    
    // データ収集
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };
    
    // 録画完了時の処理
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      
      // ダウンロードリンクを作成
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `interview_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.webm`;
      document.body.appendChild(a);
      a.click();
      
      // クリーンアップ
      setTimeout(() => {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 100);
      
      log("Recording saved");
      updateStatus("録画完了", "success");
    };
    
    // 録画開始
    mediaRecorder.start(1000); // 1秒ごとにデータ収集
    isRecording = true;
    
    log("Recording started");
    updateStatus("録画中...", "info");
    
  } catch (error) {
    log(`Recording start failed: ${error.message}`);
    updateStatus("録画開始失敗", "error");
  }
}

// 録画停止
export function stopRec() {
  if (!isRecording || !mediaRecorder) {
    log("Not recording");
    return;
  }
  
  try {
    mediaRecorder.stop();
    isRecording = false;
    
    log("Recording stopped");
    updateStatus("録画停止", "info");
    
  } catch (error) {
    log(`Recording stop failed: ${error.message}`);
    updateStatus("録画停止失敗", "error");
  }
}

// 録画状態を取得
export function getRecordingStatus() {
  return isRecording;
}
