/**
 * Two-step verification with an authenticator app (TOTP, Supabase Auth MFA).
 * Optional per user (Settings → Two-step verification). When it is on, a password / Google sign-in
 * only gives an "aal1" session; the database refuses data until the 6-digit code is entered ("aal2"),
 * see migration 20261128160000_mfa_enforce.sql.
 */
import { supabase } from '@/lib/supabase';
import { L } from '@/lib/l10n';

export type TotpEnrollment = { factorId: string; secret: string; uri: string; qrSvg: string };

/** Turns Supabase MFA errors into short readable text. */
function mfaError(e: { message?: string } | null | undefined): Error {
  const m = String(e?.message || '');
  if (/invalid|incorrect|expired/i.test(m) && /code|totp|challenge/i.test(m)) {
    return new Error(L('Kod hatalı ya da süresi dolmuş. Uygulamadaki güncel kodu gir.', 'The code is wrong or expired. Enter the current code from the app.'));
  }
  if (/rate limit|too many/i.test(m)) return new Error(L('Çok fazla deneme. Biraz bekleyip tekrar dene.', 'Too many attempts. Wait a bit and try again.'));
  return new Error(m || L('Bir hata oluştu.', 'An error occurred.'));
}

/** The user's verified authenticator factor id, or null when two-step verification is off. */
export async function verifiedTotpFactorId(): Promise<string | null> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return null;
  return data?.totp?.find((f) => f.status === 'verified')?.id ?? null;
}

/** True when this session still has to enter the 6-digit code (two-step on, code not entered yet). */
export async function needsMfaChallenge(): Promise<boolean> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}

/** Starts setup: removes half-finished setups, creates a new secret for the authenticator app. */
export async function startTotpEnrollment(): Promise<TotpEnrollment> {
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) {
    if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Birthchat ${Date.now()}`, issuer: 'Birthchat' });
  if (error || !data) throw mfaError(error);
  return { factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qrSvg: data.totp.qr_code };
}

/** Checks a 6-digit code (finishes setup, or completes sign-in). The session becomes aal2. */
export async function verifyTotpCode(factorId: string, code: string): Promise<void> {
  const clean = code.replace(/\D/g, '');
  if (clean.length !== 6) throw new Error(L('6 haneli kodu gir.', 'Enter the 6-digit code.'));
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
  if (error) throw mfaError(error);
}

/** Turns two-step verification off. Needs a current code (Supabase requires aal2 to remove a factor). */
export async function disableTotp(factorId: string, code: string): Promise<void> {
  await verifyTotpCode(factorId, code);
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw mfaError(error);
  // Drop the aal2 claim from the current token so the session matches the new state.
  await supabase.auth.refreshSession().catch(() => {});
}
