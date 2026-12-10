import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './app/App';
import './styles/tokens.css';
import './styles/global.css';
import './features/candidate/styles/candidate.css';
import './features/recruiter/styles/recruiter.css';
import { setCandidateAccessTokenProvider } from './features/candidate/services/api';
import { readAccessToken } from './services/session';

setCandidateAccessTokenProvider(readAccessToken);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
