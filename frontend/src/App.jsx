import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

import LandingPage from './pages/LandingPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import HostDashboardPage from './pages/HostDashboardPage.jsx';
import CreatePartyPage from './pages/CreatePartyPage.jsx';
import InvitationPage from './pages/InvitationPage.jsx';
import RsvpPage from './pages/RsvpPage.jsx';
import GuestListPage from './pages/GuestListPage.jsx';
import MenuPreferencesPage from './pages/MenuPreferencesPage.jsx';
import LocationMapPage from './pages/LocationMapPage.jsx';
import ChatPage from './pages/ChatPage.jsx';
import GalleryPage from './pages/GalleryPage.jsx';
import AnnouncementsPage from './pages/AnnouncementsPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            {/* Public routes — guests open invites & RSVP without installing or logging in */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/invite/:token" element={<InvitationPage />} />
            <Route path="/invite/:token/rsvp" element={<RsvpPage />} />
            <Route path="/parties/:partyId/map" element={<LocationMapPage />} />

            {/* Authenticated host & member routes */}
            <Route path="/dashboard" element={<ProtectedRoute><HostDashboardPage /></ProtectedRoute>} />
            <Route path="/parties/new" element={<ProtectedRoute><CreatePartyPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/rsvp" element={<ProtectedRoute><RsvpPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/guests" element={<ProtectedRoute><GuestListPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/menu" element={<ProtectedRoute><MenuPreferencesPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/chat" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/gallery" element={<ProtectedRoute><GalleryPage /></ProtectedRoute>} />
            <Route path="/parties/:partyId/announcements" element={<ProtectedRoute><AnnouncementsPage /></ProtectedRoute>} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
