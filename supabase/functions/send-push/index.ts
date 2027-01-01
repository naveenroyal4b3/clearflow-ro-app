import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';

// Sends push notifications to Android phones through Firebase Cloud Messaging (HTTP v1). Only the
// database calls this (public.send_push, through pg_net), with the shared push_secret from Vault.
// Needs the FCM_SERVICE_ACCOUNT secret: the Firebase service account's JSON key. Tokens Firebase no
// longer knows (app removed, data cleared) are deleted from push_tokens.

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
type Push = { tokens?: unknown; title?: unknown; body?: unknown; link?: unknown };

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const projectUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = defaultKey('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  let account: ServiceAccount;
  try {
    account = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT') || '');
  } catch {
    return new Response('FCM_SERVICE_ACCOUNT is missing or not JSON', { status: 500 });
  }
  if (!projectUrl || !serviceKey || !account?.project_id || !account.client_email || !account.private_key) {
    return new Response('Server configuration is incomplete', { status: 500 });
  }

  const adminClient = createClient(projectUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: secret, error: secretError } = await adminClient.rpc('push_secret');
  if (secretError || typeof secret !== 'string' || !secret) return new Response('Push secret is not set', { status: 500 });
  if (request.headers.get('x-push-secret') !== secret) return new Response('Unauthorized', { status: 401 });

  let push: Push;
  try {
    push = await request.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const tokens = Array.isArray(push.tokens) ? [...new Set(push.tokens.filter((token): token is string => typeof token === 'string' && token.length > 0))] : [];
  const title = String(push.title || '').slice(0, 100);
  const body = String(push.body || '').slice(0, 400);
  const link = String(push.link || '');
  if (!tokens.length || !title) return Response.json({ sent: 0, removed: 0 });

  const accessToken = await googleAccessToken(account);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;
  const stale: string[] = [];
  let sent = 0;

  // A few at a time, so a large announcement does not open hundreds of connections at once.
  for (let start = 0; start < tokens.length; start += 20) {
    await Promise.all(tokens.slice(start, start + 20).map(async token => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title, body },
            data: { link },
            android: { priority: 'high', notification: { channel_id: 'default', color: '#197c70' } }
          }
        })
      });
      if (response.ok) {
        sent += 1;
        return;
      }
      const text = await response.text();
      if (response.status === 404 || text.includes('UNREGISTERED') || (response.status === 400 && text.includes('registration token'))) stale.push(token);
    }));
  }

  if (stale.length) await adminClient.from('push_tokens').delete().in('token', stale);
  return Response.json({ sent, removed: stale.length });
});

// An OAuth access token for Firebase Cloud Messaging, from the service account's signed JWT.
async function googleAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  })}`;
  const pem = account.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${base64Url(signature)}` })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error(`Google sign-in failed: ${JSON.stringify(result)}`);
  return result.access_token as string;
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function defaultKey(variable: string): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get(variable) || '{}') as Record<string, string>;
    return keys.default || Object.values(keys)[0];
  } catch {
    return undefined;
  }
}
