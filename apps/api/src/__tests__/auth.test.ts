import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";

describe("Authentication & Account API (/api/v1/auth)", () => {
  it("supports signup, profile read/update, refresh rotation, and logout", async () => {
    const app = createApp();

    // Signup defaults to learner
    const signupRes = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        email: "new.learner@edusphere.local",
        password: "StrongPassword!1",
        displayName: "Samira Rao",
      })
      .expect(201);

    expect(signupRes.headers["x-request-id"]).toBeTruthy();
    expect(signupRes.body.data.user.role).toBe("learner");
    expect(signupRes.body.data.user.passwordHash).toBeUndefined();
    const { accessToken, refreshToken } = signupRes.body.data;
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(signupRes.headers["set-cookie"]).toBeDefined();

    // Read profile
    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.data.displayName).toBe("Samira Rao");

    // Update profile
    const patchRes = await request(app)
      .patch("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        bio: "Preparing for cloud certification",
        timezone: "America/Chicago",
      })
      .expect(200);
    expect(patchRes.body.data.bio).toBe("Preparing for cloud certification");
    expect(patchRes.body.data.timezone).toBe("America/Chicago");

    // Refresh rotates the old token
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken })
      .expect(200);
    const nextRefresh = refreshRes.body.data.refreshToken;
    expect(nextRefresh).not.toBe(refreshToken);

    // Reusing old refresh token must fail
    await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken })
      .expect(401);

    // Logout revokes the new refresh token
    await request(app)
      .post("/api/v1/auth/logout")
      .send({ refreshToken: nextRefresh })
      .expect(200);

    await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: nextRefresh })
      .expect(401);
  });

  it("allows self-signup for instructor, course_author, and assessor roles and persists them", async () => {
    const app = createApp();

    for (const role of ["instructor", "course_author", "assessor"] as const) {
      const res = await request(app)
        .post("/api/v1/auth/signup")
        .send({
          email: `${role}.test@edusphere.local`,
          password: "StrongPassword!1",
          displayName: `Test ${role}`,
          role,
        })
        .expect(201);

      expect(res.body.data.user.role).toBe(role);

      const meRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${res.body.data.accessToken}`)
        .expect(200);
      expect(meRes.body.data.role).toBe(role);
    }
  });

  it("blocks self-assigned admin role escalation with 403", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/auth/signup")
      .send({
        email: "sneaky@edusphere.local",
        password: "StrongPassword!1",
        displayName: "Sneaky User",
        role: "admin",
      })
      .expect(403);

    expect(res.body.error.code).toBe("PRIVILEGE_ESCALATION_BLOCKED");
    expect(res.body.error.requestId).toBeTruthy();
  });

  it("rejects invalid login credentials with 401 and unauthenticated /me with 401", async () => {
    const app = createApp();
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "learner@edusphere.local",
        password: "WrongPassword123",
      })
      .expect(401);
    expect(loginRes.body.error.code).toBe("INVALID_CREDENTIALS");

    await request(app).get("/api/v1/auth/me").expect(401);
  });

  it("returns 400 validation errors on malformed signup input", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/auth/signup")
      .send({ email: "not-an-email", password: "short", displayName: "A" })
      .expect(400);

    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
