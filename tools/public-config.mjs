import { Buffer } from 'node:buffer';
import { URL } from 'node:url';

const API_BASE_URL = 'NEXT_PUBLIC_API_BASE_URL';
const SUPABASE_URL = 'NEXT_PUBLIC_SUPABASE_URL';
const SUPABASE_KEY = 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY';

const BASE64URL_SEGMENT = /^[A-Za-z0-9_-]+$/;
const PUBLISHABLE_KEY = /^sb_publishable_[A-Za-z0-9_-]+$/;
const UNSAFE_URL_CHARACTERS = /[\s\u0000-\u001f\u007f\\]/;

function invalidUrl(name) {
  throw new Error(`${name} must be an http(s) URL without credentials, query, or fragment`);
}

function invalidKey(name) {
  throw new Error(`${name} must be a Supabase publishable key or anon JWT`);
}

function validateUrl(name, value) {
  if (!/^https?:\/\/[^/\\]/i.test(value) || UNSAFE_URL_CHARACTERS.test(value)) {
    invalidUrl(name);
  }
  if (value.includes('?') || value.includes('#')) invalidUrl(name);

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    invalidUrl(name);
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    invalidUrl(name);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    invalidUrl(name);
  }

  const authority = value.slice(value.indexOf('//') + 2).split(/[/?#]/)[0];
  if (authority.includes('@')) invalidUrl(name);

  return value;
}

function isAnonJwt(value) {
  const segments = value.split('.');
  if (segments.length !== 3) return false;
  if (!segments.every((segment) => BASE64URL_SEGMENT.test(segment))) return false;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
  } catch {
    return false;
  }

  return payload !== null
    && typeof payload === 'object'
    && !Array.isArray(payload)
    && payload.role === 'anon';
}

function validateKey(name, value) {
  if (PUBLISHABLE_KEY.test(value) || isAnonJwt(value)) return value;
  invalidKey(name);
}

export function publicConfig(env) {
  if (env === null || typeof env !== 'object' || Array.isArray(env)) {
    throw new TypeError('env must be an object');
  }

  const read = (name) => {
    if (!Object.hasOwn(env, name) || typeof env[name] !== 'string') {
      throw new TypeError(`${name} must be a string`);
    }
    return env[name];
  };

  const apiBaseUrl = validateUrl(API_BASE_URL, read(API_BASE_URL));
  const supabaseUrl = validateUrl(SUPABASE_URL, read(SUPABASE_URL));
  const supabaseKey = validateKey(SUPABASE_KEY, read(SUPABASE_KEY));

  return {
    NEXT_PUBLIC_API_BASE_URL: apiBaseUrl,
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: supabaseKey,
  };
}
