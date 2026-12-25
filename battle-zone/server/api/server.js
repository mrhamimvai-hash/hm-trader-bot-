import { makeServer } from '../lib/app.js'; import { clerkCheck } from '../lib/clerk.js';
const E = process.env, pk = E.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || E.CLERK_PUBLISHABLE_KEY, clerk = pk && E.CLERK_SECRET_KEY ? clerkCheck({ pk, sk: E.CLERK_SECRET_KEY }) : null;
export default makeServer({ url: E.DATABASE_URL, direct: E.DATABASE_URL_UNPOOLED || E.DATABASE_URL, check: clerk?.check, site: { login: clerk ? (E.LOGIN_WAYS || 'google,facebook').split(',') : [], pk: clerk ? pk : undefined, host: clerk?.host } });
