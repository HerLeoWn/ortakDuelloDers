import nodemailer from 'nodemailer';

function createSmtpTransport() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

export async function sendMail({ to, subject, html, text }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'Lumen <onboarding@resend.dev>';

  // 1) Öncelik: Resend HTTP API (Railway'de port engeline takılmaz)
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

  // 2) Yedek: Gmail SMTP (App Password gerekir)
  const transporter = createSmtpTransport();
  if (transporter) {
    await transporter.sendMail({ from, to, subject, html, text });
    return { provider: 'smtp' };
  }

  // 3) Hiçbir ayar yoksa loga bas
  console.warn('[MAILER AYARLI DEĞİL] Alıcı:', to, '| Konu:', subject, '| İçerik:', text);
  return { provider: 'console' };
}

export async function sendVerificationCodeEmail(to, name, code) {
  const subject = `Lumen E-Posta Doğrulama Kodun: ${code}`;
  const text = `Merhaba ${name},\n\nLumen hesabını doğrulamak için kodun: ${code}\nBu kod 15 dakika geçerlidir.`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#0b0d12;color:#f8fafc;border-radius:16px;">
      <h2 style="margin:0 0 12px;color:#fff;">Lumen'e Hoş Geldin</h2>
      <p style="font-size:14px;color:#cbd5e1;line-height:1.6;">
        Merhaba <strong>${name}</strong>, kaydını tamamlamak için aşağıdaki 6 haneli doğrulama kodunu uygulamaya gir:
      </p>
      <div style="margin:24px 0;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;background:#161920;border:1px solid #334155;border-radius:12px;color:#34d399;">
        ${code}
      </div>
      <p style="font-size:12px;color:#94a3b8;">Bu kod 15 dakika boyunca geçerlidir.</p>
    </div>
  `;
  return sendMail({ to, subject, html, text });
}

export async function sendPasswordResetEmail(to, code) {
  const subject = `Lumen Şifre Sıfırlama Kodun: ${code}`;
  const text = `Lumen şifreni sıfırlamak için kodun: ${code}\nBu kod 15 dakika geçerlidir.`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#0b0d12;color:#f8fafc;border-radius:16px;">
      <h2 style="margin:0 0 12px;color:#fff;">Şifre Sıfırlama</h2>
      <p style="font-size:14px;color:#cbd5e1;line-height:1.6;">
        Hesabın için şifre sıfırlama isteği alındı. Yeni şifreni belirlemek için aşağıdaki 6 haneli kodu gir:
      </p>
      <div style="margin:24px 0;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;background:#161920;border:1px solid #334155;border-radius:12px;color:#818cf8;">
        ${code}
      </div>
      <p style="font-size:12px;color:#94a3b8;">Bu isteği sen yapmadıysan bu e-postayı görmezden gelebilirsin.</p>
    </div>
  `;
  return sendMail({ to, subject, html, text });
}
