import { Link } from 'react-router-dom'
import { SITE } from '../lib/site'
import { usePageMeta } from '../lib/seo'
import { openCookieSettings } from '../components/CookieBanner'

function Contact() {
  const bits = []
  if (SITE.contactEmail) bits.push(<a key="m" href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>)
  if (SITE.contactWhatsapp) bits.push(<a key="w" href={`https://wa.me/${SITE.contactWhatsapp}`} rel="noopener">WhatsApp +{SITE.contactWhatsapp}</a>)
  if (!bits.length) return <>le formulaire de demande de ton compte VibeStore (rubrique « Demandes » du studio pour les artistes) ou nos pages officielles sur les réseaux sociaux</>
  return <>{bits.reduce((a, b) => [a, ' ou ', b])}</>
}

function LegalShell({ title, intro, children }) {
  return (
    <article className="legal">
      <p className="muted small"><Link to="/">Accueil</Link> › {title}</p>
      <h1>{title}</h1>
      <p className="muted small">Version du {SITE.legalVersion}</p>
      <p className="lead">{intro}</p>
      {children}
      <p className="muted small legalnav">
        <Link to="/conditions">Conditions générales d’utilisation</Link> · <Link to="/confidentialite">Politique de confidentialité</Link> · <button type="button" className="linkbtn inl" onClick={openCookieSettings}>Gérer mes cookies</button>
      </p>
    </article>
  )
}

export function Terms() {
  usePageMeta({ title: 'Conditions générales d’utilisation', description: 'Règles d’utilisation de VibeStore : comptes, achats de musique, droits des artistes, responsabilités.' })
  return (
    <LegalShell title="Conditions générales d’utilisation" intro={`Ces conditions encadrent l’utilisation de ${SITE.name}, la plateforme de streaming et de vente de musique exploitée par ${SITE.legalName}. En créant un compte ou en achetant, tu les acceptes.`}>
      <h2>1. Qui sommes-nous</h2>
      <p>{SITE.name} est exploitée par {SITE.legalName}, {SITE.address}.{SITE.rccm && <> RCCM : {SITE.rccm}.</>}{SITE.niu && <> NIU : {SITE.niu}.</>} Contact : <Contact />.</p>

      <h2>2. Le service</h2>
      <p>{SITE.name} permet d’écouter des extraits de 30 secondes, d’acheter des sons et des sorties en FCFA et de les écouter en entier ensuite. Les clips vidéo sont diffusés dans l’espace Clips. Les artistes n’ouvrent pas de compte eux-mêmes : {SITE.name} crée leur compte et met leurs titres en ligne.</p>

      <h2>3. Compte</h2>
      <ul>
        <li>Tu dois fournir des informations exactes (nom, adresse e-mail valide) et garder ton mot de passe confidentiel.</li>
        <li>Tu es responsable de l’activité de ton compte. Préviens-nous si tu soupçonnes un usage non autorisé.</li>
        <li>Un compte peut être suspendu en cas de fraude, d’abus ou de non-respect de ces conditions.</li>
        <li>Les nouveaux comptes bénéficient d’un mois d’écoute d’extraits de 30 secondes. Ensuite, l’écoute d’un titre en entier suppose de l’avoir acheté.</li>
      </ul>

      <h2>4. Achats et paiement</h2>
      <ul>
        <li>Les prix sont affichés en francs CFA (FCFA), toutes taxes comprises, avec un minimum de 500 FCFA par titre ou sortie.</li>
        <li>Le paiement se fait par Mobile Money (MTN MoMo, Orange Money) via notre prestataire de paiement. {SITE.name} ne voit ni ne conserve ton code secret.</li>
        <li>L’achat est confirmé quand le prestataire valide le paiement ; le titre apparaît alors dans « Ma musique ».</li>
        <li>S’agissant d’un contenu numérique mis à disposition immédiatement, l’achat est ferme et non remboursable, sauf erreur de facturation, double paiement ou impossibilité technique d’accéder au contenu. Dans ces cas, écris-nous avec la référence du paiement : <Contact />.</li>
      </ul>

      <h2>5. Licence d’utilisation</h2>
      <p>Un achat te donne le droit d’écouter le contenu, y compris hors ligne sur tes appareils, pour ton usage personnel et privé. Il est interdit de le copier pour le redistribuer, le revendre, le mettre en ligne, l’utiliser dans une vidéo publique ou un usage commercial sans l’accord de l’artiste. Les droits d’auteur et droits voisins restent à l’artiste et à ses ayants droit.</p>

      <h2>6. Artistes</h2>
      <ul>
        <li>L’artiste garantit être titulaire des droits sur les œuvres publiées (musique, paroles, pochette, vidéo) ou disposer des autorisations nécessaires (auteurs, compositeurs, producteurs, échantillons).</li>
        <li>Il fixe librement le prix de ses titres à partir du minimum de 500 FCFA. {SITE.name} perçoit une commission, communiquée à l’artiste dans son contrat, sur chaque vente. Les reversements sont effectués selon les modalités du contrat.</li>
        <li>{SITE.name} peut retirer un contenu qui viole les droits d’un tiers, la loi ou ces conditions, après notification à l’artiste lorsque c’est possible.</li>
        <li><b>Clips vidéo.</b> Un extrait de 30 secondes de chaque clip est gratuit ; le clip complet s’achète comme un son, au prix fixé, avec la même commission. Les simples vues de l’extrait ne donnent pas droit à une rémunération en elles-mêmes. Si {SITE.name} perçoit en plus des recettes liées aux clips (sponsoring, publicité), l’artiste reçoit {`80 %`} de la part de ces recettes qui correspond à son clip, au prorata de ses vues (85 % pendant les 6 premiers mois), avec un relevé dans son studio. Sans recette, aucun montant n’est dû. {SITE.name} peut aussi mettre un clip « à l’affiche » (mise en avant temporaire, gratuite ou payante selon l’offre en cours). Les revenus générés ailleurs (YouTube ou une autre plateforme) reviennent à celui qui les perçoit auprès de la plateforme, selon le contrat de l’artiste.</li>
        <li>Si une œuvre a été créée ou en partie générée avec une intelligence artificielle, l’artiste doit le déclarer lors de la mise en ligne.</li>
      </ul>

      <h2>7. Concours et votes payants</h2>
      <ul>
        <li>{SITE.name} met à disposition une plateforme de vote en ligne. Chaque concours est créé, organisé et animé par son organisateur, qui en est seul responsable : règlement, choix et sincérité des candidats, désignation des gagnants, remise des prix, déclarations et autorisations nécessaires. {SITE.name} n’est ni l’organisateur ni le jury.</li>
        <li>Un concours est publié par son organisateur, sous sa responsabilité ; l’équipe {SITE.name} peut le suspendre ou le clôturer s’il paraît contraire à la loi, aux bonnes mœurs ou à ces conditions.</li>
        <li>Les votes sont payants, au prix fixé par l’organisateur et affiché avant paiement. Un vote payé est définitif et n’est jamais remboursé par {SITE.name}, qui ne connaît pas le détail de ce que chaque votant a payé. Si le concours est annulé, modifié ou contesté, l’organisateur en est seul responsable vis-à-vis des votants. Seuls les votes dont le paiement est confirmé sont comptés. La commission de {SITE.name} n’est en aucun cas remboursable.</li>
        <li>{SITE.name} perçoit une commission sur chaque vote (affichée dans l’espace de l’organisateur) ; le solde est reversé à l’organisateur par l’équipe {SITE.name}, sur le moyen de paiement qu’il a indiqué, après vérification.</li>
        <li>Toute fraude (comptes multiples, achats de votes automatisés, paiements frauduleux) peut conduire à l’annulation des votes concernés et à la suspension du compte.</li>
      </ul>

      <h2>8. Billetterie</h2>
      <ul>
        <li>{SITE.name} met à disposition une plateforme de vente de billets. Chaque événement est créé et organisé par son organisateur, seul responsable de son contenu, de sa tenue, de la sécurité, des autorisations nécessaires et de l’accueil du public. {SITE.name} n’est pas l’organisateur de l’événement.</li>
        <li>Un événement est publié par son organisateur, sous sa responsabilité ; l’équipe {SITE.name} peut le suspendre ou le clôturer s’il paraît contraire à la loi ou à ces conditions.</li>
        <li>Un compte est nécessaire pour acheter un billet : le billet et son QR code sont rangés dans « Mes billets ». Le QR code est personnel et ne vaut que pour une seule entrée : le premier passage est validé, un billet copié ou partagé ne passera plus. Ne le diffuse pas.</li>
        <li>Un billet payé n’est ni remboursable ni échangeable par {SITE.name}, dans aucun cas. {SITE.name} ne connaît pas le détail de ce que chaque personne a payé et ne rembourse pas les billets. Si l’organisateur annule ou reporte son événement, c’est à lui seul de rembourser ou d’indemniser les acheteurs, directement. La commission de {SITE.name} n’est en aucun cas remboursable.</li>
        <li>{SITE.name} perçoit une commission sur chaque billet (affichée dans l’espace de l’organisateur) ; le solde est reversé à l’organisateur par l’équipe {SITE.name}, sur le moyen de paiement qu’il a indiqué, après vérification.</li>
      </ul>

      <h2>9. Portefeuille et reversements aux organisateurs</h2>
      <ul>
        <li>Les paiements des billets et des votes sont encaissés par {SITE.name}. L’espace « Mon portefeuille » de l’organisateur est un décompte de la somme qui lui est due (ventes payées et confirmées, commission de {SITE.name} déduite) ; ce n’est ni un compte bancaire ni un compte de monnaie électronique, et il ne produit pas d’intérêts.</li>
        <li>L’organisateur demande un retrait depuis son portefeuille, pour un montant minimum affiché dans l’application. {SITE.name} envoie l’argent sur le numéro Mobile Money indiqué, en principe sous 24 à 48 h. L’organisateur est responsable de l’exactitude du numéro : un envoi vers un mauvais numéro ne peut pas être annulé.</li>
        <li>{SITE.name} peut retenir ou refuser un retrait en cas de fraude, de litige ou de contenu contraire à ces conditions, et peut demander les justificatifs nécessaires. La commission de {SITE.name} n’est jamais remboursable.</li>
      </ul>

      <h2>10. Comportements interdits</h2>
      <p>Il est interdit de contourner les protections du service, d’automatiser les achats ou les écoutes, de publier ou de diffuser un contenu illicite, haineux ou portant atteinte aux droits d’autrui, de tenter d’accéder aux comptes d’autres personnes ou de perturber le fonctionnement du site.</p>

      <p>Commentaires sur les clips : tu es responsable de ce que tu publies (300 caractères au plus). Les propos injurieux, discriminatoires, publicitaires ou contraires à la loi sont interdits. Tout membre peut signaler un commentaire ; au bout de trois signalements il est masqué, et l’équipe peut le masquer ou le supprimer à tout moment, ainsi que restreindre le compte de son auteur en cas de récidive.</p>

      <h2>11. Disponibilité et responsabilité</h2>
      <p>Nous faisons au mieux pour que le service soit disponible en continu, sans pouvoir le garantir (maintenance, panne du réseau mobile ou d’un prestataire). {SITE.name} n’est pas responsable des dommages indirects, ni des interruptions dues à des événements extérieurs. Rien dans ces conditions n’exclut une responsabilité qui ne peut l’être selon la loi.</p>

      <h2>12. Données personnelles</h2>
      <p>Le traitement de tes données est décrit dans notre <Link to="/confidentialite">politique de confidentialité</Link>.</p>

      <h2>13. Modification des conditions</h2>
      <p>Nous pouvons faire évoluer ces conditions. La date de version ci-dessus indique la dernière mise à jour ; en cas de changement important, nous te le signalerons dans l’application.</p>

      <h2>14. Droit applicable</h2>
      <p>Ces conditions sont régies par le droit camerounais. En cas de litige, nous cherchons d’abord une solution amiable ; à défaut, les tribunaux compétents de Yaoundé sont saisis.</p>
    </LegalShell>
  )
}

export function Privacy() {
  usePageMeta({ title: 'Politique de confidentialité', description: 'Quelles données VibeStore collecte, pourquoi, avec qui elles sont partagées et comment exercer tes droits.' })
  return (
    <LegalShell title="Politique de confidentialité" intro={`${SITE.legalName} respecte ta vie privée. Cette page explique quelles données ${SITE.name} collecte, pourquoi, combien de temps elles sont conservées et comment exercer tes droits.`}>
      <h2>1. Responsable du traitement</h2>
      <p>{SITE.legalName}, {SITE.address}. Contact pour toute question sur tes données : <Contact />.</p>

      <h2>2. Données collectées</h2>
      <ul>
        <li><b>Compte</b> : nom, adresse e-mail, ville (facultative), mot de passe (stocké sous forme chiffrée, nous ne le connaissons pas).</li>
        <li><b>Achats</b> : titres achetés, montants, mode et statut de paiement. Le numéro Mobile Money saisi pour payer est transmis à notre prestataire de paiement pour effectuer la transaction.</li>
        <li><b>Usage</b> : titres aimés, favoris, nombre d’écoutes, notifications lues.</li>
        <li><b>Artistes</b> : profil public, informations de contrat et de reversement (méthode et numéro de paiement), visibles par l’équipe VibeStore seulement.</li>
        <li><b>Concours</b> : on peut voter sans compte. Un vote enregistre le candidat, le nombre de votes, le montant, la date et, pour les paiements Mobile Money, le numéro utilisé (contrôle anti-fraude, visible par l’organisateur du concours et par l’équipe VibeStore). Si tu es connecté, le vote est lié à ton compte. Les votes ne sont jamais publics : seuls les totaux par candidat sont affichés. Lorsque tu t’inscris comme candidat, ton nom, ta présentation, ton numéro de téléphone et ton éventuelle photo sont transmis à l’organisateur du concours pour étudier ta candidature ; seuls le nom, la présentation et la photo sont publiés si elle est acceptée. Les organisateurs de concours fournissent leurs informations de reversement, visibles par l’équipe VibeStore seulement.</li>
        <li><b>Billets</b> : l’achat exige un compte. Nous gardons l’événement, le type et le nombre de billets, le montant, la date et le code unique de chaque billet (le QR code), ainsi que la date de son contrôle à l’entrée. L’organisateur voit le nombre de billets vendus et entrés, pas l’identité des acheteurs.</li>
        <li><b>Notifications</b> : si tu les actives, un identifiant technique de ton appareil pour t’envoyer les alertes.</li>
        <li><b>Appareil</b> : sur ton téléphone, le panier, les favoris et, si tu le demandes, tes sons enregistrés pour l’écoute hors ligne.</li>
      </ul>

      <h2>3. Pourquoi nous les utilisons</h2>
      <ul>
        <li>Créer et sécuriser ton compte, et te permettre d’acheter et d’écouter (exécution du service).</li>
        <li>Traiter les paiements, gérer les reversements aux artistes et respecter nos obligations comptables.</li>
        <li>T’envoyer des annonces et notifications, seulement si tu les as activées.</li>
        <li>Si tu organises un concours ou un événement : t’écrire par e-mail pour les informations utiles à ton activité. Les offres et promotions ne te sont envoyées <b>que si tu les acceptes</b>, et chaque e-mail contient un lien pour arrêter.</li>
        <li>Mesurer l’audience du site pour l’améliorer, <b>uniquement si tu acceptes</b> les cookies de mesure d’audience.</li>
        <li>Prévenir la fraude et les abus (sécurité).</li>
          <li>Corriger les pannes : si une page plante, nous enregistrons le message d’erreur, la page et le type d’appareil, sans ton nom.</li>
      </ul>

      <h2>4. Avec qui nous partageons tes données</h2>
      <p>Nous ne vendons pas tes données. Elles sont traitées par des prestataires techniques, uniquement pour faire fonctionner le service :</p>
      <ul>
        <li><b>Supabase</b> : base de données, authentification et stockage des fichiers.</li>
        <li><b>Vercel</b> : hébergement du site.</li>
        <li><b>GuTouch / InTouch</b> : paiement Mobile Money.</li>
        <li><b>Brevo</b> : envoi des e-mails du service (confirmation d’adresse, mot de passe, confirmation d’achat) et des messages aux organisateurs.</li>
          <li><b>Cloudflare Turnstile</b> (si activé) : vérification anti-robot à la connexion et à l’inscription.</li>
        <li><b>Outil de mesure d’audience</b> (si activé et accepté) : statistiques de visite.</li>
        <li><b>YouTube</b> (mode « confidentialité renforcée ») : lecture des clips ou publicités intégrés depuis YouTube.</li>
      </ul>
      <p>Certains de ces prestataires peuvent héberger des données hors du Cameroun. Nous choisissons des prestataires qui appliquent des mesures de sécurité adaptées.</p>

      <h2>5. Cookies et stockage local</h2>
      <p>{SITE.name} utilise d’abord des éléments <b>indispensables</b> (ta session de connexion, ton panier, tes favoris, ton choix sur les cookies), qui ne demandent pas de consentement. Les cookies de <b>mesure d’audience</b> ne sont déposés que si tu les acceptes dans le bandeau. Tu peux changer d’avis à tout moment : <button type="button" className="linkbtn inl" onClick={openCookieSettings}>gérer mes cookies</button>.</p>

      <h2>6. Durée de conservation</h2>
      <p>Tes données de compte sont conservées tant que ton compte existe. Tu peux le supprimer toi-même dans « Compte », « Confidentialité et aide ». Nous effaçons ou anonymisons alors tes données, sauf celles que la loi nous impose de garder (par exemple les justificatifs d’achat et de reversement).</p>

      <h2>7. Tes droits</h2>
      <p>Tu peux demander l’accès à tes données, leur correction, leur suppression, ou t’opposer à leur utilisation, ainsi que retirer ton consentement à tout moment, conformément à la législation camerounaise sur la protection des données personnelles. Écris-nous : <Contact />. Nous répondons dans un délai raisonnable. Tu peux aussi saisir l’autorité de protection des données compétente.</p>

      <h2>8. Sécurité</h2>
      <p>Connexion chiffrée (HTTPS), mots de passe chiffrés, accès restreint aux données sensibles, paiements traités par un prestataire agréé. Aucune méthode n’étant infaillible, préviens-nous si tu constates un problème.</p>

      <h2>9. Mineurs</h2>
      <p>{SITE.name} s’adresse aux personnes capables de contracter. Un mineur doit utiliser le service avec l’accord de ses parents ou de son représentant légal.</p>

      <h2>10. Mises à jour</h2>
      <p>Nous pouvons modifier cette politique. La date de version ci-dessus indique la dernière mise à jour.</p>
    </LegalShell>
  )
}
