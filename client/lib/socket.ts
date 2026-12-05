import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;
let socketToken: string | null = null;

export const getSocket = (): Socket => {
  const token = localStorage.getItem('token');
  // A socket authenticates once, at connect time. If the user logged out or
  // switched accounts, drop the old connection so rooms match the new user.
  if (socket && socketToken !== token) {
    disconnectSocket();
  }
  if (!socket) {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';
    socketToken = token;
    socket = io(socketUrl, {
      transports: ['websocket'],
      auth: { token },
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  socketToken = null;
};


