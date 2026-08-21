import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { UIProvider } from './ui'
import { AuthProvider } from './auth/AuthContext'

// Poproś przeglądarkę o utrwalenie pamięci — sygnał, by nie usuwać danych
// aplikacji (w tym sesji Supabase z localStorage) przy czyszczeniu.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {})
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <UIProvider>
          <App />
        </UIProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)