import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import LiveHome from "./pages/LiveHome";
import Dashboard from "./pages/Dashboard";

export default function App() {
  return (
    <Routes>
      <Route path="/internal-dashboard-2524" element={<Dashboard />} />
      <Route element={<Layout />}>
        {/* Single live page; old URLs (/experience, /projects, …) scroll to their section. */}
        <Route path="*" element={<LiveHome />} />
      </Route>
    </Routes>
  );
}
