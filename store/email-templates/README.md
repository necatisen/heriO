# Birthchat e-posta şablonları

Supabase → Authentication → Emails → Templates. Her şablonun "Message body" alanına ilgili dosyanın tamamını yapıştır.

| Supabase şablonu | Konu (Subject) | Dosya |
|---|---|---|
| Confirm signup | Birthchat: E-postanı onayla / Confirm your email | confirm-signup.html |
| Reset password | Birthchat: Şifre sıfırlama / Reset your password | reset-password.html |
| Change email address | Birthchat: Yeni e-postanı onayla / Confirm your new email | change-email.html |
| Invite user | Birthchat’e davet / You are invited to Birthchat | invite.html |

`{{ .ConfirmationURL }}` ve `{{ .NewEmail }}` Supabase tarafından doldurulur, değiştirme.
