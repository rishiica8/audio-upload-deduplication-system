# 🎵 Audio Upload Deduplication System

A full-stack web application that allows users to upload audio files while automatically detecting and rejecting duplicate uploads using **SHA-256 content hashing**. Built with **Next.js** (frontend) and **NestJS** (backend), backed by **Supabase** for cloud storage and **PostgreSQL** for metadata tracking.

---

## 📋 Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [How It Works](#how-it-works)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)

---

## Overview

Users can select one or more audio files via the browser and upload them. The backend computes a SHA-256 hash of each file's binary content. If a file with the same hash already exists in the database, the upload is **rejected as a duplicate** — even if the filename is different. If it's a new file, it is stored in Supabase Storage and its metadata is saved to PostgreSQL.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js (React, TypeScript) |
| Backend | NestJS (Node.js, TypeScript) |
| Database | PostgreSQL (via `pg` connection pool) |
| Cloud Storage | Supabase Storage |
| Hashing | Node.js `crypto` (SHA-256) |
| File Handling | Multer (via NestJS `FileInterceptor`) |

---

## Project Structure
audio-upload-deduplication-system/
├── frontend/                   # Next.js application
│   ├── src/
│   │   └── app/
│   │       └── page.tsx        # Main upload UI
│   ├── package.json
│   └── next.config.ts
│
└── backend/                    # NestJS application
├── src/
│   ├── audio/
│   │   ├── audio.controller.ts   # POST /audio/upload endpoint
│   │   ├── audio.service.ts      # Hashing, dedup logic, Supabase upload
│   │   └── audio.module.ts       # NestJS module definition
│   ├── app.module.ts             # Root module
│   └── main.ts                   # Entry point (runs on port 3001)
└── package.json
---

## How It Works
User selects audio file(s)
│
▼
Frontend (Next.js) — POST multipart/form-data
│
▼ http://localhost:3001/audio/upload
Backend (NestJS)
│
├─ Validate MIME type (mp3, wav, m4a only)
│
├─ Generate SHA-256 hash of file buffer
│
├─ INSERT into audio_files WHERE content_hash = hash
│       │
│       ├─ Row inserted → NEW FILE
│       │       └─ Upload to Supabase Storage
│       │       └─ Return { status: "success" }
│       │
│       └─ Conflict (0 rows) → DUPLICATE
│               └─ Log to duplicate_attempts table
│               └─ Return { status: "duplicate" }
│
▼
Frontend displays result to user
---

## API Reference

### `POST /audio/upload`

Uploads a single audio file and checks for duplicates.

**Request:** `multipart/form-data`

| Field | Type | Description |
|-------|------|-------------|
| `file` | File | Audio file (mp3, wav, or m4a) |

**Success Response (new file):**
```json
{
  "status": "success",
  "message": "File uploaded and stored successfully",
  "hash": "a3f5...e9c1",
  "storagePath": "a3f5...e9c1.mp3"
}
```

**Duplicate Response:**
```json
{
  "status": "duplicate",
  "message": "Duplicate file detected (same content hash). Upload skipped.",
  "hash": "a3f5...e9c1"
}
```

**Error Responses:**
- `400 Bad Request` — No file uploaded, empty file, or unsupported MIME type
- `500 Internal Server Error` — Supabase storage upload failure

**Supported MIME types:**

| Format | MIME Types |
|--------|------------|
| MP3 | `audio/mpeg` |
| WAV | `audio/wav`, `audio/x-wav` |
| M4A | `audio/mp4`, `audio/x-m4a`, `audio/aac` |

---

## Database Schema

### `audio_files`
Stores metadata for every successfully uploaded file.
```sql
CREATE TABLE audio_files (
  id               SERIAL PRIMARY KEY,
  content_hash     TEXT NOT NULL UNIQUE,
  storage_path     TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type        TEXT NOT NULL,
  size_bytes       INTEGER NOT NULL,
  created_at       TIMESTAMP DEFAULT NOW()
);
```

### `duplicate_attempts`
Logs every rejected duplicate upload attempt.
```sql
CREATE TABLE duplicate_attempts (
  id               SERIAL PRIMARY KEY,
  content_hash     TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type        TEXT NOT NULL,
  size_bytes       INTEGER NOT NULL,
  reason           TEXT NOT NULL,
  attempted_at     TIMESTAMP DEFAULT NOW()
);
```

---

## Getting Started

### Prerequisites

- Node.js v18+
- A [Supabase](https://supabase.com) project with a storage bucket named `audio-files`
- A PostgreSQL database (can use Supabase's built-in Postgres)

### 1. Clone the repository
```bash
git clone https://github.com/your-username/audio-upload-deduplication-system.git
cd audio-upload-deduplication-system
```

### 2. Set up the Backend
```bash
cd backend
npm install
```

Create a `.env` file in the `backend/` folder (see Environment Variables section below).
```bash
npm run start:dev
```

Backend runs on **http://localhost:3001**

### 3. Set up the Frontend
```bash
cd frontend
npm install
npm run dev
```

Frontend runs on **http://localhost:3000**

### 4. Create Database Tables

Run the SQL from the Database Schema section above in your Supabase SQL editor or PostgreSQL client.

---

## Environment Variables

Create a `.env` file inside the `backend/` directory:
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-service-role-key
DATABASE_URL=postgresql://user:password@host:5432/dbname
SUPABASE_BUCKET=audio-files
```

> ⚠️ Never commit your `.env` file. Make sure it is listed in `.gitignore`.

---
## Assumptions & Trade-offs

- SHA-256 hashing was chosen over audio fingerprinting (e.g. chromaprint) 
  because it is faster, simpler, and sufficient for detecting exact duplicate 
  files. It will not detect re-encoded or slightly modified versions of the 
  same audio.

- Files are hashed in-memory (buffer). For very large files this could be a 
  memory concern — a streaming hash approach would be more scalable.

- The DB UNIQUE constraint on content_hash is used as the concurrency guard 
  instead of application-level locking. This is correct and atomic.

- No authentication is implemented. In production, uploads would be tied to 
  a user account.

- No file size limit is enforced beyond what Multer defaults to.

- The frontend runs on port 3000 and backend on port 3001. CORS is enabled 
  globally for simplicity.
  
## Key Design Decisions

- **Hash-based deduplication** — Files are identified by SHA-256 hash of their content, not filename. Renaming a file does not bypass dedup.
- **Hash-as-storage-path** — Files are stored in Supabase using their hash as the filename (e.g., `abc123.mp3`), so even if two requests race, they converge to the same path cleanly.
- **DB-first approach** — The database `UNIQUE` constraint on `content_hash` is the source of truth. If the DB insert succeeds, the file is new; if it conflicts, it's a duplicate — no extra SELECT query needed.
- **Atomic cleanup** — If Supabase storage upload fails after a successful DB insert, the DB row is deleted to keep both stores consistent.