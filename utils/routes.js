export const routes = {
  public: {
    home: "/",
    doctors: "/doctors",
    about: "/about",
    contact: "/contact",
  },
  patient: {
    login: "/login",
    signup: "/signup",
    appointments: "/appointments",
    profile: "/profile",
  },
  doctor: {
    login: "/doctor/login",
    dashboard: "/doctor/dashboard",
    appointments: "/doctor/appointments",
    profile: "/doctor/profile",
  },
  admin: {
    login: "/admin/login",
    dashboard: "/admin/dashboard",
    appointments: "/admin/appointments",
    doctors: "/admin/doctors",
    addDoctor: "/admin/add-doctor",
    patients: "/admin/patients",
  },
};
