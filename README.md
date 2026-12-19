# Masjid Budget · مسجد بجٹ

Masjid ki amdan aur kharch ka hisab: English / Urdu, offline chalti hai, PDF reports, backup, PIN lock.
Koi server ya database nahi chahiye — sab data usi phone mein save hota hai.

## GitHub par lagane ka tareeqa (website + APK) — koi folder nahi, sirf files

1. Zip ko phone/computer par **extract** karein. Andar sirf files hain (koi folder nahi).
2. GitHub par **New repository** banayein (naam e.g. `masjid-budget`, **Public**).
3. *Add file → Upload files* mein extract ki hui **saari files** ek sath select kar ke upload karein, phir **Commit changes**.
   (Phone par "Desktop site" mode mein GitHub kholna asaan hota hai.)
4. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: main, folder: / (root) → Save**.
5. 1–2 minute baad Pages ke upar link aa jata hai: `https://<aapka-username>.github.io/masjid-budget/`
6. Yeh link phone ke Chrome mein kholen → menu → **Install app / Add to Home screen**. Internet ke baghair bhi chalegi.

### APK banana
1. https://www.pwabuilder.com kholen, upar apna GitHub Pages link daalen, **Start**.
2. **Package for stores → Android** → *Generate package*. Download ke zip mein signed `.apk` hoti hai — usay phone mein install karein.
   (Play Store par daalni ho to usi zip ki `.aab` file use hoti hai.)

## Istemal

* **Home**: mojooda balance, is mahine ki amdan/kharch, pichle 6 mahine ka chart, fori entry buttons.
* **＋ button**: naya entry (amdan ya kharch). Jumay ke chande par date khud pichla Jumma ho jati hai.
* **Entries**: tareekh/ category/ naam se filter aur search. Kisi entry par dabayen to **edit / delete**.
* **Auto**: dukanon ka kiraya aur imam/muazzin ki tankhwah ek baar likh dein; app har mahine khud entry bana degi. Kiraya milne par sirf ✔ dabayen.
* **Report**: tareekh se tareekh tak hisab. *Notice-board report* (1 page) aur *Detailed report* PDF download/ share, aur Excel (CSV).
* **Settings**: masjid ka naam, ibtidai balance, categories, **Backup / Restore**, PIN.

## Zaroori hidayat
* Data sirf us phone mein hai. **Mahine mein ek baar Backup** zaroor lein (app yaad bhi dilati hai) aur file WhatsApp par khud ko bhej dein.
* Do phones par alag alag data hoga; ek phone ka backup doosre mein *Restore* kar sakte hain.
* Code mein koi tabdeeli karein to `sw.js` mein `VERSION` ka number barha dein taake phones naya version utha lein.

## Files
`index.html` · `style.css` · `app.js` (screens) · `core.js` (hisab ka logic) · `i18n.js` (English/Urdu) · `sw.js` + `manifest.webmanifest` (offline/PWA) · `jspdf.umd.min.js`, `html2canvas.min.js` (PDF) · `*.woff2` (fonts) · `*.png` (icons)
