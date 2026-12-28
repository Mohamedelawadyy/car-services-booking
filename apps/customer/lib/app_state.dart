import 'package:flutter/widgets.dart';

import 'data/models.dart';
import 'data/repository.dart';

enum LoadStatus { loading, ready, failed }

/// The signed-in customer's data, shared by all screens.
class AppState extends ChangeNotifier {
  AppState(this.repository, {this._locale = const Locale('ar')});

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

  List<Vehicle> vehicles = const [];
  List<CarService> services = const [];
  List<Branch> branches = const [];
  List<Booking> bookings = const [];

  /// Open bookings, nearest first.
  List<Booking> get openBookings =>
      bookings.where((b) => b.status.isOpen).toList()
        ..sort((a, b) => a.start.compareTo(b.start));

  /// Finished visits, newest first.
  List<Booking> get records =>
      bookings.where((b) => b.status == BookingStatus.delivered).toList();

  Booking? bookingById(String id) =>
      bookings.where((b) => b.id == id).firstOrNull;

  void setLocale(Locale locale) {
    _locale = locale;
    notifyListeners();
  }

  Future<void> signIn() async {
    _signedIn = true;
    _session++;
    await refresh();
  }

  void signOut() {
    _signedIn = false;
    _session++;
    vehicles = const [];
    bookings = const [];
    notifyListeners();
  }

  Future<void> refresh() async {
    _status = LoadStatus.loading;
    notifyListeners();
    try {
      final (v, s, br, bk) = await (
        repository.vehicles(),
        repository.services(),
        repository.branches(),
        repository.bookings(),
      ).wait;
      vehicles = v;
      services = s;
      branches = br;
      bookings = bk;
      _status = LoadStatus.ready;
    } catch (error, stack) {
      debugPrint('Loading failed: $error\n$stack');
      _status = LoadStatus.failed;
    }
    notifyListeners();
  }

  Future<void> reloadBookings() async {
    bookings = await repository.bookings();
    notifyListeners();
  }

  Future<Vehicle> addVehicle({
    required String model,
    required int year,
    required String plate,
    required int odometerKm,
  }) async {
    final vehicle = await repository.addVehicle(
      model: model,
      year: year,
      plate: plate,
      odometerKm: odometerKm,
    );
    vehicles = await repository.vehicles();
    notifyListeners();
    return vehicle;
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

  Future<void> reschedule(Booking booking, DateTime start) async {
    await repository.reschedule(booking, start);
    await reloadBookings();
  }

  Future<void> cancel(Booking booking) async {
    await repository.cancel(booking);
    await reloadBookings();
  }

  Future<void> decideExtraWork(Booking booking, {required bool approve}) async {
    await repository.decideExtraWork(booking, approve: approve);
    await reloadBookings();
  }

  Future<void> deleteAccount() async {
    await repository.deleteAccount();
    signOut();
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
