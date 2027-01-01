# Borne VE Card

Carte Home Assistant pour la borne RMS VE, avec l'intégration [ha-rms-ve](https://github.com/Geosr600/ha-rms-ve). Aucune autre carte n'est nécessaire.

| Sans voiture | En charge | Réglages ouverts |
|---|---|---|
| ![Sans voiture](images/debranchee.png) | ![En charge](images/en-charge.png) | ![Réglages ouverts](images/reglages.png) |

- La voiture n'apparaît que lorsqu'elle est branchée, avec le câble relié à la borne.
- Boutons Arrêt, Auto, Semi-auto, Manuel, Nuit, HC/HP et Limite SOC.
- Réglage du courant de charge, du courant de nuit et du niveau à atteindre, cachés derrière un petit bouton.
- Interrupteur « Limite SOC » avec le niveau à atteindre. S'il est désactivé, le calcul se fait jusqu'à 100 %.
- Calcul de l'énergie à recharger, du temps restant, de l'heure de fin et du coût.
- Tout se choisit dans l'éditeur visuel : boutons, infos, réglages, calcul, dessin et couleur de la voiture.

## Installation avec HACS

1. Dans HACS, ouvrir le menu, puis **Dépôts personnalisés**.
2. Ajouter `https://github.com/Geosr600/borne-ve-card` avec le type **Tableau de bord**.
3. Télécharger **Borne VE Card**, puis recharger la page.
4. Ajouter la carte **Borne VE (RMS)** au tableau de bord.

## Configuration

La borne est détectée toute seule et tout se règle dans l'éditeur. Exemple en YAML :

```yaml
type: custom:borne-ve-card
night_entity: input_boolean.charge_de_nuit   # facultatif
capacity: 50                                 # kWh, ou une entité
price: sensor.prix_actuel                    # prix en cours : nombre ou entité
```

| Option | Rôle | Défaut |
|---|---|---|
| `buttons` | `arret`, `auto`, `semi`, `manuel`, `nuit`, `hc`, `soc` | les cinq premiers |
| `tiles` | `energie`, `batterie`, `duree`, `cout`, `puissance`, `courant`, `mode` | les quatre premiers |
| `controls` | `manuel`, `nuit`, `max` | `manuel`, `nuit` |
| `controls_hidden` | cacher les réglages derrière un bouton | `true` |
| `control_unit` | `A` ou `kW` | `A` |
| `estimates` | `energie`, `duree`, `fin`, `cout` | tous |
| `efficiency` | rendement de charge en % | `90` |
| `soc_entity` | niveau de batterie de la voiture | celle de l'intégration |
| `power_entity` | puissance mesurée | estimation de la borne |

- Le bouton Nuit n'apparaît que si `night_entity` est renseigné. La carte change seulement cette entité : c'est une automatisation qui doit lancer la charge.
- Les heures creuses viennent de la borne (action HC/HP) : rien à régler dans la carte. L'heure de départ et l'heure de fin d'une charge demandée s'affichent avec l'intégration 0.19.0 ou plus récente. Pour un coût juste, `price` doit être un capteur qui suit le tarif en cours.
- Quand une charge HC est demandée mais pas commencée, le coût n'est pas affiché : le prix des heures creuses n'est pas encore connu.
- Depuis la 0.3.0, `price_night`, `night_start` et `night_end` ne servent plus. Une configuration qui les contient encore fonctionne.
- Sans `capacity`, le calcul de recharge n'est pas possible.
- La durée est une estimation. Elle n'est pas donnée quand seul le soleil règle la charge.

## Licence

MIT
