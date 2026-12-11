#!/usr/bin/env node
/**
 * Delete user accounts as an admin (e.g. old test accounts), the same way the in-app
 * "Delete account" button does: the delete-account edge function removes the user's files
 * (avatars, chat media, verification images), anonymizes their messages and deletes the account.
 *
 * Needs the service_role key in the environment (never commit it, never paste it into chats):
 *   PowerShell:  $env:SUPABASE_SERVICE_ROLE_KEY="<key>"; node scripts/admin-delete-users.cjs
 *   Git Bash:    SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/admin-delete-users.cjs
 *
 * Usage:
 *   node scripts/admin-delete-users.cjs                         → list all accounts
 *   node scripts/admin-delete-users.cjs --delete a@x.com,b@y.com → dry run: shows what would be deleted
 *   node scripts/admin-delete-users.cjs --delete a@x.com --yes   → deletes
 *   node scripts/admin-delete-users.cjs --file ids.txt --yes     → one email or user id per line
 *
 * Protected (never deleted): staff (admins/moderators) and the Play review account.
 */
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..');
const { createClient } = require(path.join(root, 'node_modules/@supabase/supabase-js'));

const env = Object.fromEntries(
  fs.readFileSync(path.join(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')])
);
const URL_ = env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
/** Google Play logs in with this account during reviews. */
const REVIEW_ACCOUNT = 'birthchathelp@gmail.com';

if (!SERVICE) {
  console.error('SUPABASE_SERVICE_ROLE_KEY is not set (Supabase → Project Settings → API Keys → service_role).');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);

const args = process.argv.slice(2);
const argVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const confirmed = args.includes('--yes');
let targets = [];
if (argVal('--delete')) targets = argVal('--delete').split(',');
if (argVal('--file')) targets = fs.readFileSync(argVal('--file'), 'utf8').split(/\r?\n/);
targets = targets.map((t) => t.trim().toLowerCase()).filter((t) => t && !t.startsWith('#'));

async function allUsers() {
  const out = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return out;
}

const day = (s) => (s ? s.slice(0, 10) : '-');

async function deleteOne(user) {
  // Sign in as the user without sending an email (one-time magic-link token), then call the same
  // edge function the app uses, so files and messages are cleaned up exactly like a self-deletion.
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  if (linkErr) throw new Error(`link: ${linkErr.message}`);
  const userClient = createClient(URL_, ANON, opts);
  const { data: otp, error: otpErr } = await userClient.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (otpErr || !otp.session) throw new Error(`sign-in: ${otpErr?.message || 'no session'}`);
  const { data, error } = await userClient.functions.invoke('delete-account', { method: 'POST' });
  if (error || !data?.success) throw new Error(`delete-account: ${error?.message || data?.message}`);
  const { data: still } = await admin.auth.admin.getUserById(user.id);
  if (still?.user) throw new Error('account still exists');
  return data.files_removed ?? 0;
}

(async () => {
  const users = await allUsers();
  const { data: staff } = await admin.from('staff_roles').select('user_id, role');
  const staffIds = new Map((staff || []).map((s) => [s.user_id, s.role]));
  const { data: profiles } = await admin.from('profiles').select('id, full_name');
  const names = new Map((profiles || []).map((p) => [p.id, p.full_name]));
  const protectedReason = (u) =>
    staffIds.has(u.id) ? staffIds.get(u.id) : (u.email || '').toLowerCase() === REVIEW_ACCOUNT ? 'review account' : '';

  if (!targets.length) {
    console.log(`${users.length} accounts (created · last sign-in · email · name · id)\n`);
    for (const u of users.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
      const p = protectedReason(u);
      console.log(`${day(u.created_at)}  ${day(u.last_sign_in_at)}  ${u.email || '-'}  ·  ${names.get(u.id) || '-'}  ·  ${u.id}${p ? `   [protected: ${p}]` : ''}`);
    }
    console.log('\nTo delete: --delete email1,email2 (dry run), then add --yes.');
    return;
  }

  const picked = [];
  for (const t of targets) {
    const u = users.find((x) => x.id === t || (x.email || '').toLowerCase() === t);
    if (!u) console.log(`NOT FOUND  ${t}`);
    else if (protectedReason(u)) console.log(`SKIP       ${u.email}  (protected: ${protectedReason(u)})`);
    else picked.push(u);
  }
  if (!picked.length) return console.log('\nNothing to delete.');

  console.log(`\n${confirmed ? 'Deleting' : 'Would delete'} ${picked.length} account(s):`);
  for (const u of picked) console.log(`  ${u.email}  ·  ${names.get(u.id) || '-'}  ·  created ${day(u.created_at)}`);
  if (!confirmed) return console.log('\nDry run only. Run again with --yes to delete. This cannot be undone.');

  let ok = 0;
  for (const u of picked) {
    try {
      const files = await deleteOne(u);
      ok++;
      console.log(`DELETED    ${u.email}  (${files} files removed)`);
    } catch (e) {
      console.log(`FAILED     ${u.email}  — ${e.message}`);
    }
  }
  console.log(`\n${ok}/${picked.length} deleted.`);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
