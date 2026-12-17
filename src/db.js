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
        motto TEXT DEFAULT 'Hedefe adım adım ilerliyoruz.',
        roadmap JSONB DEFAULT '[]',
        streak_days INTEGER DEFAULT 1,
        total_solved INTEGER DEFAULT 0,
        total_correct INTEGER DEFAULT 0,
        canvas_used_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS friendships (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        friend_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(20) DEFAULT 'accepted',
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, friend_id)
      );

      ALTER TABLE friendships ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'accepted';

      CREATE TABLE IF NOT EXISTS duel_history (
        id SERIAL PRIMARY KEY,
        player1_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        player2_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_name VARCHAR(200) NOT NULL,
        player1_score INTEGER DEFAULT 0,
        player2_score INTEGER DEFAULT 0,
        total_questions INTEGER DEFAULT 0,
        played_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS study_notes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        subject_group VARCHAR(120) NOT NULL,
        topic_title VARCHAR(200) NOT NULL,
        question_text TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        user_note TEXT NOT NULL,
        explained_by VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS mock_exams (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(180) NOT NULL,
        exam_type VARCHAR(60) NOT NULL,
        source VARCHAR(30) DEFAULT 'manual',
        duration_minutes INTEGER DEFAULT 0,
        subjects JSONB DEFAULT '[]',
        total_correct INTEGER DEFAULT 0,
        total_wrong INTEGER DEFAULT 0,
        total_blank INTEGER DEFAULT 0,
        total_net NUMERIC(6,2) DEFAULT 0,
        taken_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('Railway PostgreSQL tabloları hazır.');
  } finally {
    client.release();
  }
}
