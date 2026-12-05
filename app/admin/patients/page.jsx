"use client";

import Sidebar, { DashboardTopbar } from "../../components/Sidebar";
import { LoadError, PageControls, useListPage } from "../../components/list-page";

export default function AdminPatientsPage() {
  const page = useListPage("/api/users");
  const patients = page.items;

  return (
    <main className="dashboard-shell">
      <DashboardTopbar role="Admin" />
      <div className="dashboard-layout">
        <Sidebar role="admin" />
        <section className="dashboard-main">
          <div className="dashboard-page-title">
            <p>Admin control</p>
            <h1>Manage patients</h1>
          </div>
          <LoadError {...page} />
          <div className="table-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Patient</th>
                  <th>Email</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {!page.error && patients.length === 0 ? (
                  <tr>
                    <td colSpan={4}>{page.loading ? "Loading patients..." : "No patients found."}</td>
                  </tr>
                ) : null}
                {patients.map((patient, index) => (
                  <tr key={patient._id || patient.email}>
                    <td>{(page.number - 1) * 25 + index + 1}</td>
                    <td>{patient.name}</td>
                    <td>{patient.email}</td>
                    <td><span className="status-pill">Active</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PageControls {...page} />
        </section>
      </div>
    </main>
  );
}
