# Instructions pour les IA : programmer les tutos vidéo de Grimoire sur Facebook

Ce fichier explique à une autre IA (ChatGPT, Gemini, Claude…) comment reprendre
la programmation des tutos vidéo dans le groupe Facebook de Grimoire.

## Qui et quoi
- Propriétaire : Séba (LordMadTrix). Il ne sait pas coder : réponses courtes, en français, pas à pas.
- Groupe Facebook public : « Grimoire – Logiciel libre pour MJ (JDR) »
  https://www.facebook.com/groups/1558389159489399
- Liste des publications programmées :
  https://www.facebook.com/groups/1558389159489399/scheduled_posts
- Tous les tutos sont aussi sur archive.org : https://archive.org/details/grimoire-tutos-video-fr

## Règle de publication
- **Un tuto par jour, à 18h00 (heure de Bruxelles)**, via la programmation de Facebook.
- On **programme**, on ne publie jamais tout de suite (« Publier maintenant » est interdit).
- Ordre : d'abord les nouveautés (103 à 108), puis 000, 001, 002… dans l'ordre.
- Ne rien publier d'autre sans l'accord de Séba (ex. le message de bienvenue `grimoire-0-bienvenue.png` n'a pas été validé).

## Où on en est (mis à jour le 10 décembre 2026)
| Tutos | Dates (18h00) |
|---|---|
| 103 à 108 (nouveautés v0.8.28) | 10 au 15 décembre 2026 |
| 000 à 013 | 16 au 29 décembre 2026 |
| 014 à 027 | 30 décembre 2026 au 12 janvier 2027 |

**Prochain à programmer : le tuto 028, le mercredi 13 janvier 2027**, puis 029 le 14, etc.
Il reste les tutos 028 à 102 (75 tutos).

Astuce : le compteur de Facebook affiche 1 de moins que le vrai nombre
(il ne compte pas la publication du jour même). Vérifier en faisant défiler la liste.

## Les fichiers (sur le PC de Séba)
- Dossier : `C:\Users\madtr\Downloads\Devlopement\grimoire\promo\tutos-video\`
- Vidéos : `NN-nom.mp4` (ex. `28-editeur-cartes.mp4`) ; les nouveautés : `103-…` à `108-…`.
- Titres officiels de chaque tuto : `fb-tmp\titres.json` (clé "028" → titre).
- `INDEX.md` liste tous les tutos.
- Les fichiers d'origine sont des liens physiques : pour les envoyer, **les copier d'abord** dans `fb-tmp\`.

## Taille des vidéos
L'outil d'envoi de fichier du navigateur accepte au plus ~3,8 Mo par envoi.
Si une vidéo fait plus de 3,5 Mo, la réencoder en 720p, deux passes, ~3 Mo :
```
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 IN.mp4)
vb=$(python3 -c "print(int(3000000*8/$d/1000)-80)")
ffmpeg -y -i IN.mp4 -vf scale=-2:720 -c:v libx264 -preset veryfast -b:v ${vb}k -pass 1 -an -f mp4 /dev/null
ffmpeg -y -i IN.mp4 -vf scale=-2:720 -c:v libx264 -preset veryfast -b:v ${vb}k -pass 2 -c:a aac -b:a 64k OUT.mp4
```
Attention : 028 (éditeur de cartes) fait ~11 Mo, il faudra peut-être viser un peu moins de 3 Mo.

## Texte de chaque publication (modèle exact)
```
🎬 Tuto du jour n° 028 : <Titre>

<Une phrase simple qui dit ce que le tuto apprend.>

📚 Tous les tutos : https://archive.org/details/grimoire-tutos-video-fr
📥 Télécharger Grimoire (gratuit et open source) : https://github.com/LordMadTrix/grimoire

#grimoire #jdr #mj
```
- Titre : celui de `titres.json`.
- Phrase : courte, concrète, sans promettre une fonction qu'on n'a pas vue dans la vidéo.
  En cas de doute, regarder la vidéo ou rester général.

## Étapes dans Facebook (navigateur de Séba, déjà connecté)
1. Ouvrir la page du groupe.
2. Cliquer sur « Exprimez-vous… » : la fenêtre « Créer une publication » s'ouvre.
3. Joindre la vidéo dans le champ fichier de cette fenêtre (ne pas cliquer sur le bouton photo : ça ouvre une fenêtre Windows).
4. Cliquer dans la zone de texte et coller le texte.
5. Cliquer sur la petite icône calendrier à droite du bouton bleu « Publier » (pas sur « Publier » !).
6. Fenêtre « Programmer la publication » :
   - Date : ouvrir le calendrier, passer au bon mois avec la flèche ▶, cliquer le jour.
   - Heure : taper `18:00` puis cliquer la proposition « 18:00 ».
7. **Vérifier** que la date et l'heure affichées sont les bonnes, puis cliquer « Programmer ».
8. Attendre ~10 s (envoi de la vidéo), recharger la page du groupe, recommencer pour le tuto suivant.
9. À la fin, ouvrir la liste des publications programmées et vérifier que chaque date apparaît une seule fois.

Pièges connus :
- Ne pas activer « Publier de manière anonyme ».
- La taille de la fenêtre Chrome change parfois : toujours faire une capture avant de cliquer par coordonnées.
- Si un envoi échoue, réessayer une fois ; si une publication a été doublée, la supprimer (avec l'accord de Séba).

## À la fin d'une série
Dire à Séba, en 2-3 lignes : quels tutos sont programmés, de quelle date à quelle date,
le nombre total dans la liste, et quel est le prochain tuto à programmer.
Puis mettre à jour la section « Où on en est » de ce fichier.
