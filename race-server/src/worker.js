// Cloudflare Worker: one Durable Object per room code. Sockets hibernate between messages,
// so a quiet room costs nothing, and the room is read back from storage when one wakes it.
import * as referee from "./room.js";

const IDLE_MS = 10 * 60 * 1000;
const MAX_MESSAGE = 300;

export const allowedOrigin = (origin, list) => String(list || "").split(",").map((item) => item.trim()).includes(origin);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/room\/([A-HJ-NP-Z2-9]{5})$/);
    if (!match) return new Response("Set Become Get typing race server", { status: url.pathname === "/" ? 200 : 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    if (!allowedOrigin(request.headers.get("Origin"), env.ALLOWED_ORIGINS)) return new Response("Not allowed", { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};

export class RaceRoom {
  constructor(ctx) {
    this.ctx = ctx;
    this.room = null;
  }

  async load() {
    if (!this.room) this.room = (await this.ctx.storage.get("room")) || referee.newRoom();
    return this.room;
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(socket, message) {
    try { socket.send(JSON.stringify(message)); } catch { /* the socket has gone */ }
  }

  // Saves the room, tells everyone, and sets the one alarm to whatever is due next.
  async publish() {
    const now = Date.now();
    const state = referee.view(this.room, now);
    await this.ctx.storage.put("room", this.room);
    const racing = this.room.phase === "countdown" || this.room.phase === "racing";
    await this.ctx.storage.setAlarm(racing ? this.room.startsAt + referee.RACE_LIMIT_MS : now + IDLE_MS);
    for (const socket of this.ctx.getWebSockets()) this.send(socket, state);
  }

  async webSocketMessage(socket, data) {
    if (typeof data !== "string" || data.length > MAX_MESSAGE) return socket.close(1009, "too long");
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (!message || typeof message !== "object") return;
    await this.load();
    const id = socket.deserializeAttachment()?.id;

    if (message.t === "join") {
      if (id) return;
      const { racer, error } = referee.join(this.room, message);
      if (error) {
        this.send(socket, { t: "error", error });
        return;
      }
      // A second tab or a reconnect takes the seat over from the old connection.
      for (const other of this.ctx.getWebSockets()) {
        if (other !== socket && other.deserializeAttachment()?.id === racer.id) {
          other.serializeAttachment(null);
          other.close(4000, "replaced");
        }
      }
      socket.serializeAttachment({ id: racer.id });
      this.send(socket, { t: "you", id: racer.id });
      return this.publish();
    }
    if (!id) return;
    if (message.t === "start" && referee.start(this.room, id, Date.now())) return this.publish();
    // Passed straight on and not saved: it changes several times a second.
    if (message.t === "at") {
      const moved = referee.at(this.room, id, message, Date.now());
      if (moved) for (const other of this.ctx.getWebSockets()) if (other !== socket) this.send(other, moved);
      return;
    }
    if (message.t === "word" && referee.word(this.room, id, message, Date.now())) return this.publish();
  }

  async webSocketClose(socket) {
    const id = socket.deserializeAttachment()?.id;
    socket.serializeAttachment(null);
    if (!id) return;
    await this.load();
    referee.leave(this.room, id, Date.now());
    await this.publish();
  }

  async webSocketError(socket) {
    await this.webSocketClose(socket);
  }

  async alarm() {
    await this.load();
    if (referee.end(this.room)) return this.publish();
    if (this.ctx.getWebSockets().length === 0) {
      this.room = null;
      await this.ctx.storage.deleteAll();
    }
  }
}
