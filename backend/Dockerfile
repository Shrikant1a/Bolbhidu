# Production container for Node.js API Backend + Python AI Processing + FFmpeg
FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
ENV NODE_ENV=production
ENV PYTHON_BIN=python3

# Install FFmpeg, Python 3, and system media/font libraries for ASS subtitles
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pip \
    python3-venv \
    fonts-dejavu-core \
    fonts-liberation \
    curl \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python AI dependencies in a dedicated virtualenv
COPY ai-processing/requirements.txt ./ai-processing/requirements.txt
RUN python3 -m venv /opt/venv \
  && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/venv/bin/pip install --no-cache-dir -r ./ai-processing/requirements.txt

ENV PATH="/opt/venv/bin:$PATH"
ENV PYTHON_BIN="/opt/venv/bin/python3"

# Install Node.js backend production dependencies
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

# Copy application source
COPY ai-processing ./ai-processing
COPY backend/src ./backend/src
COPY backend/scripts ./backend/scripts

# Create runtime directories
RUN mkdir -p \
    /app/raw-footage \
    /app/style-reference \
    /app/export \
    /app/backend/data \
    /app/backend/logs \
    /app/backend/backups

WORKDIR /app/backend

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4000/api/health || exit 1

CMD ["node", "src/server.js"]
