import { Navigate, Route, Routes } from 'react-router-dom';
import { CandidateLayout } from '../features/candidate/components/CandidateLayout';
import { DashboardPage } from '../features/candidate/pages/DashboardPage';
import { ProfilePage } from '../features/candidate/pages/ProfilePage';
import { JobsPage } from '../features/candidate/pages/JobsPage';
import { JobDetailPage } from '../features/candidate/pages/JobDetailPage';
import { ApplicationsPage } from '../features/candidate/pages/ApplicationsPage';
import { ApplicationDetailPage } from '../features/candidate/pages/ApplicationDetailPage';
import { InterviewsPage } from '../features/candidate/pages/InterviewsPage';

export function App() {
  return (
    <Routes>
      <Route element={<CandidateLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="jobs/:jobId" element={<JobDetailPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="applications/:applicationId" element={<ApplicationDetailPage />} />
        <Route path="interviews" element={<InterviewsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
