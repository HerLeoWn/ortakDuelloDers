const CLASSROOM_EVENTS = {
  JOIN: 'classroom:join',
  STATE_SYNC: 'classroom:state_sync',
  PREPOOL_ADD: 'classroom:prepool_add',
  QUESTION_SUBMIT: 'classroom:question_submit',
  GROUP_QUESTIONS: 'classroom:group_questions',
  MIC_GRANT: 'classroom:mic_grant',
  MIC_REVOKE: 'classroom:mic_revoke',
  ACK_UNDERSTOOD: 'classroom:ack_understood',
  LATER_RESOLVE: 'classroom:later_resolve',
  QUIZ_APPROVE: 'classroom:quiz_approve',
  PHASE_CHANGE: 'classroom:phase_change',
};

const sessions = new Map();

function createInitialSession(roomId) {
  return {
    roomId,
    phase: 'lobby',
    prePool: [],
    questions: [],
    groupedCards: [],
    laterQueue: [],
    participants: [],
    activeMicUserId: null,
    resolvedMap: {},
    quizDraft: [],
    quizApproved: false,
    updatedAt: Date.now(),
  };
}

function getOrCreateSession(roomId) {
  if (!sessions.has(roomId)) {
    sessions.set(roomId, createInitialSession(roomId));
  }
  return sessions.get(roomId);
}

function normalizeKey(text = '') {
  return String(text).trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80) || 'genel';
}

function broadcastState(io, roomId) {
  const session = getOrCreateSession(roomId);
  session.updatedAt = Date.now();
  io.to(`classroom:${roomId}`).emit(CLASSROOM_EVENTS.STATE_SYNC, session);
}

export function setupClassroomSocket(io) {
  io.on('connection', (socket) => {
    socket.on(CLASSROOM_EVENTS.JOIN, ({ roomId, userId, userName, role } = {}) => {
      if (!roomId) return;
      socket.join(`classroom:${roomId}`);
      const session = getOrCreateSession(roomId);

      if (userId && !session.participants.some((p) => p.id === userId)) {
        session.participants.push({
          id: userId,
          name: userName || 'Katılımcı',
          role: role || 'student',
        });
      }

      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.PREPOOL_ADD, ({ roomId, question } = {}) => {
      if (!roomId || !question) return;
      const session = getOrCreateSession(roomId);
      session.prePool = [...session.prePool, question];
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.QUESTION_SUBMIT, (payload = {}) => {
      const { roomId, ...rest } = payload;
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      const item = {
        id: rest.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        ...rest,
      };
      session.questions = [...session.questions, item];
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.GROUP_QUESTIONS, ({ roomId } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      const groups = new Map();

      for (const q of session.questions) {
        const label = q.topic || q.stem || q.text || 'Genel';
        const key = normalizeKey(label);
        if (!groups.has(key)) {
          groups.set(key, { key, label, items: [], count: 0 });
        }
        const g = groups.get(key);
        g.items.push(q);
        g.count += 1;
      }

      session.groupedCards = Array.from(groups.values()).sort((a, b) => b.count - a.count);
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.MIC_GRANT, ({ roomId, userId } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      session.activeMicUserId = userId || null;
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.MIC_REVOKE, ({ roomId } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      session.activeMicUserId = null;
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.ACK_UNDERSTOOD, ({ roomId, groupKey, userId } = {}) => {
      if (!roomId || !groupKey || !userId) return;
      const session = getOrCreateSession(roomId);
      const prev = session.resolvedMap[groupKey] || [];
      if (!prev.includes(userId)) {
        session.resolvedMap[groupKey] = [...prev, userId];
      }
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.LATER_RESOLVE, ({ roomId, index } = {}) => {
      if (!roomId || typeof index !== 'number') return;
      const session = getOrCreateSession(roomId);
      session.laterQueue = session.laterQueue.filter((_, i) => i !== index);
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.QUIZ_APPROVE, ({ roomId, count } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      session.quizApproved = true;
      if (typeof count === 'number') {
        session.quizCount = count;
      }
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.PHASE_CHANGE, ({ roomId, phase } = {}) => {
      if (!roomId || !phase) return;
      const session = getOrCreateSession(roomId);
      session.phase = phase;
      broadcastState(io, roomId);
    });
  });
}
