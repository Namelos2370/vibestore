// Informations du site, utilisées par les pages légales, le référencement et les partages.
// Pour changer l'adresse ou les coordonnées légales, c'est ici (ou dans les variables Vercel VITE_*).
const env = import.meta.env
export const SITE = {
  name: 'VibeStore',
  legalName: 'ETS VibeStore',
  url: (env.VITE_PUBLIC_URL || 'https://vibestore-distr.store').replace(/\/$/, ''),
  tagline: 'La musique d’ici, écoutée et achetée directement',
  description: 'VibeStore : streaming et vente de musique camerounaise et africaine. 30 secondes d’aperçu gratuites, achat dès 500 FCFA.',
  city: 'Yaoundé, Cameroun',
  // À renseigner dans Vercel (Settings → Environment Variables) puis redéployer :
  contactEmail: env.VITE_CONTACT_EMAIL || 'contactvibstore237@gmail.com',
  contactWhatsapp: (env.VITE_CONTACT_WHATSAPP || '').replace(/\D/g, ''), // ex. 237670000000
  rccm: env.VITE_RCCM || 'CM-NSI-02-2025-A10-01595',
  niu: env.VITE_NIU || '',
  address: env.VITE_ADDRESS || 'Yaoundé, Cameroun',
  legalVersion: '22 novembre 2026',
  ogImage: '/og-image.jpg',
}
export const contactHref = () =>
  SITE.contactWhatsapp ? `https://wa.me/${SITE.contactWhatsapp}?text=${encodeURIComponent('Bonjour VibeStore, je suis artiste et je souhaite distribuer ma musique.')}`
  : SITE.contactEmail ? `mailto:${SITE.contactEmail}?subject=${encodeURIComponent('Distribution de ma musique sur VibeStore')}`
  : ''
