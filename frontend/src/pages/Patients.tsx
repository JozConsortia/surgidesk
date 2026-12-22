import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApi } from "../api";
import { ErrorBox, Loading } from "../components/Fields";
import { useIsDoctor } from "../context";
import type { Patient } from "../types";

export default function Patients() {
  const navigate = useNavigate();
  const isDoctor = useIsDoctor();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const { data, error, loading } = useApi<Patient[]>(`/patients${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`);

  return (
    <>
      <header className="page-head">
        <h1>Patients</h1>
        <Link className="btn primary" to="/patients/new">+ New patient</Link>
      </header>
      <input
        className="search"
        placeholder="Search by name, file number, ID number or phone…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ErrorBox error={error} />
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="card">
          <table className="hover">
            <thead>
              <tr>
                <th>File no.</th>
                <th>Name</th>
                <th>Age / Sex</th>
                <th>Phone</th>
                <th>Medical aid</th>
                {isDoctor && <th>Allergies</th>}
              </tr>
            </thead>
            <tbody>
              {data?.map((p) => (
                <tr key={p.id} onClick={() => navigate(`/patients/${p.id}`)}>
                  <td className="mono">{p.file_number}</td>
                  <td><strong>{p.last_name}</strong>, {p.first_name}</td>
                  <td>{p.age ?? "—"} {p.sex ? `/ ${p.sex}` : ""}</td>
                  <td>{p.phone ?? "—"}</td>
                  <td>{p.medical_aid_name ?? "—"}</td>
                  {isDoctor && <td>{p.allergies ? <span className="alert-text">{p.allergies}</span> : <span className="muted">None recorded</span>}</td>}
                </tr>
              ))}
              {data?.length === 0 && (
                <tr><td colSpan={6} className="muted">No patients found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
