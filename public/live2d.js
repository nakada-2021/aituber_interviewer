// Live2D制御関連の機能
import { log, updateStatus } from './utils.js';

// Live2D（pixi-live2d-display）
export let app, model, mouthTimer = null;
export let speaking = false;
export let currentExpression = "neutral";
export let expressionTimer = null;
export let blinkTimer = null;
export let isBlinking = false;

// フォールバック用のプレースホルダー
function createFallbackPlaceholder() {
  const placeholder = document.createElement("div");
  placeholder.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: #a7b1d6;
    text-align: center;
    font-size: 14px;
  `;
  placeholder.innerHTML = `
    <div style="font-size: 48px; margin-bottom: 16px;">🎭</div>
    <div style="margin-bottom: 8px;"><strong>Live2D Model Not Found</strong></div>
    <div style="margin-bottom: 16px;">Live2Dモデルが見つかりません</div>
    <div style="font-size: 12px; color: #6b7280;">
      public/model/haru/haru.model3.json を配置してください<br>
      または app.js の modelURL を変更してください
    </div>
  `;
  return placeholder;
}

// Live2D初期化
export async function initLive2D() {
  try {
    const view = document.getElementById("live2d-container");
    app = new PIXI.Application({ 
      width: view.clientWidth, 
      height: view.clientHeight, 
      backgroundAlpha: 0, 
      antialias: true, 
      resolution: window.devicePixelRatio 
    });
    view.appendChild(app.view);
    
    // Live2Dモデルの読み込みを試行
    const modelURLs = [
      "/model/haru/haru.model3.json",
      "/model/sample/sample.model3.json",
      "/model/default/default.model3.json"
    ];
    
    let modelLoaded = false;
    for (const modelURL of modelURLs) {
      try {
        log(`Attempting to load Live2D model: ${modelURL}`);
        model = await PIXI.live2d.Live2DModel.from(modelURL);
        model.scale.set(0.35);
        model.position.set(app.view.width*0.55, app.view.height*0.95);
        model.anchor.set(0.5, 1.0);
        app.stage.addChild(model);
        
        // Live2Dモデルの初期化
        await initializeLive2DModel();
        
        log(`Live2D model loaded successfully: ${modelURL}`);
        updateStatus("Live2Dモデル読み込み完了", "success");
        modelLoaded = true;
        break;
      } catch(e) {
        log(`Failed to load model ${modelURL}: ${e.message}`);
        continue;
      }
    }
    
    if (!modelLoaded) {
      log("No Live2D models found, showing placeholder");
      updateStatus("Live2Dモデルなし、プレースホルダー表示", "warning");
      const placeholder = createFallbackPlaceholder();
      view.appendChild(placeholder);
    }

    // リサイズハンドラ
    window.addEventListener("resize", () => {
      app.renderer.resize(view.clientWidth, view.clientHeight);
      if(model){ 
        model.position.set(app.view.width*0.55, app.view.height*0.95); 
      }
    });
    
  } catch(e) {
    log("Live2D initialization failed: " + e.message);
    updateStatus("Live2D初期化失敗", "error");
    const view = document.getElementById("live2d-container");
    const errorPlaceholder = createFallbackPlaceholder();
    view.appendChild(errorPlaceholder);
  }
}

// Live2Dモデルの初期化と制御機能
async function initializeLive2DModel() {
  if (!model || !model.internalModel || !model.internalModel.coreModel) return;
  
  try {
    const coreModel = model.internalModel.coreModel;
    
    // 利用可能なパラメータと表情をログ出力
    const parameters = coreModel.getParameterCount();
    const expressions = model.internalModel.expressionManager?.expressions || [];
    
    log(`Live2D Model Info: ${parameters} parameters, ${expressions.length} expressions`);
    
    // 利用可能なパラメータ名をログ出力（デバッグ用）
    if (parameters > 0) {
      const paramNames = [];
      for (let i = 0; i < Math.min(parameters, 20); i++) { // 最初の20個のみ
        try {
          const paramId = coreModel.getParameterId(i);
          const paramName = coreModel.getParameterName(i);
          if (paramName) {
            paramNames.push(paramName);
          }
        } catch (e) {
          // パラメータIDが無効な場合はスキップ
        }
      }
      log(`Available parameters: ${paramNames.join(", ")}`);
    }
    
    // 表情マネージャーの詳細情報
    if (expressions.length > 0) {
      const expressionNames = expressions.map(exp => exp.name).join(", ");
      log(`Available expressions: ${expressionNames}`);
    }
    
    // 基本的な表情設定
    setExpression("neutral");
    
    // まばたき開始
    startBlinking();
    
    // 初期ポーズ設定
    setRandomPose();
    
  } catch (error) {
    log(`Live2D model initialization error: ${error.message}`);
  }
}

// 表情切り替え（グローバル関数として利用可能）
window.setExpression = function(expressionName) {
  if (!model || !model.internalModel) return;
  
  try {
    const expressionManager = model.internalModel.expressionManager;
    if (expressionManager && expressionManager.expressions) {
      const expression = expressionManager.expressions.find(exp => 
        exp.name.toLowerCase().includes(expressionName.toLowerCase())
      );
      
      if (expression) {
        expressionManager.setExpression(expression.id);
        currentExpression = expressionName;
        log(`Expression changed to: ${expressionName}`);
      } else {
        // 表情が見つからない場合はパラメータで模擬
        simulateExpression(expressionName);
      }
    } else {
      // 表情マネージャーがない場合はパラメータで模擬
      simulateExpression(expressionName);
    }
  } catch (error) {
    log(`Expression change error: ${error.message}`);
    simulateExpression(expressionName);
  }
};

// パラメータによる表情模擬
function simulateExpression(expressionName) {
  if (!model || !model.internalModel || !model.internalModel.coreModel) return;
  
  try {
    const coreModel = model.internalModel.coreModel;
    const paramMap = {
      "happy": { "ParamEyeLOpen": 1.0, "ParamEyeROpen": 1.0, "ParamBrowLY": 0.3, "ParamBrowRY": 0.3, "ParamMouthForm": 0.3 },
      "sad": { "ParamEyeLOpen": 0.7, "ParamEyeROpen": 0.7, "ParamBrowLY": -0.3, "ParamBrowRY": -0.3, "ParamMouthForm": -0.2 },
      "angry": { "ParamBrowLX": -0.5, "ParamBrowRX": -0.5, "ParamBrowLY": -0.2, "ParamBrowRY": -0.2, "ParamMouthForm": -0.1 },
      "surprised": { "ParamEyeLOpen": 1.2, "ParamEyeROpen": 1.2, "ParamBrowLY": 0.5, "ParamBrowRY": 0.5, "ParamMouthOpenY": 0.3 },
      "serious": { "ParamEyeLOpen": 0.9, "ParamEyeROpen": 0.9, "ParamBrowLY": -0.1, "ParamBrowRY": -0.1, "ParamMouthForm": 0 },
      "determined": { "ParamEyeLOpen": 1.1, "ParamEyeROpen": 1.1, "ParamBrowLY": 0.2, "ParamBrowRY": 0.2, "ParamMouthForm": 0.1 },
      "focused": { "ParamEyeLOpen": 1.05, "ParamEyeROpen": 1.05, "ParamBrowLY": 0.1, "ParamBrowRY": 0.1, "ParamMouthForm": 0 },
      "neutral": { "ParamEyeLOpen": 1.0, "ParamEyeROpen": 1.0, "ParamBrowLX": 0, "ParamBrowLY": 0, "ParamBrowRX": 0, "ParamBrowRY": 0, "ParamMouthForm": 0 }
    };
    
    const params = paramMap[expressionName] || paramMap["neutral"];
    for (const [paramName, value] of Object.entries(params)) {
      try {
        const paramId = coreModel.getParameterId(paramName);
        if (paramId !== undefined) {
          coreModel.setParameterValueById(paramId, value);
        }
      } catch (e) {
        // パラメータが存在しない場合はスキップ
      }
    }
    
    currentExpression = expressionName;
    log(`Simulated expression: ${expressionName}`);
  } catch (error) {
    log(`Expression simulation error: ${error.message}`);
  }
}

// まばたき機能
function startBlinking() {
  if (blinkTimer) clearInterval(blinkTimer);
  
  blinkTimer = setInterval(() => {
    if (!model || !model.internalModel || !model.internalModel.coreModel || speaking) return;
    
    try {
      const coreModel = model.internalModel.coreModel;
      const blinkDuration = 150; // まばたきの長さ（ミリ秒）
      
      if (!isBlinking) {
        isBlinking = true;
        
        // まばたき開始
        setEyeParameter("ParamEyeLOpen", 0.1);
        setEyeParameter("ParamEyeROpen", 0.1);
        
        // まばたき終了
        setTimeout(() => {
          if (model && model.internalModel && model.internalModel.coreModel) {
            setEyeParameter("ParamEyeLOpen", 1.0);
            setEyeParameter("ParamEyeROpen", 1.0);
            isBlinking = false;
          }
        }, blinkDuration);
      }
    } catch (error) {
      log(`Blinking error: ${error.message}`);
    }
  }, 3000 + Math.random() * 2000); // 3-5秒間隔でランダム
}

// 目のパラメータ設定
function setEyeParameter(paramName, value) {
  if (!model || !model.internalModel || !model.internalModel.coreModel) return;
  
  try {
    const coreModel = model.internalModel.coreModel;
    const paramId = coreModel.getParameterId(paramName);
    if (paramId !== undefined) {
      coreModel.setParameterValueById(paramId, value);
    }
  } catch (error) {
    // パラメータが存在しない場合はスキップ
  }
}

// ランダムポーズ設定
function setRandomPose() {
  if (!model || !model.internalModel || !model.internalModel.coreModel) return;
  
  try {
    const coreModel = model.internalModel.coreModel;
    const poseParams = [
      "ParamBodyAngleX", "ParamBodyAngleY", "ParamBodyAngleZ",
      "ParamHeadAngleX", "ParamHeadAngleY", "ParamHeadAngleZ"
    ];
    
    poseParams.forEach(paramName => {
      try {
        const paramId = coreModel.getParameterId(paramName);
        if (paramId !== undefined) {
          const randomValue = (Math.random() - 0.5) * 0.2; // -0.1 から 0.1 の範囲
          coreModel.setParameterValueById(paramId, randomValue);
        }
      } catch (e) {
        // パラメータが存在しない場合はスキップ
      }
    });
  } catch (error) {
    log(`Random pose error: ${error.message}`);
  }
}

// 口パク開始
export function startMouth() {
  if(!model || !model.internalModel || !model.internalModel.coreModel) return;
  
  const start = performance.now();
  const mouthParams = [
    "ParamMouthOpenY", "ParamMouthForm", "ParamMouthOpenWidth"
  ];
  
  mouthTimer = setInterval(()=>{
    try {
      const t = (performance.now()-start)/1000;
      
      // 複数の口のパラメータを動かす
      mouthParams.forEach((paramName, index) => {
        try {
          const paramId = model.internalModel.coreModel.getParameterId(paramName);
          if (paramId !== undefined) {
            let value;
            
            switch (paramName) {
              case "ParamMouthOpenY":
                // 口の開閉（基本）
                value = (Math.sin(t * 8 + index * 0.5) + 1) / 2;
                break;
              case "ParamMouthForm":
                // 口の形（少し遅れて）
                value = (Math.sin(t * 6 + index * 0.8) + 1) / 2;
                break;
              case "ParamMouthOpenWidth":
                // 口の幅（さらに遅れて）
                value = (Math.sin(t * 4 + index * 1.2) + 1) / 2;
                break;
              default:
                value = (Math.sin(t * 8) + 1) / 2;
            }
            
            // パラメータの範囲を調整
            if (paramName === "ParamMouthOpenY") {
              value = value * 0.8; // 口の開きすぎを防ぐ
            }
            
            model.internalModel.coreModel.setParameterValueById(paramId, value);
          }
        } catch (e) {
          // パラメータが存在しない場合はスキップ
        }
      });
      
    } catch (error) {
      log(`Mouth animation error: ${error.message}`);
      stopMouth();
    }
  }, 16);
}

// 口パク停止
export function stopMouth() {
  if(mouthTimer){ 
    clearInterval(mouthTimer); 
    mouthTimer=null; 
  }
  if(model && model.internalModel && model.internalModel.coreModel){ 
    try {
      model.internalModel.coreModel.setParameterValueById("ParamMouthOpenY", 0); 
    } catch (error) {
      log(`Stop mouth error: ${error.message}`);
    }
  }
}
