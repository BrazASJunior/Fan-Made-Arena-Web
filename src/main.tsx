import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { DatabaseProvider } from './context/DatabaseContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DatabaseProvider>
      <App />
    </DatabaseProvider>
  </StrictMode>
);
