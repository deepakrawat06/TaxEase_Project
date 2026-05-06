# GST/ITR Filing Platform — Backend

MERN stack backend for GST & ITR filing with authentication, document management, real-time chat, notifications, and audit logs.

---

## Quick Start

```bash
cd backend
cp .env.example .env      # fill in your values
npm install
npm run dev               # nodemon watch mode
```

---

## Environment Variables

See `.env.example` — fill all values before running.

---

## API Reference

Base URL: `http://localhost:5000/api`

All protected routes require: `Authorization: Bearer <accessToken>`

---

### Auth  `/api/auth`

| Method | Route | Auth | Body | Description |
|--------|-------|------|------|-------------|
| POST | `/send-otp` | No | `{ email }` | Send OTP to email |
| POST | `/verify-otp` | No | `{ email, otp }` | Verify OTP → returns tokens |
| POST | `/google` | No | `{ idToken }` | Google OAuth login |
| POST | `/refresh` | No | cookie/`{ refreshToken }` | Rotate refresh token |
| POST | `/logout` | Yes | — | Revoke refresh token |

---

### User  `/api/user`

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/profile` | Get own profile |
| PATCH | `/profile` | Update name, phone, PAN, Aadhaar, notification prefs |
| GET | `/profile/sensitive` | Get decrypted PAN & Aadhaar |
| GET | `/requests` | List own filing requests (filter: `?status=&type=&page=&limit=`) |
| GET | `/requests/:id` | Get single request with timeline + documents |

---

### Filing  `/api/filing`

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/checklist?type=GST&subtype=GSTR-1` | Get document checklist for filing type |
| POST | `/request` | Create GST/ITR request |
| POST | `/request/:id/documents` | Upload document (`multipart/form-data`, field: `file`, body: `docName`) |
| POST | `/documents/:docId/reupload` | Re-upload rejected document |
| GET | `/documents/:docId/url` | Get 15-min presigned S3 URL |

**Create Request body:**
```json
{
  "type": "GST",
  "subtype": "GSTR-3B",
  "financialYear": "2024-25",
  "description": "Optional notes"
}
```

---

### Admin  `/api/admin`  (role: admin / ca)

| Method | Route | Role | Description |
|--------|-------|------|-------------|
| GET | `/users` | admin | List all users (filter: `?role=&search=`) |
| PATCH | `/users/:id/role` | admin | Update user role |
| GET | `/requests` | admin, ca | List all requests (filter: `?status=&type=&caId=`) |
| PATCH | `/requests/:id/status` | admin, ca | Update filing status + note |
| PATCH | `/requests/:id/assign-ca` | admin | Assign CA to request |
| PATCH | `/documents/:docId/review` | admin, ca | Approve or reject document |
| GET | `/audit-logs` | admin | Get audit trail (`?targetId=&actorId=`) |

**Status values:** `submitted` → `under_review` → `docs_rejected` → `processing` → `filed` → `completed`

---

### Chat  `/api/chat`

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/:requestId/messages` | Get paginated messages |
| POST | `/:requestId/messages` | Send a message |

---

## Socket.IO Events

Connect with: `{ auth: { token: '<accessToken>' } }`

| Event (emit) | Payload | Description |
|---|---|---|
| `join:request` | `requestId` | Join a request's chat room |
| `leave:request` | `requestId` | Leave chat room |
| `chat:send` | `{ requestId, message }` | Send message (ack returns msg) |
| `chat:typing` | `{ requestId }` | Broadcast typing indicator |

| Event (listen) | Payload | Description |
|---|---|---|
| `chat:message` | message object | New chat message in room |
| `chat:typing` | `{ userId, name }` | Someone is typing |
| `request:status` | `{ requestId, status }` | Your request status changed |

---

## Filing Status Flow

```
submitted → under_review → processing → filed → completed
                ↓
          docs_rejected → (re-upload) → under_review
```

---

## Document Checklists

Automatically generated based on `type` + `subtype`:

- **GST_REGISTRATION** — PAN, Aadhaar, Address proof, Bank statement, Photo
- **GSTR-1** — Sales invoices, GSTIN cert
- **GSTR-3B** — Purchase + sales invoices, GSTIN cert
- **GSTR-9** — Annual summaries, ITC ledger
- **ITR-1** — PAN, Aadhaar, Form 16
- **ITR-2** — Above + Capital gains statement
- **ITR-3** — P&L, Balance sheet, bank statements, Form 26AS
- **ITR-4** — Bank statements, Form 26AS

---

## Security Notes

- PAN and Aadhaar encrypted with **AES-256-GCM** before storing
- Documents stored in **S3 with server-side encryption**
- Access to document URLs via **15-minute presigned URLs only**
- Refresh tokens are **hashed (bcrypt)** before storage
- OTPs are **hashed**, expire in 5 min, rate-limited to 5 requests/10 min
- All role escalation and sensitive actions are **audit-logged**
