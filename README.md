# École Jennate

Application de bureau construite avec React, Vite et Electron.

## Configuration

Garde le fichier `.env` déjà présent dans ton projet. Pour une nouvelle installation, copie `.env.example` vers `.env`, puis renseigne l'URL Supabase et la clé publique du projet.

## Lancement

```powershell
npm install
npm run dev
```

Pour vérifier la compilation de production :

```powershell
npm run build
```

## Espace Réponses

- Les réponses en cours restent en brouillon sur cet ordinateur.
- Une copie apparaît dans l'Espace Parent seulement quand Jennate clique sur « Envoyer mes réponses ».
- Chaque envoi crée une copie séparée, que le parent peut ouvrir en lecture seule, autoriser à corriger ou supprimer.
- L'autorisation de correction est sauvegardée localement pour l'Espace Jennate.
- La case « Ne m'oublie pas » conserve la session de connexion sur cet ordinateur. Le mot de passe lui-même n'est pas enregistré.
