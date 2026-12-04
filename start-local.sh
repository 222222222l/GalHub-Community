#!/usr/bin/env bash
# 本机启动：信任本地 SGLang 私有 CA（27B worker 走 https://localhost:2262）
cd "$(dirname "$0")"
export NODE_EXTRA_CA_CERTS="${NODE_EXTRA_CA_CERTS:-/mnt/data/sglang-qwen38-service/pki/server/root-ca.crt}"
# Tailscale Serve 转发时保留原 Host，放行本机 tailnet 域名（默认仍只允许回环）
export GAL_STUDIO_ALLOWED_HOSTS="${GAL_STUDIO_ALLOWED_HOSTS:-qwen38-sglang.tail7c42b4.ts.net,qwen38-sglang}"
exec npm start
