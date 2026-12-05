import Appointment from "@/models/Appointment";
import Doctor from "@/models/Doctor";
import { appointmentFields, pickFields } from "@/lib/response-fields";
import { findPage, pageFilter, pageResult } from "@/lib/pagination";
import { doctorOwnershipFilter } from "@/lib/appointment-ownership";
import { summarizeBilling } from "@/lib/appointment-billing";

const order = { createdAt: -1, _id: -1 };
const upcoming = { $nin: ["completed", "cancelled", "rejected"] };

export function historyStatus(tab) {
  if (tab === "upcoming") return upcoming;
  if (tab === "completed") return "completed";
  if (tab === "cancelled") return { $in: ["cancelled", "rejected"] };
}

export async function appointmentPage(query, actor, page, filteredDoctor) {
  const fields = appointmentFields[actor];
  const rows = await findPage(Appointment, query, [...fields, ...(filteredDoctor ? ["doctorId", "archivedAt"] : [])], page);
  return pageResult(rows, page, (row) => ({
    ...pickFields(row, fields),
    ...(filteredDoctor && { legacyDoctorMatch: !row.doctorId, archived: Boolean(row.archivedAt) }),
  }));
}

export async function doctorPatientPage(query, page) {
  const fields = ["_id", "name", "email", "status"];
  const rows = await Appointment.aggregate([
    { $match: query }, { $sort: order },
    { $group: { _id: "$email", row: { $first: { _id: "$_id", createdAt: "$createdAt", name: "$name", email: "$email", status: "$status" } } } },
    { $replaceWith: "$row" }, { $match: pageFilter({}, page) },
    { $sort: page.sort }, { $limit: page.limit + 1 },
  ]).option({ maxTimeMS: 4500 });
  return pageResult(rows, page, (row) => pickFields(row, fields));
}

export async function dashboardAppointments(query, actor, clinicDate) {
  const fields = ["_id", "doctor", "name", "date", "time", "appointmentDate", "appointmentTime", "status"];
  const doctorsView = actor === "doctor";
  const when = (expr) => ({ $sum: { $cond: [expr, 1, 0] } });
  const recent = Appointment.find(query).select(fields.join(" ")).sort(order).limit(5).maxTimeMS(4500).lean();
  const metrics = Appointment.aggregate([
    { $match: query },
    { $facet: {
      counts: [{ $group: {
        _id: null, appointments: { $sum: 1 },
        ...(doctorsView ? {
          today: when({ $eq: [{ $cond: [{ $in: [{ $ifNull: ["$appointmentDate", ""] }, [""]] }, "$date", "$appointmentDate"] }, clinicDate] }),
          pending: when({ $eq: ["$status", "pending"] }),
        } : {
          completed: when({ $eq: ["$status", "completed"] }),
          upcoming: when({ $not: [{ $in: ["$status", upcoming.$nin] }] }),
        }),
      } }, { $project: { _id: 0 } }],
      ...(doctorsView && { patients: [{ $group: { _id: "$email" } }, { $count: "total" }] }),
    } },
  ]).option({ maxTimeMS: 4500 });

  if (!doctorsView) {
    const [[summary], rows, next] = await Promise.all([
      metrics, recent, Appointment.find({ $and: [query, { status: upcoming }] })
        .select(fields.join(" ")).sort(order).limit(5).maxTimeMS(4500).lean(),
    ]);
    return { metrics: summary.counts[0] || { appointments: 0, completed: 0, upcoming: 0 },
      recent: rows.map((row) => pickFields(row, fields)), upcoming: next.map((row) => pickFields(row, fields)) };
  }

  const [[summary], rows, billing] = await Promise.all([
    metrics, recent, Appointment.aggregate([
      { $match: { ...query, status: "completed" } },
      { $group: { _id: { fees: "$fees", paymentStatus: "$paymentStatus" }, count: { $sum: 1 } } },
      { $project: { _id: 0, fees: "$_id.fees", paymentStatus: "$_id.paymentStatus", count: 1, status: { $literal: "completed" } } },
    ]).option({ maxTimeMS: 4500, allowDiskUse: true }),
  ]);
  return { metrics: { ...(summary.counts[0] || { appointments: 0, today: 0, pending: 0 }),
    patients: summary.patients[0]?.total ?? 0, ...summarizeBilling(billing) }, recent: rows.map((row) => pickFields(row, fields)) };
}

export async function publicReviewSummary(doctor) {
  const id = doctor._id.toString();
  const identity = [doctorOwnershipFilter(id)];
  // Only include unattributed legacy snapshots when the name identifies one doctor.
  if (await Doctor.countDocuments({ name: doctor.name }).limit(2) === 1) {
    identity.push({ doctorId: { $in: [null, ""] }, doctor: doctor.name });
  }
  const [result] = await Appointment.aggregate([
    { $match: { $or: identity, status: "completed", rating: { $gte: 1, $lte: 5 } } },
    { $project: { rating: 1, review: 1, createdAt: 1 } },
    { $facet: {
      summary: [{ $group: { _id: null, average: { $avg: "$rating" } } }],
      recent: [{ $sort: order }, { $limit: 8 }],
    } },
  ]).option({ maxTimeMS: 4500 });
  return { rating: result.summary[0]?.average ?? doctor.rating,
    reviews: result.recent.map((row) => ({ name: "Patient", ...pickFields(row, ["rating", "review"]) })) };
}
