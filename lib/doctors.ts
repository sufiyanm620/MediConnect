export type Doctor = {
  slug: string;
  name: string;
  specialization: string;
  degree: string;
  experience: number;
  location: string;
  availability: string;
  verification?: "unrecorded" | "pending" | "verified";
  canBook?: boolean;
  fees: string;
  rating: number;
  patients: string;
  focus: string;
  image: string;
  address: string[];
};

export const specialties = [
  "General physician",
  "Gynecologist",
  "Dermatologist",
  "Pediatricians",
  "Neurologist",
  "Gastroenterologist",
];
