import { Navigate, Route, Routes } from 'react-router-dom';
import { CandidateLayout } from '../features/candidate/components/CandidateLayout';
import { DashboardPage } from '../features/candidate/pages/DashboardPage';
import { ProfilePage } from '../features/candidate/pages/ProfilePage';
import { JobsPage } from '../features/candidate/pages/JobsPage';
import { JobDetailPage } from '../features/candidate/pages/JobDetailPage';
import { ApplicationsPage } from '../features/candidate/pages/ApplicationsPage';
import { ApplicationDetailPage } from '../features/candidate/pages/ApplicationDetailPage';
import { InterviewsPage } from '../features/candidate/pages/InterviewsPage';
import { RecruiterLayout } from '../features/recruiter/components/RecruiterLayout';
import { RecruiterDashboardPage } from '../features/recruiter/pages/RecruiterDashboardPage';
import { CompanyWorkspacePage } from '../features/recruiter/pages/CompanyWorkspacePage';
import { CompanyApplicationsPage } from '../features/recruiter/pages/CompanyApplicationsPage';
import { CompanyInterviewsPage } from '../features/recruiter/pages/CompanyInterviewsPage';
import { InterviewerLayout } from '../features/interviews/components/InterviewerLayout';
import { InterviewerSchedulePage } from '../features/interviews/pages/InterviewerSchedulePage';
import { CommonAuthPage } from '../features/auth/pages/CommonAuthPage';
import { AccountProfilePage } from '../features/shared/AccountProfilePage';
import { AdminDashboardPage } from '../features/admin/pages/AdminDashboardPage';
import { CandidateOffersPage } from '../features/candidate/pages/CandidateOffersPage';
import { NotificationHistoryPage } from '../features/shared/NotificationHistoryPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<CommonAuthPage key="login" mode="login" />} />
      <Route path="/register" element={<CommonAuthPage key="register" mode="register" />} />
      <Route path="/recruiter/login" element={<Navigate to="/login" replace />} />
      <Route path="/interviewer/login" element={<Navigate to="/login" replace />} />
      <Route path="/admin/*" element={<AdminDashboardPage />} />
      <Route path="/interviewer" element={<InterviewerLayout />}>
        <Route index element={<InterviewerSchedulePage />} />
        <Route path="profile" element={<AccountProfilePage />} />
        <Route path="notifications" element={<NotificationHistoryPage role="INTERVIEWER" />} />
      </Route>
      <Route path="/recruiter" element={<RecruiterLayout />}>
        <Route index element={<RecruiterDashboardPage />} />
        <Route path="profile" element={<AccountProfilePage />} />
        <Route path="notifications" element={<NotificationHistoryPage role="RECRUITER" />} />
        <Route path="companies/:companyId" element={<CompanyWorkspacePage />} />
        <Route path="companies/:companyId/applications" element={<CompanyApplicationsPage />} />
        <Route path="companies/:companyId/interviews" element={<CompanyInterviewsPage />} />
      </Route>
      <Route element={<CandidateLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="jobs/:jobId" element={<JobDetailPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="applications/:applicationId" element={<ApplicationDetailPage />} />
        <Route path="interviews" element={<InterviewsPage />} />
        <Route path="offers" element={<CandidateOffersPage />} />
        <Route path="notifications" element={<NotificationHistoryPage role="CANDIDATE" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
