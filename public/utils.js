// ユーティリティ関数
export const logs = document.getElementById("logs");
export const statusBadge = document.getElementById("statusBadge");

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
