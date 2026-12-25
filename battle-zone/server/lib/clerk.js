import { createRemoteJWKSet, jwtVerify } from 'jose'; import { Refuse } from './people.js';
/** Clerk keeps the login with Google and Facebook. The page brings its token, we ask Clerk itself who that is. */
export function clerkCheck({ pk, sk }) {
  const host = Buffer.from(pk.replace(/^pk_(test|live)_/, ''), 'base64').toString().replace(/\$$/, ''), iss = `https://${host}`, keys = createRemoteJWKSet(new URL(iss + '/.well-known/jwks.json'));
  const check = async b => {
    if (!['google', 'facebook'].includes(b.way)) throw new Refuse('nologin'); let sub; try { sub = (await jwtVerify(String(b.proof), keys, { issuer: iss, algorithms: ['RS256'], clockTolerance: 5 })).payload.sub; } catch { throw new Refuse('login', 401); } if (!/^user_\w+$/.test(sub)) throw new Refuse('login', 401);
    const r = await fetch(`https://api.clerk.com/v1/users/${sub}`, { headers: { authorization: `Bearer ${sk}` } }); if (!r.ok) throw new Error('clerk ' + r.status); const u = await r.json(), x = u.external_accounts.find(x => String(x.provider).replace('oauth_', '') === b.way && x.verification?.status === 'verified'); if (!x) throw new Refuse('login', 401);
    return { way: b.way, sub: String(x.provider_user_id), name: x.first_name || u.first_name || x.username || '' };
  };
  return { check, host };
}
