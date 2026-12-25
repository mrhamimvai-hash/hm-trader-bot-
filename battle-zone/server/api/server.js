import { makeServer } from '../lib/app.js'; import { makeGate } from '../lib/gate.js'; import { clerkCheck } from '../lib/clerk.js'; import { find, used } from '../lib/box.js';
const E = process.env, pk = E.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || E.CLERK_PUBLISHABLE_KEY, clerk = pk && E.CLERK_SECRET_KEY ? clerkCheck({ pk, sk: E.CLERK_SECRET_KEY }) : null;
// with a Postgres of its own the server works right here; without one it lives in a box, together with its database
export default E.DATABASE_URL ? makeServer({ url: E.DATABASE_URL, direct: E.DATABASE_URL_UNPOOLED || E.DATABASE_URL, check: clerk?.check, site: { login: clerk ? (E.LOGIN_WAYS || 'google,facebook').split(',') : [], pk: clerk ? pk : undefined, host: clerk?.host } }) : makeGate({ find, used });
