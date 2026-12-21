import { beforeAll, describe, expect, it } from "vitest";
import { createPairingToken, hashToken, verifyPairingToken } from "./security";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-for-unit-tests-only";
});

describe("pairing tokens", () => {
  it("round-trips a member id", () => {
    const token = createPairingToken("member-123", 60);
    expect(verifyPairingToken(token)).toEqual({ memberId: "member-123" });
  });

  it("rejects tampered payloads", () => {
    const token = createPairingToken("member-123", 60);
    const [payload, signature] = token.split(".");
    const tampered = `${Buffer.from(JSON.stringify({ sub: "member-999", purpose: "device_pair", exp: 9999999999 })).toString("base64url")}.${signature}`;
    expect(payload).toBeTruthy();
    expect(verifyPairingToken(tampered)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createPairingToken("member-123", -1);
    expect(verifyPairingToken(token)).toBeNull();
  });
});

describe("device token hashing", () => {
  it("stores a deterministic hash that does not reveal the token", () => {
    const raw = "a-very-secret-device-token";
    const hash = hashToken(raw);
    expect(hash).toHaveLength(64);
    expect(hash).not.toContain(raw);
    expect(hashToken(raw)).toBe(hash);
  });
});
