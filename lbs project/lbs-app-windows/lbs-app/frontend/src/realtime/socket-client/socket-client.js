import { io } from 'socket.io-client';

export function createRealtimeClient() {
  const socket = io({ autoConnect: true, transports: ['websocket', 'polling'] });
  return {
    socket,
    onConnectionChange(listener) {
      const connected = () => listener({ connected: true, message: 'API and local database ready' });
      const disconnected = () => listener({ connected: false, message: 'Realtime connection interrupted' });
      socket.on('connect', connected);
      socket.on('disconnect', disconnected);
      socket.on('connect_error', disconnected);
      listener({ connected: socket.connected, message: socket.connected ? 'API and local database ready' : 'Connecting to local API…' });
      return () => {
        socket.off('connect', connected);
        socket.off('disconnect', disconnected);
        socket.off('connect_error', disconnected);
      };
    },
    joinRun(runId, listener) {
      const join = () => socket.emit('run.join', runId);
      socket.on('connect', join);
      if (socket.connected) join();
      const onEvent = (event) => {
        if (event.type === 'event.batch') event.events.forEach(listener);
        else listener(event);
      };
      const onSnapshot = (snapshot) => listener({ type: 'run.snapshot', payload: snapshot, runId });
      socket.on('simulation.event', onEvent);
      socket.on('run.snapshot', onSnapshot);
      return () => {
        socket.off('simulation.event', onEvent);
        socket.off('run.snapshot', onSnapshot);
        socket.off('connect', join);
      };
    },
    joinComparison(comparisonId, listener) {
      const join = () => socket.emit('comparison.join', comparisonId);
      socket.on('connect', join);
      if (socket.connected) join();
      socket.on('comparison.progress', listener);
      return () => {
        socket.off('connect', join);
        socket.off('comparison.progress', listener);
      };
    },
    close() {
      socket.close();
    },
  };
}
