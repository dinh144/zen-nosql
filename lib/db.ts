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
export const client = new MongoClient(process.env.MONGODB_URI!, {
  serverSelectionTimeoutMS: 5000,
});
export const db = client.db(process.env.MONGODB_DB ?? "goc");
export const users = db.collection<User>("users");
export const sellers = db.collection<{ _id: string; name: string }>("sellers");
export const products = db.collection<Product>("products");
export const inventory = db.collection<Stock>("inventory");
export const carts = db.collection<Cart>("carts");
export const orders = db.collection<Order>("orders");
export const scenes = db.collection<Scene>("scenes");
export const usage = db.collection<Usage>("aiUsage");
