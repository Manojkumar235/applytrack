import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const databaseUrlUnpooled = process.env.DATABASE_URL_UNPOOLED;

if (!databaseUrlUnpooled) {
  throw new Error(
    "DATABASE_URL_UNPOOLED must be set to run Drizzle Kit commands."
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: databaseUrlUnpooled,
  },
});
