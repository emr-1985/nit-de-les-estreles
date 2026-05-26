import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initFirebase } from './firebase'

const renderApp = () => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

// Try to fetch automatically served Firebase Hosting credentials
fetch('/__/firebase/init.json')
  .then(async (res) => {
    if (res.ok) {
      const config = await res.json();
      initFirebase(config);
    } else {
      initFirebase(null);
    }
  })
  .catch(() => {
    initFirebase(null);
  })
  .finally(() => {
    renderApp();
  });
