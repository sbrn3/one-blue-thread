# Phone, emulator and dev app

Read this before using the phone, the emulator or Metro.

## The owner's phone (dev client)

The owner's phone (motorola edge 50 neo, adb serial `ZY22KR4XFF`) has **two
apps side by side**:

- **One Blue Thread** (`com.sngugi.thread`): the release APK from
  `android-apk.yml`. It holds the owner's **real reading data** and works with
  no laptop. Update it only by installing a newer release APK over it
  (`adb install -r`; same package and debug signing key, so data survives).
  Never uninstall it, and never point a dev server at it. (For releases, see
  Standing authority in `docs/agents/orchestrator.md`: don't hold a release or ask for a manual
  export only to protect on-phone data.)
- **One Blue Thread (dev)** (`com.sngugi.thread.dev`, hazard-striped DEV icon):
  the dev-client debug build from the `Dev client APK` workflow, built with
  `APP_VARIANT=development` (`app.config.js`). It has its **own separate
  data**. Restore a backup into it to test against real data. **It won't open
  without a Metro server it can reach.** JS-only changes never need a new APK;
  only `app.json`/`app.config.js`, `package.json` or native-config changes do.

**Don't guess. Check the phone.** `adb` is installed via winget, and a shell
started before 2026-10-07 may lack it on PATH. Use the full path:
`%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools\adb.exe`

```sh
adb devices                                        # phone listed? if empty: ask the owner to plug in / accept the prompt
adb shell pm list packages com.sngugi              # expect com.sngugi.thread and com.sngugi.thread.dev
adb shell dumpsys activity activities | grep topResumedActivity   # DevLauncherErrorActivity = the dev app failed to load a bundle
adb exec-out screencap -p > phone.png              # see exactly what the owner sees
```

**Serving the dev app a bundle.** Start your own Metro rather than trusting one
you found running. A long-lived Metro whose terminal has gone can't spawn child
processes: its manifest returns HTTP 500 (`runtimeversion:resolve … exited with
non-zero code: 3221225794`), and the phone shows "There was a problem loading the
project". Before pointing the phone at any server, check that its manifest
returns 200. Start Metro with `APP_VARIANT=development` so the manifest matches
the dev app:

```sh
APP_VARIANT=development npx expo start --dev-client --lan --port <free port>   # --lan listens on IPv4 too
curl -s -o /dev/null -w "%{http_code}" -H "expo-platform: android" http://127.0.0.1:<port>/   # must be 200
adb reverse tcp:<port> tcp:<port>
adb shell am start -a android.intent.action.VIEW -d "exp+thread-dev://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A<port>"
```

Metro serves the working tree it starts in, uncommitted changes included. Start
it from the checkout you mean to test, not from a worktree holding another
session's work. One Metro per session; stop it when you are done.

**Screen reviews.** Automated and checker runs target the **Android emulator (`edition`) by default** per `docs/agents/orchestrator.md`, and only target the owner's phone (`ZY22KR4XFF`, dev app `com.sngugi.thread.dev`) when the owner explicitly hands over the phone. Use `scripts/device/` to see what the screen shows, including
motion that happens too fast for a single screenshot. The scripts need `adb` and
`ffmpeg` (`winget install Gyan.FFmpeg.Essentials`); they find both on PATH or
under winget. They work on the **dev app only**: any command that names the
release app throws, because each launch of it writes an `app_open` row to the
owner's real log. If the phone is locked they stop and say so; ask the owner to
unlock it.

```sh
node scripts/device/ui.mjs open --port <port>         # adb reverse + open the dev app on your Metro
node scripts/device/ui.mjs find "Hold to seal"        # x y label of on-screen elements, by text or accessibility label
node scripts/device/ui.mjs tap "Open settings"        # tap by label; `hold <label> <ms>` presses and holds
node scripts/device/rec.mjs settings 3 --fps 8 --tap "Open settings"
                                                      # record a tap → .device/settings.png, frames tiled and numbered
node scripts/device/rec.mjs seal 4 --hold "Hold to seal" 1900 --crop 600:110:0:1180
                                                      # record a press-and-hold, zoomed on one row
```

`--crop w:h:x:y` (in 600×1334 recording pixels) zooms in on one area, such as
the seal row. A recording stops early once the screen stops changing. A dev
bundle's cold start includes about 8 s of bundle loading; time release-speed
behaviour with `EXPO_NO_METRO_LAZY=1 APP_VARIANT=development npx expo start --dev-client --no-dev --minify --lan`. Without `EXPO_NO_METRO_LAZY=1` a `--no-dev` bundle splits dynamic imports into chunks it cannot load on native, so Memory grading fails with "That wasn't saved" (ts-fsrs model). Release APKs are not affected.
**One session drives the phone at a time.** Before you relaunch or force-stop
the dev app, run `adb reverse --list`. A tunnel to a port that isn't yours means
another session is mid-test on it: check the `Phone:` line on the Build queue
issue or find out whose it is first: ask the owner, or message the session if your
tool can. `ui.mjs open`
refuses in that case unless you pass `--force`. Output goes to `.device/` (gitignored). Images of the dev app can show the
owner's restored data, so keep them local; commit only synthetic-data images.

