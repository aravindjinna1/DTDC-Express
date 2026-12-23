// Lightweight Server-Sent Events (SSE) broadcaster for real-time live updates
const clients = new Set();

export function addRealtimeClient(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);

  const client = {
    res,
    trackingId: String(req.query.trackingId || '').trim().toUpperCase(),
  };
  clients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

export function broadcastEvent(eventName, payload = {}) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify({ ...payload, ts: Date.now() })}\n\n`;
  for (const client of clients) {
    try {
      // If client subscribed to a specific trackingId, only forward matching tracking events
      if (client.trackingId && payload.trackingId && client.trackingId !== payload.trackingId) {
        continue;
      }
      client.res.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

export function getRealtimeClientCount() {
  return clients.size;
}
