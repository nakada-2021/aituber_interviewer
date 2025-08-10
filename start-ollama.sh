#!/bin/bash

# Ollama用の起動スクリプト
export LLM_PROVIDER=ollama
export LLM_MODEL=llama2:7b

echo "Starting with Ollama LLM Provider..."
echo "LLM_PROVIDER: $LLM_PROVIDER"
echo "LLM_MODEL: $LLM_MODEL"
echo ""

npm run dev
