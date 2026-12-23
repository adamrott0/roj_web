# Web Oddíl ROJ

Oficiální webové stránky pražského turistického oddílu **ROJ**, který působí v rámci tábornického klubu **Modrý Kruh** a **České tábornické unie (ČTU)**.

- **Produkční web:** [https://www.oddil-roj.cz/](https://www.oddil-roj.cz/) (hostováno na GitHub Pages)
- **Produkční větev:** `main`
- **Vývojová / testovací větev:** `testing` (náhledy nasazované na Vercel)

---

## 1. Architektura a použité technologie

Web je postavený tak, aby byl rychlý, přehledný, snadno udržovatelný bez buildovacích nástrojů a s minimálními až nulovými provozními náklady:

- **Frontend:** Čisté HTML5, modulární CSS (proměnné, flexbox, grid, `sticky` hlavička) a vanilla JavaScript (ES moduly bez bundleru).
- **Hosting veřejného webu:** **GitHub Pages** (servíruje větev `main` na `www.oddil-roj.cz`).
- **Testovací prostředí (Preview):** **Vercel** (automaticky vytváří náhledy z větve `testing`).
- **Backend a automatizace (Google Firebase, projekt `oddil-roj-ac78b` + GitHub Actions):**
  - **Firebase Authentication:** Přihlašování vedoucích přes Google účet.
  - **Cloud Firestore:** NoSQL databáze pro akce, vedení, správce, nastavení oznámení a historii změn (audit log).
  - **Firebase Storage:** Úložiště pro obrázky lístečků k akcím (`listecky/`) a profilové fotky vedoucích (`vedeni/`).
  - **Firebase Cloud Functions (v2):** Denní hlídač chybějících lístečků (`01:00 Europe/Prague`), odesílající souhrnné e-maily přes **Resend API**.
  - **GitHub Actions + Playwright:** Denní automatická kontrola živého webu (`21:38 UTC` + po každém nasazení do `main`) se screenshoty na desktopu i mobilu a reportem přes Resend API.
  - **Firestore & Storage Security Rules:** Serverové zabezpečení v `firebase/firestore.rules` a `firebase/storage.rules`.

---

## 2. Struktura repozitáře

```text
├── 404.html                 # Vlastní chybová stránka s rozcestníkem (noindex)
├── index.html               # Úvodní stránka (nejbližší akce, o nás, kontakt WA/IG, kalendář s exportem, partneři, JSON-LD)
├── robots.txt               # Pravidla pro vyhledávače (zákaz indexace /admin/)
├── sitemap.xml              # XML mapa stránek pro vyhledávače
├── site.webmanifest         # Web App (PWA) manifest pro ikony a připnutí na plochu
├── firebase.json            # Konfigurace Firebase (Rules + Cloud Functions)
├── .firebaserc              # Výchozí ID Firebase projektu (oddil-roj-ac78b)
├── vercel.json              # Nasazení jen veřejných souborů webu pro preview na Vercelu
├── package.json             # Skript pro spuštění Playwright kontroly (check:site)
│
├── .github/workflows/
│   ├── deploy-pages.yml     # Nasazení jen veřejných souborů webu na GitHub Pages
│   └── kontrola-webu.yml    # Denní GitHub Actions kontrola veřejného webu (+ ruční spuštění)
│
├── scripts/
│   └── kontrola-webu.mjs    # Playwright skript kontroly webu, načítání admin/notifikace a Resend report
│
├── functions/
│   ├── index.js             # Firebase Cloud Function hlidacChybejicichListecku (onSchedule 01:00)
│   ├── hlidac-listecku.js   # Logika denní kontroly chybějících lístečků a e-mailové šablony
│   └── package.json         # Závislosti Cloud Function (Node.js 22)
│
├── admin/                   # Administrační rozhraní (/admin/, noindex)
│   └── index.html           # Správa akcí, vedení, správců, oznámení a historie změn
│
├── akce/                    # Veřejná sekce akcí (/akce/)
│   └── index.html           # Nadcházející akce, proběhlé akce po školních rocích, kalendář
│
├── kontakt/                 # Veřejná sekce vedení (/kontakt/)
│   └── index.html           # Karty vedoucích a kontakty
│
├── letni-tabor/             # Informace o letním táboře (/letni-tabor/)
│   └── index.html           # Informace k táboru ve Vlčí jámě, dokumenty ke stažení + noční pohled „Podívat se do Vlčí“
│
├── fotogalerie/             # Fotogalerie (/fotogalerie/)
│   └── index.html           # Napojení na alba oddílu na Rajčeti + ohniště pro noční mód
│
├── components/              # Sdílené HTML komponenty (načítá komponenty.js přes fetch)
│   ├── header.html          # Horní lišta, navigace a indikátor testovacího režimu
│   └── footer.html          # Patička s kontakty, odkazy na Mapy.com a spouštěčem nočního módu
│
├── assets/
│   ├── css/
│   │   ├── base.css         # Základ (proměnné, fonty, layout, hlavička, patička, modaly, noční mód)
│   │   ├── public.css       # Styly veřejných stránek (hero banner, úvod, tábor, fotogalerie, 404)
│   │   ├── akce.css         # Styly stránky Akce (akordeony, karty, filtry roku, dropdown, toast)
│   │   ├── vedeni.css       # Styly stránky Vedení a kontakt (mřížka a dynamická velikost písma)
│   │   └── admin.css        # Styly administrace (záložky, filtry, tabulky, mobilní karty, zvýraznění)
│   ├── fonts/               # Lokální soubory písem (woff2)
│   ├── img/                 # Obrázky (loga, hero bannery v WebP, og-banner-logo.jpg, ikony)
│   ├── js/
│   │   ├── login.js         # Vstupní bod administrace (Google Auth, záložky, testovací nástroje)
│   │   ├── admin/           # Moduly administrace
│   │   │   ├── stav.js      # Sdílený stav, helpery Hlavního správce a přezdívky správců
│   │   │   ├── dialogy.js   # Potvrzovací dialog a mobilní detail položky
│   │   │   ├── obrazky.js   # Validace MIME, zmenšování, ořez 2:3 na WebP a nahrávání do Storage
│   │   │   ├── akce.js      # Sekce Akce (CRUD, filtry vč. školního roku, varování chybějících lístečků)
│   │   │   ├── vedeni.js    # Sekce Vedení (CRUD, živý 2:3 náhled, řazení, filtry)
│   │   │   ├── spravci.js   # Sekce Správci (více Hlavních správců, jednosměrná pojistka proti 0)
│   │   │   ├── oznameni.js  # Sekce Oznámení (admin/notifikace + poslední běh hlídače)
│   │   │   └── historie.js  # Sekce Historie změn (audit log, stránkování, filtry, mazání)
│   │   ├── akce.js          # Vykreslování akcí, školní roky, dropdown akce, akordeony, nejbližší akce
│   │   ├── kalendar.js      # Google Kalendář URL, generování .ics souborů a Web Share / kopírování
│   │   ├── vedeni.js        # Vykreslování karet vedoucích
│   │   ├── firebase-config.js # Inicializace Firebase a autodetekce testovacího/ostrého režimu
│   │   ├── komponenty.js    # Hlavička, patička, sticky header, mobilní menu, stav přihlášení
│   │   ├── lightbox.js      # Modální okna, zámek scrollu a zoomovatelný lightbox obrázků
│   │   ├── nocni-rezim.js   # Easter egg: noční mód s baterkou, ohněm na Fotogalerii (morseovka ROJ) a přepínáním Vlčí jámy
│   │   ├── nocni-vlci.js    # Dynamicky načítaná celoobrazovková ASCII scéna Vlčí jámy pro /letni-tabor/
│   │   └── utils.js         # Sdílené helpery (datumy, školní rok, telefony, offline detekce, validace, DOM, escapeHtml)
│   └── misc/                # PDF dokumenty ke stažení (přihláška do ČTU, GDPR souhlas)
│
├── firebase/                # Bezpečnostní pravidla a CORS konfigurace
│   ├── cors.json
│   ├── firestore.rules
│   └── storage.rules
│
└── unused/                  # Archiv starších souborů před přechodem na Firebase / nový systém
```

---

## 3. Administrace webu (`/admin/`)

Administrace slouží vedoucím ke správě obsahu webu bez nutnosti upravovat HTML nebo kód.

### Přihlášení a orientace
1. Otevřete `/admin/` (nebo klikněte na **„Sekce pro vedení“** v patičce).
2. Přihlaste se tlačítkem **„Přihlásit přes Google“**.
3. Web ověří oprávnění přímo proti Firestore Security Rules (`admins/{email}`). Neoprávněný účet systém ihned odhlásí.
4. Po přihlášení se na veřejných stránkách v horním menu objeví odkaz **„Sekce pro vedení“** a v patičce **„Odhlásit se“**.

### Záložky v administraci
- **Akce:**
  - Přidávání, úprava a mazání akcí, filtrování (Nadcházející/Proběhlé, S/Bez lístečku, Viditelné/Skryté, Školní rok, textové vyhledávání).
  - Zvýraznění nadcházejících viditelných akcí bez lístečku (žlutě pro 1. upozornění, červeně pro urgentní limit) podle nastavení v *Oznámení*, včetně souhrnného klikacího štítku u nadpisu.
  - **Lísteček:** Obrázek (JPG/PNG/WebP/GIF/AVIF) prohlížeč zmenší na max. `1600 px` a převede do **WebP**. Při nahrazení nebo smazání se starý soubor ze Storage odstraní.
- **Vedení:**
  - Přidávání, úprava a mazání profilů vedoucích, živý náhled 2:3 ořezu před uložením, řazení šipkami **▲ / ▼** (atomicky přes `writeBatch`, vypnuto při aktivním filtru).
- **Správci:**
  - Správa povolených Google účtů a jejich jmen/přezdívek v jednotné kolekci `admins`.
  - Podporuje **více Hlavních správců (Superadminů)** současně. Hlavní správce může přidat či odebrat hlavní roli jinému správci, ale z bezpečnostních důvodů ji **nemůže odebrat sám sobě** (aby vždy zůstal alespoň jeden).
- **Oznámení (`admin/notifikace`):**
  - Správa příjemců a parametrů pro denní kontrolu webu i denní hlídač chybějících lístečků, včetně zobrazení času a výsledku posledního běhu obou kontrol (`admin/kontrola_webu`, `admin/hlidac_listecku`).
  - Úpravy jsou vyhrazeny **Hlavním správcům**; běžní správci vidí nastavení jen pro čtení.
- **Historie změn (Audit log):**
  - Zaznamenává každou změnu v akcích, vedení, správcích, oznámeních i systémových operacích (v testovacím režimu).
  - Úprava a mazání záznamů je na úrovni databáze omezeno výhradně na **Hlavní správce**.

---

## 4. Automatické kontroly a e-maily (Resend + Cloud)

1. **Denní kontrola webu (`.github/workflows/kontrola-webu.yml` + `scripts/kontrola-webu.mjs`):**
   - Spouští se každý den ve `21:38 UTC` (22:38 zimního / 23:38 letního času), automaticky po každém nasazení do `main` + ručně v GitHubu v záložce **Actions → Run workflow** (s možností zadat jinou URL).
   - Kontroluje všech 5 veřejných stránek na desktopu i mobilu, `404`, `robots.txt`, `sitemap.xml`, `site.webmanifest`, data z Firebase a přetékání layoutu. Screenshoty ukládá na 7 dní jako Artifact, při chybě či varování je rovnou přikládá k e-mailu a výsledek posledního běhu zapisuje do `admin/kontrola_webu`.
2. **Denní hlídač chybějících lístečků (`functions/index.js` + `functions/hlidac-listecku.js`):**
   - Firebase Cloud Function v2 (`01:00 Europe/Prague`, region `europe-west1`).
   - Sleduje ostrou kolekci `akce` podle prahů v `admin/notifikace`. Stav odeslání a `lastRunAt` ukládá do `admin/hlidac_listecku`.

### Požadované secrety
- **GitHub Secrets (`Settings → Secrets and variables → Actions`):** `RESEND_API_KEY`, `RESEND_FROM`, `FALLBACK_MAIL_TO`, `FIREBASE_SERVICE_ACCOUNT`.
- **Firebase Secrets (pro Cloud Functions):** `RESEND_API_KEY`, `RESEND_FROM`, `FALLBACK_MAIL_TO`.

---

## 5. Bezpečnostní pravidla ve Firebase (Rules)

Pravidla jsou verzovaná přímo v repozitáři:
- Firestore pravidla: [`firebase/firestore.rules`](firebase/firestore.rules)
- Storage pravidla: [`firebase/storage.rules`](firebase/storage.rules)

Po úpravě pravidel nebo Cloud Functions nasaďte změny pomocí Firebase CLI:
```powershell
npx -y firebase-tools@latest deploy --only firestore:rules
npx -y firebase-tools@latest deploy --only storage
npx -y firebase-tools@latest deploy --only functions
```
*(Pro nastavení Firebase secrets před nasazením funkce použijte `npx -y firebase-tools@latest functions:secrets:set <NAZEV>`.)*

---

## 6. Testovací vs. produkční režim dat

V `assets/js/firebase-config.js` je nastaveno `FORCE_TESTING = null` (**autodetekce**):
- na `localhost`, `127.0.0.1` a `*.vercel.app` používá testovací kolekce (`test_akce`, `test_vedeni`, `test_log`),
- na produkční doméně `www.oddil-roj.cz` používá ostré kolekce (`akce`, `vedeni`, `log`).
- Kolekce `admins` a dokumenty v `admin/` (`access`, `notifikace`, `kontrola_webu`, `hlidac_listecku`) jsou sdílené napříč prostředími.
- V testovacím režimu svítí indikátor **„testovací data“** (na desktopu v hlavičce, na mobilu jako horní pruh) a v administraci mají **Hlavní správci (Superadmini)** navíc k dispozici tlačítka pro zkopírování ostrých dat do testu a vyčištění testovacích dat (s pojistkou proti smazání produkčních souborů ze Storage).

---

## 7. Lokální spuštění při vývoji

Soubory vyžadují lokální HTTP server (kvůli ES modulům a načítání komponent přes `fetch`):

```bash
python -m http.server 8080 --bind 127.0.0.1
```
nebo
```bash
npx serve .
```

Poté otevřete `http://127.0.0.1:8080/` (prohlížeč automaticky zapne testovací kolekce).

---

## 8. Pracovní postup při nasazení změn (Git Workflow)

1. Úpravy probíhají na větvi **`testing`** (Vercel z ní tvoří automatické preview).
2. Po ověření slučte `testing` do **`main`** a pushněte:
   ```bash
   git checkout main
   git merge testing
   git push origin main
   ```
   GitHub Pages zveřejní přes `.github/workflows/deploy-pages.yml` na `https://www.oddil-roj.cz/` během 1–2 minut pouze veřejné soubory webu (backendové složky jako `functions/`, `scripts/` či `firebase/` na doméně vůbec nejsou). Náhledy na Vercelu používají stejný whitelist přes `vercel.json`.
