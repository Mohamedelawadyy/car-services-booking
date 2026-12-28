/// Text the service center enters in both app languages.
class LocalizedText {
  const LocalizedText(this.ar, this.en);

  factory LocalizedText.fromJson(Map<String, dynamic> json) =>
      LocalizedText(json['ar'] as String, json['en'] as String);

  final String ar;
  final String en;

  String of(String languageCode) => languageCode == 'ar' ? ar : en;
}

/// How a confirmation code reaches the customer. The center picks the primary
/// and fallback methods in the dashboard.
enum OtpMethod {
  whatsapp,
  sms,
  email;

  bool get usesPhone => this != email;
}

class OtpSettings {
  const OtpSettings({required this.primary, this.fallback});

  final OtpMethod primary;
  final OtpMethod? fallback;
}

class Vehicle {
  const Vehicle({
    required this.id,
    required this.model,
    required this.year,
    required this.plate,
    required this.odometerKm,
    required this.nextServiceKm,
  });

  final String id;
  final String model;
  final int year;
  final String plate;
  final int odometerKm;
  final int nextServiceKm;

  int get kmUntilService => nextServiceKm - odometerKm;
}

enum ServiceKind { periodic, oil, brakes, airConditioning, battery, tires }

class CarService {
  const CarService({
    required this.id,
    required this.kind,
    required this.name,
    required this.description,
    required this.duration,
    required this.price,
  });

  final String id;
  final ServiceKind kind;
  final LocalizedText name;
  final LocalizedText description;
  final Duration duration;

  /// Whole Egyptian pounds.
  final int price;
}

class Branch {
  const Branch({
    required this.id,
    required this.name,
    required this.address,
    required this.phone,
    required this.openHour,
    required this.closeHour,
  });

  final String id;
  final LocalizedText name;
  final LocalizedText address;
  final String phone;
  final int openHour;
  final int closeHour;
}

class TimeSlot {
  const TimeSlot({required this.start, required this.available});

  final DateTime start;
  final bool available;
}

enum BookingStatus {
  confirmed,
  received,
  inProgress,
  awaitingApproval,
  ready,
  delivered,
  cancelled;

  /// The customer can still move or cancel the booking.
  bool get canChange => this == confirmed;

  bool get isOpen => this != delivered && this != cancelled;
}

enum ApprovalState { pending, approved, rejected }

/// Extra work found during the visit. It needs the customer's decision first.
class ExtraWork {
  const ExtraWork({
    required this.name,
    required this.reason,
    required this.price,
    this.state = ApprovalState.pending,
  });

  final LocalizedText name;
  final LocalizedText reason;
  final int price;
  final ApprovalState state;

  ExtraWork withState(ApprovalState state) =>
      ExtraWork(name: name, reason: reason, price: price, state: state);
}

class Booking {
  const Booking({
    required this.id,
    required this.vehicle,
    required this.branch,
    required this.services,
    required this.start,
    required this.status,
    required this.basePrice,
    this.extraWork,
  });

  final String id;
  final Vehicle vehicle;
  final Branch branch;
  final List<CarService> services;
  final DateTime start;
  final BookingStatus status;

  /// Price fixed when the booking was confirmed. Later price changes in the
  /// dashboard do not affect it.
  final int basePrice;
  final ExtraWork? extraWork;

  int get total =>
      basePrice +
      (extraWork?.state == ApprovalState.approved ? extraWork!.price : 0);

  Booking copyWith({
    DateTime? start,
    BookingStatus? status,
    ExtraWork? extraWork,
  }) => Booking(
    id: id,
    vehicle: vehicle,
    branch: branch,
    services: services,
    start: start ?? this.start,
    status: status ?? this.status,
    basePrice: basePrice,
    extraWork: extraWork ?? this.extraWork,
  );
}
