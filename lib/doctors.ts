export type Doctor = {
  slug: string;
  name: string;
  specialization: string;
  degree: string;
  experience: number;
  location: string;
  availability: string;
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

export const doctors: Doctor[] = [
  {
    slug: "dr-ayushi-pandey",
    name: "Dr. Ayushi Pandey",
    specialization: "General physician",
    degree: "MBBS",
    experience: 4,
    location: "Mumbai",
    availability: "Available",
    fees: "$50",
    rating: 4.9,
    patients: "1.8k+ patients",
    focus:
      "Dr. Ayushi Pandey focuses on preventive care, early diagnosis, and clear treatment plans that help patients feel informed at every visit.",
    image: "/image10.png",
    address: ["24 wellness avenue", "Care wing, floor 2"],
  },
  {
    slug: "dr-mohd-sufiyan",
    name: "Dr. Mohd Sufiyan",
    specialization: "Neurologist",
    degree: "MBBS",
    experience: 6,
    location: "Delhi",
    availability: "Available",
    fees: "$70",
    rating: 4.8,
    patients: "1.5k+ patients",
    focus: "Neurology consultations, headache care, nerve assessment, and clear follow-up planning.",
    image: "/image3.png",
    address: ["18 neuro care road", "PrimeMed clinic, floor 3"],
  },
  {
    slug: "dr-anushka",
    name: "Dr. Anushka",
    specialization: "Dermatologist",
    degree: "MBBS",
    experience: 3,
    location: "Pune",
    availability: "Available",
    fees: "$50",
    rating: 4.8,
    patients: "1.2k+ patients",
    focus: "Skin care, acne treatment, pigmentation support, and practical long-term dermatology plans.",
    image: "/image12.png",
    address: ["14 bloom street", "Dermatology suite 204"],
  },
  {
    slug: "dr-mohd-arman",
    name: "Dr. Mohd Arman",
    specialization: "Pediatricians",
    degree: "MBBS",
    experience: 5,
    location: "Lucknow",
    availability: "Available",
    fees: "$40",
    rating: 4.7,
    patients: "1.1k+ patients",
    focus: "Child health, fever care, vaccinations, and friendly family consultation support.",
    image: "/image6.png",
    address: ["32 child care lane", "Pediatric wing"],
  },
  {
    slug: "dr-shreya",
    name: "Dr. Shreya",
    specialization: "Gynecologist",
    degree: "MBBS",
    experience: 5,
    location: "Bengaluru",
    availability: "Available",
    fees: "$60",
    rating: 4.7,
    patients: "900+ patients",
    focus: "Women's wellness, prenatal consultations, and compassionate long-term care support.",
    image: "/image11.png",
    address: ["8 clarity road", "Women's care wing"],
  },
  {
    slug: "dr-vasi-ahmed",
    name: "Dr. Vasi Ahmed",
    specialization: "Gastroenterologist",
    degree: "MBBS",
    experience: 8,
    location: "Hyderabad",
    availability: "Available",
    fees: "$50",
    rating: 4.8,
    patients: "1.4k+ patients",
    focus: "Digestive health, nutrition guidance, acidity care, and stomach pain evaluation.",
    image: "/image5.png",
    address: ["20 digestive care street", "Gastro clinic"],
  },
  {
    slug: "dr-shailendra-yadav",
    name: "Dr. Shailendra Yadav",
    specialization: "General physician",
    degree: "MBBS",
    experience: 7,
    location: "Jaipur",
    availability: "Available",
    fees: "$50",
    rating: 4.9,
    patients: "2.1k+ patients",
    focus: "Primary care, chronic condition management, health checkups, and practical recovery plans.",
    image: "/image2.png",
    address: ["11 wellness circle", "Consultation room 4"],
  },
  {
    slug: "dr-tushar-panwar",
    name: "Dr. Tushar Panwar",
    specialization: "Dermatologist",
    degree: "MBBS",
    experience: 4,
    location: "Noida",
    availability: "Available",
    fees: "$50",
    rating: 4.7,
    patients: "980+ patients",
    focus: "Acne treatment, skin irritation care, pigmentation support, and routine skin health visits.",
    image: "/image4.png",
    address: ["44 skin care road", "Dermatology suite"],
  },
  {
    slug: "dr-piyush",
    name: "Dr. Piyush",
    specialization: "Pediatricians",
    degree: "MBBS",
    experience: 5,
    location: "Indore",
    availability: "Available",
    fees: "$40",
    rating: 4.8,
    patients: "870+ patients",
    focus: "Child wellness, growth monitoring, seasonal illness care, and parent-friendly guidance.",
    image: "/image3.png",
    address: ["27 child wellness road", "PrimeMed pediatric room"],
  },
  {
    slug: "dr-krishna-kumar",
    name: "Dr. Krishna Kumar",
    specialization: "General physician",
    degree: "MBBS",
    experience: 9,
    location: "Varanasi",
    availability: "Available",
    fees: "$50",
    rating: 4.9,
    patients: "1.9k+ patients",
    focus: "Routine checkups, fever care, chronic condition reviews, and clear recovery plans.",
    image: "/image6.png",
    address: ["19 health avenue", "General care floor"],
  },
];

export const specialtyCounts = doctors.reduce<Record<string, number>>((acc, doctor) => {
  acc[doctor.specialization] = (acc[doctor.specialization] || 0) + 1;
  return acc;
}, {});
