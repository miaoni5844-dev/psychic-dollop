# 密钥处理说明

## 不要提交到 GitHub

以下内容只能配置在部署平台的 Environment Variables / Secrets 里：

- `DATABASE_URL`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `AUTH_DEMO_PASSWORD`
- `LLM_API_KEY`

## 已暴露密钥处理

如果 Stripe 私钥曾经被粘贴到聊天、截图、文档或仓库中，需要立即在 Stripe Dashboard 轮换或删除旧 key。之后只把新 key 填到部署平台，不要再粘贴到源码或公开位置。

## 可以进入仓库的值

以下值不是业务密钥，可以记录在配置模板或文档里：

- GitHub 仓库 URL
- 域名
- Supabase 主机名
- Stripe publishable key 的占位符
- 部署平台名称
