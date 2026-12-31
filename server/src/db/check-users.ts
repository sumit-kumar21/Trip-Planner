import { db } from "./index.js";
import { users } from "./schema.js";

async function main() {
  const allUsers = await db.select().from(users);
  console.log("Current users in Neon DB:", JSON.stringify(allUsers, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
