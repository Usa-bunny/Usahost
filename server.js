/**
 * UsaHost v4 — GitHub OAuth Backend
 * 
 * Setup:
 *   1. Create a GitHub OAuth App at https://github.com/settings/developers
 *      - Homepage URL: http://localhost:3000
 *      - Callback URL: http://localhost:3000/auth/github/callback
 *   2. Copy .env.example → .env and fill in your credentials
 *   3. npm install && node server.js
 */

import express from 'express';
import fetch from 'node-fetch';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// ══ VALIDATE ENV ══
const required = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'JWT_SECRET'];
const missing = required.filter(k => !process.env[k]);
if (missing.length) {
  console.error('❌ Missing environment variables:', missing.join(', '));
  console.error('   Copy .env.example → .env and fill in your credentials.');
  process.exit(1);
}

const {
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  JWT_SECRET,
  JWT_EXPIRES_IN = '7d',
  FRONTEND_URL = `http://localhost:${PORT}`,
  COOKIE_SECURE = 'false',
} = process.env;

// ══ MIDDLEWARE ══
app.use(express.json());
app.use(cookieParser());
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
}));

// Serve the frontend HTML
app.use(express.static(path.join(__dirname, 'public')));

// ══ HELPERS ══
function createJWT(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function verifyJWT(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function setAuthCookie(res, token) {
  res.cookie('usahost_auth', token, {
    httpOnly: true,
    secure: COOKIE_SECURE === 'true',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  });
}

// ══ AUTH ROUTES ══

/**
 * GET /auth/github
 * Redirects the browser to GitHub's OAuth consent screen.
 */
app.get('/auth/github', (req, res) => {
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    scope: 'read:user user:email',
    // Optional: state parameter for CSRF protection
    // state: crypto.randomUUID(),
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
});

/**
 * GET /auth/github/callback
 * GitHub redirects here after the user approves the OAuth app.
 * Exchanges the one-time `code` for a real access token, fetches the
 * GitHub user profile, mints a JWT, and redirects back to the frontend.
 */
app.get('/auth/github/callback', async (req, res) => {
  const { code, error } = req.query;

  if (error || !code) {
    console.error('GitHub OAuth error:', error);
    return res.redirect(`/?auth_error=${encodeURIComponent(error || 'no_code')}`);
  }

  try {
    // Step 1 — Exchange code for access token (server-side, secret stays hidden)
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
      }),
    });

    const tokenData = await tokenRes.json();

    if (tokenData.error || !tokenData.access_token) {
      console.error('Token exchange failed:', tokenData);
      return res.redirect('/?auth_error=token_exchange_failed');
    }

    const accessToken = tokenData.access_token;

    // Step 2 — Fetch GitHub user profile
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github.v3+json',
      },
    });

    if (!userRes.ok) {
      return res.redirect('/?auth_error=user_fetch_failed');
    }

    const ghUser = await userRes.json();

    // Step 3 — Optionally fetch primary email if not public
    let email = ghUser.email;
    if (!email) {
      try {
        const emailRes = await fetch('https://api.github.com/user/emails', {
          headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github.v3+json' },
        });
        if (emailRes.ok) {
          const emails = await emailRes.json();
          const primary = emails.find(e => e.primary && e.verified);
          email = primary?.email || null;
        }
      } catch { /* email is optional */ }
    }

    // Step 4 — Build the user payload we'll put in our JWT
    // IMPORTANT: We store the GitHub access_token so the frontend can
    // use it for API calls (repo listing, etc.) with a 5,000 req/hr limit.
    const userPayload = {
      id: ghUser.id,
      username: ghUser.login,
      name: ghUser.name || ghUser.login,
      email,
      avatar: ghUser.avatar_url,
      // Store the GitHub token so the frontend benefits from OAuth rate limits
      ghToken: accessToken,
    };

    // Step 5 — Mint JWT and set httpOnly cookie
    const jwtToken = createJWT(userPayload);
    setAuthCookie(res, jwtToken);

    // Step 6 — Redirect to frontend (session established via cookie)
    res.redirect('/?auth=success');
  } catch (err) {
    console.error('OAuth callback error:', err);
    res.redirect('/?auth_error=server_error');
  }
});

/**
 * GET /auth/me
 * Returns the logged-in user from the JWT cookie.
 * Called by the frontend on page load to restore session.
 */
app.get('/auth/me', (req, res) => {
  const token = req.cookies?.usahost_auth;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  const user = verifyJWT(token);
  if (!user) return res.status(401).json({ error: 'Invalid or expired session' });

  // Return user info (exclude sensitive fields if needed)
  const { id, username, name, email, avatar, ghToken } = user;
  res.json({ id, username, name, email, avatar, ghToken });
});

/**
 * POST /auth/logout
 * Clears the auth cookie.
 */
app.post('/auth/logout', (req, res) => {
  res.clearCookie('usahost_auth', { path: '/' });
  res.json({ ok: true });
});

// ══ SPA FALLBACK ══
// All other routes → serve the frontend HTML
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ══ START ══
app.listen(PORT, () => {
  console.log(`\n🚀 UsaHost server running on http://localhost:${PORT}`);
  console.log(`   GitHub OAuth callback: http://localhost:${PORT}/auth/github/callback`);
  console.log(`   Make sure this callback URL is registered in your GitHub OAuth App.\n`);
});
