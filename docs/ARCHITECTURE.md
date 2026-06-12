# AI Interview Platform — Backend Architecture

Portfolio-quality SaaS backend for AI-powered interview preparation.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js 20+ |
| Framework | Express.js 5 |
| Database | MongoDB + Mongoose 8 |
| Auth | JWT (httpOnly cookies + Bearer header) |
| File Storage | Cloudinary |
| AI | Google Gemini (`gemini-2.0-flash`) |
| Email | Nodemailer (SMTP) |
| Real-time | Socket.io (interview sync) |

---

## Folder Structure

```
backend/
├── docs/
│   └── ARCHITECTURE.md
├── src/
│   ├── index.js                 # App entry, middleware, routes, Socket.io
│   ├── config/
│   │   ├── db.js                # MongoDB connection
│   │   ├── env.js               # Env validation at startup
│   │   └── cloudinary.js        # Cloudinary SDK config
│   ├── models/                  # Mongoose schemas
│   ├── controllers/             # Request handlers (thin — delegate to services)
│   ├── routes/                  # Express routers + validation chains
│   ├── middleware/
│   │   ├── auth.js              # JWT protect + role authorize
│   │   ├── validate.js          # express-validator result handler
│   │   ├── upload.js            # Multer memory storage
│   │   ├── security.js          # Helmet + rate limiting
│   │   ├── notFound.js          # 404 handler
│   │   └── errorHandler.js      # Centralized error responses
│   ├── services/                # Business logic & external APIs
│   │   ├── geminiService.js     # All AI operations
│   │   ├── cloudinaryService.js # File upload/delete
│   │   ├── emailService.js      # Transactional email
│   │   ├── notificationService.js
│   │   └── resumeParserService.js # PDF/DOCX text extraction
│   ├── validators/              # express-validator rule sets
│   ├── sockets/
│   │   └── interviewSocket.js
│   ├── utils/
│   │   ├── apiResponse.js       # sendResponse / sendError
│   │   ├── asyncHandler.js
│   │   ├── generateToken.js
│   │   └── accessControl.js     # Resource ownership checks
│   └── scripts/
│       └── seedAdmin.js
├── .env.example
├── package.json
└── render.yaml
```

---

## Database Design

### Entity Relationships

```
User 1──1 Profile
User 1──* Resume
User 1──* Interview (as candidate)
User 1──* Job (as recruiter)
User *──* Job (applicants)

Interview *──1 Resume (optional)
Interview *──1 Job (optional)
Interview 1──* Question
Interview 1──* Answer
Interview 1──1 Report

Question 1──* Answer
```

### Core Schemas (Portfolio Scope)

| Model | Purpose |
|-------|---------|
| **User** | Auth, roles (`candidate`, `recruiter`, `admin`), password reset |
| **Profile** | Extended user info, skills, experience, education |
| **Resume** | Cloudinary file + Gemini analysis (skills, experience, strengths) |
| **Interview** | Session state, role, scores, timestamps |
| **Question** | AI-generated questions per session |
| **Answer** | Candidate responses + per-answer AI evaluation |
| **Report** | Aggregated scores, gaps, roadmap, trends |

### Future-Ready (Not Required Now)

`Job`, `Notification`, `Feedback` — scaffolded for recruiter dashboards, hiring funnel, and multi-tenant expansion.

---

## API Strategy

### Response Format

```json
{
  "success": true,
  "message": "Human-readable message",
  "data": { }
}
```

Errors: `{ "success": false, "message": "...", "errors": [] }`

### Route Modules

| Prefix | Phase | Responsibility |
|--------|-------|----------------|
| `/api/auth` | 1 | Register, login, logout, me, forgot/reset password |
| `/api/users` | 1 | Profile CRUD, avatar, admin user management |
| `/api/resumes` | 2 | Upload, list, analyze, delete |
| `/api/interviews` | 3 | Start, progress, answer, complete, history |
| `/api/reports` | 4 | Reports, roadmap, recommended skills |
| `/api/analytics` | 5 | Candidate/recruiter/admin dashboards |

---

## Middleware Strategy

1. **Security** — Helmet headers, API rate limiting
2. **CORS** — Single SPA origin with credentials
3. **Body parsing** — JSON 10MB limit
4. **Auth** — `protect` on all private routes; `authorize(roles)` per endpoint
5. **Validation** — `express-validator` + `validate` middleware before controllers
6. **Upload** — Multer memory, type/size checks
7. **notFound** — Catch unknown routes
8. **errorHandler** — Mongoose, JWT, duplicate key, Multer errors

---

## Service Layer Strategy

| Service | Responsibility |
|---------|----------------|
| `geminiService` | Resume analysis, question generation, answer evaluation, report generation |
| `resumeParserService` | Extract plain text from PDF/DOCX buffers |
| `cloudinaryService` | Upload/delete files (resumes, avatars, recordings) |
| `emailService` | Password reset emails |
| `notificationService` | In-app notifications |

Controllers orchestrate: validate input → call services → persist models → respond.

---

## Security Strategy

- bcrypt password hashing (12 rounds)
- JWT in httpOnly cookie + `Authorization: Bearer` support
- `secure` + `sameSite` cookies in production
- Role-based access control on every sensitive route
- Resource ownership checks (interviews, reports) — IDOR prevention
- Rate limiting on `/api/auth`
- Helmet security headers
- Env secrets never committed; validated at startup
- Forgot-password responses don't leak account existence
- Recruiter sees only applicant interviews (not all platform data)

---

## Implementation Roadmap

### Phase 1 — Authentication & Users ✅
- Register / login / logout / JWT
- Forgot & reset password (email)
- Profile management
- Validation middleware
- Security headers + rate limits

### Phase 2 — Resume System ✅
- PDF/DOCX upload → Cloudinary
- Text extraction (pdf-parse, mammoth)
- Gemini resume analysis
- Auto-analyze on upload
- Store analysis in MongoDB

### Phase 3 — AI Interview System ✅
- Role-based question generation
- Interview sessions with history
- Text/audio/video answers
- Progress tracking
- Ownership authorization

### Phase 4 — AI Evaluation & Reports ✅
- Per-answer Gemini evaluation (technical, communication, confidence)
- Session report on completion
- Strengths, weaknesses, suggestions
- Learning roadmap

### Phase 5 — Dashboards & Analytics ✅
- Candidate dashboard (stats, trends, resume status)
- Interview history APIs
- Report history APIs
- Progress tracking over time

### Future Phases (Scaffolding Ready)
- Recruiter job postings & candidate pipeline
- Video/voice AI interviews with transcription
- Coding assessments
- Subscriptions & billing
- Multi-tenant organizations

---

## Environment Variables

See `.env.example`. Required: `MONGODB_URI`, `JWT_SECRET`.  
Production also needs: Cloudinary, Gemini, SMTP, `CLIENT_URL`.
