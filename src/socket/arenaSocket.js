export const onlineUsers = new Map();
const activeRooms = new Map();
const focusStates = new Map();

export function setupArenaSocket(io) {
  io.on('connection', (socket) => {
    socket.on('register_online', ({ userId, userName }) => {
      const uid = String(userId);
      onlineUsers.set(uid, socket.id);
      socket.userId = uid;
      socket.userName = userName;
      io.emit('online_users_update', Array.from(onlineUsers.keys()));
      socket.emit('focus_states_update', Array.from(focusStates.values()));

      for (const [roomId, room] of activeRooms.entries()) {
        if (room.players && room.players[uid]) {
          socket.join(roomId);
          room.players[uid].isDisconnected = false;
          socket.emit('rejoin_active_room', room);
          socket.to(roomId).emit('partner_connection_status', {
            status: 'reconnected', userName: room.players[uid].name
          });
          break;
        }
      }
    });

    socket.on('update_focus_status', (data) => {
      const uid = String(data.userId || socket.userId);
      if (!uid) return;
      focusStates.set(uid, { ...data, userId: uid, updatedAt: Date.now() });
      io.emit('focus_states_update', Array.from(focusStates.values()));
    });

    socket.on('clear_focus_status', ({ userId }) => {
      focusStates.delete(String(userId || socket.userId));
      io.emit('focus_states_update', Array.from(focusStates.values()));
    });

    socket.on('send_arena_invite', ({ fromUser, toUserId, myTopic }) => {
      const targetSocketId = onlineUsers.get(String(toUserId));
      const roomId = `room_${[fromUser.id, toUserId].sort().join('_')}`;
      activeRooms.set(roomId, {
        roomId, stage: 'waiting_partner',
        players: {
          [fromUser.id]: {
            id: fromUser.id, name: fromUser.name, topic: myTopic,
            coinSide: 'Yazı', questions: [], answer: null, score: 0,
            readyForNext: false, isDisconnected: false
          }
        },
        topicQueue: [], activeRound: 0, mergedQuestions: [], currentIdx: 0, chatNotes: []
      });
      socket.join(roomId);
      if (targetSocketId) io.to(targetSocketId).emit('receive_arena_invite', { roomId, fromUser, topic: myTopic });
      socket.emit('room_updated', activeRooms.get(roomId));
    });

    socket.on('accept_arena_invite', ({ roomId, user, partnerTopic }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;
      const existingPlayer = Object.values(room.players)[0];
      room.players[user.id] = {
        id: user.id, name: user.name, topic: partnerTopic,
        coinSide: existingPlayer?.coinSide === 'Yazı' ? 'Tura' : 'Yazı',
        questions: [], answer: null, score: 0, readyForNext: false, isDisconnected: false
      };
      room.stage = 'coin_toss';
      socket.join(roomId);
      io.to(roomId).emit('room_updated', room);
    });

    socket.on('select_coin_side', ({ roomId, userId, chosenSide }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;
      const opp = chosenSide === 'Yazı' ? 'Tura' : 'Yazı';
      Object.values(room.players).forEach((p) => { p.coinSide = String(p.id) === String(userId) ? chosenSide : opp; });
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
      room.activeRound = 0; room.stage = 'upload';
      io.to(roomId).emit('coin_toss_result', {
        coinLanded: landed, winnerName: winner.name, firstTopic: winner.topic, secondTopic: loser.topic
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
        room.mergedQuestions = combined; room.currentIdx = 0; room.stage = 'solving'; room.chatNotes = [];
        allPlayers.forEach((p) => { p.answer = null; p.score = 0; p.readyForNext = false; });
        io.to(roomId).emit('session_ready', {
          topicName: room.topicQueue[room.activeRound], totalQuestions: combined.length, questions: combined
        });
      } else {
        io.to(roomId).emit('room_updated', room);
      }
    });

    socket.on('submit_answer', ({ roomId, userId, answerIndex }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;
      const player = room.players[userId];
      if (player.answer !== null) return;
      player.answer = answerIndex;
      const currentQ = room.mergedQuestions[room.currentIdx];
      if (currentQ && answerIndex === currentQ.correctIndex) player.score = (player.score || 0) + 1;
      io.to(roomId).emit('answers_updated', room.players);
    });

    socket.on('confirm_next_question', ({ roomId, userId }) => {
      const room = activeRooms.get(roomId);
      if (!room || !room.players[userId]) return;
      const allPlayers = Object.values(room.players);
      if (!allPlayers.every((p) => p.answer !== null)) return;
      room.players[userId].readyForNext = true;
      if (allPlayers.length === 2 && allPlayers.every((p) => p.readyForNext)) {
        if (room.currentIdx < room.mergedQuestions.length - 1) {
          room.currentIdx += 1; room.chatNotes = [];
          allPlayers.forEach((p) => { p.answer = null; p.readyForNext = false; });
          io.to(roomId).emit('move_to_question', { currentIdx: room.currentIdx, players: room.players });
        } else {
          room.stage = 'round_summary';
          io.to(roomId).emit('round_summary_ready', {
            hasSecondRound: room.activeRound === 0 && room.topicQueue.length > 1,
            secondTopic: room.topicQueue[1] || null
          });
        }
      } else {
        io.to(roomId).emit('next_confirm_updated', room.players);
      }
    });

    socket.on('proceed_after_summary', ({ roomId }) => {
      const room = activeRooms.get(roomId);
      if (!room) return;
      const allPlayers = Object.values(room.players);
      if (room.activeRound === 0 && room.topicQueue.length > 1) {
        room.activeRound = 1; room.currentIdx = 0; room.mergedQuestions = []; room.chatNotes = []; room.stage = 'upload';
        allPlayers.forEach((p) => { p.questions = []; p.answer = null; p.score = 0; p.readyForNext = false; });
        io.to(roomId).emit('start_second_round', { nextTopic: room.topicQueue[1], room });
      } else {
        activeRooms.delete(roomId);
        io.to(roomId).emit('session_finished');
      }
    });

    socket.on('leave_room', ({ roomId, userId, userName }) => {
      const room = activeRooms.get(roomId);
      const leaverName = userName || socket.userName || 'Arkadaşın';
      if (room) {
        Object.values(room.players).forEach((p) => {
          if (String(p.id) !== String(userId || socket.userId)) {
            const targetSid = onlineUsers.get(String(p.id));
            if (targetSid) io.to(targetSid).emit('partner_left_room', { userName: leaverName });
          }
        });
        socket.to(roomId).emit('partner_left_room', { userName: leaverName });
        activeRooms.delete(roomId);
      } else {
        socket.to(roomId).emit('partner_left_room', { userName: leaverName });
      }
      socket.leave(roomId);
    });

    socket.on('send_explanation_note', ({ roomId, sender, text }) => {
      const room = activeRooms.get(roomId);
      if (room) room.chatNotes.push({ sender, text });
      io.to(roomId).emit('receive_explanation_note', { sender, text });
    });

    socket.on('canvas_draw_event', ({ roomId, drawData }) => socket.to(roomId).emit('canvas_draw_sync', drawData));
    socket.on('canvas_clear_event', ({ roomId }) => socket.to(roomId).emit('canvas_clear_sync'));

    socket.on('disconnect', () => {
      if (socket.userId) {
        onlineUsers.delete(socket.userId);
        focusStates.delete(socket.userId);
        io.emit('online_users_update', Array.from(onlineUsers.keys()));
        io.emit('focus_states_update', Array.from(focusStates.values()));
        for (const [roomId, room] of activeRooms.entries()) {
          if (room.players && room.players[socket.userId]) {
            room.players[socket.userId].isDisconnected = true;
            socket.to(roomId).emit('partner_connection_status', {
              status: 'disconnected', userName: room.players[socket.userId].name
            });
            break;
          }
        }
      }
    });
  });
}
