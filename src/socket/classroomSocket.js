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
    sessionId: roomId,
    topic: 'Genel',
    presenterId: null,
    locksAt: null,
    phase: 'prep',
    prePoolQuestions: [],
    questionPool: [],
    groupedCards: [],
    laterQueue: [],
    participants: [],
    activeMicUserId: null,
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
  return String(text).trim().toLowerCase().slice(0, 40) || 'genel';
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
      if (!session.presenterId && userId) {
        session.presenterId = userId;
      }

      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.PREPOOL_ADD, ({ roomId, question } = {}) => {
      if (!roomId || !question) return;
      const session = getOrCreateSession(roomId);
      session.prePoolQuestions = [...session.prePoolQuestions, question];
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.QUESTION_SUBMIT, (payload = {}) => {
      const { roomId, ...rest } = payload;
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      const entry = {
        id: rest.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        askedAt: rest.askedAt || new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        status: 'pending',
        ...rest,
      };
      session.questionPool = [...session.questionPool, entry];
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.GROUP_QUESTIONS, ({ roomId } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      const map = new Map();

      for (const q of session.questionPool) {
        const tag = q.topicTag || q.text || 'Genel';
        const key = normalizeKey(tag);
        if (!map.has(key)) {
          map.set(key, {
            groupKey: key,
            topicTag: tag,
            count: 0,
            items: [],
            resolvedFor: [],
            laterUserIds: [],
          });
        }
        const g = map.get(key);
        g.items.push(q);
        g.count = g.items.length;
      }

      session.groupedCards = Array.from(map.values()).sort((a, b) => b.count - a.count);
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
      const participantIds = session.participants.map((p) => p.id);
      let targetCard = null;

      session.groupedCards = session.groupedCards.map((card) => {
        if (card.groupKey !== groupKey) return card;
        const resolvedFor = Array.from(new Set([...(card.resolvedFor || []), userId]));
        const missing = participantIds.filter((uid) => !resolvedFor.includes(uid));
        targetCard = { ...card, resolvedFor, laterUserIds: missing };
        return targetCard;
      });

      if (targetCard && targetCard.laterUserIds.length > 0) {
        const idx = session.laterQueue.findIndex((x) => x.groupKey === groupKey);
        if (idx >= 0) {
          session.laterQueue[idx] = {
            ...session.laterQueue[idx],
            userIds: Array.from(new Set([...session.laterQueue[idx].userIds, ...targetCard.laterUserIds])),
          };
        } else {
          session.laterQueue.push({
            groupKey,
            topicTag: targetCard.topicTag,
            text: targetCard.items[0]?.text || targetCard.topicTag,
            userIds: targetCard.laterUserIds,
            resolved: false,
          });
        }
      }

      session.activeMicUserId = null;
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.LATER_RESOLVE, ({ roomId, index } = {}) => {
      if (!roomId || typeof index !== 'number') return;
      const session = getOrCreateSession(roomId);
      session.laterQueue = session.laterQueue.map((item, i) =>
        i === index ? { ...item, resolved: true } : item
      );
      broadcastState(io, roomId);
    });

    socket.on(CLASSROOM_EVENTS.QUIZ_APPROVE, ({ roomId, count } = {}) => {
      if (!roomId) return;
      const session = getOrCreateSession(roomId);
      session.quizDraft = session.prePoolQuestions.slice(0, typeof count === 'number' ? count : undefined);
      session.quizApproved = true;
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
