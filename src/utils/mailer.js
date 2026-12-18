import nodemailer from 'nodemailer';

function createSmtpTransport() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function buildEmailLayout({ badge, badgeColor, title, greeting, bodyText, code, accentColor, footerNote }) {
  const digits = String(code || '').split('');
  const digitBoxes = digits
    .map(
      (d) => `
      <td align="center" style="padding:0 4px;">
        <div style="width:42px;height:52px;line-height:52px;background:#0f172a;border:1px solid #334155;border-radius:10px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:24px;font-weight:700;color:${accentColor};text-align:center;">
          ${d}
        </div>
      </td>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#0b0d12;border-radius:20px;overflow:hidden;border:1px solid #1e293b;box-shadow:0 12px 32px rgba(15,23,42,0.18);">
          <!-- Üst Gradyan Şerit -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#6366f1 0%,#10b981 100%);font-size:0;line-height:0;"> </td>
          </tr>

          <!-- Marka Başlığı -->
          <tr>
            <td style="padding:28px 32px 8px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <span style="display:inline-block;font-size:20px;font-weight:700;letter-spacing:-0.3px;color:#ffffff;">Lumen</span>
                    <span style="display:block;font-size:11px;color:#64748b;margin-top:2px;">Canlı Ortak Çalışma & Soru Düellosu</span>
                  </td>
                  <td align="right" valign="top">
                    <span style="display:inline-block;padding:5px 10px;border-radius:999px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-size:10px;font-weight:600;letter-spacing:0.4px;text-transform:uppercase;color:${badgeColor};">
                      ${badge}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- İçerik -->
          <tr>
            <td style="padding:20px 32px 28px 32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#f8fafc;letter-spacing:-0.2px;">
                ${title}
              </h1>
              <p style="margin:0 0 6px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
                ${greeting}
              </p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#94a3b8;">
                ${bodyText}
              </p>

              <!-- 6 Haneli Kod Kutucukları -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;background:#12151c;border:1px solid #1e293b;border-radius:14px;padding:20px 12px;">
                <tr>
                  <td align="center">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>${digitBoxes}</tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top:12px;">
                    <span style="font-size:11px;color:#64748b;">Bu kod <strong style="color:#cbd5e1;">15 dakika</strong> boyunca geçerlidir.</span>
                  </td>
                </tr>
              </table>

              <!-- Güvenlik Uyarısı -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:rgba(255,255,255,0.03);border-radius:10px;border:1px solid rgba(255,255,255,0.06);">
                <tr>
                  <td style="padding:12px 14px;font-size:12px;line-height:1.5;color:#94a3b8;">
                    ${footerNote}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Alt Bilgi -->
          <tr>
            <td style="padding:16px 32px;background:#080a0e;border-top:1px solid #1e293b;text-align:center;">
              <p style="margin:0;font-size:11px;color:#475569;">
                Bu e-posta Lumen tarafından otomatik olarak gönderildi. Lütfen bu mesajı yanıtlama.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendMail({ to, subject, html, text }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'Lumen <onboarding@resend.dev>';

  // 0) Öncelik: Brevo HTTP API (Domain olmadan herkese gönderir, port engeli yok)
  if (process.env.BREVO_API_KEY) {
    const senderEmail = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER;
    const senderName = process.env.MAIL_FROM_NAME || 'Lumen';
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text
      })
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Brevo hata (${res.status}): ${errBody}`);
    }
    return { provider: 'brevo' };
  }

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from, to: [to], subject, html, text })
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Resend hata (${res.status}): ${errBody}`);
    }
    return { provider: 'resend' };
  }

  const transporter = createSmtpTransport();
  if (transporter) {
    await transporter.sendMail({ from, to, subject, html, text });
    return { provider: 'smtp' };
  }

  console.warn('[MAILER AYARLI DEĞİL] Alıcı:', to, '| Konu:', subject, '| İçerik:', text);
  return { provider: 'console' };
}

export async function sendVerificationCodeEmail(to, name, code) {
  const subject = `Lumen Doğrulama Kodun: ${code}`;
  const text = `Merhaba ${name},\n\nLumen hesabını doğrulamak için kodun: ${code}\nBu kod 15 dakika geçerlidir.`;
  const html = buildEmailLayout({
    badge: 'Hesap Doğrulama',
    badgeColor: '#34d399',
    title: 'E-posta adresini doğrula',
    greeting: `Merhaba <strong style="color:#f8fafc;">${name}</strong>,`,
    bodyText: 'Lumen hesabını aktifleştirmek ve çalışmaya başlamak için aşağıdaki 6 haneli doğrulama kodunu uygulamaya gir.',
    code,
    accentColor: '#34d399',
    footerNote: 'Kodu kimseyle paylaşma. Bu hesabı sen oluşturmadıysan bu e-postayı güvenle görmezden gelebilirsin.'
  });
  return sendMail({ to, subject, html, text });
}

export async function sendPasswordResetEmail(to, code) {
  const subject = `Lumen Şifre Sıfırlama Kodun: ${code}`;
  const text = `Lumen şifreni sıfırlamak için kodun: ${code}\nBu kod 15 dakika geçerlidir.`;
  const html = buildEmailLayout({
    badge: 'Güvenlik',
    badgeColor: '#818cf8',
    title: 'Şifre sıfırlama isteği',
    greeting: 'Merhaba,',
    bodyText: 'Hesabın için şifre sıfırlama talebi aldık. Devam etmek için aşağıdaki 6 haneli kodu uygulamadaki doğrulama ekranına gir.',
    code,
    accentColor: '#818cf8',
    footerNote: 'Bu isteği sen yapmadıysan hesabın güvendedir; bu e-postayı görmezden gelebilirsin.'
  });
  return sendMail({ to, subject, html, text });
}
