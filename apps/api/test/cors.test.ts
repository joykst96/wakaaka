// 다른 출처의 웹 페이지에서 읽기 (DESIGN 7절). 공개 읽기 세 경로에만 CORS 헤더가 붙는다.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Client, doc, setupEnv, type TestEnv } from "./helpers.ts";

const ACAO = "access-control-allow-origin";
const ORIGIN = { headers: { origin: "https://other.example" } };

let env: TestEnv;
let alice: Client;
let anon: Client;
let id: string;
beforeEach(async () => {
  env = await setupEnv();
  alice = await new Client(env).signup("alice");
  anon = new Client(env);
  id = await alice.create(doc("leaf", [{ id: "l1", text: "red" }]));
});
afterEach(async () => {
  await env.close();
});

describe("CORS", () => {
  it("공개 읽기 세 경로: 헤더가 붙고 쿠키는 허용하지 않는다", async () => {
    for (const p of [`/api/w/${id}/bundle`, `/api/w/${id}/meta`, "/api/users/alice/wildcards"]) {
      for (const c of [anon, alice]) {
        const r = await c.request("GET", p, undefined, ORIGIN);
        expect(r.status, p).toBe(200);
        expect(r.headers.get(ACAO), p).toBe("*");
        expect(r.headers.get("access-control-allow-credentials"), p).toBeNull();
      }
    }
  });

  it("오류 응답에도 붙는다", async () => {
    for (const p of ["/api/w/zzzzzzzzzzzz/bundle", "/api/w/bad/meta", "/api/users/nobody/wildcards"]) {
      const r = await anon.request("GET", p, undefined, ORIGIN);
      expect(r.status, p).toBe(404);
      expect(r.headers.get(ACAO), p).toBe("*");
    }
  });

  it("그 밖의 경로와 메서드에는 붙지 않는다", async () => {
    const gets = ["/api/me", "/api/wildcards", `/api/wildcards/${id}`, "/api/folders", "/api/favorites", "/api/explore", "/api/tags/suggest?q=a", `/api/w/${id}/resolve?seed=1`, `/api/w/${id}/export?format=impact`, "/health"];
    for (const p of gets) expect((await alice.request("GET", p, undefined, ORIGIN)).headers.get(ACAO), p).toBeNull();
    for (const p of [`/api/w/${id}/bundle`, "/api/users/alice/wildcards", "/api/wildcards", "/api/auth/login"]) {
      for (const m of ["OPTIONS", "POST", "PUT", "DELETE"]) expect((await anon.request(m, p, undefined, ORIGIN)).headers.get(ACAO), m + " " + p).toBeNull();
    }
  });
});
