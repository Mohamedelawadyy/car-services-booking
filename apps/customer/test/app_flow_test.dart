import 'package:car_service/app.dart';
import 'package:car_service/app_state.dart';
import 'package:car_service/data/demo_repository.dart';
import 'package:car_service/data/models.dart';
import 'package:car_service/data/repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers.dart';

void main() {
  Future<AppState> pumpApp(
    WidgetTester tester,
    String brandId, {
    OtpSettings settings = const OtpSettings(primary: OtpMethod.whatsapp),
    DemoRepository? repository,
  }) async {
    tester.view
      ..physicalSize = const Size(360, 740)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final state = AppState(
      repository ?? DemoRepository(settings: settings),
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

  /// Lists build only what is near the screen, so this scrolls until it shows.
  Future<void> tap(WidgetTester tester, Finder target) async {
    if (target.evaluate().isEmpty) {
      final list = find
          .descendant(
            of: find.byType(ListView).last,
            matching: find.byType(Scrollable),
          )
          .first;
      tester.state<ScrollableState>(list).position.jumpTo(0);
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(target, 150, scrollable: list);
    }
    await tester.ensureVisible(target.last);
    await tester.pumpAndSettle();
    await tester.tap(target.last);
    await tester.pumpAndSettle();
  }

  Future<void> tapText(WidgetTester tester, String text) =>
      tap(tester, find.text(text));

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

  testWidgets('a new customer fills in the details and adds a car', (
    tester,
  ) async {
    final repository = DemoRepository(newCustomer: true);
    final state = await pumpApp(
      tester,
      brandIds().first,
      repository: repository,
    );
    await signIn(tester);
    await tester.enterText(find.byKey(const Key('name')), 'Mona Fouad');
    await tester.enterText(find.byKey(const Key('otherContact')), '010');
    await tapText(tester, 'Create account');
    expect(find.text('Enter a valid email'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('otherContact')), 'm@x.com');
    await tapText(tester, 'Create account');
    expect(state.customer.name, 'Mona Fouad');

    await tapText(tester, 'Account');
    await tapText(tester, 'My cars');
    await tapText(tester, 'Add a car');
    await tapText(tester, 'Model');
    await tapText(tester, 'Demo Sedan');
    for (final (key, text) in [
      ('year', '2023'),
      ('plate', 'س ط ر 1234'),
      ('chassis', 'T 12'),
      ('engine', 'g4la-204417'),
      ('odometer', '١٢٠٠٠'),
    ]) {
      final field = find.byKey(Key(key));
      await tester.ensureVisible(field);
      await tester.enterText(field, text);
    }
    await tapText(tester, 'Save');
    expect(state.vehicles, isEmpty);
    await tester.enterText(
      find.byKey(const Key('chassis')),
      'testxsedan2204821',
    );
    await tapText(tester, 'Save');
    expect(state.vehicles.single.chassisNumber, 'TESTXSEDAN2204821');
    expect(state.vehicles.single.engineNumber, 'G4LA204417');
    expect(state.vehicles.single.odometerKm, 12000);
  });

  testWidgets('shows a new approval request without being asked', (
    tester,
  ) async {
    final repository = _CountingRepository();
    final state = await pumpApp(
      tester,
      brandIds().first,
      repository: repository,
    );
    await tester.pump(const Duration(minutes: 1));
    expect(repository.asked, 0, reason: 'nobody is signed in');

    final branch = (await repository.branches()).first;
    final service = (await repository.services())[1];
    final day = DateTime.now().add(const Duration(days: 1));
    final open = [
      for (var i = 0; i < 3; i++)
        ...await repository.slots(branch, [
          service,
        ], DateTime(day.year, day.month, day.day + i)),
    ].firstWhere((s) => s.available);
    await repository.book(
      vehicle: (await repository.vehicles()).first,
      services: [service],
      branch: branch,
      start: open.start,
    );
    await signIn(tester);
    await tapText(tester, 'Bookings');
    await tapText(tester, service.name.en);
    expect(find.text('Approve'), findsNothing);

    // The center finds extra work while the booking is on the screen.
    for (var i = 0; i < 3; i++) {
      repository.advanceNextBooking();
    }
    repository.offline = true;
    await tester.pump(const Duration(seconds: 20));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('Approve'), findsNothing);
    repository.offline = false;
    await tester.pump(const Duration(seconds: 20));
    await tester.pumpAndSettle();
    expect(find.text('Approve'), findsOneWidget);
    expect(state.unreadNotices, 1);

    // It rests while another app is open, and catches up on return.
    for (final next in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(next);
    }
    var before = repository.asked;
    await tester.pump(const Duration(minutes: 2));
    expect(repository.asked, before);
    for (final next in [
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(next);
    }
    await tester.pumpAndSettle();
    expect(repository.asked, before + 1);

    await state.signOut();
    await tester.pumpAndSettle();
    before = repository.asked;
    await tester.pump(const Duration(minutes: 1));
    expect(repository.asked, before);
  });

  testWidgets('books with an offer, and confirms the car on arrival', (
    tester,
  ) async {
    final repository = DemoRepository();
    final state = await pumpApp(
      tester,
      brandIds().first,
      repository: repository,
    );
    await signIn(tester);
    await tapText(tester, 'Ready for summer');
    await tapText(tester, 'Next');
    await tapText(tester, 'Next');
    await tapText(tester, 'Nasr City');
    await tapText(tester, 'Next');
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
    expect(find.text('EGP -180'), findsOneWidget);
    expect(find.text('EGP 720'), findsOneWidget);
    await tapText(tester, 'Confirm booking');
    expect(state.offers, isEmpty);
    expect(state.openBookings.single.total, 720);

    repository.advanceNextBooking();
    await state.reload();
    await tester.pumpAndSettle();
    expect(state.openBookings.single.total, 720);
    // The message about the booking covers the button for a while.
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tapText(tester, 'Yes, this is right');
    expect(state.openBookings.single.inspection!.confirmedAt, isNotNull);
    expect(find.text('Yes, this is right'), findsNothing);
  });

  testWidgets('stops offers and forgets a date', (tester) async {
    final state = await pumpApp(tester, brandIds().first);
    await signIn(tester);
    await tapText(tester, 'Account');
    await tapText(tester, 'Send me offers and discounts');
    expect(state.customer.wantsOffers, isFalse);
    await tapText(tester, 'My cars');
    await tapText(tester, state.vehicles.single.title);
    await tap(tester, find.byTooltip('Remove the date'));
    expect(state.vehicles.single.licenceEndsOn, isNull);
    expect(find.text('Add the date'), findsNWidgets(2));
  });

  testWidgets('agrees to extra work, gets the invoice, then complains', (
    tester,
  ) async {
    final repository = DemoRepository();
    final state = await pumpApp(
      tester,
      brandIds().first,
      repository: repository,
    );
    final branch = (await repository.branches()).first;
    final service = (await repository.services())[1];
    final day = DateTime.now().add(const Duration(days: 1));
    final open = [
      for (var i = 0; i < 3; i++)
        ...await repository.slots(branch, [
          service,
        ], DateTime(day.year, day.month, day.day + i)),
    ].firstWhere((s) => s.available);
    final booking = await repository.book(
      vehicle: (await repository.vehicles()).first,
      services: [service],
      branch: branch,
      start: open.start,
    );
    for (var i = 0; i < 3; i++) {
      repository.advanceNextBooking();
    }
    await signIn(tester);
    expect(state.unreadNotices, 1);

    await tester.tap(find.byTooltip('Notifications').first);
    await tester.pumpAndSettle();
    await tapText(tester, 'Booking 1043 needs your approval for extra work');
    expect(state.unreadNotices, 0);
    await tapText(tester, 'Approve');
    expect(state.bookingById(booking.id)!.total, 1200 + 1450);

    repository
      ..advanceNextBooking()
      ..advanceNextBooking();
    await state.reload();
    await tester.pumpAndSettle();
    await tap(tester, find.byTooltip('2 of 5'));
    await tapText(tester, 'Send rating');
    expect(state.bookingById(booking.id)!.stars, 2);
    // The thank-you message covers the button for a while.
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tapText(tester, 'Show the invoice');
    expect(find.text('EGP 2,650'), findsOneWidget);
    expect(find.text('Of which 14% VAT'), findsOneWidget);
    expect(await repository.tickets(), hasLength(1));
  });
}

/// Counts the calls for bookings, and can lose the connection.
class _CountingRepository extends DemoRepository {
  int asked = 0;
  bool offline = false;

  @override
  Future<List<Booking>> bookings() async {
    asked++;
    if (offline) throw const ApiException('network');
    return super.bookings();
  }
}
