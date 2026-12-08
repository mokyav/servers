import type { Room } from "./room";
import type { PublicServerDirectory } from "./directory";

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  PUBLIC_SERVERS: DurableObjectNamespace<PublicServerDirectory>;
  ASSETS: Fetcher;
}
