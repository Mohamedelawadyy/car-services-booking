# Customer app

White-label car service booking app in Flutter, in Arabic and English. One
codebase serves every buyer. Each buyer is a folder in `brands/`.

It works with the server in [`apps/api`](../api). Start that first.

## Run

```sh
# or madar. 10.0.2.2 is your computer, as an Android emulator sees it.
flutter run --flavor nova --dart-define=API_URL=http://10.0.2.2:3000/v1/
flutter test
tool/build_web.sh nova        # one buyer's app as a web page, in build/web
tool/build_preview.sh         # web demo of every brand, with made-up data
```

`nova` and `madar` are made-up brands.

## Add a buyer

1. Copy `brands/nova` to `brands/<id>`, then edit `brand.json` and `logo.png`.
2. Add the folder to `assets` in `pubspec.yaml`, with its own flavor.
3. Add launcher icons in `android/app/src/<id>/res/mipmap-*`.
4. If the font is new, add its files to `fonts/` and `pubspec.yaml`.
5. Run `flutter test`. It checks that the brand is complete and that its colors
   are readable.

Android flavors are created from the `brands/` folders, so the app name and
application id need no Gradle change.

## Structure

| Path | What it holds |
| --- | --- |
| `lib/brand` | Reads `brand.json` and turns it into a theme |
| `lib/data` | Models, the `CarServiceRepository` interface, the server's client, demo data |
| `lib/features` | Screens |
| `lib/app_state.dart` | The signed-in customer's data |
| `lib/l10n` | Texts in Arabic and English |
| `lib/main_preview.dart` | The web demo, never shipped to a buyer |

Screens never hardcode a brand's name, color or logo. The code delivery method
(WhatsApp, SMS or email) comes from the server, not from the brand file.

## Not done yet

- SMS codes: Firebase needs a project for each buyer. Until then the app offers
  the center's other methods, and skips SMS
- iOS schemes per brand
- Push notifications: messages show inside the app only
- Release signing
