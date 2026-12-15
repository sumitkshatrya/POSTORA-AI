import { MongoMemoryServer } from "mongodb-memory-server";

let server: MongoMemoryServer | null = null;

export async function setup(): Promise<void> {
  server = await MongoMemoryServer.create();
  process.env.TEST_MONGODB_URI = server.getUri();
}

export async function teardown(): Promise<void> {
  if (server) {
    await server.stop();
    server = null;
  }
}
