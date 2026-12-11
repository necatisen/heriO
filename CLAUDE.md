# Birthchat – çalışma kuralları

Expo 55 / React Native 0.83 tanışma ve sohbet uygulaması.
- Backend: Supabase, proje `qdizonkrsvcyjqjxcmxp` (**Frankfurt, eu-central-1**). Eski Seul projesi `mhqdanpmutrlefwzjukz` artık kullanılmıyor.
- Google Play paket adı: `com.necatisen.birthchat` (yeni uygulama). Sürüm 1.0.0'dan başlar.
- Marka: `lib/brand.ts` (lacivert gece zemini + mavi→mor→pembe gradyan), logo kaynağı `assets/images/birthchat-logo-source.jpg`.

## Dil (7 dil zorunlu: tr, en, de, fr, es, ru, ar)

- Ekranda görünen **her** metin `L('Türkçe', 'English')` ile yazılır (`lib/l10n.ts`). Değişken: `L('{0} mesaj', '{0} messages', [n])`.
- `language === 'tr' ? ... : ...` ile metin yazma. Diğer diller `lib/locales/<dil>.json` içinde Türkçe metin anahtarıyla tutulur.
- Yeni metin ekledikten sonra: `node scripts/i18n-check.cjs --write-source --hardcoded` → eksik çevirileri 5 dosyaya ekle, `problems=0` olmalı.
- Dil hesaba kaydedilir (`profiles.preferred_language`); girişte hesabın dili uygulanır.

## Her değişiklik isteğinden sonra (mobil dahil)

1. Değişikliği yap; `npx tsc --noEmit` ile değişen dosyalarda yeni hata olmadığını kontrol et.
2. `node scripts/i18n-check.cjs` → `problems=0`.
3. Backend değiştiyse: `SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/e2e-backend-test.cjs` → hepsi PASS.
4. Sürüm kodunu artır: `app.json` → `expo.android.versionCode` (+1). Görünen sürüm gerekirse `npm run version:patch`.
5. AAB derle (Windows, ~5–20 dk, bilgisayar uykuya geçmemeli):
   ```
   cd android && gradlew.bat bundleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a
   ```
   Çıktıyı `C:\MOBIL_APP\BirthChat\release\birthchat-v<versionName>-<versionCode>.aab` olarak kopyala, eskileri sil.
   Proje klasörü taşınır/yeniden adlandırılırsa önce `android/build`, `android/app/.cxx`, `android/app/build` ve `node_modules/**/android/{.cxx,build}` silinmeli (eski yolu önbellekte tutar).
6. GitHub'a yedekle: `git add -A && git commit -m "<özet>" && git push origin main`.
7. Kullanıcıya AAB yolunu ve Play Console adımlarını kısaca bildir (`store/google-play/README.md`).
   Her derlemeden sonra Play Console "Sürüm bilgileri" için kopyalanmaya hazır şunları da ver:
   - **Sürüm adı** (≤50 karakter): `<versionName> (<versionCode>) – <kısa özet>`
   - **Sürüm notları**: önceki AAB'den bu yana kullanıcının gördüğü değişiklikler, `<tr-TR>…</tr-TR>` ve `<en-US>…</en-US>` etiketleriyle, ikisi tek blokta (dil başına ≤500 karakter).

## Yasal sayfalar (Google Play)

- Ayrı depo: github.com/necatisen/birthchat → https://necatisen.github.io/birthchat/ (yerel kopya `C:\MOBIL_APP\birthchat-site`).
- Kaynak metin `lib/legal.ts`; değiştirince `node scripts/generate-legal-docs.cjs` çalıştır, sonra birthchat-site deposunu commit + push et.
- Destek e-postası: birthchathelp@gmail.com.

## Gizli bilgiler – ASLA commit etme

- İmza şifreleri `~/.gradle/gradle.properties` içinde. Supabase DB şifresi `C:\MOBIL_APP\BirthChat\secrets\` (repo dışında).
- `android/app/upload-keystore.jks`, `.env` gitignore'da. Depo herkese açık.

## Notlar

- SQL: `npx supabase db query --linked "<sql>"`. Şema: `supabase/schema_birthchat.sql` (canlı veritabanından üretildi).
- `storage.objects` SQL ile silinemez; dosya silme Storage API ile (bkz. `supabase/functions/delete-account`).
- Yönetici olarak hesap silme (ör. test hesapları): `node scripts/admin-delete-users.cjs` (liste) → `--delete e-posta,… [--yes]`. Uygulamadaki "Hesabı sil" ile aynı `delete-account` fonksiyonunu kullanır; personel ve inceleme hesabı korunur. `SUPABASE_SERVICE_ROLE_KEY` ortam değişkeni gerekir.
- Edge function'lar varsayılan JWT kontrolüyle deploy edilir (`npx supabase functions deploy <ad> --use-api`).
- Yüz doğrulama: telefonda ML Kit canlılık testi; geçerse `verification-pipeline` otomatik onaylar (`verified`). Azure Face anahtarı tanımlanırsa ek olarak selfie ↔ profil fotoğrafı eşleştirmesi yapılır. Selfie **saklanmaz** (biyometrik veri); başlamadan önce biyometrik açık rıza alınır.
- Ödemeler: `app_config.payments_enabled` (şu an `false`) → mağaza gizli, herkes premium gibi (`lib/payments.ts`, `lib/subscription.ts`). İstemci `subscriptions`/`credits` tablolarına yazamaz; açmadan önce Google Play Billing + sunucu doğrulaması gerekir (`app/store/fake-payment.tsx` artık çalışmaz).
- KVKK: onaylar `user_consents` tablosunda (e-posta kayıtta `user_metadata.consents` → trigger). Metinler `lib/legal.ts` (`KVKK`, `EXPLICIT_CONSENT`, `LEGAL_VERSION`, `DATA_CONTROLLER`); metin değişirse `LEGAL_VERSION`'ı artır. İhlal planı: `docs/ihlal-mudahale-plani.md`.
- Google ile giriş: Android'de yerel hesap seçici (`lib/googleSignIn.ts`, Web client ID + Play imza SHA-1 ile Android client); Google ile ilk girişte `/complete-profile` zorunlu (18+).
- Supabase Auth: "Confirm email" açık (Gmail SMTP ile). Site URL ve Redirect URLs: `https://necatisen.github.io/birthchat/email-confirmed`, `birthchat://**`.
- Mesaj metni (`messages.content`) veritabanında şifreli (`enc1:…`, AES-256, anahtar Vault'ta `message_encryption_key`). Trigger yazarken şifreler; uygulama okurken `lib/messageCrypto.ts` → `get_message_texts` RPC kullanır. Mesaj okuyan her yeni kod `decryptMessages()` çağırmalı.
- Push: Expo push → FCM. `android/app/google-services.json` (Firebase) varsa Gradle eklentisi otomatik uygulanır; FCM V1 servis hesabı anahtarı expo.dev → Credentials'a yüklenmeli. Kanal: `messages`. Beğeni/eşleşme push metni sunucuda alıcının dilinde (`kind`). Uygulama silinmesi sessizce tespit edilir: önceki push makbuzu `DeviceNotRegistered` → token silinir, `push_diagnostics.stage = 'uninstalled'`.
- Şifre sıfırlama linki `birthchat://auth/reset-password` ekranına döner (`app/auth/reset-password.tsx`).
- E-posta onayı: link `email-confirmed` web sayfasını açar; sayfa Android telefonda uygulamayı `birthchat://auth/callback?from=email&code=…` ile açar (intent, uygulama yoksa Play Store), `app/auth/callback.tsx` kodu oturuma çevirir. Kod başka cihazda çalışmazsa giriş ekranı `?confirmed=1` ile açılır. Sayfa metni/betiği `scripts/generate-legal-docs.cjs` içinde.
- Doğum günü: `profiles.birth_date_exact` (gerçek gün/ay seçildi mi; eski hesaplarda sadece yaş → `YYYY-01-01`). `lib/birthday.ts`: doğum günü haftası (Keşfet'te öne çıkma + rozet, RPC `birthday_week_ids`), ikizler (RPC `birthday_twins`), burç. Doğum tarihi başkalarına gösterilmez, sadece burç. İkizlerde görünmek ve öne çıkmak isteğe bağlı: `profiles.share_birthday` (varsayılan kapalı). İkizler birbirine not gönderir (`birthday_greetings`, yılda 1, `lib/birthdayGreetings.ts`); doğrudan mesaj yok, alıcı "Teşekkür et" deyince sohbet açılır (push `birthday_wish`/`birthday_thanks`).
- Kibar kapanış: `chat_sessions.closed_by/closed_at`; kapalı sohbete mesaj RLS ile engellenir (`components/ChatExtras.tsx`). Eşleşme ekranındaki "Neden eşleştiniz?" `lib/matchReasons.ts`.
- Moderasyon: roller `staff_roles` (admin/moderator), ban `user_bans` (until null = kalıcı; banlı profil RLS ile herkese gizli), değişmez işlem kaydı `moderation_actions`, kanıtlar özel `moderation-evidence` bucket. Tüm yazma işlemleri `moderate-user` edge function'da (notify_report / act / set_role); uygulama: `lib/staff.ts`, `app/admin/index.tsx`, `components/admin/`. Şikâyet eklemek için `submitUserReport()` kullan (moderatörlere bildirim gider). Ban e-postası SMTP secret'larıyla (`SMTP_USER`, `SMTP_PASS`) gider; ilk admin SQL Editor'dan elle eklenir.
- 3+ seçenekli seçimlerde `Alert.alert` kullanma (Android en fazla 3 buton gösterir, Vazgeç kaybolur) → `components/ChoiceSheet.tsx`.
- Plan ile tanış: tablolar `plans`, `plan_joins`, `plan_reports` (3 şikâyet → gizlenir, kişi başı en fazla 3 açık plan; RLS). Kod `lib/plans.ts`, `app/(tabs)/plans.tsx`, `components/CreatePlanModal.tsx`. Kabul edilince sohbet açılır; push türleri `plan_join`/`plan_accept` sunucuda doğrulanır.
- Engelle/şikâyet: `lib/safety.ts` (`blockUser`, `BLOCK_REASONS`, `USER_REPORT_REASONS`). Sebepli engelleme otomatik şikâyet de açar (`context.source = 'block'`); aynı kişi aynı kullanıcıyı günde en fazla 3 kez şikâyet edebilir (trigger `user_reports_limit`). Yönetim listesinde şikâyeti olmayan ama 60 günde 3+ kişi tarafından engellenenler de görünür (`BLOCK_ALERT_MIN`).
- Plan düzenleme: `updatePlan()` (`lib/plans.ts`), trigger `plans_guard_update` (sadece açık plan, saat ≤15 gün, en fazla 5 düzenleme, `edited_at`); kabul edilenlere push `plan_update`.
- Klavye: `react-native-keyboard-controller`. `KeyboardProvider` kökte **kapalı** başlar (diğer ekranlar sistem davranışında kalır); sohbet ekranı `useKeyboardController().setEnabled(true)` ile açar. Yeni bir ekranda kullanacaksan aynı şekilde aç/kapat.
- Profil teşviki: `components/ProfileStrength.tsx` ("Seni tanısınlar", `profileScore`), Keşfet'te günde 1 kez `components/ProfileNudge.tsx` (skor < 50).
- Güvenlik (2026-11-28 denetimi): migration'lar `20261128120000_security_hardening` (anon erişimi kapalı, `messages_guard`/`chat_sessions_guard`, konum ~1 km yuvarlanır, depolama listesi kapalı) ve `20261128140000_abuse_guards` (`notifications_guard`/`friends_guard`: başkasına bildirim/eşleşme sadece gerçek ilişkiyle; bildirimdeki isim profilden). Trigger'lar sadece uygulama isteklerini (`authenticated`) kısıtlar. Yeni bildirim türü eklersen `notifications_guard`'a da ekle.
- E-posta: Auth SMTP = Gmail uygulama şifresi (Supabase → Authentication → SMTP, port 587). Şablonlar `store/email-templates/`. Giriş ekranında "Onay e-postasını tekrar gönder" (`lib/authEmail.ts`).
- İki adımlı doğrulama (isteğe bağlı, TOTP): `lib/mfa.ts`, `app/security/two-factor.tsx`, giriş adımı `app/auth/mfa.tsx` (girişten sonra ve sekme açılışında kontrol). Sunucu zorunluluğu `20261128160000_mfa_enforce` (`mfa_ok()` restrictive policy; `app_config` hariç). Yeni tablo eklersen ona da `mfa_required` policy ekle.
- Konum: yalnızca yaklaşık konum (`ACCESS_COARSE_LOCATION`). `expo-location`ın eklediği `ACCESS_FINE_LOCATION` ve arka plan `LocationTaskService` manifestte `tools:node="remove"` ile çıkarılır (Play konum beyanı gerekmesin).
