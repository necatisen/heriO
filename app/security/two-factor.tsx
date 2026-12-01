/**
 * Settings → Two-step verification (authenticator app, TOTP).
 * Off → set up: open the code in the authenticator app (same phone) or scan the QR / type the key
 * (other device), then confirm with a 6-digit code. On → turn off with a current code.
 */
import { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SvgXml } from 'react-native-svg';
import { ArrowLeft, ShieldCheck, ShieldOff, Copy, ExternalLink, KeyRound } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { L } from '@/lib/l10n';
import { disableTotp, startTotpEnrollment, verifiedTotpFactorId, verifyTotpCode, type TotpEnrollment } from '@/lib/mfa';

/** Supabase returns the QR as an SVG data URL. */
function svgFromDataUrl(qr: string): string {
  const raw = qr.startsWith('data:') ? qr.slice(qr.indexOf(',') + 1) : qr;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function TwoFactorScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enroll, setEnroll] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [disabling, setDisabling] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setFactorId(await verifiedTotpFactorId());
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const begin = async () => {
    setError('');
    setBusy(true);
    try {
      setEnroll(await startTotpEnrollment());
      setCode('');
    } catch (e: any) {
      setError(e?.message || L('Kurulum başlatılamadı.', 'Could not start setup.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmEnroll = async () => {
    if (!enroll) return;
    setError('');
    setBusy(true);
    try {
      await verifyTotpCode(enroll.factorId, code);
      setEnroll(null);
      setCode('');
      await refresh();
      Alert.alert(
        L('İki adımlı doğrulama açıldı', 'Two-step verification is on'),
        L(
          'Bundan sonra yeni bir girişte şifrenden sonra doğrulama uygulamasındaki 6 haneli kod istenecek. Uygulamayı silersen ya da telefonunu değiştirirsen kodları taşımayı unutma.',
          'From now on, each new sign-in asks for the 6-digit code from your authenticator app after your password. Move your codes if you change phones or remove the app.'
        )
      );
    } catch (e: any) {
      setError(e?.message || L('Kod doğrulanamadı.', 'Could not verify the code.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDisable = async () => {
    if (!factorId) return;
    setError('');
    setBusy(true);
    try {
      await disableTotp(factorId, code);
      setDisabling(false);
      setCode('');
      await refresh();
      Alert.alert(L('İki adımlı doğrulama kapatıldı', 'Two-step verification is off'));
    } catch (e: any) {
      setError(e?.message || L('Kapatılamadı.', 'Could not turn it off.'));
    } finally {
      setBusy(false);
    }
  };

  const codeInput = (onSubmit: () => void) => (
    <>
      <TextInput
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
        placeholder="123456"
        placeholderTextColor={theme.textSecondary}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        style={[styles.codeInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
        onSubmitEditing={onSubmit}
      />
      {error ? <Text style={[styles.error, { color: theme.error }]}>{error}</Text> : null}
      <TouchableOpacity
        disabled={busy || code.length !== 6}
        onPress={onSubmit}
        style={[styles.primary, { backgroundColor: theme.primary, opacity: busy || code.length !== 6 ? 0.5 : 1 }]}>
        {busy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryText}>{L('Onayla', 'Confirm')}</Text>}
      </TouchableOpacity>
    </>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.cardBackground }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.back} accessibilityLabel={L('Geri', 'Back')}>
          <ArrowLeft size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>{L('İki adımlı doğrulama', 'Two-step verification')}</Text>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {factorId ? (
            <View style={[styles.card, { backgroundColor: theme.cardBackground }]}>
              <View style={styles.row}>
                <ShieldCheck size={28} color="#16A34A" />
                <Text style={[styles.cardTitle, { color: theme.text }]}>{L('Açık', 'On')}</Text>
              </View>
              <Text style={[styles.text, { color: theme.textSecondary }]}>
                {L(
                  'Hesabın korunuyor: yeni bir girişte şifrenden sonra doğrulama uygulamasındaki kod isteniyor.',
                  'Your account is protected: each new sign-in asks for the code from your authenticator app after your password.'
                )}
              </Text>
              {disabling ? (
                <>
                  <Text style={[styles.label, { color: theme.text }]}>{L('Kapatmak için uygulamadaki güncel kodu gir', 'Enter the current code to turn it off')}</Text>
                  {codeInput(confirmDisable)}
                </>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setDisabling(true);
                    setCode('');
                    setError('');
                  }}
                  style={[styles.secondary, { borderColor: theme.error }]}>
                  <ShieldOff size={18} color={theme.error} />
                  <Text style={[styles.secondaryText, { color: theme.error }]}>{L('Kapat', 'Turn off')}</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : enroll ? (
            <View style={[styles.card, { backgroundColor: theme.cardBackground }]}>
              <Text style={[styles.step, { color: theme.text }]}>1. {L('Kodu doğrulama uygulamana ekle', 'Add the code to your authenticator app')}</Text>
              <Text style={[styles.text, { color: theme.textSecondary }]}>
                {L(
                  'Google Authenticator, Microsoft Authenticator veya benzeri bir uygulama kullan. Uygulama bu telefondaysa aşağıdaki butona dokun.',
                  'Use Google Authenticator, Microsoft Authenticator or a similar app. If the app is on this phone, tap the button below.'
                )}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  Linking.openURL(enroll.uri).catch(() =>
                    Alert.alert(
                      L('Uygulama bulunamadı', 'No app found'),
                      L('Önce Play Store’dan Google Authenticator’ı yükle, sonra tekrar dene ya da anahtarı elle gir.', 'Install Google Authenticator from the Play Store first, then try again or type the key by hand.')
                    )
                  )
                }
                style={[styles.primary, { backgroundColor: theme.primary }]}>
                <ExternalLink size={18} color="#FFF" />
                <Text style={styles.primaryText}>{L('Doğrulama uygulamasında aç', 'Open in authenticator app')}</Text>
              </TouchableOpacity>

              <Text style={[styles.text, { color: theme.textSecondary, marginTop: 14 }]}>
                {L('Uygulama başka bir cihazdaysa bu kodu tara ya da anahtarı elle gir:', 'If the app is on another device, scan this code or type the key:')}
              </Text>
              <View style={styles.qrBox}>
                <SvgXml xml={svgFromDataUrl(enroll.qrSvg)} width={180} height={180} />
              </View>
              <TouchableOpacity
                onPress={async () => {
                  await Clipboard.setStringAsync(enroll.secret);
                  Alert.alert(L('Kopyalandı', 'Copied'));
                }}
                style={[styles.secretRow, { borderColor: theme.border }]}>
                <KeyRound size={16} color={theme.textSecondary} />
                <Text selectable style={[styles.secret, { color: theme.text }]}>
                  {enroll.secret.replace(/(.{4})/g, '$1 ').trim()}
                </Text>
                <Copy size={16} color={theme.primary} />
              </TouchableOpacity>

              <Text style={[styles.step, { color: theme.text, marginTop: 18 }]}>2. {L('Uygulamadaki 6 haneli kodu gir', 'Enter the 6-digit code from the app')}</Text>
              {codeInput(confirmEnroll)}
              <TouchableOpacity onPress={() => setEnroll(null)} style={{ alignSelf: 'center', marginTop: 12 }}>
                <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>{L('Vazgeç', 'Cancel')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: theme.cardBackground }]}>
              <View style={styles.row}>
                <ShieldOff size={28} color={theme.textSecondary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>{L('Kapalı', 'Off')}</Text>
              </View>
              <Text style={[styles.text, { color: theme.textSecondary }]}>
                {L(
                  'Açarsan, şifren başkasının eline geçse bile telefonundaki doğrulama uygulamasının kodu olmadan hesabına girilemez.',
                  'When it is on, nobody can get into your account without the code from the authenticator app on your phone, even if they know your password.'
                )}
              </Text>
              {error ? <Text style={[styles.error, { color: theme.error }]}>{error}</Text> : null}
              <TouchableOpacity disabled={busy} onPress={begin} style={[styles.primary, { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 }]}>
                {busy ? <ActivityIndicator color="#FFF" /> : <ShieldCheck size={18} color="#FFF" />}
                <Text style={styles.primaryText}>{L('İki adımlı doğrulamayı aç', 'Turn on two-step verification')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 1, gap: 8 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', flex: 1 },
  body: { padding: 16, paddingBottom: 40 },
  card: { borderRadius: 18, padding: 18, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 18, fontWeight: '800' },
  text: { fontSize: 14, lineHeight: 20 },
  step: { fontSize: 15, fontWeight: '800' },
  label: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 25, marginTop: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 23, borderWidth: 1.5, marginTop: 8 },
  secondaryText: { fontSize: 15, fontWeight: '800' },
  qrBox: { alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 10, borderRadius: 12 },
  secretRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  secret: { flex: 1, fontSize: 14, fontWeight: '700', letterSpacing: 1 },
  codeInput: { borderWidth: 1, borderRadius: 14, height: 56, fontSize: 26, fontWeight: '800', letterSpacing: 8, textAlign: 'center', marginTop: 6 },
  error: { fontSize: 13, fontWeight: '600' },
});
