import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Kirim from './pages/Kirim.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/kirim" element={<Kirim />} />
        <Route path="*" element={<Navigate to="/kirim" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
