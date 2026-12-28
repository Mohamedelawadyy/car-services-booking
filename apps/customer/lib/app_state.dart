import 'package:flutter/widgets.dart';

import 'data/models.dart';
import 'data/repository.dart';

enum LoadStatus { loading, ready, failed }

/// The signed-in customer's data, shared by all screens.
class AppState extends ChangeNotifier {
  AppState(this.repository, {this._locale = const Locale('ar')}) {
    // The server may say it several times, once for each call.
    repository.onSignedOut = () => _signedIn ? _clear() : null;
  }

  final CarServiceRepository repository;

  Locale _locale;
  Locale get locale => _locale;

  bool _signedIn = false;
  bool get signedIn => _signedIn;

  /// Changes on every sign-in and sign-out, so no page outlives its session.
  int _session = 0;
  int get session => _session;

  LoadStatus _status = LoadStatus.loading;
  LoadStatus get status => _status;

  Customer customer = const Customer(name: '');
  List<Vehicle> vehicles = const [];
  List<CarService> services = const [];
  List<Branch> branches = const [];
  List<Booking> bookings = const [];
  List<Notice> notices = const [];

  int get unreadNotices => notices.where((n) => !n.read).length;

  /// Open bookings, nearest first.
  List<Booking> get openBookings =>
      bookings.where((b) => b.status.isOpen).toList()
        ..sort((a, b) => a.start.compareTo(b.start));

  /// Finished visits, newest first.
  List<Booking> get records =>
      bookings.where((b) => b.status == BookingStatus.delivered).toList();

  Booking? bookingById(String id) =>
      bookings.where((b) => b.id == id).firstOrNull;

  /// The server writes its messages in this language too.
  Future<void> setLocale(Locale locale) async {
    _locale = locale;
    notifyListeners();
    if (!_signedIn) return;
    try {
      await repository.setLanguage(locale.languageCode);
    } on ApiException catch (error) {
      debugPrint('Saving the language failed: $error');
    }
  }

  /// Opens the app where it was, if the last session is still there.
  Future<void> restore() async {
    if (await repository.restoreSession()) await signedInNow();
  }

  /// After the center accepted the code or the new account.
  Future<void> signedInNow() async {
    _signedIn = true;
    _session++;
    await refresh();
  }

  Future<void> signOut() async {
    _clear();
    await repository.signOut();
  }

  void _clear() {
    _signedIn = false;
    _session++;
    vehicles = const [];
    bookings = const [];
    notices = const [];
    notifyListeners();
  }

  Future<void> refresh() async {
    _status = LoadStatus.loading;
    notifyListeners();
    try {
      await reload();
      _status = LoadStatus.ready;
    } catch (error, stack) {
      debugPrint('Loading failed: $error\n$stack');
      _status = LoadStatus.failed;
    }
    notifyListeners();
  }

  /// Fetches everything again behind the screen that is showing.
  Future<void> reload() async {
    final (c, v, s, br, bk, n) = await (
      repository.customer(),
      repository.vehicles(),
      repository.services(),
      repository.branches(),
      repository.bookings(),
      repository.notices(),
    ).wait;
    customer = c;
    vehicles = v;
    services = s;
    branches = br;
    bookings = bk;
    notices = n;
    notifyListeners();
  }

  Future<void> reloadBookings() async {
    final (bk, n) = await (repository.bookings(), repository.notices()).wait;
    bookings = bk;
    notices = n;
    notifyListeners();
  }

  Future<Vehicle> addVehicle(NewVehicle input) async {
    final vehicle = await repository.addVehicle(input);
    vehicles = await repository.vehicles();
    notifyListeners();
    return vehicle;
  }

  Future<void> removeVehicle(Vehicle vehicle) async {
    await repository.removeVehicle(vehicle);
    vehicles = await repository.vehicles();
    notifyListeners();
  }

  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
  }) async {
    final booking = await repository.book(
      vehicle: vehicle,
      services: services,
      branch: branch,
      start: start,
    );
    await reloadBookings();
    return booking;
  }

  Future<void> reschedule(Booking booking, DateTime start) =>
      _change(repository.reschedule(booking, start));

  Future<void> cancel(Booking booking) => _change(repository.cancel(booking));

  Future<void> decide(
    Booking booking,
    WorkItem item, {
    required bool approve,
  }) => _change(repository.decide(booking, item, approve: approve));

  Future<void> rate(Booking booking, int stars, String comment) =>
      _change(repository.rate(booking, stars, comment));

  /// Shows the bookings as they are now, also when the change was refused.
  Future<void> _change(Future<void> action) async {
    try {
      await action;
    } finally {
      await reloadBookings();
    }
  }

  Future<void> markNoticesRead() async {
    if (unreadNotices == 0) return;
    await repository.markNoticesRead();
    notices = await repository.notices();
    notifyListeners();
  }

  Future<void> deleteAccount() async {
    await repository.deleteAccount();
    _clear();
  }
}

class AppScope extends InheritedNotifier<AppState> {
  const AppScope({required AppState state, required super.child, super.key})
    : super(notifier: state);

  static AppState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// For callbacks, which must not subscribe to changes.
  static AppState read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
