# Fish Finder

Sur PC : double-clic sur `Lancer Fish Finder.bat` (Python nécessaire).
Sur téléphone : https://zeineb2026.github.io/fish-finder/ (le GPS exige une adresse HTTPS).

- `app/` : l'application, sans étape de compilation
- `installer/Installer-Fish-Finder.png` : fiche avec QR code à envoyer ou imprimer
- `logos/` : les quatre propositions (logo retenu : A, sonar)
- `outils/build-data.mjs` : refabrique le relief de Malte 
- `outils/build-large.mjs` : relief du large (jusqu'à la Sicile) ; `outils/build-offshore.mjs` : zones du large, limite des 20 milles et ports
- `outils/test.mjs` : tests

Sources : EMODnet Bathymetry et Seabed Habitats, Open-Meteo (usage non commercial), Transport Malta avis 113/2024, règlements UE 2019/1241 et 2019/1154 (espadon), OpenStreetMap.

Mise à jour en ligne : changer le numéro `V` dans `app/sw.js`, valider, `git push`, puis `git subtree push --prefix app origin gh-pages`.
Noms tunisiens : pecheentunisie.com, tunisie.fr, apneechasse.wordpress.com.
