# SongBank 1.0 — telepítés és használat

Angol nyelvű, privát, kétfelhasználós dalszerzői ötletbank. A forráskód statikus HTML/CSS/JavaScript-modulokból áll. A GitHub Actions telepítéskor az npm csomagokból helyben szolgáltatott Supabase SDK-t és egyetlen szálon futó FFmpeg WebAssembly motort készít elő. Nincs saját szerver, fizetős konvertáló API vagy mikrofonhasználat.

## 0. Mit tartalmaz a csomag?

- Idea Bank: állandó azonosító, eredeti feltöltő, szöveg, kategória, címkék, keresés, szűrés, kedvencek, archiválás, egyedi és tömeges audioimport, lejátszás, MP3-letöltés.
- Song Builder: tetszőleges számú album és dal, dalkoncepció, working lyrics, státusz, több dalhoz kapcsolható ötletek, szerep és sorrend, kapcsolati megjegyzések, közös kommentek.
- Kuka: ötletek, dalok, üres albumok 30 napig visszaállíthatók. A lejárat szerveroldalon ellenőrzött; belépéskor/frissítéskor törli a lejárt rekordokat és MP3-akat. A napi automatikus takarítás külön opcionális konfiguráció.
- Export: ZIP, benne `workspace.json` és `audio/` mappa. Az export nem tartalmaz jelszót vagy tokent. A kedvencek a bejelentkezett felhasználó saját kedvencei. Automatikus import/visszaállítás még nincs.
- Privát Supabase Storage, RLS és két előzetesen létrehozott fiók. A helyi demó nem közös adattár.

## 1. Gyors, helyi kipróbálás (felhő nélkül)

A ZIP-et csomagold ki. Macen a Terminalban lépj a `SongBank` könyvtárba (példa: `cd ~/Downloads/SongBank`), majd:

```bash
python3 -m http.server 8000
```

Nyisd meg a böngészőben: http://localhost:8000. Kattints az **Open local demo** gombra. Az adatok a böngésződben maradnak; ez nem éles többfelhasználós felület. A demó adatait nem migrálja automatikusan az éles oldal. Az audióimporthoz a 6. pont szerinti build szükséges. A külön mellékelt `SongBank-local-demo.html` fájl egyszerűen megnyitható offline felületi demonstrációként; abban az audioimport szándékosan nincs bekapcsolva.

## 2. Supabase-projekt létrehozása

1. Nyisd meg a https://supabase.com/dashboard oldalt, jelentkezz be, és hozz létre egy új projektet (Free csomag). Válassz lehetőleg EU-s régiót. A projekt adatbázisjelszava maradjon nálad.
2. A projekt **SQL Editor** menüjében hozz létre új lekérdezést. Másold be a `supabase/schema.sql` fájl teljes tartalmát, majd Run. Egyszer futtasd, új, üres projektben; ne futtasd ismét az első siker után. A tranzakció létrehozza a táblákat, policy-kat, triggert és a privát `songbank-audio` bucketet. Ellenőrizd a Table Editor és Storage menüpontban.
3. Az **Authentication → Users** menüben hozz létre két felhasználót (saját e-mail címed és Gera e-mail címe). Használj eltérő, erős jelszavakat; a dashboardban a felhasználók létrehozásakor állítsd be az e-mail megerősítését, ha szükséges. A jelszót külön, biztonságos csatornán adjátok át egymásnak.
4. Másold ki mindkét felhasználó UUID-ját (User UID), majd az SQL Editorban futtasd az alábbi lekérdezést a valós UUID-kkel, a neveket pedig szabadon írd át:

```sql
insert into public.profiles (id, display_name) values
  ('SAJAT-USER-UUID-HELYE', 'Your name'),
  ('GERA-USER-UUID-HELYE', 'Gera');
```

A két UUID-t helyettesíteni kell; a mintaszöveg nem érvényes UUID. Kizárólag a `profiles` táblában engedélyezett fiókok férnek hozzá. Ne törölj profilt az ötletek szerzői eredetének ellenőrzése és mentés nélkül.
5. Az Authentication beállításainál (a dashboard verziójától függően Sign In / Providers vagy General) kapcsold ki az új felhasználók nyilvános regisztrációját (**Allow new users to sign up**). E-mail/jelszó belépés maradjon engedélyezve. A weboldalon nincs regisztrációs gomb. A jelszó visszaállítását adminisztrátorként a Supabase dashboardból intézzétek; önkiszolgáló reset ebben a verzióban nincs.
6. A Storage-ban ellenőrizd, hogy a `songbank-audio` bucket **Private**. Ne állítsd Publicra. A felhasználók mindketten szerkeszthetik a közös rekordokat; a profile és az audio eredetazonosító nem írható át. A lejátszáshoz 15 perces, időkorlátos link készül; ezt ne osszátok tovább.

## 3. Kapcsolat beállítása

A projekt Connect/API Keys oldaláról másold ki a **Project URL** és a **Publishable key** (vagy legacy anon key) értékeket. A `config.js` fájlt töltsd ki így:

```js
export const config = {
  supabaseUrl: 'https://PROJECT-REF.supabase.co',
  supabaseKey: 'IDE-A-PUBLISHABLE-VAGY-ANON-KEY'
};
```

A publishable/anon kulcs nyilvános klienskulcs, a hozzáférést az RLS védi. A **secret key**, **service_role key**, adatbázisjelszó vagy felhasználói jelszó soha ne kerüljön a config.js-be, repositoryba vagy frontendbe.

## 4. GitHub Pages publikálás

1. Hozz létre egy új repositoryt a https://github.com/new oldalon, neve például `songbank`. Az ingyenes GitHub Pages használatához public repository szükséges a GitHub Free fiók esetén. Csak a kód kerül oda, ne töltsétek fel az exportokat és eredeti zenéket! Válassz üres repositoryt (README és licenc nélkül).
2. A kicsomagolt SongBank könyvtárban futtasd (Git szükséges, például a macOS Xcode Command Line Tools csomagból):

```bash
git init -b main
git add .
git commit -m "SongBank v1.0"
git remote add origin https://github.com/SAJAT-GITHUB-NEVED/songbank.git
git push -u origin main
```

A `SAJAT-GITHUB-NEVED` részt cseréld a saját felhasználónevedre. Ha a `git commit` név/e-mail beállítást kér, használd a `git config user.name "Your name"` és `git config user.email "your-email"` parancsokat. GitHub Desktopból is publikálható a mappa; fontos, hogy a rejtett `.github/workflows/` könyvtár is bekerüljön.

3. GitHub repo **Settings → Pages → Build and deployment → Source: GitHub Actions**. A **Actions → Publish SongBank** menüben indítsd a **Run workflow** műveletet, ha az első push már megtörtént. A build telepíti a függőségeket, futtatja a teszteket, előkészíti a `dist` mappát és publikálja. A build nem igényli a Supabase service-role kulcsot.
4. A sikeres Pages deploymentnél megjelenik az URL, jellemzően `https://SAJAT-GITHUB-NEVED.github.io/songbank/`. Add meg ezt a Supabase Authentication → URL Configuration → Site URL mezőjében is.
5. Nyisd meg az oldalt. Jelentkezz be a két fiók egyikével. Az első albumot az **Albums → New album** gombbal hozd létre. Gera ugyanazon URL-en, saját fiókjával léphet be.

Ha a Pages build piros, az Actions futásában a hiba első sorát keresd; ellenőrizd a workflow-t, a csomagtelepítést és a Pages beállítását. A `config.js` hibás URL/kulcs esetén nem fog bejelentkezni. A sikeres build nem bizonyítja önmagában a felhős RLS és hangkonvertálás helyes működését: végezd el a 7. pont ellenőrzéseit.

## 5. Kuka napi automatikus takarítása (opcionális)

A helyreállítási határidő a szerveren pontosan 30 nap. Külön konfiguráció nélkül a fizikai törlés a következő megnyitáskor/frissítéskor történik; ha senki nem használja az alkalmazást, a lejárt MP3 egy ideig még foglalhat tárhelyet.

A mellékelt `.github/workflows/cleanup.yml` naponta próbál futni. Ha pontosabb automatikus takarítást szeretnél, a repo **Settings → Secrets and variables → Actions → New repository secret** menüben adj hozzá két secretet:

- `SUPABASE_URL`: a projekt URL-je.
- `SUPABASE_SERVICE_ROLE_KEY`: a Supabase **legacy service_role JWT** kulcs (nem anon és nem publishable).

Ez a kulcs a teljes adatbázishoz erős jogosultságot ad. Csak a kizárólag általatok kontrollált repóban add meg, ne engedjetek idegen kódot futtatni, ne másold fájlba, logba vagy chatbe. Ha nem szeretnéd ezt a kulcsot GitHubon tárolni, hagyd ki a beállítást. A workflow csak akkor töröl, ha a két secret rendelkezésre áll. Az Actions → Purge expired SongBank trash menüpontból kézzel is indítható. A GitHub ütemezett workflow késhet, illetve inaktív public repositoryknál leállhat; a kliens oldali takarítás megmarad. Supabase szüneteltetett projektnél a futás sikertelen lehet. Ne tekintsétek garantált, percre pontos adattörlési szolgáltatásnak.

## 6. Fejlesztés helyi számítógépen (opcionális)

Node.js 22+ és npm szükséges (https://nodejs.org/). A mappában:

```bash
npm install
npm test
npm run build
cd dist
python3 -m http.server 8000
```

A böngészőben http://localhost:8000. Üres config esetén helyi demo, kitöltött config esetén a valódi cloud workspace indul. Az npm csomagok konkrét verziókra vannak rögzítve, de ebben a csomagban nincs npm lockfile, mert a registry nem volt elérhető. Sikeres első `npm install` után érdemes a generált `package-lock.json` fájlt is commitolni, és a workflow-t `npm ci`-re átállítani. A core kb. 31 MB, első audioimportkor töltődik be, saját originről, nincs külső konvertáló szerver. A forrásfájl limit 150 MiB, a kimenet 50 MiB; egyes speciális kodekek, sérült/DRM-védett fájlok nem kezelhetők. A tömeges feltöltés sorban dolgozza fel a fájlokat, a hibásakat kihagyja és listázza. Egy audiofájl egy ötletet jelent. Már mentett ötlethez az audio cseréjét új ötletként végezzétek; a fájl eredete állandó. A szöveges mezők szabadon módosíthatók.

## 7. Kötelező éles átadás előtti tesztlista

A következő próbákat csak saját Supabase projektben lehet végrehajtani. Valós zenei anyag előtt használjatok kitalált szöveget és 5–10 másodperces próba-hangfájlt.

- [ ] Saját fiók bejelentkezik; Gera másik böngészőben/inkognitóban bejelentkezik; bejelentkezés nélkül nem látható adat.
- [ ] Opcionálisan hozz létre teszt Auth felhasználót **profil nélkül**; ellenőrizd, hogy nem kap adatokat, majd töröld a tesztfiókot.
- [ ] Hozz létre albumot, szöveges ötletet, kategóriát, tag-et, majd keresd ID és szöveg alapján. Frissítés után Gera lássa az ötletet. Gera módosítsa, majd az első fiók ellenőrizze.
- [ ] Ugyanazt az ötletet mindketten nyissátok meg, egyik mentse előbb. A másik mentésének ütközést kell jeleznie, nem írhatja felül az előző mentést.
- [ ] Tölts fel egy WAV és egy M4A fájlt, játsszátok le mindkét fiókkal, töltsétek le MP3-ként; ellenőrizzétek a Storage bucket privát voltát. Az eredeti fájlok maradjanak változatlanok. Próbáljatok tömeges importot és egy hibás fájlt is.
- [ ] Egy ötletet rendelj két dalhoz (akár eltérő albumokban); módosítsd a szerepet és sorrendet; írj közös kommentet és working lyrics-et.
- [ ] Tedd kukába az ötletet, ellenőrizd a kapcsolat megőrzését, állítsd vissza. Albumot csak akkor lehet kukába tenni, ha nincs hozzá dal (a kukában lévők is számítanak).
- [ ] Export ZIP megnyitható, `workspace.json` és a MP3-ak jelen vannak. Tárold az exportot privát helyen.
- [ ] Ellenőrizd a Supabase dashboardon a tényleges tárolási és adatforgalmi keretet.

## 8. Ismert korlátozások és tesztelési állapot

- Ez a csomag telepíthető forráskód, nem már élesített, teljes körűen validált SaaS. A hét Node-teszt sikeres volt (adatmodell, keresés, azonosító, 30 nap, relációk, helyi backend, ZIP). Natív FFmpeg próbakódolás sikeres (96 000 bit/s, 44 100 Hz, mono). A böngészőben futó WASM csomag és GitHub build itt nem volt futtatható: npm hálózati hozzáférés nem állt rendelkezésre. A Chromium navigációt a környezet policy-ja blokkolta. A Supabase SQL nem futott élő adatbázison; a kétfelhasználós és RLS tesztek az első telepítéskor szükségesek.
- A felhős mód 30 másodpercenként frissít, ha az oldal látható és nincs nyitott szerkesztő; kézi Refresh is van. Az ötlet/dal/album módosításai verzióellenőrzéssel történnek. Az egyidejű, több rekordot érintő link-rendezés nem atomi, ütközésnél kézi újrarendezés szükséges. Nincs Google Docs-szerű valós idejű együttszerkesztés.
- A kuka 30 napos az ötletek, dalok és üres albumok esetén. Komment törlése és link feloldása megerősítés után azonnali; nem törlik a forrásötletet. Az archive nem kuka, nincs lejárata. A tárolási API és adatbázis között nincs elosztott tranzakció: megszakadt feltöltés esetén maradhat árva audioobjektum, amelyet az admin ellenőrizhet a Storage felületen. Az app sikertelen mentésnél megpróbálja törölni az objektumot.
- A ZIP export böngészőben készül; nagy tárhelynél jelentős memóriaigényű lehet. Helyreállítás kézzel, az export alapján történhet; rendszeres export javasolt. A tárhelybecslés csak a rekordokhoz rendelt MP3-ak összméretét mutatja. A szolgáltatások ingyenes keretei változhatnak.
- A megosztott könyvtár minden albumhoz közös; az albumok a dalokat csoportosítják. Az ötletek kategóriái előre meghatározottak, a tagek szabadon adhatók meg. Nem zenei szerkesztő, nincs tempo/pitch/sávkeverés.

## 9. Hivatkozások

- Supabase Auth: https://supabase.com/docs/reference/javascript/auth
- Supabase Storage RLS: https://supabase.com/docs/guides/storage/security/access-control
- GitHub Pages: https://docs.github.com/en/pages
- FFmpeg.wasm: https://ffmpegwasm.netlify.app/docs/getting-started/usage/
- FFmpeg.wasm és a core forrása/licencei: https://github.com/ffmpegwasm/ffmpeg.wasm
- FFmpeg jogi/licencinformáció: https://ffmpeg.org/legal.html

A külső npm csomagok saját licenceik szerint használhatók. A forráskódcsomag nem tartalmazza a külső bináris csomagokat; a build letölti azokat az npm registryből. Nyilvános továbbterjesztés előtt ellenőrizd a függőségek licencfeltételeit és az esetleges forrásközlési kötelezettségeket.
