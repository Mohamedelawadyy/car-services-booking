import 'package:material_ui/material_ui.dart';

import 'brand.dart';

/// WCAG contrast ratio between two opaque colors, from 1 to 21.
double contrastRatio(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  final lighter = la > lb ? la : lb;
  final darker = la > lb ? lb : la;
  return (lighter + 0.05) / (darker + 0.05);
}

const _darkInk = Color(0xFF15181E);

/// The readable text color on top of [background].
Color inkOn(Color background) =>
    contrastRatio(Colors.white, background) >= 4.5 ? Colors.white : _darkInk;

/// The brand, available to every widget through the theme.
class BrandTheme extends ThemeExtension<BrandTheme> {
  const BrandTheme(this.brand);

  final Brand brand;

  @override
  BrandTheme copyWith({Brand? brand}) => BrandTheme(brand ?? this.brand);

  @override
  BrandTheme lerp(BrandTheme? other, double t) =>
      t < 0.5 ? this : other ?? this;
}

extension BrandContext on BuildContext {
  Brand get brand => Theme.of(this).extension<BrandTheme>()!.brand;
}

ThemeData buildBrandTheme(Brand brand) {
  final scheme = ColorScheme.fromSeed(seedColor: brand.primary).copyWith(
    primary: brand.primary,
    onPrimary: inkOn(brand.primary),
    secondary: brand.accent,
    onSecondary: inkOn(brand.accent),
    surface: brand.background,
    onSurface: _darkInk,
    onSurfaceVariant: const Color(0xFF565C68),
    surfaceContainer: brand.surface,
    outlineVariant: const Color(0xFFDADDE4),
  );
  final shape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(brand.radius),
  );
  final buttonShape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(brand.radius * 0.7),
  );
  const buttonSize = Size(64, 52);
  final buttonText = TextStyle(
    fontFamily: brand.font,
    fontSize: 16,
    fontWeight: FontWeight.w700,
  );

  return ThemeData(
    colorScheme: scheme,
    fontFamily: brand.font,
    scaffoldBackgroundColor: brand.background,
    extensions: [BrandTheme(brand)],
    appBarTheme: AppBarTheme(
      backgroundColor: brand.background,
      foregroundColor: scheme.onSurface,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: brand.font,
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: scheme.onSurface,
      ),
    ),
    cardTheme: CardThemeData(
      color: brand.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      shape: shape,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: buttonSize,
        shape: buttonShape,
        textStyle: buttonText,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: buttonSize,
        shape: buttonShape,
        textStyle: buttonText,
      ),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: brand.surface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(brand.radius * 0.7),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(brand.radius * 0.7),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: brand.primary.withValues(alpha: 0.12),
      surfaceTintColor: Colors.transparent,
    ),
  );
}
