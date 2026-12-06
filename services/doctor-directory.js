import Doctor from "@/models/Doctor";
import { publicDoctorFilter } from "@/lib/doctor-state";
import { doctorResponse, doctorStateFields, publicDoctorFields } from "@/lib/response-fields";
import { findPage, pageFilter, pageResult, PageInputError, readPage } from "@/lib/pagination";

export const directoryFilter = { ...publicDoctorFilter, availability: { $ne: "Blocked" } };
const fields = [...publicDoctorFields, ...doctorStateFields];
const searchFields = ["name", "specialization", "location", "about", "focus"];
const sorts = {
  recommended: undefined,
  experience: { field: "rank", type: "number", direction: -1 },
  fees: { field: "rank", type: "number", direction: 1 },
};

export async function listDoctors(params, admin = false) {
  const query = params.get("q")?.trim() || "";
  const specialty = params.get("specialty") || "";
  const sort = params.get("sort") || "recommended";
  const omit = params.get("omit") || "";
  if (query.length > 100 || specialty.length > 100 || omit.length > 120 || !Object.hasOwn(sorts, sort)) {
    throw new PageInputError("Invalid directory filters");
  }
  const terms = query.toLowerCase().replace(/\bdr\b\.?/g, "").match(/[\p{L}\p{N}]+/gu) || [];
  if (terms.length > 10) throw new PageInputError("Search may contain at most 10 words");
  const filter = {
    ...(admin ? {} : directoryFilter),
    ...(specialty && { specialization: specialty }),
    ...(omit && { slug: { $ne: omit } }),
  };
  if (terms.length) filter.$and = [...(filter.$and || []), ...terms.map((term) => ({
    $or: searchFields.map((field) => ({ [field]: { $regex: term, $options: "i" } })),
  }))];
  const page = readPage(params, [admin ? "admin-doctors" : "directory", terms, specialty, omit], sorts[sort]);
  if (sort === "recommended") {
    const rows = await findPage(Doctor, filter, fields, page);
    return pageResult(rows, page, (row) => doctorResponse(row, admin ? "admin" : "public"));
  }
  // Legacy directory order stripped non-digits without rewriting fee snapshots.
  const input = sort === "experience" ? "$experience" : { $reduce: {
    input: { $regexFindAll: { input: { $convert: { input: "$fees", to: "string", onError: "", onNull: "" } }, regex: /[0-9]/ } },
    initialValue: "", in: { $concat: ["$$value", "$$this.match"] },
  } };
  const rows = await Doctor.aggregate([
    { $match: filter },
    { $set: { rank: { $convert: { input, to: "double", onError: 0, onNull: 0 } } } },
    { $match: pageFilter({}, page) }, { $sort: page.sort }, { $limit: page.limit + 1 },
    { $project: Object.fromEntries([...fields, "rank"].map((field) => [field, 1])) },
  ]).option({ maxTimeMS: 4000 });
  return pageResult(rows, page, (row) => doctorResponse(row, admin ? "admin" : "public"));
}

export async function directorySpecialties() {
  const rows = await Doctor.aggregate([
    { $match: { ...directoryFilter, specialization: { $type: "string", $ne: "" } } },
    { $group: { _id: "$specialization" } }, { $sort: { _id: 1 } }, { $limit: 100 },
  ]).option({ maxTimeMS: 4000 });
  return rows.map(({ _id }) => _id);
}
