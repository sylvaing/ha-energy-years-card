# Energy years card

[English version](README.md)

Une carte Home Assistant qui met tes années côte à côte, mois par mois : électricité, gaz, ou tout compteur qui s'accumule. Elle fonctionne avec **[MyElectricalData](https://www.v2.myelectricaldata.fr)**, qui apporte l'historique du compteur Linky dans Home Assistant.

![La carte sur ordinateur](docs/images/desktop-fr.png)

*Toutes les captures montrent des données inventées.*

- Un bloc par année : total, coût, écart avec l'année d'avant et les douze mois.
- Toutes les barres partent de zéro, avec la même échelle : les années se comparent vraiment.
- Le trait noir sur chaque barre marque le même mois, un an avant.
- L'année en cours est comparée sur les mêmes jours, pas avec une année entière.
- Une nouvelle année apparaît toute seule, dès qu'elle a des données.
- Sur téléphone, une année à la fois, avec des boutons pour changer.
- La carte suit ton thème Home Assistant, clair ou sombre. En français et en anglais.

| Téléphone | Thème sombre |
| --- | --- |
| <img src="docs/images/phone-fr.png" width="260" alt="La carte sur téléphone"> | <img src="docs/images/desktop-dark.png" width="560" alt="La carte avec le thème sombre"> |

## Installation

Avec [HACS](https://hacs.xyz) :

1. Dans HACS, ouvre le menu ⋮ et choisis **Dépôts personnalisés**.
2. Ajoute `https://github.com/sylvaing/ha-energy-years-card`, type **Tableau de bord**.
3. Installe **Energy years card**, puis recharge ton navigateur.

À la main : copie `dist/energy-years-card.js` dans `/config/www/`, puis ajoute `/local/energy-years-card.js` comme **module JavaScript** dans *Paramètres → Tableaux de bord → ⋮ → Ressources*.

Testée avec Home Assistant 2026.12.

## Avec MyElectricalData (Linky)

[MyElectricalData](https://www.v2.myelectricaldata.fr) récupère les relevés du Linky auprès d'Enedis et peut les écrire dans les statistiques long terme de Home Assistant, qui ne sont jamais purgées. La carte lit ces statistiques. Il te faut MyElectricalData V2, qui collecte déjà tes données.

**1. Exporter vers Home Assistant.** Dans la page Home Assistant de MyElectricalData, remplis la partie *API Statistiques (WebSocket)* :

| Champ | Valeur |
| --- | --- |
| URL Home Assistant | l'adresse de ton Home Assistant, par exemple `http://homeassistant.local:8123` |
| Token d'accès longue durée | un jeton créé dans ton profil Home Assistant, avec un compte administrateur |
| Préfixe des statistiques | `myelectricaldata` |
| Mode d'import | **Différentiel (rapide)** : le premier envoi contient tout l'historique, les suivants seulement les nouveautés |

> [!WARNING]
> **Complet (réinitialise)** efface d'abord toutes les statistiques qui portent ce préfixe. Ne l'utilise pas si tu veux garder un historique que MyElectricalData n'a plus.

Lance l'export une fois, puis passe-le en automatique. Sinon, la carte s'arrête au dernier export.

**2. Ajouter la carte.** Modifie un tableau de bord, ajoute une carte et cherche **Energy years card**. Dans *Statistique à afficher*, choisis la consommation de ton compteur. Son nom contient ton numéro de compteur (PDL), et son identifiant ressemble à `myelectricaldata:consumption_12345678901234_base`.

**3. Indiquer le prix** du kWh, si tu veux voir le coût.

**À savoir**

- Enedis publie les relevés le lendemain : la carte a donc toujours environ un jour de retard.
- En heures pleines / heures creuses, MyElectricalData exporte une série par tarif. La carte affiche une seule série : elle ne les additionne pas encore.
- N'ajoute pas la série Linky au tableau Énergie si un autre compteur y mesure déjà le réseau : la consommation serait comptée deux fois.

## Réglages

Tout se règle dans l'éditeur visuel.

<img src="docs/images/settings-fr.png" width="640" alt="L'éditeur visuel de la carte">

| Réglage | YAML | Par défaut | |
| --- | --- | --- | --- |
| Statistique à afficher | `statistic` | obligatoire | Une statistique qui s'accumule : énergie, gaz, eau… La liste ne propose que celles-là. |
| Titre | `title` | aucun | |
| Prix par unité | `price` | aucun | Un seul prix pour toutes les années. Il répond à « combien coûterait cette année-là à ce prix ? ». |
| Statistique de coût | `cost_statistic` | aucune | Reprend des montants déjà calculés, à la place du prix. |
| Années affichées en détail | `years` | `7` | Les plus anciennes restent dans le bloc « Toutes les années ». |

```yaml
type: custom:energy-years-card
statistic: myelectricaldata:consumption_12345678901234_base
title: Linky
price: 0.2001
```

La carte a besoin de place pour montrer plusieurs années côte à côte : utilise une vue **Panneau (carte unique)**, ou une carte en pleine largeur dans une vue en sections. Sous 600 px, elle passe à une année à la fois.

## Autres compteurs

Toute entité avec une classe d'état `total` ou `total_increasing` convient, comme un compteur de gaz :

```yaml
type: custom:energy-years-card
statistic: sensor.compteur_gaz
title: Gaz
```

![La carte avec un compteur de gaz](docs/images/gas.png)

L'énergie est toujours affichée en kWh, les autres compteurs dans leur propre unité. Une première année qui commence après janvier est signalée comme incomplète, et l'année suivante ne lui est pas comparée.

## Développement

Pas d'étape de compilation : `dist/energy-years-card.js` est le code source. Les tests se lancent avec `node --test`.

## Licence

[MIT](LICENSE). Ce projet n'est pas affilié à MyElectricalData ni à Enedis.
