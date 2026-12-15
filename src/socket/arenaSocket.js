/**
 * DOSYA: server/src/socket/arenaSocket.js
 * AMAÇ: İki kullanıcının gerçek zamanlı oda kurmasını, Yazı-Tura kurasını,
 *       harmanlanmış soru havuzunu, cevap kilidini ve canlı çizim tahtasını senkronize eder.
 */

const onlineUsers = new Map(); // userId -> socketId
const activeRooms = new Map(); // roomId -> roomState

export function setupArenaSocket(io) {
  io.on('connection', (socket) => {
    // Kullanıcı çevrimiçi olduğunda kaydet
    socket.on('register_online', ({ userId, userName }) => {
      onlineUsers.set(String(userId), socket.id);
      socket.userId = String(userId);
      socket.userName = userName;
      io.emit('online_users_update', Array.from(onlineUsers.keys()));
    });

    // 1. Arkadaşa Ortak Ders Daveti Gönder
    socket.on('send_arena_invite', ({ fromUser, toUserId, myTopic }) => {
      const targetSocketId = onlineUsers.get(String(toUserId));
      const roomId = `room_${[fromUser.id, toUserId].sort().join('_')}`;

      activeRooms.set(roomId, {
        roomId,
        players: {
          [fromUser.id]: { id: fromUser.id, name: fromUser.name, topic: myTopic, questions: [], answer: null },
        },
        topicQueue: [],
        activeRound: 0,
        mergedQuestions: [],
        currentIdx: 0
      });

      socket.join(roomId);

      if (targetSocketId) {
        io.to(targetSocketId).emit('receive_arena_invite', {
          roomId,
          fromUser,
          topic: myTopic
        });
      }
      socket.emit('room_updated', activeRooms.get(roomId));
    });

    // 2. Daveti Kabul Et ve Kendi Konunu Seç
    socket.on('accept_arena_invite', ({ roomId, user, partnerTopic }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      room.players[user.id] = {
        id: user.id,
        name: user.name,
        topic: partnerTopic,
        questions: [],
        answer: null
      };

      socket.join(roomId);
      io.to(roomId).emit('room_updated', room);
    });

    // 3. Yazı - Tura Kurasını Sunucuda Çek (İki Ekranda Aynı Sonuç!)
    socket.on('trigger_coin_toss', ({ roomId, callerId, callerSide }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const playerIds = Object.keys(room.players);
      const otherId = playerIds.find((id) => id !== String(callerId));
      const caller = room.players[callerId];
      const other = room.players[otherId];

      const landed = Math.random() < 0.5 ? 'Yazı' : 'Tura';
      const isCallerWinner = landed === callerSide;

      const firstTopic = isCallerWinner ? caller.topic : other.topic;
      const secondTopic = isCallerWinner ? other.topic : caller.topic;

      room.topicQueue = [firstTopic, secondTopic];
      room.activeRound = 0;

      io.to(roomId).emit('coin_toss_result', {
        coinLanded: landed,
        winnerName: isCallerWinner ? caller.name : other.name,
        firstTopic,
        secondTopic
      });
    });

    // 4. Taranan Soruları Odaya Ekle ve İki Taraf Hazırsa Harmanla
    socket.on('submit_scanned_questions', ({ roomId, userId, questions }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;

      room.players[userId].questions = questions;
      const allPlayers = Object.values(room.players);

      // İki oyuncu da sorularını yüklediyse rastgele harmanla (Shuffle)
      if (allPlayers.length === 2 && allPlayers.every((p) => p.questions.length > 0)) {
        const combined = [...allPlayers[0].questions, ...allPlayers[1].questions];
        for (let i = combined.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [combined[i], combined[j]] = [combined[j], combined[i]];
        }
        room.mergedQuestions = combined;
        room.currentIdx = 0;
        allPlayers.forEach((p) => { p.answer = null; });

        io.to(roomId).emit('session_ready', {
          topicName: room.topicQueue[room.activeRound],
          totalQuestions: combined.length,
          questions: combined
        });
      } else {
        io.to(roomId).emit('room_updated', room);
      }
    });

    // 5. Şık İşaretleme (İkisi de Bitirmeden Sonraki Soruya Geçilemez)
    socket.on('submit_answer', ({ roomId, userId, answerIndex }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;

      room.players[userId].answer = answerIndex;
      io.to(roomId).emit('answers_updated', room.players);
    });

    // 6. Sonraki Soruya veya 2. Tura Geçiş
    socket.on('next_question', ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const allPlayers = Object.values(room.players);
      if (!allPlayers.every((p) => p.answer !== null)) return; // Kilit kontrolü

      if (room.currentIdx < room.mergedQuestions.length - 1) {
        room.currentIdx += 1;
        allPlayers.forEach((p) => { p.answer = null; });
        io.to(roomId).emit('move_to_question', {
          currentIdx: room.currentIdx,
          players: room.players
        });
      } else if (room.activeRound === 0 && room.topicQueue.length > 1) {
        // 1. Tur bitti -> 2. Tur (Kaybedenin konusuna geç)
        room.activeRound = 1;
        room.currentIdx = 0;
        room.mergedQuestions = [];
        allPlayers.forEach((p) => {
          p.questions = [];
          p.answer = null;
        });
        io.to(roomId).emit('start_second_round', {
          nextTopic: room.topicQueue[1],
          room
        });
      } else {
        io.to(roomId).emit('session_finished');
      }
    });

    // 7. Yazılı Açıklama & Canlı Tuval (Paint) Senkronizasyonu
    socket.on('send_explanation_note', ({ roomId, sender, text }) => {
      io.to(roomId).emit('receive_explanation_note', { sender, text });
    });

    socket.on('canvas_draw_event', ({ roomId, drawData }) => {
      socket.to(roomId).emit('canvas_draw_sync', drawData);
    });

    socket.on('canvas_clear_event', ({ roomId }) => {
      socket.to(roomId).emit('canvas_clear_sync');
    });

    socket.on('disconnect', () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId);
        io.emit('online_users_update', Array.from(onlineUsers.keys()));
      }
    });
  });
}