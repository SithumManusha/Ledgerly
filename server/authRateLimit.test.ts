import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApp } from "./_core/app";

describe("auth rate limit", () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/trpc`;
  });

  afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));

  const statusOf = async (path: string) =>
    (await fetch(`${base}/${path}?batch=1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ 0: { json: { email: "x@example.com", password: "wrong-password" } } }),
    })).status;

  it("cannot be bypassed by batching login with another procedure", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push(await statusOf("auth.me,auth.login"));
    expect(statuses.slice(0, 10)).not.toContain(429);
    expect(statuses[10]).toBe(429);
  });

  it("limits forgotPassword requests", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push(await statusOf("auth.forgotPassword"));
    expect(statuses[10]).toBe(429);
  });
});
