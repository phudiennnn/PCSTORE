import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import StoreBoundary from './components/StoreBoundary.jsx'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreBoundary>
      <Suspense fallback={<p role="status" className="p-8 text-center">Đang tải khu vực làm việc…</p>}>
        <App />
      </Suspense>
    </StoreBoundary>
  </StrictMode>,
)
