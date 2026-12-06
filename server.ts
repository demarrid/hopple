import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { attachRooms } from "./server/rooms";

const port = parseInt(process.env.PORT || "3000", 10);
const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  // destroyUpgrade: false leaves non-Socket.IO websocket upgrades (Next dev HMR) alone.
  const io = new Server(httpServer, { destroyUpgrade: false });
  attachRooms(io);
  httpServer.listen(port, () => {
    console.log(`> Hopple ready at http://localhost:${port} (${dev ? "dev" : "production"})`);
  });
});
