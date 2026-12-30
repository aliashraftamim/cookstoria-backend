/**
 * Create (or promote) an admin user directly in MongoDB.
 *
 * Usage:
 *   DATABASE_URL=... ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=... \
 *   ADMIN_USERNAME="Your Name" node scripts/seed-admin.js
 */
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

async function main() {
  const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_USERNAME } =
    process.env;
  if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error(
      "DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD are required.",
    );
    process.exit(1);
  }

  await mongoose.connect(DATABASE_URL);
  const users = mongoose.connection.collection("users");
  const password = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const result = await users.updateOne(
    { email: ADMIN_EMAIL },
    {
      $set: {
        username: ADMIN_USERNAME || "Admin",
        email: ADMIN_EMAIL,
        password,
        role: "admin",
        status: "active",
        isDeleted: false,
        isPremium: true,
        profilePicture: "",
        updatedAt: new Date(),
      },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
  console.log(
    result.upsertedCount ? "Admin created." : "Admin updated/promoted.",
  );
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
