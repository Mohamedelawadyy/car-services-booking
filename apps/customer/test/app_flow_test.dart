import 'package:car_service/app.dart';
import 'package:car_service/app_state.dart';
import 'package:car_service/data/demo_repository.dart';
import 'package:car_service/data/models.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers.dart';

void main() {
  Future<AppState> pumpApp(
    WidgetTester tester,
    String brandId, {
    OtpSettings settings = const OtpSettings(primary: OtpMethod.whatsapp),
  }) async {
    tester.view
      ..physicalSize = const Size(360, 740)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final state = AppState(
      DemoRepository(settings: settings),
      locale: const Locale('en'),
    );
    await tester.pumpWidget(
      DefaultAssetBundle(
        bundle: BrandDiskBundle(),
        child: CustomerApp(brand: brandFromDisk(brandId), state: state),
      ),
    );
    await tester.pumpAndSettle();
    return state;
  }

  Future<void> tapText(WidgetTester tester, String text) async {
    final target = find.text(text).last;
    await tester.ensureVisible(target);
    await tester.pumpAndSettle();
    await tester.tap(target);
    await tester.pumpAndSettle();
  }

  Future<void> signIn(WidgetTester tester) async {
    await tester.enterText(find.byKey(const Key('identifier')), '01012345678');
    await tapText(tester, 'Send code by WhatsApp');
    await tester.enterText(find.byKey(const Key('code')), '1234');
    await tapText(tester, 'Confirm');
  }

  for (final id in brandIds()) {
    testWidgets('$id: sign in and book a service', (tester) async {
      final state = await pumpApp(tester, id);
      await signIn(tester);

      await tapText(tester, 'Book a service');
      await tapText(tester, 'Next');
      await tapText(tester, 'Oil change');
      await tapText(tester, 'Next');
      await tapText(tester, 'Nasr City');
      await tapText(tester, 'Next');

      // Two days in a row are never both Fridays, so one of them has slots.
      Finder freeSlots() => find.byWidgetPredicate(
        (w) => w is OutlinedButton && w.onPressed != null,
      );
      if (freeSlots().evaluate().isEmpty) {
        final next = DateTime.now().add(const Duration(days: 2));
        await tapText(tester, '${next.day}');
      }
      await tester.tap(freeSlots().first);
      await tester.pumpAndSettle();
      await tapText(tester, 'Next');
      expect(find.text('EGP 1,200'), findsNWidgets(2));
      await tapText(tester, 'Confirm booking');

      expect(state.openBookings, hasLength(1));
      expect(find.text('Booking 1043'), findsOneWidget);
    });
  }

  testWidgets('a wrong code does not sign in', (tester) async {
    final state = await pumpApp(tester, brandIds().first);
    await tester.enterText(find.byKey(const Key('identifier')), '01012345678');
    await tapText(tester, 'Send code by WhatsApp');
    await tester.enterText(find.byKey(const Key('code')), '9999');
    await tapText(tester, 'Confirm');
    expect(state.signedIn, isFalse);
    expect(find.textContaining('not right'), findsOneWidget);
  });

  testWidgets('the email method asks for an email', (tester) async {
    await pumpApp(
      tester,
      brandIds().first,
      settings: const OtpSettings(primary: OtpMethod.email),
    );
    await tester.enterText(find.byKey(const Key('identifier')), '01012345678');
    await tapText(tester, 'Send code by email');
    expect(find.text('Enter a valid email'), findsOneWidget);
  });
}
