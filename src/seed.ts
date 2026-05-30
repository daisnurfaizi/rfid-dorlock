import { db } from "./db";

const defaultUsers = [
  { name: "Admin", pin: "123456" },
  { name: "John Doe", pin: "111222" },
  { name: "Jane Smith", pin: "333444" },
];

const existing = db
  .query<{ count: number }, []>("SELECT COUNT(*) count FROM users")
  .get();

if ((existing?.count ?? 0) > 0) {
  console.log("⚠️  Users already exist. Skipping seed.");
  process.exit(0);
}

console.log("🌱 Seeding database...");

for (const user of defaultUsers) {
  const hash = await Bun.password.hash(user.pin);
  db.run("INSERT INTO users (name, pin_hash) VALUES (?, ?)", [user.name, hash]);
  console.log(`✅  Created: ${user.name}  PIN: ${user.pin}`);
}

console.log("\n✅ Seed selesai!");
console.log("⚠️  PENTING: Ganti PIN default setelah login pertama!");
