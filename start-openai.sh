#!/bin/bash

# OpenAI用の起動スクリプト
export LLM_PROVIDER=openai
export LLM_MODEL=gpt-3.5-turbo

echo "Starting with OpenAI LLM Provider..."
echo "LLM_PROVIDER: $LLM_PROVIDER"
echo "LLM_MODEL: $LLM_MODEL"
echo ""
echo "注意: OPENAI_API_KEY環境変数を設定してください"
echo "export OPENAI_API_KEY=your_api_key_here"
echo ""

npm run dev
