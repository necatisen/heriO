import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import HeartLoader from '@/components/HeartLoader';
import { supabase } from '@/lib/supabase';

/**
 * Deep-link target birthchat://auth/callback.
 * - Google sign-in (browser fallback): the session is set by AuthContext.signInWithGoogle; this
 *   screen only avoids a "page not found" flash and returns to the start screen.
 * - Email confirmation (?from=email&code=…): opened by the "email confirmed" web page. Exchanges the
 *   one-time code so the user is signed in right away. The code only works on the phone where the
 *   account was created; otherwise the login screen says the email is confirmed.
 */
export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string; code?: string; error_description?: string }>();

  useEffect(() => {
    let cancelled = false;
    const code = typeof params.code === 'string' ? params.code : '';
    if (params.from !== 'email') {
      const t = setTimeout(() => router.replace('/'), 400);
      return () => clearTimeout(t);
    }
    (async () => {
      let signedIn = false;
      if (code && !params.error_description) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        // The code may already have been used (screen re-mounted): a session is enough.
        signedIn = !error || !!(await supabase.auth.getSession()).data.session;
      }
      if (cancelled) return;
      // Signed in: the start screen routes on (profile completion, intro or tabs).
      router.replace((signedIn ? '/' : '/auth/login?confirmed=1') as Href);
    })();
    return () => {
      cancelled = true;
    };
  }, [params.from, params.code, params.error_description, router]);

  return (
    <View style={styles.c}>
      <HeartLoader />
    </View>
  );
}

const styles = StyleSheet.create({ c: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' } });
