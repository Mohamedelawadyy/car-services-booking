import 'dart:io';

import 'package:car_service/brand/brand.dart';
import 'package:car_service/brand/brand_theme.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  group('every brand folder', () {
    for (final id in brandIds()) {
      test('$id is complete and readable', () {
        final brand = brandFromDisk(id);
        final colors = buildBrandTheme(brand).colorScheme;

        expect(brand.id, id);
        expect(File(brand.logoAsset).existsSync(), isTrue);
        expect(File('fonts/${brand.font}-Regular.ttf').existsSync(), isTrue);
        expect(
          File('pubspec.yaml').readAsStringSync(),
          contains('- path: brands/$id/\n      flavors: [$id]'),
        );

        for (final (text, background) in [
          (colors.onPrimary, brand.primary),
          (colors.onSecondary, brand.accent),
          (colors.onSurface, brand.background),
          (colors.onSurface, brand.surface),
          (colors.primary, brand.background),
          (colors.primary, brand.surface),
        ]) {
          expect(contrastRatio(text, background), greaterThanOrEqualTo(4.5));
        }
      });
    }

    test('has its own application id', () {
      final ids = brandIds().map((id) => brandJson(id)['applicationId']);
      expect(ids.toSet(), hasLength(ids.length));
    });
  });

  test('a color typo is rejected', () {
    expect(() => parseHexColor('#12G'), throwsFormatException);
  });
}
