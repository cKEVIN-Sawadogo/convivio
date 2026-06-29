import { fr } from "./src/i18n/locales/fr.js";
import { en } from "./src/i18n/locales/en.js";
import { es } from "./src/i18n/locales/es.js";
import { pt } from "./src/i18n/locales/pt.js";
import { ar } from "./src/i18n/locales/ar.js";
import { zh } from "./src/i18n/locales/zh.js";
const base=Object.keys(fr);
const dicts={en,es,pt,ar,zh}; let ok=true;
for(const [n,d] of Object.entries(dicts)){
  const manque=base.filter(x=>!(x in d));
  const sur=Object.keys(d).filter(x=>!(x in fr));
  if(manque.length||sur.length){ok=false;console.log(`${n}: manquantes=${manque.length} ${manque.slice(0,5)} | en trop=${sur.length} ${sur.slice(0,5)}`);}
  else console.log(`${n}: OK (${Object.keys(d).length} clés)`);
}
console.log("fr:",base.length,"clés");
console.log(ok?"=== TOUTES LES LANGUES ALIGNÉES ===":"=== ÉCARTS ===");
