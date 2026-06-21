import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';

const JWT_SECRET = process.env.JWT_SECRET || 'default-secret-change-in-production';
const SESSION_COOKIE = 'session_token';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days in seconds

/** Hash a password using bcrypt */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/** Compare a plain password against a bcrypt hash */
export async function comparePassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Create a simple JWT token (base64-encoded payload + HMAC signature) */
export function createToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  const signature = createSignature(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}

/** Verify and decode a JWT token */
export function verifyToken(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expectedSig = createSignature(`${header}.${body}`);
    if (signature !== expectedSig) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    return payload;
  } catch {
    return null;
  }
}

/** Create HMAC-SHA256 signature */
function createSignature(data: string): string {
  const crypto = require('crypto');
  return crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
}

/** Set session cookie on a response */
export function setSessionCookie(
  response: NextResponse,
  token: string
): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COZE_PROJECT_ENV === 'PROD',
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE,
    path: '/',
  });
}

/** Clear session cookie on a response */
export function clearSessionCookie(response: NextResponse): void {
  response.cookies.delete(SESSION_COOKIE);
}

/** Get current user from request cookie */
export function getCurrentUser(request: NextRequest): { userId: number; username: string } | null {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const userId = payload.userId as number;
  const username = payload.username as string;
  if (!userId || !username) return null;
  return { userId, username };
}
