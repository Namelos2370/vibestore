import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider } from './lib/AppContext'
import Layout from './components/Layout'
import Home from './pages/Home'
import Explore from './pages/Explore'
import Discover from './pages/Discover'
import Notifications from './pages/Notifications'
import Release from './pages/Release'
import Artist from './pages/Artist'
import Cart from './pages/Cart'
import Library from './pages/Library'
import Account from './pages/Account'
const Studio = lazy(() => import('./pages/Studio'))
const Admin = lazy(() => import('./pages/Admin'))
import Sessions from './pages/Sessions'
import Tickets from './pages/Tickets'
import Contests from './pages/Contests'
import ContestPage, { ContestApply, CandidatePage } from './pages/ContestPage'
const Organizer = lazy(() => import('./pages/Organizer'))
const OrganizerEvents = lazy(() => import('./pages/OrganizerEvents'))
const EventPage = lazy(() => import('./pages/EventPage'))
const MyTickets = lazy(() => import('./pages/MyTickets'))
const Wallet = lazy(() => import('./pages/Wallet'))
import { Splash } from './components/BlueEnergy'
import CookieBanner from './components/CookieBanner'
import NotFound from './pages/NotFound'
import { Terms, Privacy } from './pages/Legal'

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Splash />
        <CookieBanner />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="decouvrir" element={<Discover />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="explorer" element={<Explore />} />
            <Route path="clips" element={<Navigate to="/explorer" replace />} />
            <Route path="billets" element={<Tickets />} />
            <Route path="billets/:id" element={<Suspense fallback={<div className="empty">Chargement…</div>}><EventPage /></Suspense>} />
            <Route path="portefeuille" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Wallet /></Suspense>} />
            <Route path="mes-billets" element={<Suspense fallback={<div className="empty">Chargement…</div>}><MyTickets /></Suspense>} />
            <Route path="organisateur/evenements" element={<Suspense fallback={<div className="empty">Chargement…</div>}><OrganizerEvents /></Suspense>} />
            <Route path="concours" element={<Contests />} />
            <Route path="concours/:id" element={<ContestPage />} />
            <Route path="concours/:id/inscription" element={<ContestApply />} />
            <Route path="concours/:id/candidat/:cid" element={<CandidatePage />} />
            <Route path="organisateur" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Organizer /></Suspense>} />
            <Route path="sessions" element={<Sessions />} />
            <Route path="sortie/:id" element={<Release />} />
            <Route path="artiste/:id" element={<Artist />} />
            <Route path="panier" element={<Cart />} />
            <Route path="bibliotheque" element={<Library />} />
            <Route path="compte" element={<Account />} />
            <Route path="studio" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Studio /></Suspense>} />
            <Route path="admin" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Admin /></Suspense>} />
            <Route path="conditions" element={<Terms />} />
            <Route path="confidentialite" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AppProvider>
    </BrowserRouter>
  )
}
