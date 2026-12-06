import { createHash } from "node:crypto";
import { Types } from "mongoose";

export class PageInputError extends Error {}

function parameter(params, name) {
  const values = params.getAll(name);
  if (values.length > 1) throw new PageInputError(`Use one ${name} parameter`);
  return values[0];
}

const objectId = /^[a-f\d]{24}$/;

export function readPage(params, scope, { field = "createdAt", type = "date", direction = -1 } = {}) {
  const limit = parameter(params, "limit") ?? "25";
  if (!/^(?:[1-9]|[1-4]\d|50)$/.test(limit)) throw new PageInputError("Limit must be between 1 and 50");
  const fingerprint = createHash("sha256").update(JSON.stringify([scope, field, type, direction])).digest("base64url").slice(0, 24);
  const cursor = parameter(params, "after");
  let boundary = null;
  if (cursor !== undefined) {
    try {
      if (!/^[A-Za-z0-9_-]{1,256}$/.test(cursor)) throw new Error();
      const [tag, value, id] = JSON.parse(Buffer.from(cursor, "base64url").toString());
      if (tag !== fingerprint || typeof id !== "string" || !objectId.test(id)) throw new Error();
      const date = type === "date" && typeof value === "string" ? new Date(value) : null;
      if (type === "date" ? value !== null && (!date || !Number.isFinite(date.getTime()) || date.toISOString() !== value)
        : typeof value !== "number" || !Number.isFinite(value)) throw new Error();
      const anchor = type === "date" ? date : value;
      const comparison = direction === -1 ? "$lt" : "$gt";
      const equal = { [field]: anchor, _id: { [comparison]: new Types.ObjectId(id) } };
      boundary = anchor === null ? equal : { $or: [
        { [field]: { [comparison]: anchor } }, equal,
        ...(type === "date" && direction === -1 ? [{ [field]: null }] : []),
      ] };
    } catch {
      throw new PageInputError("Invalid page cursor");
    }
  }
  return { field, limit: Number(limit), fingerprint, boundary, sort: { [field]: direction, _id: direction } };
}

export function pageFilter(query, page) {
  return page.boundary ? { $and: [query, page.boundary] } : query;
}

export async function findPage(model, query, fields, page) {
  return model.find(pageFilter(query, page)).select([...fields, page.field].join(" "))
    .sort(page.sort).limit(page.limit + 1).maxTimeMS(4000).lean();
}

export function pageResult(rows, page, serialize) {
  const items = rows.slice(0, page.limit);
  const last = items.at(-1);
  const headers = {};
  if (rows.length > page.limit && last) {
    const cursor = [page.fingerprint, last[page.field] ?? null, String(last._id)];
    headers["X-Next-Cursor"] = Buffer.from(JSON.stringify(cursor)).toString("base64url");
  }
  return { items: items.map(serialize), headers };
}
