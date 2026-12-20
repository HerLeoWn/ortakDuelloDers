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
    },
    ...invitedUsers.map((u) => ({
      id: String(u.id),
      name: u.name,
      status: 'pending', // 'pending' | 'accepted' | 'declined'
      role: 'member',
      vote: null,
      topic: null,
      ready: false,
      questions: [],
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
    phase: 'lobby', // 'lobby' | 'lottery' | 'prep' | 'live' | 'qna' | 'extra_review' | 'quiz'
    winningSubject: initialSubject || 'Türkçe',
    participants,
    activePresenterIdx: 0,
    ghostDoubts: [], // { id, userId, userName, topic, text, understoodIds: [], notUnderstoodIds: [] }
    groupedDoubts: [], // AI ile gruplanmış sorular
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

export function setupClassroomSocket(io) {
  io.on('connection', (socket) => {
    // Mevcut register_online ile kullanıcıyı kendi özel odasına bağla
    socket.on('register_online', ({ userId } = {}) => {
      if (!userId) return;
      socket.data.userId = String(userId);
      socket.join(`user:${String(userId)}`);
    });

    // Grup kur ve seçili arkadaşlara gerçek davet gönder
    socket.on('classroom:create_group', (payload = {}) => {
      const { roomId, hostId, hostName, title, scheduledTime, studyMinutes, presentMinutes, initialSubject, invitedUsers = [] } = payload;
      if (!roomId || !hostId) return;

      const session = createSession({
        roomId, hostId, hostName, title, scheduledTime, studyMinutes, presentMinutes, initialSubject, invitedUsers,
      });
      sessions.set(roomId, session);
      socket.join(`classroom:${roomId}`);

      // Davet edilen HER kullanıcıya kendi odasından canlı bildirim gönder (host hariç)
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

    // Davet edilen kişinin odaya katılıp Onayla / Reddet cevabı vermesi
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
        });
      }

      if (accepted) {
        socket.join(`classroom:${roomId}`);
      }

      // Host'a ve odaya canlı bildirim
      io.to(`user:${session.hostId}`).emit('classroom:invite_status_toast', {
        roomId,
        userName: userName || existing?.name || 'Bir arkadaşın',
        accepted,
      });

      broadcast(io, roomId);
    });

    // Odaya yeniden katılma (sayfa değişirse senkronu korur)
    socket.on('classroom:join_room', ({ roomId } = {}) => {
      if (!roomId || !sessions.has(roomId)) return;
      socket.join(`classroom:${roomId}`);
      socket.emit('classroom:session_sync', sessions.get(roomId));
    });

    // Ders oylaması
    socket.on('classroom:vote_subject', ({ roomId, userId, subject } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId || !subject) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) p.vote = subject;
      broadcast(io, roomId);
    });

    // Kura başlatma (sadece onaylayan katılımcılar arasında rastgele konu dağıt)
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
          i += 1;
        }
      });

      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    // Faz değiştirme ('prep' | 'live' | 'qna' | 'extra_review' | 'quiz')
    socket.on('classroom:set_phase', ({ roomId, phase, activePresenterIdx } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !phase) return;
      session.phase = phase;
      if (typeof activePresenterIdx === 'number') session.activePresenterIdx = activePresenterIdx;
      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    // Soru havuzuna ekleme
    socket.on('classroom:add_questions', ({ roomId, userId, questions = [] } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) {
        p.questions = [...(p.questions || []), ...questions];
      }
      broadcast(io, roomId);
    });

    // Anlatıcı "Anlatmaya Hazırım" işaretler
    socket.on('classroom:mark_ready', ({ roomId, userId } = {}) => {
      const session = sessions.get(roomId);
      if (!session || !userId) return;
      const p = session.participants.find((x) => x.id === String(userId));
      if (p) p.ready = true;
      broadcast(io, roomId);
    });

    // Akıllı tahta (tuval) çizim senkronu
    socket.on('classroom:canvas_draw', ({ roomId, stroke } = {}) => {
      if (!roomId || !stroke) return;
      socket.to(`classroom:${roomId}`).emit('classroom:canvas_draw', stroke);
    });

    socket.on('classroom:canvas_clear', ({ roomId } = {}) => {
      if (!roomId) return;
      io.to(`classroom:${roomId}`).emit('classroom:canvas_clear');
    });

    // Hayalet "Anlamadım" notu (anlatıcıya gönderilmez, sunucuda saklanır)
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
      // Anlatıcı dersi bölünmesin diye sadece sayıyı değil, faz bitince session'ı açıyoruz
      socket.emit('classroom:ghost_saved', { ok: true });
    });

    // Dersi bitir -> Hayalet soruları ve varsa AI gruplarını aç
    socket.on('classroom:finish_lesson', ({ roomId, groupedDoubts } = {}) => {
      const session = sessions.get(roomId);
      if (!session) return;
      if (Array.isArray(groupedDoubts)) {
        session.groupedDoubts = groupedDoubts;
      }
      session.phase = 'qna';
      session.phaseStartedAt = Date.now();
      broadcast(io, roomId);
    });

    // Soru-cevap sırasında "Anladım / Hâlâ Anlamadım" geri bildirimi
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
  });
}
