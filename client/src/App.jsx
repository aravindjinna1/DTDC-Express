import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './pages/HomePage.jsx';
import TrackingPage from './pages/TrackingPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import BookParcelPage from './pages/BookParcelPage.jsx';
import { CustomerDashboardPage, ShipmentDetailPage } from './pages/CustomerDashboardPage.jsx';
import AddressesPage from './pages/AddressesPage.jsx';
import StaffQueuePage from './pages/StaffQueuePage.jsx';
import AdminConsolePage from './pages/AdminConsolePage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import BusinessHubPage from './pages/BusinessHubPage.jsx';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <div className="min-h-screen flex flex-col bg-[#FAF8FA] dark:bg-[#2E3038] text-[#1C1520] dark:text-[#F5F2F7] transition-colors duration-200">
              <Navbar />
              <div className="flex-1">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/track" element={<TrackingPage />} />
                  <Route path="/track/:trackingId" element={<TrackingPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/book" element={<BookParcelPage />} />
                  <Route path="/dashboard" element={<CustomerDashboardPage />} />
                  <Route path="/shipments/:id" element={<ShipmentDetailPage />} />
                  <Route path="/addresses" element={<AddressesPage />} />
                  <Route path="/staff" element={<StaffQueuePage />} />
                  <Route path="/admin" element={<AdminConsolePage />} />
                  <Route path="/hub" element={<BusinessHubPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="*" element={<HomePage />} />
                </Routes>
              </div>
              <Footer />
            </div>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
