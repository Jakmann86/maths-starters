import { createRoot } from 'react-dom/client';
import './index.css';
import './components/Board.css';
import SizeSweepPage from './dev/SizeSweepPage.jsx';

// The sizing sweep (DESIGN.md "Sizing standard"): dev only, not built.
createRoot(document.getElementById('root')).render(<SizeSweepPage />);
