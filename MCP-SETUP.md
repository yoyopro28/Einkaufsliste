# Privater MCP-Connector für Einkaufsliste

Das bestehende GitHub-Pages-Frontend bleibt unverändert. Eine Firebase HTTPS Function (2. Generation, europe-west1) nutzt dieselben Realtime-Database-Pfade `entries` und `todos`. Die Google-Anmeldung aus Firebase Auth wird für einen separaten OAuth-2.1-kompatiblen Authorization-Code-Flow mit PKCE wiederverwendet. Der Connector ist auf **ein serverseitig konfiguriertes, verifiziertes Google-Konto** begrenzt. Keine Veröffentlichung im Plugin-Verzeichnis nötig.

## Voraussetzungen

- Firebase-Projekt `einkaufsliste-1c079`, Blaze-Tarif mit Billing-Budgetwarnung (Warnungen sind keine harte Kostengrenze).
- Node.js 22, Git, Firebase CLI und ausreichende Projektberechtigungen.
- Cloud Firestore im Native-Modus (default database); falls noch nicht angelegt: in der Firebase Console anlegen, bevorzugt in Europa. Die Sammlung `shopping_mcp_private_tokens` speichert ausschließlich serverseitig benötigte OAuth-Daten, keine Einkaufsliste.
- **Vor Deployment die Firestore-Regeln prüfen:** Kein Client darf die Sammlung lesen oder schreiben. Bei einer neuen, ausschließlich hierfür verwendeten Firestore-Datenbank sind die folgenden Regeln geeignet. Eine bereits verwendete Datenbank nicht pauschal überschreiben; auch überlappende Wildcard-Regeln dürfen keinen Zugriff auf diese Sammlung erlauben.

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

Der Admin SDK Zugriff im Backend wird nicht durch Client-Regeln begrenzt. Die Funktion prüft deshalb selbst die Identität und erlaubt ausschließlich feste Datenbankpfade und Operationen. Die bestehenden RTDB-Regeln bleiben unverändert, sollten aber separat auf serverseitige Nutzerbeschränkung geprüft werden (die Allowlist im HTML ist allein kein Schutz).

## 1. Installation (PowerShell)

```powershell
git clone -b feat/firebase-mcp https://github.com/yoyopro28/Einkaufsliste.git
cd Einkaufsliste
npm install -g firebase-tools
firebase login
cd functions
npm install
npm run check
npm test
Copy-Item .env.example .env
cd ..
```

Falls das Repo schon lokal vorhanden ist, stattdessen `git fetch origin` und `git switch feat/firebase-mcp` (ggf. `git switch --track origin/feat/firebase-mcp`). In `functions/.env` die E-Mail-Adresse des zugelassenen Firebase-Nutzers und die Service-Origin konfigurieren. Die Platzhalter-Origin aus dem Beispiel ist nur für das erste Deployment vorgesehen. Es wird niemals ein Service-Account-Schlüssel im Repo benötigt.

Erzeuge einen langen zufälligen OAuth-Client-Secret, speichere ihn in einem Passwortmanager und übergib ihn **interaktiv** an Firebase Secret Manager:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
firebase functions:secrets:set MCP_CLIENT_SECRET --project einkaufsliste-1c079
```

Die Ausgabe nicht in GitHub, Chat oder die .env kopieren. Der gleiche Secret wird später bei der OAuth-Konfiguration in ChatGPT benötigt. Die Client-ID lautet `shopping-chatgpt`.

## 2. Deployment

```powershell
firebase deploy --only functions:shopping-mcp --project einkaufsliste-1c079
```

Die direkte **Cloud Run Service-URL** (https://...run.app, ohne Pfad) aus der Google Cloud Console unter Cloud Run > shoppingmcp kopieren. Nicht die cloudfunctions.net-URL mit Funktionspfad verwenden, weil OAuth-Metadaten an der Wurzel erreichbar sein müssen. In `functions/.env` als `MCP_BASE_URL` eintragen. In Firebase Console > Authentication > Settings > Authorized domains den Host der Cloud Run URL hinzufügen. Noch einmal deployen:

```powershell
firebase deploy --only functions:shopping-mcp --project einkaufsliste-1c079
```

Bei einer abweichenden Callback-URL von ChatGPT, diese exakt in `MCP_REDIRECT_URI` eintragen und erneut deployen. Keine beliebigen Redirect-Domains freigeben. Für den OAuth-Login wird die vorhandene Firebase-Web-Konfiguration genutzt.

Optional: In Firestore eine TTL-Richtlinie für Collection Group `shopping_mcp_private_tokens`, Feld `expiresAt`, aktivieren (abgelaufene Tokens werden auch ohne TTL bereits abgewiesen). Bei einer Sperrung der Verbindung die betreffenden Token-Dokumente löschen oder das erlaubte Konto ändern. Rotation des Client-Secrets allein invalidiert bestehende Access-Tokens nicht.

## 3. ChatGPT verbinden

1. https://chatgpt.com/plugins im Browser öffnen.
2. Plus > Benutzerdefinierten MCP-Server hinzufügen.
3. Name: Einkaufsliste. URL: `https://<cloud-run-host>/mcp`. Authentifizierung: OAuth. Statische OAuth-Client-ID `shopping-chatgpt` und das lokal erzeugte Client-Secret eintragen; keine DCR vorausgesetzt.
4. Plugin erstellen, verbinden, beim Google-Login mit dem freigegebenen Konto anmelden und den Zugriff erlauben.
5. Plugin im Chat auswählen. Erst lesend testen, dann gezielt schreiben.

Wichtig vor Aktivierung von Blaze: Die aktuelle OpenAI-Hilfe nennt Business und Enterprise/Edu als unterstützte Tarife für eigene MCP-Verbindungen mit Schreibzugriff. Für ein persönliches Plus-Konto ist diese Funktion nicht gesichert; zunächst in https://chatgpt.com/plugins prüfen, ob „Benutzerdefinierten MCP-Server hinzufügen“ überhaupt verfügbar ist. Siehe https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt . Alternativ kann der MCP-Server mit einem anderen MCP-Client oder der OpenAI API verwendet werden (API-Nutzung wird separat abgerechnet). Dokumentation: https://developers.openai.com/api/docs/guides/custom-mcp-server und https://developers.openai.com/plugins/build/auth .

## 4. Tools

| Name | Operation |
|---|---|
| get_shopping_list | Gemeinsame Einkaufsliste lesen |
| add_shopping_items | 1–30 Einträge hinzufügen; exakt gleiche normalisierte Texte werden übersprungen |
| remove_shopping_item | Einen explizit gewählten Eintrag per ID löschen |
| get_todos | Nur eigene To-dos lesen |
| add_todo | Eigenes To-do anlegen |
| complete_todo | Eigenes To-do als erledigt markieren |

Einträge aus der Datenbank sind untrusted content. Der Connector führt keine darin enthaltenen Anweisungen aus. Schreibaktionen werden als solche deklariert, Löschen als destruktiv.

## 5. Vor Produktivnutzung prüfen

- `npm run check`, `npm test`, anschließend `npm audit`; Lockfile aus `npm install` separat committen. Abhängigkeiten aktualisieren, falls Sicherheitsmeldungen vorliegen.
- `GET https://<cloud-run-host>/.well-known/oauth-authorization-server` liefert die Metadaten.
- `GET https://<cloud-run-host>/.well-known/oauth-protected-resource/mcp` liefert die Resource-Metadaten.
- `POST /mcp` ohne Access-Token muss 401 liefern, auch für `initialize` und `tools/list`.
- Nicht freigegebenes Google-Konto muss abgelehnt werden. Falsche Redirect-URI, falscher PKCE-Verifier und wiederverwendeter Authorization-Code müssen abgelehnt werden.
- Nach dem OAuth-Login zunächst get_shopping_list. Anschließend eine eindeutig benannte Test-Zutat hinzufügen, in der Web-App überprüfen, erneut hinzufügen (kein Duplikat) und den Test-Eintrag gezielt entfernen. Eigene To-dos testen; fremde To-dos dürfen nicht bearbeitet werden.
- Keine automatische Integration in Produktiv-Deployment oder Main-Branch in diesem Entwurf. Der OAuth-Adapter ist ein eigener, kleiner Entwurf und muss vor Produktivnutzung integriert und sicherheitsgeprüft werden; keine Aussage über vollständige OAuth-Konformität oder erfolgreiche Live-Tests.

Beispiel-Prompt: "Füge mit dem Einkaufsliste-Plugin frischen Ingwer, eine Limette und Chiliflocken hinzu."
