// Le plan Vercel Hobby accepte 12 fonctions au maximum : au-delà, la mise en ligne échoue.
// Les fichiers dont le nom commence par « _ » ne comptent pas.
import { readdirSync } from 'node:fs'
const f = readdirSync('api').filter((x) => x.endsWith('.js') && !x.startsWith('_'))
if (f.length > 12) { console.error(`Trop de fonctions serveur : ${f.length} sur 12. Regroupe-les.`); process.exit(1) }
console.log(`Fonctions serveur : ${f.length} sur 12`)
