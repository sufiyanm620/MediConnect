import Image from "next/image";
import Link from "next/link";
import type { Doctor } from "../../lib/doctors";

export default function DoctorCard({ doctor }: { doctor: Doctor }) {
  return (
    <Link href={`/doctors/${doctor.slug}`} className="doctor-card">
      <div className="doctor-card-image">
        <Image src={doctor.image} alt={doctor.name} width={360} height={280} />
      </div>
      <div className="doctor-card-body">
        <span className="available">{doctor.availability}</span>
        <h3>{doctor.name}</h3>
        <p>{doctor.specialization}</p>
      </div>
    </Link>
  );
}
