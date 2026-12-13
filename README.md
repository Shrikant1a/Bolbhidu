# Viral Reel Studio

AI-powered platform for automatically creating professional **Instagram Reels** and **YouTube Shorts** from uploaded raw videos and audio files.

## Project Architecture

```
viral-reel-studio/
├── raw-footage/        # Uploaded raw video clips (.mp4, .mov, .webm)
├── style-reference/    # Reference reels & style templates for pacing/captions
├── export/             # Final rendered 9:16 Reels & Shorts (1080x1920)
├── frontend/           # Next.js + React + Tailwind CSS SaaS Dashboard
├── backend/            # Node.js REST APIs, Supabase auth/db & job orchestration
└── ai-processing/      # Python AI pipeline (Whisper, XTTS, FFmpeg)
```

## Tech Stack
- **Frontend**: Next.js, React, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express, Supabase (Auth & Postgres)
- **AI Processing**: Python, OpenAI Whisper (transcription), Coqui XTTS (voice generation), FFmpeg (video editing)

## Getting Started

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Backend
```bash
cd backend
npm install
npm run dev
```

### AI Processing
```bash
cd ai-processing
pip install -r requirements.txt
python pipeline.py --help
```
