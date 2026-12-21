import { describe, expect, it } from "vitest";
import { compare } from "../src/index.js";
import { createCase } from "./helpers.js";
import { cases } from "./fixtures/parcel-contracts.mjs";

describe("parcel API: effective obligations at the request and response boundary", () => {
  for (const [id, before, after, label] of cases) {
    it(id, async () => {
      const input = await createCase(id, JSON.stringify(before), JSON.stringify(after));
      const result = await compare(input);
      if (typeof label === "string") {
        expect(result).toEqual({ exitCode: 3, errorCode: label, report: undefined });
        return;
      }
      expect(result.exitCode).toBe(label ? 2 : 0);
      expect(result.report?.findings.map(f => [f.ruleId, f.pointer])).toEqual(label ? [label] : []);
    });
  }

  it("uses the external property document for the last hop of a reference chain", async () => {
    const make = (required: string[]) => JSON.stringify({
      openapi: "3.1.0", paths: { "/returns": { post: {
        requestBody: { content: { "application/json": { schema: {
          type: "object", required, properties: { receipt: { $ref: "./field.yaml#/alias" } }
        } } } }, responses: { 200: { description: "OK" } }
      } } }
    });
    const input = await createCase("chain", make([]), make(["receipt"]), {
      "field.yaml": "alias: {$ref: '#/id'}\nid: {type: string, readOnly: true}\n"
    });
    expect(await compare(input)).toMatchObject({ exitCode: 0, report: { findings: [] } });
  });
});
