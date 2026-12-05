# Web Oddíl ROJ (73. PTO ROJ)

Oficiální webové stránky pražského dětského tábornického oddílu **ROJ**, který působí v rámci tábornického klubu **Modrý Kruh** a **České tábornické unie (ČTU)**.

- **Produkční web:** [https://www.oddil-roj.cz/](https://www.oddil-roj.cz/) (hostováno na GitHub Pages)
- **Produkční větev:** `main`
- **Vývojová/testovací větev:** `testing` (náhled nasazovaný na Vercel)

---

## 1. Architektura a použité technologie

Web je postavený tak, aby byl rychlý, přehledný, snadno udržovatelný bez složitého buildování a s minimálními až nulovými provozními náklady:

- **Frontend:** Čisté HTML5, modulární CSS (CSS proměnné, flexbox, CSS grid, container queries, `sticky` hlavička) a vanilla JavaScript (ES moduly bez bundleru).
- **Hosting veřejného webu:** **GitHub Pages** (servíruje obsah větve `main` na vlastní doménu `www.oddil-roj.cz`).
- **Testovací prostředí (Preview):** **Vercel** (automaticky vytváří náhledy z větve `testing`).
- **Backend a databáze (Google Firebase, projekt `oddil-roj-ac78b`):**
  - **Firebase Authentication:** Přihlašování vedoucích přes Google účet.
  - **Cloud Firestore:** NoSQL databáze pro akce, vedení, seznam správců a historii změn (audit log).
  - **Firebase Storage:** Úložiště pro obrázky lístečků k akcím a profilové fotky vedoucích.
  - **Firestore & Storage Security Rules:** Zabezpečení přístupu přímo na straně serverů Google Firebase (kombinace hardcoded Superadmina + dynamické kolekce `admins` v databázi).

---

## 2. Struktura repozitáře

```text
├── 404.html                 # Vlastní chybová stránka s rozcestníkem
├── index.html               # Úvodní stránka (nejbližší akce, o nás, Google kalendář, partneři)
├── robots.txt               # Pravidla pro vyhledávače (zákaz indexace /admin/)
├── sitemap.xml              # XML mapa stránek pro vyhledávače
├── site.webmanifest         # Web App (PWA) manifest pro ikony a připnutí na plochu
├── firebase.json            # Konfigurace Firebase projektu
├── package.json             # Základní metadata projektu
│
├── admin/                   # Administrační rozhraní (/admin/)
│   └── index.html           # Správa akcí, vedení, správců a historie změn
│
├── akce/                    # Veřejná sekce akcí (/akce/)
│   └── index.html           # Rozdělení na nadcházející a proběhlé akce s náhledy lístečků
│
├── kontakt/                 # Veřejná sekce vedení (/kontakt/)
│   └── index.html           # Karty vedoucích a kontakty
│
├── letni-tabor/             # Informace o letním táboře (/letni-tabor/)
│   └── index.html           # Informace k táboru ve Vlčí jámě a dokumenty ke stažení
│
├── fotogalerie/             # Fotogalerie (/fotogalerie/)
│   └── index.html           # Napojení na alba oddílu na Rajčeti
│
├── components/              # Sdílené HTML komponenty (načítá je komponenty.js přes fetch)
│   ├── header.html          # Horní lišta, navigace a případný štítek testovacího režimu
│   └── footer.html          # Patička s odkazy, fakturačními údaji a odkazem do adminu
│
├── assets/
│   ├── css/
│   │   ├── base.css         # Základ (proměnné, fonty, layout, hlavička, patička, modaly, tlačítka)
│   │   ├── public.css       # Styly veřejných stránek (hero banner, úvod, tábor, fotogalerie, 404)
│   │   ├── akce.css         # Styly stránky Akce (akordeony, karty akcí, dropdown menu)
│   │   ├── vedeni.css       # Styly stránky Vedení a kontakt (mřížka a automatická velikost písma)
│   │   └── admin.css        # Styly administrace (načítají se pouze v /admin/, vč. mobilních karet)
│   ├── fonts/               # Lokální soubory písem (woff2)
│   ├── img/                 # Obrázky (loga, hero bannery pro desktop i mobil)
│   ├── js/
│   │   ├── login.js         # Vstupní bod administrace (přihlášení přes Google, přepínání záložek)
│   │   ├── admin/           # Moduly administrace
│   │   │   ├── stav.js      # Sdílený stav, konstanta Superadmina a přezdívky správců
│   │   │   ├── dialogy.js   # Sdílený potvrzovací dialog a mobilní detail položky
│   │   │   ├── obrazky.js   # Zmenšování, ořez 2:3 na WebP a nahrávání do Storage
│   │   │   ├── akce.js      # Sekce Akce (CRUD, mobilní karty, detail)
│   │   │   ├── vedeni.js    # Sekce Vedení (CRUD, řazení, mobilní karty, detail)
│   │   │   ├── spravci.js   # Sekce Správci (jednotná kolekce admins)
│   │   │   └── historie.js  # Sekce Historie změn (audit log, mazání pro Superadmina)
│   │   ├── akce.js          # Vykreslování akcí na veřejném webu a nejbližší akce na úvodu
│   │   ├── vedeni.js        # Vykreslování karet vedoucích (vč. výpočtu délky textu pro škálování)
│   │   ├── firebase-config.js # Inicializace Firebase a přepínání testovacího/ostrého režimu
│   │   ├── komponenty.js    # Načítání hlavičky/patičky, sticky header, mobilní menu, stav přihlášení
│   │   ├── lightbox.js      # Správa modálních oken, uzamčení scrollu a zoomovatelný lightbox obrázků
│   │   └── utils.js         # Pomocné funkce (formátování datumu, telefonů, časů, escapeHtml)
│   └── misc/                # PDF dokumenty ke stažení (přihláška do ČTU, GDPR souhlas)
│
├── firebase/                # Referenční konfigurace Firebase (CORS a vzor pravidel)
│   ├── cors.json
│   ├── firestore.rules
│   └── storage.rules
│
└── unused/                  # Archiv starých souborů před přechodem na Firebase / nový systém
```

---

## 3. Administrace webu (`/admin/`)

Administrace slouží vedoucím ke správě obsahu webu bez nutnosti upravovat HTML nebo kód.

### Přihlášení a orientace
1. Otevřete `/admin/` (nebo klikněte na **„Sekce pro vedení“** v patičce).
2. Přihlaste se tlačítkem **„Přihlásit přes Google“**.
3. Web ověří oprávnění přímo proti Firestore Security Rules. Pokud nemá Google účet přístup povolený, systém ho okamžitě odhlásí a zobrazí chybu.
4. Po úspěšném přihlášení se i na veřejných stránkách objeví v horním menu odkaz **„Sekce pro vedení“** a v patičce tlačítko **„Odhlásit se“**.

### Záložky v administraci
- **Akce:**
  - Přidávání, úprava a mazání akcí.
  - Automatická validace termínu (datum konce nesmí být před začátkem) a formátování telefonního čísla.
  - **Lísteček:** Nahraný obrázek prohlížeč automaticky zmenší na max. 1600 px a převede do úsporného formátu **WebP**. Při nahrání nového nebo smazání akce se starý soubor ve Storage automaticky smaže.
  - Přepínač **„Skrýt akci na webu“** umožní akci připravit předem, aniž by byla vidět veřejně.
- **Vedení:**
  - Přidávání, úprava a mazání profilů vedoucích.
  - **Profilová fotka:** Povinná u nového vedoucího; před nahráním se automaticky **ořízne na střed na poměr stran 2:3** a převede do **WebP** (max. 1600 px).
  - **Pořadí:** Mění se šipkami **▲ / ▼** (změna pořadí se uloží atomicky pomocí dávkového zápisu).
  - Přepínač **„Skrýt vedoucího na webu“**.
- **Správci:**
  - Správa Google účtů, které se smí přihlásit do administrace.
  - Ke každému e-mailu lze zadat **Jméno nebo přezdívku** – ta se pak automaticky zobrazuje v horní liště, u posledních úprav akcí/vedoucích i v historii změn místo dlouhého e-mailu (e-mail zůstává v tooltipu při najetí myší).
- **Historie změn (Audit log):**
  - Zaznamenává každé přidání, úpravu i smazání akce, vedoucího nebo správce včetně konkrétního výpisu změněných polí.
  - Načítání po 10 záznamech s tlačítkem **„Načíst dalších 10 záznamů“**.
  - **Mazání záznamů:** Tlačítko **„Smazat“** u jednotlivých záznamů v historii vidí a může použít výhradně **Hlavní správce (Superadmin)**.

### Zobrazení na mobilu vs. počítači
- Na počítači se záznamy zobrazují jako přehledné tabulky.
- Na mobilech a menších displejích (šířka do `48rem`) se seznamy přepínají na kompaktní karty. U **Akcí** a **Vedení** je k dispozici tlačítko **„Detail“**, které otevře okno se všemi podrobnostmi a zvětšením fotky/lístečku, aniž by se muselo posouvat do stran.

---

## 4. Hlavní správce (Superadmin) a správa přístupů

Správa přístupů už **nevyžaduje úpravu kódu ani deploy přes GitHub**.

### Jak funguje přidání / odebrání správce
1. Přihlaste se do `/admin/` a otevřete záložku **Správci**.
2. Klikněte na **„+ Přidat správce“** a zadejte přesný Google e-mail (malá/velká písmena nehrají roli) a volitelně jméno/přezdívku.
3. Nový správce má okamžitě stejná práva upravovat akce, vedení i přidávat další správce.
4. Odebrat přístup jde kliknutím na **„Smazat“** – z bezpečnostních důvodů ale nikdo nemůže smazat sám sebe ani Hlavního správce.

### Role Hlavního správce (Superadmin)
- Jako záchranná pojistka proti náhodnému zamčení administrace je přímo v kódu a bezpečnostních pravidlech pevně nastavený jeden **Hlavní správce (`adam.rott@modrykruh.cz`)**.
- Superadmin se může přihlásit vždy (i kdyby byla kolekce `admins` prázdná) – při prvním přihlášení se jeho záznam v `/admins/adam.rott@modrykruh.cz` s příznakem `isSuperadmin: true` založí automaticky.
- Jako jediný může v administraci mazat jednotlivé záznamy z **Historie změn**.

### Jak předat roli Hlavního správce jinému vedoucímu
Pokud někdy v budoucnu přebírá správu webu jiný hlavní vedoucí:
1. V souboru `assets/js/admin/stav.js` změňte konstantu `SUPERADMIN_EMAIL` na nový e-mail.
2. Ve **Firebase Console** (viz sekce níže) upravte v Firestore Rules i Storage Rules funkci `isSuperadmin()` (a podmínku zákazu smazání v `/admins/{email}`) na nový e-mail.

---

## 5. Bezpečnostní pravidla ve Firebase (Rules)

Bezpečnostní pravidla (**Firestore Rules** a **Storage Rules**) se spravují **ručně přímo ve Firebase Console** (Build -> Firestore Database -> Rules a Build -> Storage -> Rules), nikoliv přes automatický GitHub Actions skript.

> [!IMPORTANT]
> Pokud měníte pravidla (např. při změně Superadmina nebo povolení mazání historie změn), nezapomeňte je zkopírovat do Firebase Console a kliknout na **Publish**.

<details>
<summary><strong>Aktuální referenční znění Firestore Rules</strong> (zkopírovat do Firestore -> Rules)</summary>

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    function isSuperadmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email.lower() == 'adam.rott@modrykruh.cz';
    }

    function isAdmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && (
          isSuperadmin()
          || exists(/databases/$(database)/documents/admins/$(request.auth.token.email.lower()))
        );
    }

    // Správa administrátorů (jednotná kolekce admins nezávisle na isTesting)
    match /admins/{email} {
      allow read: if isAdmin();
      allow create, update: if isAdmin();
      allow delete: if isAdmin()
        && email != 'adam.rott@modrykruh.cz'
        && email != request.auth.token.email.lower();
    }

    // Akce (produkční i testovací)
    match /akce/{docId} { allow read: if true; allow write: if isAdmin(); }
    match /test_akce/{docId} { allow read: if true; allow write: if isAdmin(); }

    // Vedení (produkční i testovací)
    match /vedeni/{docId} { allow read: if true; allow write: if isAdmin(); }
    match /test_vedeni/{docId} { allow read: if true; allow write: if isAdmin(); }

    // Obsah webu a tábora (produkční i testovací)
    match /tabor/{docId} { allow read: if true; allow write: if isAdmin(); }
    match /test_tabor/{docId} { allow read: if true; allow write: if isAdmin(); }

    // Administrace a brána ověření
    match /admin/{docId} { allow read, write: if isAdmin(); }

    // Audit logy (mazání povoleno pouze Superadminovi)
    match /log/{docId} {
      allow read, create, update: if isAdmin();
      allow delete: if isSuperadmin();
    }
    match /test_log/{docId} {
      allow read, create, update: if isAdmin();
      allow delete: if isSuperadmin();
    }
  }
}
```
</details>

<details>
<summary><strong>Aktuální referenční znění Storage Rules</strong> (zkopírovat do Storage -> Rules)</summary>

```javascript
rules_version = '2';

service firebase.storage {
  match /b/{bucket}/o {
    function isSuperadmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email.lower() == 'adam.rott@modrykruh.cz';
    }

    function isAdmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && (
          isSuperadmin()
          || firestore.exists(/databases/(default)/documents/admins/$(request.auth.token.email.lower()))
        );
    }

    match /{allPaths=**} {
      allow read: if true;
      allow delete: if isAdmin();
      allow create, update: if isAdmin()
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
    }
  }
}
```
</details>

---

## 6. Testovací vs. produkční režim dat

Aby se při testování úprav na lokálním počítači nebo na preview doméně omylem nezměnila ostrá data na hlavním webu, podporuje web přepínání kolekcí v `assets/js/firebase-config.js`:

- **Nastavení `FORCE_TESTING` v `assets/js/firebase-config.js`:**
  - `null` – **autodetekce:** na `localhost`, `127.0.0.1` a `*.vercel.app` používá testovací data (`test_akce`, `test_vedeni`, `test_log`), na ostrém webu ostrá data (`akce`, `vedeni`, `log`).
  - `true` – vynutí testovací data všude.
  - `false` – vynutí produkční/ostrá data všude (aktuální výchozí nastavení v repozitáři).
- **Výjimka – kolekce `admins`:** Seznam správců je vždy společný (jednotná kolekce `admins`), bez ohledu na `isTesting`, aby přístupy fungovaly stejně na preview i v produkci.
- **Vizuální indikátor:** Když je testovací režim aktivní (`isTesting = true`), vedle loga v hlavičce webu svítí oranžový štítek **„testovací data“**.

---

## 7. Lokální spuštění při vývoji

Soubory nelze otevírat přímo dvojklikem (`file://`), protože JavaScriptové ES moduly a dynamické načítání hlavičky/patičky vyžadují lokální HTTP server.

V kořenové složce repozitáře spusťte jeden z příkazů:

```bash
# Pomocí Pythonu (doporučeno)
python -m http.server 8080 --bind 127.0.0.1
```

Nebo přes Node.js:

```bash
npx serve .
```

Poté v prohlížeči otevřete `http://127.0.0.1:8080/` (případně port vypsaný v terminálu).

---

## 8. Pracovní postup při nasazení změn (Git Workflow)

1. **Vývoj a úpravy probíhají na větvi `testing`:**
   ```bash
   git checkout testing
   git add .
   git commit -m "Popis úpravy"
   git push origin testing
   ```
2. **Kontrola na preview:**
   - Změny z větve `testing` se automaticky zobrazí na preview adrese na Vercelu (případně otestujte lokálně).
3. **Nasazení na ostrý web (`www.oddil-roj.cz`):**
   - Po ověření sloučte větev `testing` do `main`:
   ```bash
   git checkout main
   git merge testing
   git push origin main
   ```
   - GitHub Pages během 1–2 minut automaticky zveřejní novou verzi na [https://www.oddil-roj.cz/](https://www.oddil-roj.cz/).
