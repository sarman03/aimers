import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { seedUser } from "@/lib/seed/seed-users";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("seedUser", () => {
  it("creates a verified admin once and is idempotent", async () => {
    expect(await seedUser({ email: "Admin@X.com", name: "Admin", role: "admin" })).toBe("created");
    expect(await seedUser({ email: "admin@x.com", name: "Admin", role: "admin" })).toBe("unchanged");
    const u = await mongoose.connection.db!.collection("users").findOne({ email: "admin@x.com" });
    expect(u).toMatchObject({ role: "admin", emailVerified: true, status: "active" });
    const audit = await mongoose.connection.db!.collection("auditlogs").find({ action: "user.seeded" }).toArray();
    expect(audit).toHaveLength(1);
  });

  it("promotes an existing user to the requested role", async () => {
    await seedUser({ email: "t@x.com", name: "T", role: "student" });
    expect(await seedUser({ email: "t@x.com", name: "T", role: "teacher" })).toBe("updated");
    const u = await mongoose.connection.db!.collection("users").findOne({ email: "t@x.com" });
    expect(u?.role).toBe("teacher");
  });
});
