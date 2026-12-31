"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("./index.js");
const schema_js_1 = require("./schema.js");
async function main() {
    const allUsers = await index_js_1.db.select().from(schema_js_1.users);
    console.log("Current users in Neon DB:", JSON.stringify(allUsers, null, 2));
}
main()
    .then(() => process.exit(0))
    .catch((e) => {
    console.error(e);
    process.exit(1);
});
