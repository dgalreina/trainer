import mongoose, { type Connection, type Model, type Schema } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

/** Un MongoDB en memoria para cada fichero de tests: nunca se toca ninguna base de datos real. */
export async function testDb() {
  const server = await MongoMemoryServer.create();
  const connection: Connection = await mongoose.createConnection(server.getUri(), { dbName: "test" }).asPromise();
  return {
    connection,
    /** Registra un modelo y espera a sus índices (los únicos y el geográfico importan en los tests). */
    async model<T>(doc: { name: string }, schema: Schema<any>): Promise<Model<T>> {
      const model = connection.model(doc.name, schema) as unknown as Model<T>;
      await model.init();
      return model;
    },
    async clear() {
      for (const c of Object.values(connection.collections)) await c.deleteMany({});
    },
    async stop() {
      await connection.close();
      await server.stop();
    },
  };
}
export type TestDb = Awaited<ReturnType<typeof testDb>>;
