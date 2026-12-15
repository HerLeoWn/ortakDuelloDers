/**
 * DOSYA: server/src/socket/arenaSocket.js
 * AMAÇ: Oda kurma, canlı Yazı-Tura, harmanlanmış sorular, ÇİFT ONAYLI sonraki soru kilidi
 *       (iki kişi de onaylamadan geçiş olmaz) ve canlı tuval senkronizasyonunu yönetir.
 */

const onlineUsers = new Map();
const activeRooms = new Map();

export function setupArenaSocket(io) {
  io.on('connection', (socket) => {
    socket.on('register_online', ({ userId, userName }) => {
      onlineUsers.set(String(userId), socket.id);
      socket.userId = String(userId);
      socket.userName = userName;
      io.emit('online_users_update', Array.from(onlineUsers.keys()));
    });

    socket.on('send_arena_invite', ({ fromUser, toUserId, myTopic }) => {
      const targetSocketId = onlineUsers.get(String(toUserId));
      const roomId = `room_${[fromUser.id, toUserId].sort().join('_')}`;

      activeRooms.set(roomId, {
        roomId,
        players: {
          [fromUser.id]: {
            id: fromUser.id,
            name: fromUser.name,
            topic: myTopic,
            coinSide: 'Yazı',
            questions: [],
            answer: null,
            readyForNext: false
          }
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

    socket.on('accept_arena_invite', ({ roomId, user, partnerTopic }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const existingPlayer = Object.values(room.players)[0];
      const autoCoinSide = existingPlayer?.coinSide === 'Yazı' ? 'Tura' : 'Yazı';

      room.players[user.id] = {
        id: user.id,
        name: user.name,
        topic: partnerTopic,
        coinSide: autoCoinSide,
        questions: [],
        answer: null,
        readyForNext: false
      };

      socket.join(roomId);
      io.to(roomId).emit('room_updated', room);
    });

    socket.on('select_coin_side', ({ roomId, userId, chosenSide }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const oppositeSide = chosenSide === 'Yazı' ? 'Tura' : 'Yazı';
      Object.values(room.players).forEach((p) => {
        p.coinSide = String(p.id) === String(userId) ? chosenSide : oppositeSide;
      });

      io.to(roomId).emit('room_updated', room);
    });

    socket.on('trigger_coin_toss', ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const players = Object.values(room.players);
      if (players.length < 2) return;

      const landed = Math.random() < 0.5 ? 'Yazı' : 'Tura';
      const winner = players.find((p) => p.coinSide === landed) || players[0];
      const loser = players.find((p) => p.id !== winner.id) || players[1];

      room.topicQueue = [winner.topic, loser.topic];
      room.activeRound = 0;

      io.to(roomId).emit('coin_toss_result', {
        coinLanded: landed,
        winnerName: winner.name,
        firstTopic: winner.topic,
        secondTopic: loser.topic
      });
    });

    socket.on('submit_scanned_questions', ({ roomId, userId, questions }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;

      room.players[userId].questions = questions;
      const allPlayers = Object.values(room.players);

      if (allPlayers.length === 2 && allPlayers.every((p) => p.questions.length > 0)) {
        const combined = [...allPlayers[0].questions, ...allPlayers[1].questions];
        for (let i = combined.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [combined[i], combined[j]] = [combined[j], combined[i]];
        }
        room.mergedQuestions = combined;
        room.currentIdx = 0;
        allPlayers.forEach((p) => {
          p.answer = null;
          p.readyForNext = false;
        });

        io.to(roomId).emit('session_ready', {
          topicName: room.topicQueue[room.activeRound],
          totalQuestions: combined.length,
          questions: combined
        });
      } else {
        io.to(roomId).emit('room_updated', room);
      }
    });

    socket.on('submit_answer', ({ roomId, userId, answerIndex }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;

      room.players[userId].answer = answerIndex;
      io.to(roomId).emit('answers_updated', room.players);
    });

    // İKİ KİŞİLİ ONAYLI SONRAKİ SORU GEÇİŞİ (Çakışma Önleyici)
    socket.on('confirm_next_question', ({ roomId, userId }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;

      const allPlayers = Object.values(room.players);
      if (!allPlayers.every((p) => p.answer !== null)) return; // İkisi de cevaplamadan basılamaz

      room.players[userId].readyForNext = true;

      // Eğer iki oyuncu da "Sonraki Soru / Bitir" onayını verdiyse geçişi yap
      if (allPlayers.length === 2 && allPlayers.every((p) => p.readyForNext)) {
        if (room.currentIdx < room.mergedQuestions.length - 1) {
          room.currentIdx += 1;
          allPlayers.forEach((p) => {
            p.answer = null;
            p.readyForNext = false;
          });
          io.to(roomId).emit('move_to_question', {
            currentIdx: room.currentIdx,
            players: room.players
          });
        } else {
          // Turdaki tüm sorular bitti -> Önce Karne / Sonuç Özeti ekranını aç!
          io.to(roomId).emit('round_summary_ready', {
            hasSecondRound: room.activeRound === 0 && room.topicQueue.length > 1,
            secondTopic: room.topicQueue[1] || null
          });
        }
      } else {
        // Henüz tek kişi bastıysa diğerine "Onaylandı, arkadaşın bekleniyor" bilgisini gönder
        io.to(roomId).emit('next_confirm_updated', room.players);
      }
    });

    // Karne ekranından sonra 2. Tura veya Bitişe geçiş
    socket.on('proceed_after_summary', ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;

      const allPlayers = Object.values(room.players);
      if (room.activeRound === 0 && room.topicQueue.length > 1) {
        room.activeRound = 1;
        room.currentIdx = 0;
        room.mergedQuestions = [];
        allPlayers.forEach((p) => {
          p.questions = [];
          p.answer = null;
          p.readyForNext = false;
        });
        io.to(roomId).emit('start_second_round', {
          nextTopic: room.topicQueue[1],
          room
        });
      } else {
        io.to(roomId).emit('session_finished');
      }
    });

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