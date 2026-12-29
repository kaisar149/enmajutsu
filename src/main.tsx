import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startDomainLibrary } from './state/domains';
import { startAutosave } from './state/persistence';
import { App } from './ui/App';
import './styles/tokens.css';
import './styles/components.css';
import './styles/app.css';

startAutosave();
startDomainLibrary();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
