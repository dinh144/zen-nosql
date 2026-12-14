import { MongoClient } from "mongodb";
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

export const client = new MongoClient(process.env.MONGODB_URI!, {
  serverSelectionTimeoutMS: 5000,
});
export const db = client.db(name ?? "goc");
export const users = db.collection<User>("users");
export const sellers = db.collection<{ _id: string; name: string }>("sellers");
export const products = db.collection<Product>("products");
export const inventory = db.collection<Stock>("inventory");
export const carts = db.collection<Cart>("carts");
export const orders = db.collection<Order>("orders");
export const scenes = db.collection<Scene>("scenes");
export const usage = db.collection<Usage>("aiUsage");
