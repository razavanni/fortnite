import { HttpError } from './fortnite-api.ts';

// Unofficial: Epic's own Fortnite PC client (see github.com/MixV2/EpicResearch docs/auth).
// Epic offers no public OAuth scope for Fortnite inventories, so community tools all do this.
const CLIENT_ID = 'ec684b8c687f479fadea3cb2ad83f5c6';
const CLIENT_SECRET = 'e1f31c211f28413186262d37a13fc84d';
const ACCOUNT = 'https://account-public-service-prod.ol.epicgames.com/account/api';
const MCP = 'https://fngw-mcp-gc-livefn.ol.epicgames.com/fortnite/api/game/v2/profile';

// wrapped in the login page: when logged out, the redirect endpoint alone returns authorizationCode: null
export const LOGIN_URL = `https://www.epicgames.com/id/login?redirectUrl=${encodeURIComponent(
  `https://www.epicgames.com/id/api/redirect?clientId=${CLIENT_ID}&responseType=code`,
)}`;

async function epic(url: string, init: RequestInit) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status === 400 ? 400 : 502, body.errorMessage ?? `Epic returned ${res.status}`);
  return body;
}

/** Lowercased cosmetic ids from athena profile items ("AthenaCharacter:cid_x" -> "cid_x"). */
export function ownedIds(items: Record<string, { templateId: string }>): string[] {
  return Object.values(items)
    .map((i) => i.templateId)
    .filter((t) => t.startsWith('Athena'))
    .map((t) => t.slice(t.indexOf(':') + 1).toLowerCase());
}

/** Exchanges a one-time authorization code, reads the BR locker, then kills the token. Nothing is stored. */
export async function importLocker(code: string) {
  const token = await epic(`${ACCOUNT}/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code }),
  });
  try {
    const profile = await epic(`${MCP}/${token.account_id}/client/QueryProfile?profileId=athena&rvn=-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `bearer ${token.access_token}` },
      body: '{}',
    });
    return {
      displayName: token.displayName as string,
      owned: ownedIds(profile.profileChanges[0].profile.items),
    };
  } finally {
    // too many open sessions locks the account out of auth for hours
    await fetch(`${ACCOUNT}/oauth/sessions/kill/${token.access_token}`, {
      method: 'DELETE',
      headers: { Authorization: `bearer ${token.access_token}` },
    }).catch(() => {});
  }
}
