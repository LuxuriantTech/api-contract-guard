// Development contracts. Labels refer only to the five supported rules.
// One operation and at most one expected finding per comparison.
const endpoint = "/paths/~1parcels/post";
const field = "/content/application~1json/schema/properties/tracking";
const req = ["REQUEST_REQUIRED_PROPERTY_ADDED", endpoint + "/requestBody" + field];
const res = ["RESPONSE_REQUIRED_PROPERTY_REMOVED", endpoint + "/responses/200" + field];
const param = ["REQUIRED_PARAMETER_ADDED", endpoint + "/parameters/0"];
const refused = "CAPABILITY_UNSUPPORTED";

function operation(patch = {}) {
  const post = { responses: { 200: { description: "OK" } }, ...patch };
  return { openapi: "3.0.3", info: { title: "Parcels", version: "1" }, paths: { "/parcels": { post } } };
}

function parameter(name, location, required, values) {
  const schema = values ? { type: "string", enum: values } : { type: "string" };
  return operation({ parameters: [{ name, in: location, required, schema }] });
}

function body(side, required, flags = {}, ref = false) {
  const prop = { type: "string", ...flags };
  const tracking = ref ? { $ref: "#/components/schemas/Tracking" } : prop;
  const schema = { type: "object", properties: { tracking } };
  if (required) schema.required = ["tracking"];
  const content = { "application/json": { schema } };
  const doc = operation(side === "request"
    ? { requestBody: { required: true, content } }
    : { responses: { 200: { description: "OK", content } } });
  if (ref) doc.components = { schemas: { Tracking: prop } };
  return doc;
}

const empty = { ...operation(), paths: {} };
const read = { readOnly: true };
const write = { writeOnly: true };
const reqBody = (...args) => body("request", ...args);
const resBody = (...args) => body("response", ...args);
const zone = values => parameter("zone", "query", false, values);

// [case, before, after, expected rule and pointer | null for no finding | refusal code]
export const cases = [
  ["remove-route", operation(), empty, ["OPERATION_REMOVED", endpoint]],
  ["add-route", empty, operation(), null],
  ["cookie-required", operation(), parameter("hub", "cookie", true), param],
  ["query-optional", operation(), parameter("hub", "query", false), null],
  ["header-case", parameter("X-Zone", "header", true), parameter("x-zone", "header", true), null],
  ["enum-shrink", zone(["EU", "NA"]), zone(["EU"]), ["ENUM_VALUE_REMOVED", endpoint + "/parameters/0/schema/enum"]],
  ["enum-extend", zone(["EU"]), zone(["EU", "NA"]), null],
  ["request-new", reqBody(false), reqBody(true), req],
  ["response-lost", resBody(true), resBody(false), res],
  ["request-readonly", reqBody(false), reqBody(true, read), null],
  ["request-readonly-ref", reqBody(false), reqBody(true, read, true), null],
  ["response-writeonly-ref", resBody(true, write, true), resBody(false), null],
  ["request-becomes-writable", reqBody(true, read), reqBody(true), req],
  ["response-becomes-hidden", resBody(true), resBody(true, write, true), res],
  ["response-hidden-body-removed", resBody(true, write), operation(), null],
  ["response-body-removed", resBody(true), operation(), res],
  ["request-ref-visible", reqBody(false), reqBody(true, {}, true), req],
  ["response-ref-visible", resBody(true, {}, true), resBody(false), res],
  ["unsupported-pattern", reqBody(false), reqBody(true, { pattern: "^A" }), refused],
  ["unsupported-composition", resBody(true, { oneOf: [{ type: "string" }] }), resBody(false), refused],
  ["unsupported-enum-type", zone(["EU"]), zone([42]), refused]
];
