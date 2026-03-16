# Reusable Voice Agent Platform

A multi-tenant, embeddable voice agent platform with context-aware conversational AI.

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Browser SDK   │────▶│   Backend API   │────▶│  Voice Pipeline │
│   (~40KB)       │◀────│   (Node.js)     │◀────│  (Deepgram/TTS) │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                                │
                                ▼
                        ┌─────────────────┐
                        │   LLM + RAG     │
                        │  (Claude/pgvector)│
                        └─────────────────┘
```

## Quick Start

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env with your API keys

# Start development
npm run dev:api    # Backend API on port 3000
npm run dev:portal # Admin portal on port 5173
```

## Features

- **Voice & Text Modes**: Seamless switching between voice and text
- **RAG Pipeline**: Knowledge base with vector similarity search
- **Multi-tenant**: Per-tenant API keys and rate limiting
- **Real-time**: WebSocket streaming for low latency
- **Escalation**: Configurable triggers for human handoff

## Documentation

See `/docs` folder for detailed API documentation and SDK usage.
