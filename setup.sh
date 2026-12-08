#!/bin/bash
# AI DD Platform — Quick Start
# Run this script to set up and start everything

set -e

echo "══════════════════════════════════════"
echo "  AI DD Platform — Setup & Start"
echo "══════════════════════════════════════"

# ── Step 1: Check prerequisites ──
echo ""
echo "→ Checking prerequisites..."
command -v python3 >/dev/null 2>&1 || { echo "✗ Python 3.12+ required"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "✗ Node.js 18+ required"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "✗ Docker required"; exit 1; }
echo "  ✓ Python $(python3 --version | cut -d' ' -f2)"
echo "  ✓ Node $(node --version)"
echo "  ✓ Docker installed"

# ── Step 2: Start Docker services ──
echo ""
echo "→ Starting PostgreSQL + Redis..."
docker-compose up -d
sleep 3
echo "  ✓ Database and Redis running"

# ── Step 3: Python environment ──
echo ""
echo "→ Setting up Python environment..."
if [ ! -d ".venv" ]; then
    python3 -m venv .venv
fi
source .venv/bin/activate
pip install -q -r requirements.txt
echo "  ✓ Python dependencies installed"

# ── Step 4: Environment file ──
if [ ! -f ".env" ]; then
    echo ""
    echo "→ Creating .env from template..."
    cp .env.example .env
    echo "  ⚠ IMPORTANT: Edit .env and add your API keys:"
    echo "    - ANTHROPIC_API_KEY (required for AI)"
    echo "    - PINECONE_API_KEY (optional, falls back to local)"
    echo ""
    echo "  Run: nano .env"
    echo ""
fi

# ── Step 5: Frontend setup ──
echo ""
echo "→ Setting up frontend..."
cd frontend
if [ ! -d "node_modules" ]; then
    npm install
fi
cd ..
echo "  ✓ Frontend dependencies installed"

# ── Step 6: Install system OCR (if needed) ──
echo ""
echo "→ Checking Tesseract OCR..."
if command -v tesseract >/dev/null 2>&1; then
    echo "  ✓ Tesseract installed"
else
    echo "  ⚠ Tesseract not found. Install it for image OCR:"
    echo "    Ubuntu: sudo apt-get install tesseract-ocr"
    echo "    macOS:  brew install tesseract"
    echo "    (PDF text extraction will still work without it)"
fi

echo ""
echo "══════════════════════════════════════"
echo "  Setup Complete!"
echo "══════════════════════════════════════"
echo ""
echo "  To start the backend:"
echo "    source .venv/bin/activate"
echo "    uvicorn backend.main:app --reload --port 8000"
echo ""
echo "  To start the frontend (separate terminal):"
echo "    cd frontend && npm run dev"
echo ""
echo "  Then open: http://localhost:5173"
echo ""
echo "  API docs: http://localhost:8000/docs"
echo ""
