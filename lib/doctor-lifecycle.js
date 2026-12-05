import { connectDB } from "@/lib/mongodb";
import Doctor from "@/models/Doctor";
import { doctorState } from "@/lib/doctor-state";
import { operationEvent } from "@/lib/operations";

export class DoctorOperationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function doctorTransaction(operation) {
  const mongoose = await connectDB();
  try {
    return await mongoose.connection.getClient().withSession((session) => session.withTransaction(
      () => operation(session), { readPreference: "primary", writeConcern: { w: "majority" } }
    ));
  } catch (error) {
    if (!(error instanceof DoctorOperationError) && error.code !== 11000) operationEvent("transaction_failed");
    if (error.code === 20 || error.hasErrorLabel?.("TransientTransactionError") ||
        error.hasErrorLabel?.("UnknownTransactionCommitResult")) {
      throw new DoctorOperationError(503, "This operation is temporarily unavailable. Refresh and try again.");
    }
    throw error;
  }
}

export function lockDoctor(filter, session) {
  // An actual write serializes bookings with suspension, not just a snapshot read.
  return Doctor.findOneAndUpdate(filter, { $inc: { bookingFence: 1 } }, {
    session, returnDocument: "after", timestamps: false,
  }).lean();
}

export const lifecycleActions = new Set(["verify", "suspend", "reinstate", "archive"]);
export const availabilityOptions = new Set(["Available", "Unavailable", "Blocked"]);

export function changeDoctorState({ id, action, actor, reason, updates = {} }) {
  return doctorTransaction(async (session) => {
    const doctor = await lockDoctor({ _id: id }, session);
    if (!doctor) throw new DoctorOperationError(404, "Doctor not found");
    const previousState = doctorState(doctor);
    const { account, verification } = previousState;
    const changes = { ...updates };
    let revoke = false;

    if (action === "verify" && account === "active" && verification !== "verified") {
      changes.verificationStatus = "verified";
    } else if (action === "suspend" && account === "active") {
      changes.accountStatus = "suspended";
      revoke = true;
    } else if (action === "archive" && account !== "archived") {
      changes.accountStatus = "archived";
      revoke = true;
    } else if (action === "reinstate" && ["suspended", "archived"].includes(account)) {
      changes.accountStatus = "active";
    } else if (action !== "availability") {
      throw new DoctorOperationError(409, "This action is not allowed in the doctor's current state");
    }

    const updated = await Doctor.findByIdAndUpdate(id, {
      $set: changes, ...(revoke && { $inc: { sessionVersion: 1 } }),
    }, { session, returnDocument: "after", runValidators: true }).lean();
    const newState = doctorState(updated);
    if (action !== "availability" || previousState.availability !== newState.availability) {
      await Doctor.db.db.collection("doctor_account_actions").insertOne({
        doctorId: doctor._id, administrator: actor.email, action, reason,
        timestamp: new Date(), previousState, newState,
      }, { session });
    }
    return updated;
  });
}
