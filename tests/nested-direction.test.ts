import { expect, it } from "vitest";
import { compare } from "../src/index.js";
import { createCase } from "./helpers.js";

function contract(request: boolean, required: boolean, hidden: boolean, invalid = false) {
  const child = {
    type: "object",
    [request ? "readOnly" : "writeOnly"]: hidden,
    ...(required && { required: ["code"] }),
    properties: { code: { type: invalid ? "unknown" : "string" } },
  };
  const schema = { type: "object", properties: { detail: { $ref: "#/components/schemas/Detail" } } };
  const body = { content: { "application/json": { schema } } };
  const post = {
    ...(request && { requestBody: body }),
    responses: { 200: { description: "OK", ...(!request && body) } },
  };
  return JSON.stringify({ openapi: "3.0.3", paths: { "/items": { post } }, components: { schemas: { Detail: child } } });
}

for (const request of [true, false]) {
  const side = request ? "request" : "response";
  it(`ignores nested changes only on the hidden ${side} branch`, async () => {
    for (const hidden of [true, false]) {
      const result = await compare(await createCase(side, contract(request, !request, hidden), contract(request, request, hidden)));
      expect(result.exitCode).toBe(hidden ? 0 : 2);
      expect(result.report?.findings.map(f => f.ruleId)).toEqual(hidden ? [] : [
        request ? "REQUEST_REQUIRED_PROPERTY_ADDED" : "RESPONSE_REQUIRED_PROPERTY_REMOVED",
      ]);
    }
  });
  it(`still validates unsupported types in hidden ${side} branches`, async () => {
    const result = await compare(await createCase(side, contract(request, false, true), contract(request, true, true, true)));
    expect(result).toMatchObject({ exitCode: 3, errorCode: "CAPABILITY_UNSUPPORTED" });
    expect(result.report).toBeUndefined();
  });
}

for (const request of [true, false]) {
  it(`does not compare children when their optional parent changes visibility (request=${request})`, async () => {
    for (const wasHidden of [true, false]) {
      const result = await compare(await createCase("transition",
        contract(request, !request, wasHidden), contract(request, request, !wasHidden)));
      expect(result.exitCode).toBe(0);
      expect(result.report?.findings).toEqual([]);
    }
  });
}

function orderBody(required: boolean, array: boolean, bothFlags = false) {
  const item = {
    type: "object", readOnly: true, properties: {
      code: { type: "string", ...(bothFlags && { readOnly: true, writeOnly: true }) },
    },
    ...(required && { required: ["code"] }),
  };
  const schema = array ? { type: "array", items: item } : item;
  const requestBody = { content: { "application/json": { schema } } };
  const post = { requestBody, responses: { 200: { description: "OK" } } };
  return JSON.stringify({ openapi: "3.0.3", paths: { "/orders": { post } } });
}

for (const array of [false, true]) {
  it(`keeps checking a non-property schema despite readOnly (array=${array})`, async () => {
    const result = await compare(await createCase("visible-body", orderBody(false, array), orderBody(true, array)));
    expect(result.exitCode).toBe(2);
    expect(result.report?.findings.map(f => f.ruleId)).toEqual(["REQUEST_REQUIRED_PROPERTY_ADDED"]);
  });
}

it("refuses contradictory access flags without issuing a clean report", async () => {
  const bad = orderBody(false, false, true);
  const good = orderBody(false, false);
  for (const [baseline, candidate] of [[bad, good], [good, bad]]) {
    const result = await compare(await createCase("conflicting", baseline, candidate));
    expect(result).toMatchObject({ exitCode: 3, errorCode: "CAPABILITY_UNSUPPORTED" });
    expect(result.report).toBeUndefined();
  }
});
