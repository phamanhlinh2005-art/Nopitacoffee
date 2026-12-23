import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { NOPITA_LOGO_DATA_URL } from './assets/nopitaLogoData';

// Gắn logo mặc định làm favicon để luôn hiển thị kể cả khi tải về hoặc chạy trong thư mục con
if (typeof document !== 'undefined') {
  const iconSelectors = ['link[rel="icon"]', 'link[rel="apple-touch-icon"]'];
  iconSelectors.forEach((selector) => {
    const link = document.querySelector<HTMLLinkElement>(selector);
    if (link) {
      link.href = NOPITA_LOGO_DATA_URL;
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
