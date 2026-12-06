# wXp for Windows + GitHub: what you do, step by step

You do these once. After that, a new version is: change the number, click "Publish release", wait ~10 minutes.

## 1. Put the code on GitHub (once)
1. Go to github.com, click **Sign up**, make a free account. Pick a short username (it appears in the update address).
2. Install **GitHub Desktop** (desktop.github.com) and sign in with that account.
3. Unzip `wxp-source-v5.2.0.zip` to a folder, e.g. `Documents\wxp`.
4. GitHub Desktop: **File > Add local repository** > choose that folder > it says "not a Git repository" > click **create a repository** > name `wxp` > **Create repository**.
5. Click **Commit to main** (type "wXp 5.1"), then **Publish repository**.
   * **Untick "Keep this code private".** The auto-update needs the releases to be public. The source holds no customer data (your quotes and prices live in your backups, not in the code), but glance through `src/` for anything you would not want public before you click Publish.
6. Open `electron/release.json` in Notepad. You do not have to change it: the build robot fills in your username and repository name itself. (It is only used when you build on your own PC.)

## 2. Make the first Windows build (about 10 minutes)
1. On github.com open your `wxp` repository > **Releases** (right column) > **Draft a new release**.
2. **Choose a tag**: type `v5.2.0` (must be `v` + the number in `package.json`) > **Create new tag**.
3. Title `wXp 5.1.0` > **Publish release**.
4. Click the **Actions** tab. A job "Build release" runs (yellow dot). Green tick = done. Red cross = open it and send me the red text.
5. Back on the release page you now see `wXp-Setup-5.1.0.exe`, `wXp-5.1.0-portable.zip`, `latest.yml` and a `.blockmap` file. Leave the last two alone, they are how updates work.

## 3. Install on your laptop
* **Installer (recommended):** download `wXp-Setup-5.1.0.exe`, double-click. Windows shows a blue **"Windows protected your PC"** box because the app is not signed with a paid certificate. Click **More info > Run anyway**. This is normal for small apps.
* **Portable zip:** unzip anywhere (USB stick, etc.), run `wXp.exe`. It does not update itself; it shows a bar "wXp x.y is available" with a Download button.
* First start: **File > Projects folder** > Choose folder (e.g. `Documents\wXp`). Windows opens its normal folder window.

## 4. Bring your data across (once)
The .exe has its own storage, separate from Chrome or the website. In the web wXp press **Backup > Export** (a .json file). In the .exe use **File > Import** and pick that file. Keep the web version until you have checked the numbers.

## 5. Updates later
* Change `"version"` in `package.json` (e.g. 5.2.1), commit and publish in GitHub Desktop, then create a release with tag `v5.2.1`.
* Installed apps check on start and every 4 hours, download in the background and show **"Restart and update"**. Your data stays (it is stored under the fixed address `wxp://app`, never touched by updates).
* **File > Check for updates** does the check now.

## 6. Good to know
* **Voice notes:** the microphone buttons are hidden in the .exe. Press **Windows key + H** while the cursor is in a note box and Windows types what you say.
* **PDFs:** the .exe uses Chromium's real printer, so PDF text is selectable and files are smaller. If a document ever looks wrong, wXp quietly falls back to the picture method used by the website.
* **Test on your PC without GitHub:** install Node.js, then in the folder run `npm install` and `npm run desktop`.
