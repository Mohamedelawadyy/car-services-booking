# Customer app

White-label car service booking app in Flutter, in Arabic and English. One
codebase serves every buyer. Each buyer is a folder in `brands/`.

This is a prototype: all data comes from `DemoRepository` in memory, and no
code or message is really sent.

## Run

```sh
flutter run --flavor nova     # or madar
flutter test
tool/build_preview.sh         # web demo with every brand, in build/web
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
| `lib/data` | Models, the `CarServiceRepository` interface, demo data |
| `lib/features` | Screens |
| `lib/app_state.dart` | The signed-in customer's data |
| `lib/l10n` | Texts in Arabic and English |
| `lib/main_preview.dart` | The web demo, never shipped to a buyer |

Screens never hardcode a brand's name, color or logo. The code delivery method
(WhatsApp, SMS or email) comes from the server, not from the brand file.

## Not done yet

- The API implementation of `CarServiceRepository`
- iOS schemes per brand
- Customer registration, invoices as files, push notifications
- Release signing
