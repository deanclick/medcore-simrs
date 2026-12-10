import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";

import Login from "./pages/Login";
import Patients from "./pages/Patients";
import PatientDetail from "./pages/PatientDetail";
import Registration from "./pages/Registration";
import Appointments from "./pages/Appointments";
import Queue from "./pages/Queue";
import Emr from "./pages/Emr";
import EncounterWorkspace from "./pages/EncounterWorkspace";
import Lab from "./pages/Lab";
import Portal from "./pages/Portal";
import RegisterPatient from "./pages/RegisterPatient";
import RxTemplates from "./pages/RxTemplates";
import OptionsAdmin from "./pages/admin/OptionsAdmin";
import UsersAdmin from "./pages/admin/UsersAdmin";
import { DepartmentsAdmin, Icd10Admin, LabTestsAdmin, MedicationsAdmin } from "./pages/admin/MasterPages";

function Home() {
  const { user } = useAuth();
  const home =
    user?.role === "PATIENT" ? "/portal" : user?.role === "DOCTOR" ? "/emr" : user?.role === "NURSE" ? "/queue" : user?.role === "ADMIN" ? "/admin/users" : "/registration";
  return <Navigate to={home} replace />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Halaman khusus peran tertentu (server tetap memeriksa hak akses di setiap API). */
function RoleRoute({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<RegisterPatient />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Home />} />
            <Route path="/portal" element={<Portal />} />
            <Route path="/portal/:tab" element={<Portal />} />
            <Route path="/patients" element={<Patients />} />
            <Route path="/patients/:id" element={<PatientDetail />} />
            <Route path="/registration" element={<Registration />} />
            <Route path="/appointments" element={<Appointments />} />
            <Route path="/queue" element={<Queue />} />
            <Route path="/emr" element={<Emr />} />
            <Route path="/emr/:encounterId" element={<EncounterWorkspace />} />
            <Route path="/lab" element={<Lab />} />
            <Route path="/rx-templates" element={<RoleRoute roles={["DOCTOR", "ADMIN"]}><RxTemplates /></RoleRoute>} />
            <Route path="/admin/options" element={<RoleRoute roles={["ADMIN"]}><OptionsAdmin /></RoleRoute>} />
            <Route path="/admin/users" element={<RoleRoute roles={["ADMIN"]}><UsersAdmin /></RoleRoute>} />
            <Route path="/admin/departments" element={<RoleRoute roles={["ADMIN"]}><DepartmentsAdmin /></RoleRoute>} />
            <Route path="/admin/medications" element={<RoleRoute roles={["ADMIN"]}><MedicationsAdmin /></RoleRoute>} />
            <Route path="/admin/lab-tests" element={<RoleRoute roles={["ADMIN"]}><LabTestsAdmin /></RoleRoute>} />
            <Route path="/admin/icd10" element={<RoleRoute roles={["ADMIN"]}><Icd10Admin /></RoleRoute>} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
