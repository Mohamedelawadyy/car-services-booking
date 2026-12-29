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
  const OtpSettings({
    required this.primary,
    this.fallback,
    this.codeLength = 4,
  });

  final OtpMethod primary;
  final OtpMethod? fallback;
  final int codeLength;
}

/// What the center answers to a right code.
sealed class SignInResult {
  const SignInResult();
}

class SignedIn extends SignInResult {
  const SignedIn();
}

/// A new customer: the details must be filled in.
class RegistrationNeeded extends SignInResult {
  const RegistrationNeeded();
}

/// The center already knows this contact, but its owner never confirmed it.
/// A code to the other contact proves that they are the same person.
class OtherContactNeeded extends SignInResult {
  const OtherContactNeeded(this.methods);

  final List<OtpMethod> methods;
}

/// Extras that a center can switch off, and that the app must know about.
enum Feature { campaigns, documents }

/// The contacts that are not known are null.
class Customer {
  const Customer({
    required this.name,
    this.phone,
    this.email,
    this.wantsOffers = false,
  });

  final String name;
  final String? phone;
  final String? email;
  final bool wantsOffers;
}

class CarModel {
  const CarModel({required this.id, required this.name});

  final String id;

  /// Maker and model.
  final String name;
}

/// The service that a car needs next. One of the two limits can be missing.
class ServiceDue {
  const ServiceDue({
    required this.service,
    required this.soon,
    this.atKm,
    this.onDay,
  });

  final LocalizedText service;
  final int? atKm;
  final DateTime? onDay;
  final bool soon;
}

/// The maker wants the car back for a free repair.
class Recall {
  const Recall({
    required this.id,
    required this.title,
    required this.body,
    this.serviceId,
  });

  final String id;
  final LocalizedText title;
  final LocalizedText body;

  /// What to book for it. Without one, the customer calls the center.
  final String? serviceId;
}

class Vehicle {
  const Vehicle({
    required this.id,
    required this.model,
    required this.year,
    required this.plate,
    required this.odometerKm,
    required this.chassisNumber,
    this.engineNumber,
    this.verified = false,
    this.due = const [],
    this.recalls = const [],
    this.licenceEndsOn,
    this.insuranceEndsOn,
  });

  final String id;
  final CarModel model;
  final int year;
  final String plate;
  final int odometerKm;
  final String chassisNumber;
  final String? engineNumber;

  /// The center matched the numbers against the car. Only it can change them.
  final bool verified;

  /// Nearest first.
  final List<ServiceDue> due;

  /// Not repaired yet.
  final List<Recall> recalls;
  final DateTime? licenceEndsOn;
  final DateTime? insuranceEndsOn;

  String get title => '${model.name} $year';
}

class NewVehicle {
  const NewVehicle({
    required this.model,
    required this.year,
    required this.plate,
    required this.chassisNumber,
    required this.engineNumber,
    required this.odometerKm,
  });

  final CarModel model;
  final int year;
  final String plate;
  final String chassisNumber;
  final String engineNumber;
  final int odometerKm;
}

enum ServiceKind {
  periodic,
  oil,
  brakes,
  airConditioning,
  battery,
  tires,
  other,
}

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

  /// Egyptian pounds, with VAT.
  final num price;
}

/// A discount from the center, for one booking.
class Offer {
  const Offer({
    required this.id,
    required this.title,
    required this.body,
    required this.percent,
    required this.endsAt,
    this.serviceId,
  });

  final String id;
  final LocalizedText title;
  final LocalizedText body;
  final int percent;

  /// The midnight after its last day.
  final DateTime endsAt;
  DateTime get lastDay => endsAt.subtract(const Duration(minutes: 1));

  /// Null covers every service of the booking.
  final String? serviceId;

  /// Counted like the server counts it: a half goes up.
  num discountFor(Iterable<CarService> services) {
    final cents = services
        .where((s) => serviceId == null || s.id == serviceId)
        .fold(0, (sum, s) => sum + _cents(s.price));
    return (cents * percent + 50) ~/ 100 / 100;
  }
}

/// The price of a new booking.
num priceOf(Iterable<CarService> services, [Offer? offer]) {
  final cents = services.fold(0, (sum, s) => sum + _cents(s.price));
  return (cents - _cents(offer?.discountFor(services) ?? 0)) / 100;
}

/// Whole numbers add up exactly.
int _cents(num pounds) => (pounds * 100).round();

/// The offer that a booking was made with.
class BookedOffer {
  const BookedOffer({required this.title, required this.discount});

  final LocalizedText title;
  final num discount;
}

/// Minutes from midnight. Weekdays follow [DateTime.weekday].
typedef OpenHours = ({int weekday, int opens, int closes});

class Branch {
  const Branch({
    required this.id,
    required this.name,
    this.address = const LocalizedText('', ''),
    this.phone,
    this.hours = const [],
  });

  final String id;
  final LocalizedText name;
  final LocalizedText address;
  final String? phone;

  /// A day that is missing is a day off.
  final List<OpenHours> hours;

  OpenHours? hoursOn(int weekday) =>
      hours.where((h) => h.weekday == weekday).firstOrNull;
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
  cancelled,
  noShow;

  bool get isOpen => switch (this) {
    delivered || cancelled || noShow => false,
    _ => true,
  };
}

enum ItemKind { service, part, labour }

enum Approval {
  /// Part of the booking itself.
  included,
  pending,
  approved,
  rejected;

  bool get isAgreed => this == included || this == approved;
}

/// One line of the work. What was found during the visit needs the customer's
/// decision first.
class WorkItem {
  const WorkItem({
    required this.id,
    required this.kind,
    required this.name,
    required this.total,
    required this.approval,
    this.quantity = 1,
    this.reason = '',
    this.warrantyEndsOn,
    this.photos = const [],
  });

  final String id;
  final ItemKind kind;
  final LocalizedText name;
  final num total;
  final Approval approval;
  final int quantity;

  /// What the technician wrote.
  final String reason;
  final DateTime? warrantyEndsOn;
  final List<WorkPhoto> photos;

  WorkItem withApproval(Approval approval) => WorkItem(
    id: id,
    kind: kind,
    name: name,
    total: total,
    approval: approval,
    quantity: quantity,
    reason: reason,
    warrantyEndsOn: warrantyEndsOn,
    photos: photos,
  );
}

class WorkPhoto {
  const WorkPhoto({required this.id, required this.caption});

  final String id;
  final String caption;
}

enum DamagePlace { front, back, right, left, roof, glass, wheels, interior }

/// How the car was when the center took it in.
class Inspection {
  const Inspection({
    required this.fuel,
    required this.recordedAt,
    this.damages = const [],
    this.belongings = '',
    this.photos = const [],
    this.confirmedAt,
  });

  /// In eighths of a tank.
  final int fuel;
  final List<({DamagePlace place, String note})> damages;
  final String belongings;
  final List<WorkPhoto> photos;

  /// Sent back when confirming, so nobody confirms what they did not see.
  final DateTime recordedAt;
  final DateTime? confirmedAt;
}

class Booking {
  const Booking({
    required this.id,
    required this.number,
    required this.vehicle,
    required this.branch,
    required this.services,
    required this.start,
    required this.status,
    required this.expectedTotal,
    this.canChange = false,
    this.offer,
    this.inspection,
    this.items = const [],
    this.photos = const [],
    this.invoiceId,
    this.stars,
  });

  final String id;
  final int number;
  final Vehicle vehicle;
  final Branch branch;
  final List<CarService> services;
  final DateTime start;
  final BookingStatus status;

  /// The price fixed when the booking was made, after the offer. Later price changes in the
  /// dashboard do not affect it.
  final num expectedTotal;

  /// The customer can still move or cancel the booking.
  final bool canChange;
  final BookedOffer? offer;

  /// Null until the center records it, which not every center does.
  final Inspection? inspection;

  /// Empty until the car arrives.
  final List<WorkItem> items;
  final List<WorkPhoto> photos;
  final String? invoiceId;
  final int? stars;

  /// What the customer has to agree to, or refuse.
  List<WorkItem> get pending =>
      items.where((i) => i.approval == Approval.pending).toList();

  num get total => items.isEmpty
      ? expectedTotal
      : items
                .where((i) => i.approval.isAgreed)
                .fold<num>(0, (sum, item) => sum + item.total) -
            (offer?.discount ?? 0);

  /// The car went home without some of what it needs.
  bool get hasDeclinedWork =>
      status == BookingStatus.delivered &&
      items.any((i) => i.approval == Approval.rejected);

  bool get canRate => status == BookingStatus.delivered && stars == null;

  Booking copyWith({
    DateTime? start,
    BookingStatus? status,
    Inspection? inspection,
    List<WorkItem>? items,
    String? invoiceId,
    int? stars,
  }) => Booking(
    id: id,
    number: number,
    vehicle: vehicle,
    branch: branch,
    services: services,
    start: start ?? this.start,
    status: status ?? this.status,
    expectedTotal: expectedTotal,
    canChange: (status ?? this.status) == BookingStatus.confirmed,
    offer: offer,
    inspection: inspection ?? this.inspection,
    items: items ?? this.items,
    photos: photos,
    invoiceId: invoiceId ?? this.invoiceId,
    stars: stars ?? this.stars,
  );
}

class InvoiceSummary {
  const InvoiceSummary({
    required this.id,
    required this.number,
    required this.issuedAt,
    required this.plate,
    required this.total,
    required this.credited,
    required this.paid,
    required this.balance,
  });

  final String id;
  final String number;
  final DateTime issuedAt;
  final String plate;
  final num total;

  /// Taken off by a later correction.
  final num credited;
  final num paid;

  /// Above zero is left to pay.
  final num balance;
}

class Invoice extends InvoiceSummary {
  const Invoice({
    required super.id,
    required super.number,
    required super.issuedAt,
    required super.plate,
    required super.total,
    required super.credited,
    required super.paid,
    required super.balance,
    required this.businessName,
    required this.branch,
    required this.car,
    required this.items,
    required this.discount,
    required this.vatAmount,
    this.taxNumber,
    this.vatRate,
  });

  final LocalizedText businessName;
  final LocalizedText branch;
  final String car;
  final List<WorkItem> items;
  final num discount;
  final String? taxNumber;

  /// Null when the center is not registered for VAT.
  final num? vatRate;
  final num vatAmount;
}

/// A past visit of a car. A new owner sees the work, without the price.
class PastVisit {
  const PastVisit({
    required this.day,
    required this.odometerKm,
    required this.branch,
    required this.work,
    this.engineNumber,
    this.invoiceId,
    this.total,
  });

  final DateTime day;
  final int odometerKm;
  final LocalizedText branch;
  final List<LocalizedText> work;
  final String? engineNumber;
  final String? invoiceId;
  final num? total;
}

class Warranty {
  const Warranty({
    required this.name,
    required this.endsOn,
    required this.valid,
  });

  final LocalizedText name;
  final DateTime endsOn;
  final bool valid;
}

class CarHistory {
  const CarHistory({required this.visits, required this.warranties});

  final List<PastVisit> visits;
  final List<Warranty> warranties;
}

enum TicketStatus { open, inProgress, waitingCustomer, resolved }

class Ticket {
  const Ticket({
    required this.id,
    required this.number,
    required this.subject,
    required this.status,
    required this.updatedAt,
    required this.messages,
  });

  final String id;
  final int number;
  final String subject;
  final TicketStatus status;
  final DateTime updatedAt;
  final List<TicketMessage> messages;
}

class TicketMessage {
  const TicketMessage({
    required this.id,
    required this.fromCenter,
    required this.body,
    required this.sentAt,
    this.photos = 0,
  });

  final String id;
  final bool fromCenter;
  final String body;
  final DateTime sentAt;
  final int photos;
}

enum NoticeKind {
  approvalNeeded,
  carReady,
  carDelivered,
  bookingMoved,
  bookingCancelled,
  bookingTomorrow,
  invoiceIssued,
  ticketReply,
  serviceDue,
  checkIn,
  declinedWork,
  campaign,
  recall,
  licenceEnds,
  insuranceEnds,
}

class Notice {
  const Notice({
    required this.kind,
    required this.at,
    required this.read,
    this.number = '',
    this.start,
    this.service,
    this.serviceId,
    this.title,
    this.body,
    this.targetId,
  });

  final NoticeKind kind;
  final DateTime at;
  final bool read;

  /// Of the booking, the invoice or the complaint, or the car's plate.
  final String number;

  /// The day or the time that the notice is about.
  final DateTime? start;
  final LocalizedText? service;

  /// What a campaign suggests to book.
  final String? serviceId;

  /// Written by the center.
  final LocalizedText? title;
  final LocalizedText? body;

  /// The id of what the notice is about.
  final String? targetId;
}
