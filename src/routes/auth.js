import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import {
  sendVerificationCodeEmail,
  sendPasswordResetEmail
} from '../utils/mailer.js';

const router = express.Router();

let authColumnsReady = false;
async function ensureAuthColumns() {
  if (authColumnsReady) return;
  await pool.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS verification_code TEXT,
      ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS reset_code TEXT,
      ADD COLUMN IF NOT EXISTS reset_expires_at TIMESTAMPTZ
  `);
  authColumnsReady = true;
}

function generateInviteCode(name) {
  const prefix = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4).padEnd(4, 'X');
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${randomNum}`;
}

function generate6DigitCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// KAYIT OL (Doğrulama kodu gönderir, henüz token vermez)
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  const cleanEmail = String(email || '').toLowerCase().trim();
  const cleanName = String(name || '').trim();

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ error: 'Tüm alanları doldurmalısın.' });
  }

  let createdNewId = null;
  try {
    await ensureAuthColumns();

    const passwordHash = await bcrypt.hash(password, 10);
    const code = generate6DigitCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const existing = await pool.query(
      'SELECT id, email_verified FROM users WHERE email = $1',
      [cleanEmail]
    );

    if (existing.rows.length > 0) {
      const existingUser = existing.rows[0];
      if (existingUser.email_verified !== false) {
        return res.status(400).json({ error: 'Bu e-posta adresi zaten kayıtlı.' });
      }
      // Daha önce kayıt olup doğrulayamamışsa bilgilerini ve kodunu güncelle
      await pool.query(
        `UPDATE users
         SET name = $1, password_hash = $2, verification_code = $3, verification_expires_at = $4
         WHERE id = $5`,
        [cleanName, passwordHash, code, expiresAt, existingUser.id]
      );
    } else {
      const inviteCode = generateInviteCode(cleanName);
      const inserted = await pool.query(
        `INSERT INTO users (name, email, password_hash, invite_code, email_verified, verification_code, verification_expires_at)
         VALUES ($1, $2, $3, $4, FALSE, $5, $6)
         RETURNING id`,
        [cleanName, cleanEmail, passwordHash, inviteCode, code, expiresAt]
      );
      createdNewId = inserted.rows[0].id;
    }

    await sendVerificationCodeEmail(cleanEmail, cleanName, code);

    res.json({
      requiresVerification: true,
      email: cleanEmail,
      message: 'Doğrulama kodu e-posta adresine gönderildi.'
    });
  } catch (err) {
    // Mail gönderilemezse yeni açılan yarım kaydı temizle
    if (createdNewId) {
      await pool.query('DELETE FROM users WHERE id = $1', [createdNewId]).catch(() => {});
    }
    const detail = err?.message || 'Bilinmeyen hata';
    console.error('Register error:', detail);
    res.status(500).json({ error: `Doğrulama maili gönderilemedi: ${detail}` });
  }
});

// E-POSTA DOĞRULA
router.post('/verify-email', async (req, res) => {
  const { email, code } = req.body;
  const cleanEmail = String(email || '').toLowerCase().trim();
  const cleanCode = String(code || '').trim();

  try {
    await ensureAuthColumns();

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });
    if (user.email_verified) {
      delete user.password_hash;
      const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
      return res.json({ token, user });
    }

    if (!user.verification_code || user.verification_code !== cleanCode) {
      return res.status(400).json({ error: 'Doğrulama kodu hatalı.' });
    }
    if (!user.verification_expires_at || new Date(user.verification_expires_at) < new Date()) {
      return res.status(400).json({ error: 'Doğrulama kodunun süresi dolmuş. Yeni kod iste.' });
    }

    const updated = await pool.query(
      `UPDATE users
       SET email_verified = TRUE, verification_code = NULL, verification_expires_at = NULL
       WHERE id = $1
       RETURNING id, name, email, invite_code, exam, track, avatar_url, funny_title, motto, roadmap`,
      [user.id]
    );

    const verifiedUser = updated.rows[0];
    const token = jwt.sign({ userId: verifiedUser.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user: verifiedUser });
  } catch (err) {
    console.error('Verify error:', err?.message || err);
    res.status(500).json({ error: 'Doğrulama sırasında hata oluştu.' });
  }
});

// DOĞRULAMA KODUNU YENİDEN GÖNDER
router.post('/resend-verification', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
  try {
    await ensureAuthColumns();

    const result = await pool.query(
      'SELECT id, name, email_verified FROM users WHERE email = $1',
      [cleanEmail]
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });
    if (user.email_verified) return res.status(400).json({ error: 'Bu e-posta zaten doğrulanmış.' });

    const code = generate6DigitCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await pool.query(
      'UPDATE users SET verification_code = $1, verification_expires_at = $2 WHERE id = $3',
      [code, expiresAt, user.id]
    );

    await sendVerificationCodeEmail(cleanEmail, user.name, code);
    res.json({ success: true, message: 'Yeni doğrulama kodu gönderildi.' });
  } catch (err) {
    console.error('Resend error:', err?.message || err);
    res.status(500).json({ error: 'Kod gönderilemedi.' });
  }
});

// GİRİŞ YAP
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const cleanEmail = String(email || '').toLowerCase().trim();
  try {
    await ensureAuthColumns();

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) return res.status(400).json({ error: 'Hatalı şifre.' });

    if (user.email_verified === false) {
      return res.status(403).json({
        error: 'Giriş yapmadan önce e-posta adresini doğrulamalısın.',
        requiresVerification: true,
        email: cleanEmail
      });
    }

    delete user.password_hash;
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err?.message || err);
    res.status(500).json({ error: 'Giriş sırasında hata oluştu.' });
  }
});

// ŞİFRE SIFIRLAMA KODU GÖNDER
router.post('/forgot-password', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
  try {
    await ensureAuthColumns();

    const result = await pool.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
    const user = result.rows[0];
    if (!user) {
      return res.status(400).json({ error: 'Bu e-posta adresine kayıtlı hesap bulunamadı.' });
    }

    const code = generate6DigitCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await pool.query(
      'UPDATE users SET reset_code = $1, reset_expires_at = $2 WHERE id = $3',
      [code, expiresAt, user.id]
    );

    await sendPasswordResetEmail(cleanEmail, code);
    res.json({ success: true, message: 'Şifre sıfırlama kodu e-posta adresine gönderildi.' });
  } catch (err) {
    console.error('Forgot password error:', err?.message || err);
    res.status(500).json({ error: 'E-posta gönderilemedi. Mail ayarlarını kontrol et.' });
  }
});


// ŞİFRE SIFIRLAMA KODUNU DOĞRULA (Yeni şifre ekranından önce çalışır)
router.post('/verify-reset-code', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
  const cleanCode = String(req.body?.code || '').trim();

  try {
    await ensureAuthColumns();

    const result = await pool.query('SELECT id, reset_code, reset_expires_at FROM users WHERE email = $1', [cleanEmail]);
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });

    if (!user.reset_code || user.reset_code !== cleanCode) {
      return res.status(400).json({ error: 'Doğrulama kodu hatalı.' });
    }
    if (!user.reset_expires_at || new Date(user.reset_expires_at) < new Date()) {
      return res.status(400).json({ error: 'Kodun süresi dolmuş. Lütfen yeni kod iste.' });
    }

    res.json({ success: true, message: 'Kod doğrulandı. Şimdi yeni şifreni belirleyebilirsin.' });
  } catch (err) {
    console.error('Verify reset code error:', err?.message || err);
    res.status(500).json({ error: 'Kod doğrulanamadı.' });
  }
});

// ŞİFRE SIFIRLAMAYI TAMAMLA
router.post('/reset-password', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').toLowerCase().trim();
  const cleanCode = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Yeni şifre en az 6 karakter olmalı.' });
  }

  try {
    await ensureAuthColumns();

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Kullanıcı bulunamadı.' });

    if (!user.reset_code || user.reset_code !== cleanCode) {
      return res.status(400).json({ error: 'Sıfırlama kodu hatalı.' });
    }
    if (!user.reset_expires_at || new Date(user.reset_expires_at) < new Date()) {
      return res.status(400).json({ error: 'Sıfırlama kodunun süresi dolmuş.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'UPDATE users SET password_hash = $1, reset_code = NULL, reset_expires_at = NULL WHERE id = $2',
      [passwordHash, user.id]
    );

    res.json({ success: true, message: 'Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.' });
  } catch (err) {
    console.error('Reset password error:', err?.message || err);
    res.status(500).json({ error: 'Şifre sıfırlanamadı.' });
  }
});

// PROFİL & ROADMAP GÜNCELLEME
router.put('/profile/:id', async (req, res) => {
  const { id } = req.params;
  const { exam, track, avatar_url, funny_title, motto, roadmap } = req.body;
  try {
    const result = await pool.query(
      `UPDATE users SET
        exam = COALESCE($1, exam),
        track = COALESCE($2, track),
        avatar_url = COALESCE($3, avatar_url),
        funny_title = COALESCE($4, funny_title),
        motto = COALESCE($5, motto),
        roadmap = COALESCE($6, roadmap)
       WHERE id = $7
       RETURNING id, name, email, invite_code, exam, track, avatar_url, funny_title, motto, roadmap`,
      [
        exam,
        track,
        avatar_url,
        funny_title ? JSON.stringify(funny_title) : null,
        motto,
        roadmap ? JSON.stringify(roadmap) : null,
        id
      ]
    );
    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Profil güncellenemedi.' });
  }
});

export default router;
