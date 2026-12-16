import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import PublicLayout from '@/components/layout/PublicLayout';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import GuestRoute from '@/components/GuestRoute';
import Landing from '@/pages/Landing';
import About from '@/pages/About';
import Login from '@/pages/auth/Login';
import Register from '@/pages/auth/Register';
import Dashboard from '@/pages/Dashboard';
import MyProfile from '@/pages/profile/MyProfile';
import EditProfile from '@/pages/profile/EditProfile';
import StudentDiscovery from '@/pages/students/StudentDiscovery';
import ExploreProjects from '@/pages/projects/ExploreProjects';
import CreateProject from '@/pages/projects/CreateProject';
import ProjectDetails from '@/pages/projects/ProjectDetails';
import MyProjects from '@/pages/projects/MyProjects';
import EditProject from '@/pages/projects/EditProject';
import MyJoinRequests from '@/pages/projects/MyJoinRequests';
import IncomingRequests from '@/pages/projects/IncomingRequests';
import ProjectTasks from '@/pages/projects/ProjectTasks';
import Notifications from '@/pages/Notifications';
import AiIdeaGenerator from '@/pages/ai/AiIdeaGenerator';
import NotFound from '@/pages/NotFound';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          {/* Public pages inside the Navbar/Footer shell */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/about" element={<About />} />
            <Route
              path="/login"
              element={
                <GuestRoute>
                  <Login />
                </GuestRoute>
              }
            />
            <Route
              path="/register"
              element={
                <GuestRoute>
                  <Register />
                </GuestRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Authenticated area (shared shell via nested routes) */}
          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/projects" element={<ExploreProjects />} />
            <Route path="/projects/new" element={<CreateProject />} />
            <Route path="/projects/mine" element={<MyProjects />} />
            <Route path="/projects/:id/requests" element={<IncomingRequests />} />
            <Route path="/projects/:id/tasks" element={<ProjectTasks />} />
            <Route path="/projects/:id/edit" element={<EditProject />} />
            <Route path="/projects/:id" element={<ProjectDetails />} />
            <Route path="/join-requests/my" element={<MyJoinRequests />} />
            <Route path="/join-requests/incoming" element={<IncomingRequests />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/ai/ideas" element={<AiIdeaGenerator />} />
            <Route path="/profile" element={<MyProfile />} />
            <Route path="/profile/edit" element={<EditProfile />} />
            <Route path="/students" element={<StudentDiscovery />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
