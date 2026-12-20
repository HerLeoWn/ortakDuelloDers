const sessions = new Map();

function createSession({ roomId, hostId, hostName, title, scheduledTime, studyMinutes, presentMinutes, initialSubject, invitedUsers = [] }) {
  const participants = [
    {
      id: String(hostId),
      name: hostName,
      status: 'accepted',
      role: 'host',
      vote: initialSubject || 'Türkçe',
      topic: null,
      ready: false,
      questions: [],
      correctCount: 0,
      wrongCount: 0,
    },
    ...invitedUsers.map((u) => ({
      id: String(u.id),
      name: u.name,
      status: 'pending',
      role: 'member',
      vote: null,
      topic: null,
      ready: false,
      questions: [],
      correctCount: 0,
      wrongCount: 0,
    })),
  ];

  return {
    roomId,
    hostId: String(hostId),
    hostName,
    title: title || 'Akşam Çalışma Grubu',
    scheduledTime: scheduledTime || '21:00',
    studyMinutes: Number(studyMinutes) || 25,
    presentMinutes: Number(presentMinutes) || 10,
    phase: 'lobby', // lobby | lottery | prep | live | qna | extra_review | quiz | results
    winningSubject: initialSubject || 'Türkçe',
    participants,
    activePresenterIdx: 0,
    ghostDoubts: [],
    groupedDoubts: [],
    quizState: {
      topic: '',
      presenterName: '',
      questions: [],
      currentIdx: 0,
      answers: {}, // { userId: optionIndex }
      nextConfirmedIds: [],
    },
    phaseStartedAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function broadcast(io, roomId) {
  const session = sessions.get(roomId);
  if (!session) return;
  session.updatedAt = Date.now();
  io.to(`classroom:${roomId}`).emit('classroom:session_sync', session);
}

function fallbackGroupDoubts(doubts = []) {
  const map = new Map();
  doubts.forEach((d) => {
    const key = String(d.text || '').toLowerCase().replace(/[^a-zçğıöşü0-9 ]/g, '').trim().slice(0, 32) || 'soru';
    if (!map.has(key)) {
      map.set(key, {
        id: `grp_${map.size}_${Date.now()}`,
        title: d.text,
        topic: d.topic || '',
        count: 0,
        askers: [],
        understoodIds: [],
        notUnderstoodIds: [],
      });
    }
    const g = map.get(key);
    g.count += 1;
    if (d.userName && !g.askers.includes(d.userName)) g.askers.push(d.userName);
    if (d.userId && !g.notUnderstoodIds.includes(String(d.userId))) g.notUnderstoodIds.push(String(d.userId));
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export function setupClassroomSocket(io) {
  io.on('connection', (socket) => {
    socket.on('register_online', ({ userId } = {}) => {
      if (!userId) return;
      socket.data.userId = String(userId);
      socket.join(`user:${String(userId)}`);
    });

    socket.on('classroom:create_group', (payload = {}) => {
      const { roomId, hostId, hostName, title, scheduledTime, studyMinutes, presentMinutes, initialSubject, invitedUsers = [] } = payload;
      if (!roomId || !hostId) return;

      const session = createSession({
        roomId, hostId, hostName, title, scheduledTime, studyMinutes, presentMinutes, initialSubject, invitedUsers,
      });
      sessions.set(roomId, session);
      socket.join(`classroom:${roomId}`);

      invitedUsers.forEach((u) => {
        if (String(u.id) === String(hostId)) return;
        io.to(`user:${String(u.id)}`).emit('classroom:invite_received', {
          roomId,
          hostId: String(hostId),
          hostName,
          title: session.title,
          scheduledTime: session.scheduledTime,
          subject: session.winningSubject,
          studyMinutes: session.studyMinutes,
          presentMinutes: session.presentMinutes,
        });
      });

      broadcast(io, roomId);
    });

    socket.on('classroom:cancel_group', ({ roomId } = {}) => {
      if (!roomId) return;
      sessions.delete(roomId);
      io.to(`classroom:${roomId}`).emit('classroom:group_cancelled', { roomId });
    });

    socket.on('classroom:invite_respond', ({ roomId, userId, userName, accepted } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId) return;

      const uid = String(userId);
      const existing = session.participants.find((p) => p.id === uid);
      if (existing) {
        existing.status = accepted ? 'accepted' : 'declined';
        if (accepted && !existing.vote) existing.vote = session.winningSubject;
      } else if (accepted) {
        session.participants.push({
          id: uid,
          name: userName || 'Katılımcı',
          status: 'accepted',
          role: 'member',
          vote: session.winningSubject,
          topic: null,
          ready: false,
          questions: [],
          correctCount: 0,
          wrongCount: 0,
        });
      }

      if (accepted) socket.join(`classroom:${roomId}`);

      io.to(`user:${session.hostId}`).emit('classroom:invite_status_toast', {
        roomId,
        userName: userName || existing?.name || 'Bir arkadaşın',
        accepted,
      });

      broadcast(io, roomId);
    });

    socket.on('classroom:join_room', ({ roomId } = {}) => {
      if (!roomId || !sessions.has(roomId)) return;
      socket.join(`classroom:${roomId}`);
      socket.emit('classroom:session_sync', sessions.get(roomId));
    });

    socket.on('classroom:vote_subject', ({ roomId, userId, subject } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId || !subject) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) p.vote = subject;
      broadcast(io, roomId);
    });

    socket.on('classroom:start_lottery', ({ roomId, subjectTopics = {} } = {}) => {
      const session = sessions.get(roomId);
      if (!session) return;

      const accepted = session.participants.filter((p) => p.status === 'accepted');
      const counts = {};
      accepted.forEach((p) => {
        const s = p.vote || session.winningSubject;
        counts[s] = (counts[s] || 0) + 1;
      });
      const winning = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || session.winningSubject;
      session.winningSubject = winning;
      session.phase = 'lottery';

      const pool = Array.isArray(subjectTopics[winning]) && subjectTopics[winning].length > 0
        ? [...subjectTopics[winning]]
        : ['Genel Tekrar'];
      const shuffled = pool.sort(() => Math.random() - 0.5);

      let i = 0;
      session.participants.forEach((p) => {
        if (p.status === 'accepted') {
          p.topic = shuffled[i % shuffled.length];
          p.ready = false;
          p.correctCount = 0;
          p.wrongCount = 0;
          i += 1;
        }
      });

      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    socket.on('classroom:set_phase', ({ roomId, phase, activePresenterIdx } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !phase) return;
      session.phase = phase;
      if (typeof activePresenterIdx === 'number') session.activePresenterIdx = activePresenterIdx;
      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    socket.on('classroom:add_questions', ({ roomId, userId, questions = [] } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) p.questions = [...(p.questions || []), ...questions];
      broadcast(io, roomId);
    });

    socket.on('classroom:mark_ready', ({ roomId, userId } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) p.ready = true;
      broadcast(io, roomId);
    });

    socket.on('classroom:canvas_action', ({ roomId, action } = {}) => {
      if (!roomId || !action) return;
      socket.to(`classroom:${roomId}`).emit('classroom:canvas_action', action);
    });

    socket.on('classroom:canvas_clear', ({ roomId } = {}) => {
      if (!roomId) return;
      io.to(`classroom:${roomId}`).emit('classroom:canvas_clear');
    });

    socket.on('classroom:ghost_doubt', ({ roomId, userId, userName, topic, text } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !text) return;
      session.ghostDoubts.push({
        id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: String(userId),
        userName: userName || 'Öğrenci',
        topic: topic || '',
        text: String(text).trim(),
        understoodIds: [],
        notUnderstoodIds: [String(userId)],
      });
      socket.emit('classroom:ghost_saved', { ok: true });
    });

    socket.on('classroom:get_doubts', ({ roomId } = {}, ack) => {
      const session = sessions.get(roomId);
      if (typeof ack === 'function') {
        ack(session?.ghostDoubts || []);
      }
    });

    socket.on('classroom:finish_lesson', ({ roomId, groupedDoubts } = {}) => {
      const session = sessions.get(roomId);
      if (!session) return;

      if (Array.isArray(groupedDoubts) && groupedDoubts.length > 0) {
        session.groupedDoubts = groupedDoubts;
      } else if (session.ghostDoubts.length > 0) {
        session.groupedDoubts = fallbackGroupDoubts(session.ghostDoubts);
      } else {
        session.groupedDoubts = [];
      }

      session.phase = 'qna';
      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    socket.on('classroom:doubt_feedback', ({ roomId, groupId, userId, understood } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !groupId || !userId) return;
      const uid = String(userId);
      const target = (session.groupedDoubts || []).find((g) => g.id === groupId);
      if (target) {
        target.understoodIds = understood
          ? Array.from(new Set([...(target.understoodIds || []), uid]))
          : (target.understoodIds || []).filter((id) => id !== uid);
        target.notUnderstoodIds = !understood
          ? Array.from(new Set([...(target.notUnderstoodIds || []), uid]))
          : (target.notUnderstoodIds || []).filter((id) => id !== uid);
      }
      broadcast(io, roomId);
    });

    // Sorular cevaplandı -> aktif anlatıcının mini testini başlat
    socket.on('classroom:start_mini_quiz', ({ roomId } = {}) => {
      const session = sessions.get(roomId);
      if (!session) return;
      const accepted = session.participants.filter((p) => p.status === 'accepted');
      const presenter = accepted[session.activePresenterIdx || 0];
      const questions = (presenter?.questions || []).map((q) => ({
        ...q,
        author: presenter?.name || '',
        topic: presenter?.topic || session.winningSubject,
      }));

      if (questions.length === 0) {
        // Soru yoksa sonraki anlatıcıya ya da sonuçlara geç
        if ((session.activePresenterIdx || 0) < accepted.length - 1) {
          session.activePresenterIdx = (session.activePresenterIdx || 0) + 1;
          session.ghostDoubts = [];
          session.groupedDoubts = [];
          session.phase = 'live';
        } else {
          session.phase = 'results';
        }
        broadcast(io, roomId);
        return;
      }

      session.quizState = {
        topic: presenter?.topic || session.winningSubject,
        presenterName: presenter?.name || '',
        questions,
        currentIdx: 0,
        answers: {},
        nextConfirmedIds: [],
      };
      session.phase = 'quiz';
      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    // Senkronize cevap gönderme
    socket.on('classroom:quiz_answer', ({ roomId, userId, optionIdx } = {}) => {
      const session = sessions.get(roomId);
      if (!session || session.phase !== 'quiz' || !userId) return;
      const uid = String(userId);
      const q = session.quizState.questions[session.quizState.currentIdx];
      if (!q || session.quizState.answers[uid] !== undefined) return;

      session.quizState.answers[uid] = optionIdx;
      const p = session.participants.find((x) => x.id === uid);
      if (p) {
        if (optionIdx === q.correctIndex) p.correctCount = (p.correctCount || 0) + 1;
        else p.wrongCount = (p.wrongCount || 0) + 1;
      }
      broadcast(io, roomId);
    });

    // Senkronize sonraki soru / bitirme onayı
    socket.on('classroom:quiz_next', ({ roomId, userId } = {}) => {
      const session = sessions.get(roomId);
      if (!session || session.phase !== 'quiz' || !userId) return;
      const uid = String(userId);
      const accepted = session.participants.filter((p) => p.status === 'accepted');

      if (!session.quizState.nextConfirmedIds.includes(uid)) {
        session.quizState.nextConfirmedIds.push(uid);
      }

      const allConfirmed = accepted.every((p) => session.quizState.nextConfirmedIds.includes(p.id));
      if (allConfirmed) {
        if (session.quizState.currentIdx < session.quizState.questions.length - 1) {
          session.quizState.currentIdx += 1;
          session.quizState.answers = {};
          session.quizState.nextConfirmedIds = [];
        } else if ((session.activePresenterIdx || 0) < accepted.length - 1) {
          // Sıradaki anlatıcıya geç
          session.activePresenterIdx = (session.activePresenterIdx || 0) + 1;
          session.ghostDoubts = [];
          session.groupedDoubts = [];
          session.phase = 'live';
        } else {
          // Tüm anlatıcılar ve mini testler bitti -> istatistik ekranı
          session.phase = 'results';
        }
      }
      broadcast(io, roomId);
    });
  });
}
