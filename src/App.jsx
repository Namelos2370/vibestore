import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider } from './lib/AppContext'
import Layout from './components/Layout'
import Home from './pages/Home'
const Explore = lazy(() => import('./pages/Explore'))
const Discover = lazy(() => import('./pages/Discover'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Release = lazy(() => import('./pages/Release'))
const Artist = lazy(() => import('./pages/Artist'))
const Cart = lazy(() => import('./pages/Cart'))
const Library = lazy(() => import('./pages/Library'))
const Account = lazy(() => import('./pages/Account'))
const Studio = lazy(() => import('./pages/Studio'))
const Admin = lazy(() => import('./pages/Admin'))
const Sessions = lazy(() => import('./pages/Sessions'))
const Tickets = lazy(() => import('./pages/Tickets'))
const Contests = lazy(() => import('./pages/Contests'))
const ContestPage = lazy(() => import('./pages/ContestPage'))
const ContestApply = lazy(() => import('./pages/ContestPage').then((m) => ({ default: m.ContestApply })))
const CandidatePage = lazy(() => import('./pages/ContestPage').then((m) => ({ default: m.CandidatePage })))
const Organizer = lazy(() => import('./pages/Organizer'))
const OrganizerEvents = lazy(() => import('./pages/OrganizerEvents'))
const EventPage = lazy(() => import('./pages/EventPage'))
const MyTickets = lazy(() => import('./pages/MyTickets'))
const OrganizerDashboard = lazy(() => import('./pages/OrganizerDashboard'))
const Wallet = lazy(() => import('./pages/Wallet'))
import { Splash } from './components/BlueEnergy'
import CookieBanner from './components/CookieBanner'
const NotFound = lazy(() => import('./pages/NotFound'))
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'))
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Splash />
        <CookieBanner />
        <Suspense fallback={<div className="empty" role="status">Chargement…</div>}>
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
            <Route path="tableau-de-bord" element={<OrganizerDashboard />} />
            <Route path="organisateur" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Organizer /></Suspense>} />
            <Route path="sessions" element={<Sessions />} />
            <Route path="sortie/:id" element={<Release />} />
            <Route path="artiste/:id" element={<Artist />} />
            <Route path="panier" element={<Cart />} />
            <Route path="bibliotheque" element={<Library />} />
            <Route path="compte" element={<Account />} />
            <Route path="studio" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Studio /></Suspense>} />
            <Route path="admin" element={<Suspense fallback={<div className="empty">Chargement…</div>}><Admin /></Suspense>} />
            <Route path="desabonnement" element={<Unsubscribe />} />
            <Route path="conditions" element={<Terms />} />
            <Route path="confidentialite" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        </Suspense>
      </AppProvider>
    </BrowserRouter>
  )
}
