import { HashRouter, Route, Routes, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import PawTrail from './components/PawTrail'
import ClientBookingPage from './pages/ClientBookingPage'
import AdminPage from './pages/AdminPage'

export default function App() {
  return (
    <HashRouter>
      <PawTrail />
      <Layout>
        <Routes>
          <Route path="/" element={<ClientBookingPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </HashRouter>
  )
}
