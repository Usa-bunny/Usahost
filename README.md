# UsaHost v4 — GitHub OAuth Edition

Deploy static sites from GitHub. Now with **real OAuth** — no username input, no tokens stored in localStorage, no Client Secret ever touching the browser.

---

## What Changed

| Before | After |
|--------|-------|
| User types GitHub username | User clicks "Sign in with GitHub" |
| Anonymous public API (60 req/hr) | Authenticated OAuth API (5,000 req/hr) |
| No server needed | Lightweight Express backend |
| No real auth | Secure httpOnly JWT cookie |
| Client ID could be exposed | Client Secret stays server-side only |

---

## Project Structure

```
usahost/
├── server.js          ← Express backend (OAuth + JWT)
├── package.json
├── .env.example       ← Copy → .env and fill in
└── public/
    └── index.html     ← The full frontend SPA
```

---

## Setup

### 1. Create a GitHub OAuth App

1. Go to [github.com/settings/developers](https://github.com/settings/developers)
2. Click **New OAuth App**
3. Fill in:
   - **Application name**: UsaHost (or anything you like)
   - **Homepage URL**: `http://localhost:3000`
   - **Authorization callback URL**: `http://localhost:3000/auth/github/callback`
4. Save → copy the **Client ID** and generate a **Client Secret**

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:
```env
GITHUB_CLIENT_ID=your_client_id_here
GITHUB_CLIENT_SECRET=your_client_secret_here
JWT_SECRET=generate_a_long_random_string_here
PORT=3000
```

Generate a strong JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 3. Install & Run

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000)

---

## Auth Flow (Step by Step)

```
1. User clicks "Sign in with GitHub"
           │
           ▼
2. Browser → GET /auth/github
   Server redirects to:
   https://github.com/login/oauth/authorize
     ?client_id=YOUR_CLIENT_ID
     &scope=read:user+user:email
           │
           ▼
3. User approves on GitHub
   GitHub redirects to:
   http://localhost:3000/auth/github/callback?code=ONE_TIME_CODE
           │
           ▼
4. Server exchanges code for token (server-side, secret never exposed):
   POST https://github.com/login/oauth/access_token
   { client_id, client_secret, code }
           │
           ▼
5. Server fetches GitHub user profile:
   GET https://api.github.com/user
   Authorization: Bearer ACCESS_TOKEN
           │
           ▼
6. Server mints JWT containing { id, username, name, avatar, ghToken }
   Sets httpOnly cookie: usahost_auth=JWT_TOKEN
   Redirects browser to: /?auth=success
           │
           ▼
7. Frontend calls GET /auth/me (cookie sent automatically)
   Server verifies JWT → returns user profile
   Frontend shows logged-in state
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/auth/github` | Start OAuth flow (redirects to GitHub) |
| `GET` | `/auth/github/callback` | OAuth callback (exchanges code → sets cookie) |
| `GET` | `/auth/me` | Returns current user from JWT cookie |
| `POST` | `/auth/logout` | Clears the auth cookie |

---

## Security Notes

- **Client Secret** lives only in `.env` — never sent to the browser
- **GitHub access token** is embedded in the JWT, stored in an `httpOnly` cookie (JS cannot read it)
- The frontend accesses the token only via `/auth/me` response, not `localStorage`
- Cookie is `sameSite: 'lax'` to prevent CSRF on normal navigation
- For production, set `COOKIE_SECURE=true` and run behind HTTPS

---

## Production Deployment

Update your `.env`:
```env
FRONTEND_URL=https://your-domain.com
COOKIE_SECURE=true
```

Update your GitHub OAuth App:
- **Homepage URL**: `https://your-domain.com`
- **Callback URL**: `https://your-domain.com/auth/github/callback`

Deploy to any Node.js host (Railway, Fly.io, Render, VPS, etc.).

---

<p align="center">🎮 <strong>Created by <a href="https://github.com/Usa-bunny">Usa-bunny</a></strong></p>

