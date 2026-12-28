import 'models.dart';

/// Thrown when the slot was taken between showing it and confirming it.
class SlotUnavailableException implements Exception {
  const SlotUnavailableException();
}

/// The app's only door to the backend. The prototype uses `DemoRepository`;
/// the real app will add an implementation that calls the API.
abstract interface class CarServiceRepository {
  /// The code to type when no message is really sent, or null in production.
  String? get demoCode;

  Future<OtpSettings> otpSettings();
  Future<void> sendCode(OtpMethod method, String identifier);
  Future<bool> verifyCode(String code);

  Future<List<Vehicle>> vehicles();
  Future<Vehicle> addVehicle({
    required String model,
    required int year,
    required String plate,
    required int odometerKm,
  });

  Future<List<CarService>> services();
  Future<List<Branch>> branches();
  Future<List<TimeSlot>> slots(Branch branch, DateTime day);

  Future<List<Booking>> bookings();

  /// Throws [SlotUnavailableException] if the slot is full.
  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
  });

  /// Throws [SlotUnavailableException] if the slot is full.
  Future<Booking> reschedule(Booking booking, DateTime start);
  Future<Booking> cancel(Booking booking);
  Future<Booking> decideExtraWork(Booking booking, {required bool approve});

  Future<void> deleteAccount();
}
