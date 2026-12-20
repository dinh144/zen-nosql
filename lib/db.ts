import { Collection, Db, MongoClient } from "mongodb";
import type {
  User,
  Product,
  Stock,
  Order,
  Cart,
  Scene,
  Usage,
} from "./model.ts";
const name = process.env.MONGODB_DB;
const testDatabase = process.env.TEST_WORKER_INDEX !== undefined ? "goc_e2e"
  : process.env.VITEST ? "goc_unit" : process.env.ZEN_TEST_DB;

if ((testDatabase !== undefined || process.env.NODE_ENV === "test") &&
    ((testDatabase !== "goc_e2e" && testDatabase !== "goc_unit") || name !== testDatabase)) {
  throw Error("Test database must be selected explicitly before opening a MongoDB client");
}

function lazy<T extends object>(prototype: object, create: () => T): T {
  let instance: T | undefined;
  return new Proxy(Object.create(prototype) as T, {
    get(target, key) {
      if (Object.hasOwn(target, key)) return Reflect.get(target, key);
      const value = instance ??= create();
      const member = Reflect.get(value, key);
      return typeof member === "function" ? member.bind(value) : member;
    },
  });
}

export const client = lazy(MongoClient.prototype, () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Error("MONGODB_URI is required for database access");
  return new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
});
export const db = lazy(Db.prototype, () => client.db(name ?? "goc"));
export const users = lazy(Collection.prototype, () => db.collection<User>("users"));
export const sellers = lazy(Collection.prototype, () => db.collection<{ _id: string; name: string }>("sellers"));
export const products = lazy(Collection.prototype, () => db.collection<Product>("products"));
export const noVectors = { embedding: 0, embedding2: 0 } as const;
export const inventory = lazy(Collection.prototype, () => db.collection<Stock>("inventory"));
export const carts = lazy(Collection.prototype, () => db.collection<Cart>("carts"));
export const orders = lazy(Collection.prototype, () => db.collection<Order>("orders"));
export const scenes = lazy(Collection.prototype, () => db.collection<Scene>("scenes"));
export const usage = lazy(Collection.prototype, () => db.collection<Usage>("aiUsage"));
