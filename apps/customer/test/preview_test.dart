import 'package:car_service/main_preview.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers.dart';

void main() {
  testWidgets('the panel switches brand and code method', (tester) async {
    tester.view
      ..physicalSize = const Size(1100, 920)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      DefaultAssetBundle(
        bundle: BrandDiskBundle(),
        child: PreviewApp(brands: brandIds().map(brandFromDisk).toList()),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('إيميل'));
    await tester.pumpAndSettle();
    expect(find.text('ابعت الكود على الإيميل'), findsOneWidget);

    // Each name shows once in the panel, and once more in the active app.
    await tester.tap(find.text('نوفا سيرفس'));
    await tester.pumpAndSettle();
    expect(find.text('نوفا سيرفس'), findsNWidgets(2));
    expect(find.text('ابعت الكود على الإيميل'), findsOneWidget);
  });
}
