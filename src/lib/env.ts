export const databaseUrl = () => process.env.DATABASE_URL || "file:./data/crew90.db";
export const appUrl = () => (process.env.APP_URL || "http://localhost:3102").replace(/\/+$/, "");
