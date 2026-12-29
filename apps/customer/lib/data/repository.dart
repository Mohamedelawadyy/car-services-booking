import 'dart:typed_data';

import 'models.dart';

/// The server refused, and says why. Screens show their own text for [code].
class ApiException implements Exception {
  const ApiException(this.code);

  final String code;

  static const slotUnavailable = 'slot_unavailable';
  static const wrongCode = 'wrong_code';
  static const signedOut = 'session_ended';

  @override
  String toString() => 'ApiException: $code';
}

/// The app's only door to the backend. The real app uses `ApiRepository`, and
/// the web preview and most tests use `DemoRepository`.
abstract interface class CarServiceRepository {
  /// The code to type when no message is really sent, or null in production.
  String? get demoCode;

  /// Called when the server ends the session.
  set onSignedOut(void Function() callback);

  /// Whether a session from an earlier run is still there.
  Future<bool> restoreSession();
  Future<OtpSettings> otpSettings();

  /// The extras that this center switched on.
  Future<Set<Feature>> features();
  Future<void> sendCode(OtpMethod method, String identifier);

  /// Throws [ApiException.wrongCode].
  Future<SignInResult> verifyCode(String code);

  /// After [RegistrationNeeded]. The confirmed contact is already known, so
  /// only the other one is given.
  Future<void> register({
    required String name,
    required String otherContact,
    required String languageCode,
  });
  Future<void> signOut();
  Future<Customer> customer();
  Future<void> setLanguage(String languageCode);
  Future<void> setWantsOffers(bool wants);
  Future<void> deleteAccount();

  Future<List<CarModel>> carModels();
  Future<List<Vehicle>> vehicles();
  Future<Vehicle> addVehicle(NewVehicle vehicle);
  Future<void> removeVehicle(Vehicle vehicle);

  /// Dates to remind the customer of. Null forgets one.
  Future<void> setDocuments(
    Vehicle vehicle, {
    required DateTime? licenceEndsOn,
    required DateTime? insuranceEndsOn,
  });
  Future<CarHistory> history(Vehicle vehicle);

  /// Prices can differ by car model and by branch.
  Future<List<CarService>> services({Vehicle? vehicle, Branch? branch});
  Future<List<Branch>> branches();

  /// [day] is a date without a time. Empty when the branch is closed.
  Future<List<TimeSlot>> slots(
    Branch branch,
    List<CarService> services,
    DateTime day,
  );

  /// Sent to this customer, and not used yet.
  Future<List<Offer>> offers();
  Future<List<Booking>> bookings();

  /// Throws [ApiException.slotUnavailable] if the time was just taken.
  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
    Offer? offer,
  });

  /// Throws [ApiException.slotUnavailable] if the time was just taken.
  Future<void> reschedule(Booking booking, DateTime start);
  Future<void> cancel(Booking booking);
  Future<void> decide(Booking booking, WorkItem item, {required bool approve});

  /// Agrees to how the car was on arrival.
  Future<void> confirmInspection(Booking booking, Inspection inspection);
  Future<void> rate(Booking booking, int stars, String comment);
  Future<Uint8List> workPhoto(Booking booking, WorkPhoto photo);

  Future<List<InvoiceSummary>> invoices();
  Future<Invoice> invoice(String id);
  Future<Uint8List> invoicePdf(String id);

  Future<List<Ticket>> tickets();
  Future<Ticket> openTicket({
    required String subject,
    required String body,
    Booking? booking,
  });
  Future<Ticket> writeToTicket(Ticket ticket, String body);
  Future<Ticket> addTicketPhoto(Ticket ticket, Uint8List photo);
  Future<Uint8List> ticketPhoto(
    Ticket ticket,
    TicketMessage message,
    int index,
  );

  Future<List<Notice>> notices();
  Future<void> markNoticesRead();
}
