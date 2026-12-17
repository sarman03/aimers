import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeTestAuth } from "../helpers/auth";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { Enrolment, Test } from "@/lib/db/models";
import { addQuestions, createTest, publishTest } from "@/lib/exams/builder";
import { startAttempt } from "@/lib/exams/attempts";
import { makeLoadKit, removeLoadData } from "@/lib/load/sessions";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("load-test kit", () => {
  it("creates signed-in, enrolled students whose cookies the app accepts, and removes them again", async () => {
    const w = await examWorld();
    const id = await createTest(w.details(), w.admin);
    await addQuestions(id, (await Test.findById(id).lean())!.sections[0].key, [await w.q(), await w.q()], w.admin);
    await publishTest(id, w.admin);
    const { auth } = makeTestAuth();

    const kit = await makeLoadKit(auth, { testId: id, count: 3 });
    expect(kit.cookies).toHaveLength(3);
    expect(kit.questions).toHaveLength(2);
    expect(kit.questions[0].options).toHaveLength(4);

    const session = await auth.api.getSession({ headers: new Headers({ cookie: kit.cookies[1] }) });
    expect(session?.user).toMatchObject({ email: "load-2@load-test.invalid", role: "student" });
    expect(await startAttempt(session!.user.id, id)).toMatchObject({ resumed: false });

    // Running it again reuses the same accounts.
    await makeLoadKit(auth, { testId: id, count: 3 });
    expect(await mongoose.connection.db!.collection("users").countDocuments({ email: /@load-test\.invalid$/ })).toBe(3);

    expect(await removeLoadData()).toBe(3);
    expect(await mongoose.connection.db!.collection("users").countDocuments({ email: /@load-test\.invalid$/ })).toBe(0);
    expect(await Enrolment.countDocuments({ source: "admin_grant" })).toBe(0);
    expect(await mongoose.connection.db!.collection("attempts").countDocuments()).toBe(0);
    expect(await auth.api.getSession({ headers: new Headers({ cookie: kit.cookies[1] }) })).toBeNull();
  });
});
