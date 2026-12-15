/**
 * DOSYA: server/src/db.js
 * AMAÇ: Railway PostgreSQL bağlantısını kurar ve uygulama tablolarını otomatik oluşturur.
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();
const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('rlwy.net') || process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false
});

export async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        invite_code VARCHAR(20) UNIQUE NOT NULL,
        exam VARCHAR(50) DEFAULT 'KPSS',
        track VARCHAR(50) DEFAULT '',
        avatar_url TEXT,
        funny_title JSONB DEFAULT '{"id":"coffee","label":"Kahveyle Hayatta Kalan","iconName":"Coffee"}',
        motto TEXT DEFAULT 'Bu sene o sınav kazanılacak, başka yolu yok!',
        roadmap JSONB DEFAULT '[]',
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS friendships (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        friend_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, friend_id)
      );
    `);
    console.log('Railway PostgreSQL tabloları başarıyla doğrulandı.');
  } finally {
    client.release();
  }
}