/**
 * Second sign-in step for accounts with two-step verification: the 6-digit code from the authenticator app.
 * Reached after a password / Google sign-in, and from the tabs gate when a session is still "aal1".
 */
import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ShieldCheck } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { BrandLogo } from '@/components/BrandLogo';
import { L } from '@/lib/l10n';
import { needsMfaChallenge, verifiedTotpFactorId, verifyTotpCode } from '@/lib/mfa';

export default function MfaScreen() {
  const { theme } = useTheme();
  const { signOut } = useAuth();
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      // Nothing to do (already verified or two-step is off): go on into the app.
      if (!(await needsMfaChallenge())) {
        router.replace('/(tabs)');
        return;
      }
      setFactorId(await verifiedTotpFactorId());
    })();
  }, []);

  const submit = async () => {
    if (!factorId || busy) return;
    setError('');
    setBusy(true);
    try {
      await verifyTotpCode(factorId, code);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e?.message || L('Kod doğrulanamadı.', 'Could not verify the code.'));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <LinearGradient colors={theme.gradient} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <BrandLogo size="md" glow />
        <View style={styles.card}>
          <ShieldCheck size={36} color="#1D4ED8" />
          <Text style={styles.title}>{L('İki adımlı doğrulama', 'Two-step verification')}</Text>
          <Text style={styles.text}>
            {L('Doğrulama uygulamandaki (Google Authenticator vb.) Birthchat için gösterilen 6 haneli kodu gir.', 'Enter the 6-digit Birthchat code shown in your authenticator app (Google Authenticator etc.).')}
          </Text>
          {!factorId ? (
            <ActivityIndicator color="#1D4ED8" style={{ marginVertical: 20 }} />
          ) : (
            <>
              <TextInput
                value={code}
                onChangeText={(t) => {
                  const v = t.replace(/\D/g, '').slice(0, 6);
                  setCode(v);
                }}
                placeholder="123456"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                onSubmitEditing={submit}
                style={styles.codeInput}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <TouchableOpacity disabled={busy || code.length !== 6} onPress={submit} style={[styles.primary, { opacity: busy || code.length !== 6 ? 0.5 : 1 }]}>
                {busy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryText}>{L('Devam et', 'Continue')}</Text>}
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            onPress={async () => {
              await signOut();
              router.replace('/auth/login');
            }}
            style={{ marginTop: 14 }}>
            <Text style={styles.link}>{L('Çıkış yap', 'Sign out')}</Text>
          </TouchableOpacity>
          <Text style={styles.help}>
            {L('Telefonunu kaybettiysen ve koda ulaşamıyorsan: birthchathelp@gmail.com', 'Lost your phone and cannot get a code? birthchathelp@gmail.com')}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, gap: 20 },
  card: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  text: { fontSize: 14, lineHeight: 20, color: '#475569', textAlign: 'center' },
  codeInput: {
    width: '100%',
    height: 58,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
    color: '#0F172A',
    marginTop: 6,
  },
  error: { color: '#DC2626', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  primary: { width: '100%', height: 52, borderRadius: 26, backgroundColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  link: { color: '#1D4ED8', fontWeight: '700' },
  help: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: 6 },
});
