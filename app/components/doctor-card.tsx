import Image from "next/image";
import Link from "next/link";
import type { Doctor } from "../../lib/doctors";

type DoctorCardProps = Doctor & {
  _id?: string;
  source?: string;
};

export default function DoctorCard({ doctor }: { doctor: DoctorCardProps }) {
  const isFeatured = doctor.source === "seed" || doctor.source === "featured";

  return (
    <Link href={`/doctors/${doctor.slug || doctor._id}`} className="doctor-card">
      <div className="doctor-card-image">
        <Image
          src={doctor.image || "/doctor.png"}
          alt={doctor.name}
          width={320}
          height={240}
          unoptimized={Boolean(doctor.image?.startsWith("http"))}
        />
      </div>
      <div className="doctor-card-body">
        <div className="doctor-card-meta">
          <span className="available">{doctor.availability}</span>
          {doctor.availability === "Available" ? <span className="pill">Available today</span> : null}
          {isFeatured ? <span className="pill">Featured</span> : null}
        </div>
        <h3>{doctor.name}</h3>
        <p>{doctor.specialization}</p>
        <p>{doctor.experience} yrs · {doctor.fees}</p>
      </div>
    </Link>
  );
}
