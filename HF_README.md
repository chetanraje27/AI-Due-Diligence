---
title: AI DD Backend
emoji: 🔍
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
license: mit
---

# AI DD — AI-Powered M&A Due Diligence Backend

FastAPI backend for the AI Due Diligence platform. Handles document OCR, AI analysis pipeline, and structured findings.

## API Endpoints

- `GET /health` — Health check
- `POST /api/auth/register` — Create account
- `POST /api/auth/login` — Sign in
- `POST /api/documents/upload` — Upload documents
- `POST /api/queries` — Submit analysis questions
- `GET /api/docs` — Interactive API documentation
