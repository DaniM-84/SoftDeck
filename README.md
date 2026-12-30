# SoftDeck

**Turn your Android phone into a Stream Deck style controller for streaming, design and coding.**

SoftDeck has three parts:

- a **Windows app** to build and edit your deck,
- a **relay server** that connects your phone to your PC from any network,
- an **Android app** with a liquid-glass look in dark neon blue and purple.

English | [فارسی](#فارسی)

---

## English

### Downloads

Get the ready-made builds from the [Releases](https://github.com/DaniM-84/SoftDeck/releases/latest) page:

| File | What it is |
| --- | --- |
| `SoftDeck-Setup-0.1.0.exe` | Windows installer (current user install, Start menu and desktop shortcut, uninstall from "Apps & features") |
| `SoftDeck-win-x64.zip` | Windows portable build; unzip and run `SoftDeck.exe`, no install needed |
| `SoftDeck-android.apk` | Android app for a phone or emulator |
| `SoftDeck-server.zip` | Relay server bundle; run `Start SoftDeck Server.cmd` or `node server.cjs` |

Both apps come with the public relay address already filled in on the login screen. You can change it at any time. To use your own server, see [Run the relay server](#2-relay-server).

### What SoftDeck can do

**Android app (Expo / React Native)**

- Full deck screen with automatic layout in portrait and landscape.
- Tap, hold, drag up and drag down on a button: each runs a different action.
- Themes with animation (moving background glow, touch ripple, page slide) and sound packs.
- Plugin store and plugin install from a JSON file.
- Account sync through the relay server, or a local Wi-Fi hub without internet.
- Persian and English (RTL) interface.

**Windows app (Electron + React)**

- Deck and page editor: add, edit, reorder and delete buttons and pages.
- **My Apps** section: add Windows programs from the installed-app list or by picking a file. SoftDeck takes the real logo of each program and makes a phone button with that logo. The button syncs to the phone with the rest of the deck.
- Plugin builder (store and file), theme editor, account and sync settings, OBS settings, local hub settings.
- Settings tab with 10 sections, including language, server address, OBS and hub.
- This version only sets up the deck. It has no virtual deck on the desktop.

**Relay server (Node.js + PostgreSQL)**

- Register, login and token-based accounts.
- Config sync between phone and PC (versioned).
- Device list and message relay between phone and PC over WebSocket.
- Plugin store: list, publish and download plugins.
- Both sides connect out to the server, so no public IP, port forwarding or VPN is needed.
- Runs online with [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) on port 443 for free, or on any host with Node and PostgreSQL.

**Local hub (optional, no internet)**

- Phone and PC on the same Wi-Fi can connect directly with the PC address and a pairing code.

**Actions that run on Windows**

| Type | Example | How it runs |
| --- | --- | --- |
| `shortcut` | `ctrl+shift+p` | PowerShell script with `keybd_event` |
| `command` | `npm run build` | `cmd.exe /c` or PowerShell in your default folder |
| `media` | `play-pause`, `next`, `volume-up` | Windows media keys |
| `mic` | `toggle`, `mute`, `unmute` | CoreAudio; mutes or unmutes the default microphone |
| `obs` | `stream-toggle`, `scene: Scene 1`, `source-toggle: Mic/Aux` | obs-websocket v5 |
| `app` | path to a program, e.g. `chrome.exe` | PowerShell script with `Start-Process` |

**Plugins**

- Plugins are declarative JSON: ready-made buttons and themes. They do not run code.
- Install from a file in both apps, or publish and download through the plugin store.
- Default plugins: `studio-pack`, `design-kit`, `code-kit`.

**Themes**

- Three built-in themes: Nebula, Cyber Ice, Ultraviolet.
- Custom and plugin themes are stored and synced in `config.themes`.
- A theme sets colors, corner radius, blur, animations and a sound pack.

### Languages and technologies

- **TypeScript** for all code: shared models and protocol, server, desktop app and mobile app.
- **React Native + Expo** for the Android app (React 19).
- **Electron + React + Vite** for the Windows app.
- **Node.js + ws** for the relay server, with **PostgreSQL** (`pg`) for storage.
- **PowerShell** for Windows actions (keyboard shortcuts, media keys, microphone, opening apps, reading installed programs).
- **esbuild** for server and desktop bundles, **NSIS** for the Windows installer, **Gradle** for the Android build.

### Project structure

```
shared/   data models, actions, themes, plugins, protocol, defaults and UI text
server/   relay server (HTTP + WebSocket + PostgreSQL)
desktop/  Windows app (Electron + React + Vite) and PowerShell scripts for actions
mobile/   Android app (Expo / React Native)
brand/    logo and icon sources (SVG)
tools/    build helpers (icons, installer task, APK copy)
release/  built files (not in the repository; see Releases)
```

### Run from source

Needs Node.js 22 or newer. For the Android APK you also need JDK 21 and the Android SDK.

```bash
npm install
```

#### 1) Desktop app

```bash
npm run dev:desktop
```

In the first run the login screen opens. Enter the server address (the public one is already filled in), then log in or create an account. Use the same email and password in the phone app.

#### 2) Relay server

The server needs PostgreSQL. Create a database and a user, then put the address in `server/.env`:

```
DATABASE_URL=postgres://softdeck:PASSWORD@127.0.0.1:5432/softdeck
```

```bash
npm run dev:server
```

The server listens on `http://127.0.0.1:4780` by default. Tables and default plugins are created on the first run.

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | (in `server/.env`) | PostgreSQL connection address |
| `PORT` | `4780` | HTTP and WebSocket port |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` to accept connections from the network |

To put the server online for free without a domain, run it on a PC and expose it with Tailscale Funnel on port 443:

```bash
tailscale funnel --bg --https=443 http://127.0.0.1:4780
```

On Windows you can register a scheduled task that starts the server at boot (as SYSTEM) with:

```powershell
powershell -ExecutionPolicy Bypass -File tools\install-server-task.ps1 -AsSystem
```

The server file `server/start-relay.cmd` starts the relay and writes the log to `server/logs/relay.log`. The online server is only reachable while the PC is on and Tailscale is connected.

#### 3) Android app

```bash
npm run dev:mobile
```

Scan the QR code with Expo Go, or run it on a device or emulator with `npm --workspace @softdeck/mobile run android`. To build a release APK:

```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

The APK is written to `mobile/android/app/build/outputs/apk/release/app-release.apk`. You need NDK `28.2.13676358` and CMake `3.30.5`.

In the phone connect screen:

- **With account (internet):** server address, email and password. On the Android emulator with a local server use `http://10.0.2.2:4780`.
- **Local hub (Wi-Fi):** in the Windows app open Settings → Local hub, copy the hub address and the pairing code, and enter them in the phone.

After connecting, the deck appears: tap = `press`, hold = `hold`, drag up = `dragUp`, drag down = `dragDown`.

#### 4) Add your Windows programs

In the Windows app open the **Apps** tab:

1. Click **+ Add program**. SoftDeck reads the installed programs from the Windows Start menu. Search and pick one.
2. Or click **Pick program file...** and choose any `.exe`, `.lnk`, `.bat` or `.cmd` file.
3. SoftDeck takes the real logo from the file, adds the program to **My Apps** and adds a button with that logo to the active deck page.
4. Logos and the app list are saved in the config and sync to the phone like other buttons.

### Tests and type check

```bash
npm run typecheck
npm test
```

- `shared`: 11 tests (actions, themes, plugins, protocol, defaults)
- `server`: 5 tests on PostgreSQL (register/login, sync, plugin store, phone↔PC relay, account isolation)
- `desktop`: 16 tests (action runner, OBS client with a fake server, local hub, relay client, settings)
- `mobile`: 7 tests (drag detection, action choice, plugin install/remove, connection address)

### Known limits (version 0.1)

- "SoftDeck" is a working name; the trademark has not been checked.
- The "Pro" section only exists on the roadmap; nothing is for sale.
- The Android APK is signed with a debug key.
- The desktop app runs actions on your PC, so only connect to a server and PC that you trust.
- Not fully tested yet on real hardware: real key presses in Windows windows, real microphone mute/unmute, a real OBS instance, and the APK on a physical phone.

---

## فارسی

**گوشی اندروید خود را به یک کنترلر شبیه Stream Deck برای استریم، طراحی و کدنویسی تبدیل کنید.**

SoftDeck سه بخش دارد:

- یک **اپ ویندوز** برای ساخت و ویرایش دک،
- یک **سرور رله** برای اتصال گوشی به کامپیوتر از هر شبکه‌ای،
- یک **اپ اندروید** با ظاهر شیشه‌ای مایع و رنگ‌های نئون آبی و بنفش.

### دانلود

نسخه‌های آماده در صفحه [Releases](https://github.com/DaniM-84/SoftDeck/releases/latest) هستند:

| فایل | چیست |
| --- | --- |
| `SoftDeck-Setup-0.1.0.exe` | نصب‌کننده ویندوز؛ نصب در حساب کاربر، میان‌بر دسکتاپ و منوی Start، و حذف از «برنامه‌ها و ویژگی‌ها» |
| `SoftDeck-win-x64.zip` | برنامه ویندوز پرتابل؛ از حالت فشرده خارج کنید و `SoftDeck.exe` را اجرا کنید |
| `SoftDeck-android.apk` | نسخه نصبی اندروید برای گوشی یا شبیه‌ساز |
| `SoftDeck-server.zip` | سرور رله؛ با `Start SoftDeck Server.cmd` یا `node server.cjs` اجرا می‌شود |

آدرس سرور آنلاین در هر دو برنامه از قبل در صفحه ورود پر شده است و می‌توانید آن را عوض کنید. برای سرور خودتان بخش [اجرای سرور رله](#اجرای-سرور-رله) را ببینید.

### SoftDeck چه کارهایی انجام می‌دهد

**اپ اندروید (Expo / React Native)**

- صفحه کامل دک با چیدمان خودکار در حالت عمودی و افقی.
- لمس، نگه‌داشتن و کشیدن انگشت به بالا یا پایین روی هر دک، هر کدام یک کنش جدا اجرا می‌کند.
- تم با انیمیشن (حرکت درخشش پس‌زمینه، موج لمس، لغزش صفحه) و بسته صدا.
- فروشگاه پلاگین و نصب پلاگین از فایل JSON.
- همگام‌سازی با حساب از طریق سرور رله، یا هاب محلی روی وای‌فای بدون اینترنت.
- رابط فارسی و انگلیسی (راست‌به‌چپ).

**اپ ویندوز (Electron + React)**

- ویرایشگر دک و صفحه: افزودن، ویرایش، جابه‌جایی و حذف دک‌ها و صفحه‌ها.
- بخش **برنامه‌های من**: افزودن برنامه‌های ویندوز از فهرست برنامه‌های نصب‌شده یا با انتخاب فایل. SoftDeck لوگوی واقعی هر برنامه را برمی‌دارد و برای آن یک دک با همان لوگو روی گوشی می‌سازد. این دک با بقیه دک‌ها به گوشی همگام می‌شود.
- سازنده پلاگین (فروشگاه و فایل)، ویرایشگر تم، تنظیمات حساب و همگام‌سازی، تنظیمات OBS، و تنظیمات هاب محلی.
- تب تنظیمات با ۱۰ بخش، از جمله زبان، آدرس سرور، OBS و هاب.
- این نسخه فقط برای تنظیم دک است و دک مجازی روی دسکتاپ ندارد.

**سرور رله (Node.js + PostgreSQL)**

- ثبت‌نام، ورود و حساب کاربری با توکن.
- همگام‌سازی پیکربندی بین گوشی و کامپیوتر (با شماره نسخه).
- فهرست دستگاه‌ها و رله پیام بین گوشی و کامپیوتر روی WebSocket.
- فروشگاه پلاگین: نمایش، انتشار و دریافت پلاگین.
- هر دو طرف به‌صورت خروجی به سرور وصل می‌شوند؛ پس به IP عمومی، پورت فورواردینگ یا VPN نیاز نیست.
- با [Tailscale Funnel](https://tailscale.com/kb/1223/funnel) روی پورت ۴۴۳ به‌صورت رایگان آنلاین می‌شود، یا روی هر میزبانی که Node و PostgreSQL دارد.

**هاب محلی (اختیاری، بدون اینترنت)**

- گوشی و کامپیوتر در یک وای‌فای می‌توانند مستقیم با آدرس کامپیوتر و «کد جفت‌سازی» وصل شوند.

**کنش‌هایی که روی ویندوز اجرا می‌شوند**

| نوع | مثال | نحوه اجرا |
| --- | --- | --- |
| `shortcut` | `ctrl+shift+p` | اسکریپت PowerShell با `keybd_event` |
| `command` | `npm run build` | `cmd.exe /c` یا PowerShell در پوشه پیش‌فرض |
| `media` | `play-pause`، `next`، `volume-up` | کلیدهای رسانه‌ای ویندوز |
| `mic` | `toggle`، `mute`، `unmute` | CoreAudio؛ قطع یا وصل میکروفن پیش‌فرض |
| `obs` | `stream-toggle`، `scene: Scene 1`، `source-toggle: Mic/Aux` | obs-websocket نسخه ۵ |
| `app` | مسیر برنامه، مثلاً `chrome.exe` | اسکریپت PowerShell با `Start-Process` |

**پلاگین‌ها**

- پلاگین‌ها JSON اعلانی هستند: فقط دکمه‌های آماده و تم دارند و کدی اجرا نمی‌کنند.
- نصب از فایل در هر دو برنامه، یا انتشار و دریافت از فروشگاه پلاگین.
- پلاگین‌های پیش‌فرض: `studio-pack`، `design-kit`، `code-kit`.

**تم‌ها**

- سه تم پیش‌فرض: Nebula، Cyber Ice، Ultraviolet.
- تم‌های سفارشی و تم‌های پلاگین در `config.themes` ذخیره و همگام می‌شوند.
- هر تم رنگ‌ها، گردی گوشه‌ها، شدت شیری (blur)، انیمیشن‌ها و بسته صدا را تعیین می‌کند.

### زبان‌ها و فناوری‌ها

- **TypeScript** برای همه کدها: مدل داده و پروتکل مشترک، سرور، اپ ویندوز و اپ گوشی.
- **React Native + Expo** برای اپ اندروید (React 19).
- **Electron + React + Vite** برای اپ ویندوز.
- **Node.js + ws** برای سرور رله، با **PostgreSQL** (`pg`) برای ذخیره داده.
- **PowerShell** برای کنش‌های ویندوز (میانبر کیبورد، کلیدهای رسانه، میکروفن، باز کردن برنامه‌ها، خواندن برنامه‌های نصب‌شده).
- **esbuild** برای بسته سرور و دسکتاپ، **NSIS** برای نصب‌کننده ویندوز، **Gradle** برای ساخت اندروید.

### ساختار پروژه

```
shared/   مدل داده، کنش‌ها، تم‌ها، پلاگین‌ها، پروتکل، پیش‌فرض‌ها و متن‌های رابط
server/   سرور رله (HTTP + WebSocket + PostgreSQL)
desktop/  اپ ویندوز (Electron + React + Vite) و اسکریپت‌های PowerShell برای کنش‌ها
mobile/   اپ اندروید (Expo / React Native)
brand/    فایل‌های اصلی لوگو و آیکون (SVG)
tools/    ابزارهای ساخت (آیکون، تسک سرور، کپی برای APK)
release/  فایل‌های ساخته‌شده (داخل ریپازیتوری نیست؛ در بخش Releases است)
```

### اجرا از روی کد

به Node.js نسخه ۲۲ یا جدیدتر نیاز دارد. برای ساخت APK اندروید به JDK 21 و Android SDK هم نیاز است.

```bash
npm install
```

#### ۱) اپ ویندوز

```bash
npm run dev:desktop
```

در اولین اجرا صفحه ورود باز می‌شود. آدرس سرور (آدرس آنلاین از قبل پر است) را بدهید و وارد شوید یا حساب بسازید. همین ایمیل و گذرواژه را در اپ گوشی هم وارد کنید.

#### ۲) اجرای سرور رله

سرور به PostgreSQL نیاز دارد. یک دیتابیس و کاربر بسازید و آدرس آن را در `server/.env` بگذارید:

```
DATABASE_URL=postgres://softdeck:PASSWORD@127.0.0.1:5432/softdeck
```

```bash
npm run dev:server
```

سرور به‌طور پیش‌فرض روی `http://127.0.0.1:4780` گوش می‌دهد. جدول‌ها و پلاگین‌های پیش‌فرض در اولین اجرا خودکار ساخته می‌شوند.

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `DATABASE_URL` | (در `server/.env`) | آدرس اتصال PostgreSQL |
| `PORT` | `4780` | پورت HTTP و WebSocket |
| `HOST` | `127.0.0.1` | برای دسترسی از شبکه `0.0.0.0` بگذارید |

برای آنلاین کردن سرور به‌صورت رایگان و بدون دامنه، آن را روی یک کامپیوتر اجرا کنید و با Tailscale Funnel روی پورت ۴۴۳ به اینترنت بدهید:

```bash
tailscale funnel --bg --https=443 http://127.0.0.1:4780
```

در ویندوز می‌توانید تسکی بسازید که سرور را در بوت (با کاربر SYSTEM) اجرا کند:

```powershell
powershell -ExecutionPolicy Bypass -File tools\install-server-task.ps1 -AsSystem
```

فایل `server/start-relay.cmd` سرور را اجرا می‌کند و لاگ را در `server/logs/relay.log` می‌نویسد. سرور آنلاین فقط تا وقتی کامپیوتر روشن و Tailscale وصل باشد در دسترس است.

#### ۳) اپ گوشی

```bash
npm run dev:mobile
```

بارکد را با Expo Go اسکن کنید، یا آن را روی دستگاه یا شبیه‌ساز با `npm --workspace @softdeck/mobile run android` اجرا کنید. برای ساخت APK نسخه انتشار:

```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

فایل APK در `mobile/android/app/build/outputs/apk/release/app-release.apk` ساخته می‌شود. به NDK نسخه `28.2.13676358` و CMake نسخه `3.30.5` نیاز دارد.

در صفحه «اتصال به کامپیوتر» گوشی:

- **با حساب (اینترنت):** آدرس سرور، ایمیل و گذرواژه. در شبیه‌ساز اندروید با سرور محلی آدرس `http://10.0.2.2:4780` است.
- **هاب محلی (وای‌فای):** در اپ ویندوز «تنظیمات ← هاب محلی» را باز کنید، آدرس هاب و «کد جفت‌سازی» را کپی کنید و در گوشی وارد کنید.

بعد از اتصال، دک نمایش داده می‌شود: لمس = `press`، نگه‌داشتن = `hold`، کشیدن به بالا = `dragUp`، کشیدن به پایین = `dragDown`.

#### ۴) افزودن برنامه‌های ویندوز

در اپ ویندوز تب **برنامه‌ها** را باز کنید:

1. روی **+ افزودن برنامه** بزنید. SoftDeck فهرست برنامه‌های نصب‌شده را از منوی Start ویندوز می‌خواند. جستجو کنید و برنامه را انتخاب کنید.
2. یا روی **انتخاب فایل برنامه...** بزنید و هر فایل `.exe`، `.lnk`، `.bat` یا `.cmd` را انتخاب کنید.
3. SoftDeck لوگوی واقعی را از فایل برمی‌دارد، برنامه را به **برنامه‌های من** اضافه می‌کند و یک دک با همان لوگو به صفحه فعال دک اضافه می‌کند.
4. لوگوها و فهرست برنامه‌ها در پیکربندی ذخیره می‌شوند و مثل بقیه دک‌ها به گوشی همگام می‌شوند.

### تست و بررسی نوع

```bash
npm run typecheck
npm test
```

- `shared`: ۱۱ تست (کنش‌ها، تم‌ها، پلاگین‌ها، پروتکل، پیش‌فرض‌ها)
- `server`: ۵ تست روی PostgreSQL (ثبت‌نام و ورود، همگام‌سازی، فروشگاه پلاگین، رله گوشی↔کامپیوتر، جداسازی حساب‌ها)
- `desktop`: ۱۶ تست (اجرای کنش‌ها، کلاینت OBS با سرور تقلبی، هاب محلی، کلاینت رله، تنظیمات)
- `mobile`: ۷ تست (تشخیص کشیدن انگشت، انتخاب کنش، نصب و حذف پلاگین، آدرس اتصال)

### محدودیت‌های شناخته‌شده (نسخه ۰.۱)

- «SoftDeck» یک اسم کاری است و مالکیت آن بررسی نشده است.
- بخش «Pro» فقط در نقشه راه است و چیزی برای فروش وجود ندارد.
- APK اندروید با کلید دیباگ امضا شده است.
- اپ دسکتاپ کنش‌ها را روی کامپیوتر شما اجرا می‌کند؛ پس فقط به سرور و کامپیوتری وصل شوید که به آن‌ها اعتماد دارید.
- روی دستگاه واقعی کامل آزمایش نشده است: فرستادن واقعی کلیدها به پنجره‌های ویندوز، قطع و وصل واقعی میکروفن، OBS واقعی، و اجرای APK روی گوشی واقعی.
