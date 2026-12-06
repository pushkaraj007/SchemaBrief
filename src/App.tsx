import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SchemaBriefPage } from './pages/SchemaBriefPage.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* 100% Browser-Local SchemaBrief SEO Entry Routes */}
        <Route path="/" element={<SchemaBriefPage initialTab="welcome" />} />
        <Route path="/csv-dashboard" element={<SchemaBriefPage initialTab="visuals" />} />
        <Route path="/data-diff" element={<SchemaBriefPage initialTab="diff" />} />
        <Route path="/vlookup-online" element={<SchemaBriefPage initialTab="mix" />} />
        <Route path="/ddl-visualizer" element={<SchemaBriefPage initialTab="mix" />} />
        <Route path="/text-to-sql" element={<SchemaBriefPage initialTab="query" />} />

        {/* Graceful redirects for legacy paths */}
        <Route path="/text-to-sql-prompt-builder" element={<Navigate to="/text-to-sql" replace />} />
        <Route path="/sql-validator" element={<Navigate to="/text-to-sql" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
