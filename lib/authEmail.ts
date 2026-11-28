/** Email-confirmation helpers (sign-up confirmation link → necatisen.github.io/birthchat/email-confirmed). */
import { supabase } from '@/lib/supabase';
import { L } from '@/lib/l10n';

export const EMAIL_CONFIRMED_URL = 'https://necatisen.github.io/birthchat/email-confirmed';

/** Seconds between two "send again" taps (Supabase also rate-limits on the server). */
export const RESEND_COOLDOWN_S = 60;

/** Sends the sign-up confirmation email again. Throws a readable error. */
export async function resendConfirmation(email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!clean.includes('@')) throw new Error(L('Geçerli bir e-posta adresi girin.', 'Enter a valid email address.'));
  const { error } = await supabase.auth.resend({ type: 'signup', email: clean, options: { emailRedirectTo: EMAIL_CONFIRMED_URL } });
  if (error) {
    if (/rate limit|seconds/i.test(error.message)) {
      throw new Error(L('Çok sık denedin. Lütfen bir dakika sonra tekrar dene.', 'Too many tries. Please wait a minute and try again.'));
    }
    throw new Error(error.message);
  }
}
