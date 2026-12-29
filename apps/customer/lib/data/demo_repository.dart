import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart' show DateUtils;

import 'models.dart';
import 'repository.dart';

/// In-memory data for the web preview and the tests. Nothing is sent or stored.
class DemoRepository implements CarServiceRepository {
  DemoRepository({
    DateTime Function()? now,
    this.settings = const OtpSettings(
      primary: OtpMethod.whatsapp,
      fallback: OtpMethod.sms,
    ),
    this.newCustomer = false,
  }) : _now = now ?? DateTime.now {
    _reset();
  }

  final DateTime Function() _now;

  /// Changed by the preview's dashboard panel.
  OtpSettings settings;

  /// Asks for the details after the code, like the first time.
  bool newCustomer;

  late Customer _customer;
  late List<Vehicle> _vehicles;
  late List<Booking> _bookings;
  late List<Offer> _offers;
  late List<Ticket> _tickets;
  late List<Notice> _notices;
  var _nextId = 1043;

  void _reset() {
    _customer = const Customer(
      name: 'Demo',
      phone: '01000000000',
      email: 'name@example.com',
      wantsOffers: true,
    );
    final visit = _now().subtract(const Duration(days: 164));
    final visitDay = DateTime(visit.year, visit.month, visit.day, 10);
    _vehicles = [
      Vehicle(
        id: 'v1',
        model: _models.first,
        year: 2022,
        plate: 'س ط ر 4821',
        odometerKm: 38600,
        chassisNumber: 'TESTXHATCH2204821',
        engineNumber: 'G4LA204417',
        verified: true,
        due: [
          ServiceDue(service: _services.first.name, atKm: 40000, soon: false),
        ],
        licenceEndsOn: _today.add(const Duration(days: 25)),
      ),
    ];
    _bookings = [
      Booking(
        id: 'b1042',
        number: 1042,
        vehicle: _vehicles.first,
        branch: _branches.first,
        services: [_services[0]],
        start: visitDay,
        status: BookingStatus.delivered,
        expectedTotal: 2300,
        items: [_itemFor(_services[0], 2300)],
        invoiceId: 'b1042',
        stars: 5,
      ),
    ];
    _offers = [
      Offer(
        id: 'o1',
        title: const LocalizedText('استعد للصيف', 'Ready for summer'),
        body: const LocalizedText(
          'خصم على صيانة التكييف قبل الزحمة.',
          'Money off your A/C service before the rush.',
        ),
        percent: 20,
        serviceId: _services[3].id,
        endsAt: _today.add(const Duration(days: 14)),
      ),
    ];
    _tickets = [];
    _notices = [];
  }

  DateTime get _today => DateUtils.dateOnly(_now());

  WorkItem _itemFor(CarService service, num price) => WorkItem(
    id: 'i-${service.id}',
    kind: ItemKind.service,
    name: service.name,
    total: price,
    approval: Approval.included,
  );

  @override
  String? get demoCode => '1234';

  @override
  set onSignedOut(void Function() callback) {}

  @override
  Future<bool> restoreSession() async => false;

  @override
  Future<OtpSettings> otpSettings() async => settings;

  @override
  Future<Set<Feature>> features() async => Feature.values.toSet();

  @override
  Future<void> sendCode(OtpMethod method, String identifier) async {}

  @override
  Future<SignInResult> verifyCode(String code) async {
    if (code != demoCode) throw const ApiException(ApiException.wrongCode);
    return newCustomer ? const RegistrationNeeded() : const SignedIn();
  }

  @override
  Future<void> register({
    required String name,
    required String otherContact,
    required String languageCode,
  }) async {
    newCustomer = false;
    _customer = Customer(
      name: name,
      phone: _customer.phone,
      email: _customer.email,
    );
    _vehicles = [];
    _bookings = [];
    _offers = [];
  }

  @override
  Future<void> signOut() async {}

  @override
  Future<Customer> customer() async => _customer;

  @override
  Future<void> setLanguage(String languageCode) async {}

  @override
  Future<void> setWantsOffers(bool wants) async {
    _customer = Customer(
      name: _customer.name,
      phone: _customer.phone,
      email: _customer.email,
      wantsOffers: wants,
    );
  }

  @override
  Future<void> deleteAccount() async => _reset();

  @override
  Future<List<CarModel>> carModels() async => _models;

  @override
  Future<List<Vehicle>> vehicles() async => List.of(_vehicles);

  @override
  Future<Vehicle> addVehicle(NewVehicle input) async {
    const intervalKm = 10000;
    final vehicle = Vehicle(
      id: 'v${_nextId++}',
      model: input.model,
      year: input.year,
      plate: input.plate,
      odometerKm: input.odometerKm,
      chassisNumber: input.chassisNumber,
      engineNumber: input.engineNumber,
      due: [
        ServiceDue(
          service: _services.first.name,
          atKm: (input.odometerKm ~/ intervalKm + 1) * intervalKm,
          soon: false,
        ),
      ],
    );
    _vehicles = [..._vehicles, vehicle];
    return vehicle;
  }

  @override
  Future<void> removeVehicle(Vehicle vehicle) async {
    if (_bookings.any((b) => b.status.isOpen && b.vehicle.id == vehicle.id)) {
      throw const ApiException('car_has_bookings');
    }
    _vehicles = _vehicles.where((v) => v.id != vehicle.id).toList();
  }

  @override
  Future<void> setDocuments(
    Vehicle vehicle, {
    required DateTime? licenceEndsOn,
    required DateTime? insuranceEndsOn,
  }) async {
    _vehicles = [
      for (final v in _vehicles)
        if (v.id == vehicle.id)
          Vehicle(
            id: v.id,
            model: v.model,
            year: v.year,
            plate: v.plate,
            odometerKm: v.odometerKm,
            chassisNumber: v.chassisNumber,
            engineNumber: v.engineNumber,
            verified: v.verified,
            due: v.due,
            licenceEndsOn: licenceEndsOn,
            insuranceEndsOn: insuranceEndsOn,
          )
        else
          v,
    ];
  }

  @override
  Future<CarHistory> history(Vehicle vehicle) async {
    final visits = _bookings.where(
      (b) => b.vehicle.id == vehicle.id && b.status == BookingStatus.delivered,
    );
    return CarHistory(
      visits: [
        for (final visit in visits)
          PastVisit(
            day: visit.start,
            odometerKm: vehicle.odometerKm,
            engineNumber: vehicle.engineNumber,
            branch: visit.branch.name,
            work: [
              for (final item in visit.items)
                if (item.approval.isAgreed) item.name,
            ],
            invoiceId: visit.invoiceId,
            total: visit.total,
          ),
      ],
      warranties: [
        for (final visit in visits)
          for (final item in visit.items)
            if (item.kind == ItemKind.part && item.approval.isAgreed)
              Warranty(
                name: item.name,
                endsOn: visit.start.add(const Duration(days: 180)),
                valid: true,
              ),
      ],
    );
  }

  @override
  Future<List<CarService>> services({Vehicle? vehicle, Branch? branch}) async =>
      _services;

  @override
  Future<List<Branch>> branches() async => _branches;

  @override
  Future<List<TimeSlot>> slots(
    Branch branch,
    List<CarService> services,
    DateTime day,
  ) async {
    final hours = branch.hoursOn(day.weekday);
    if (hours == null) return const [];
    return [
      for (var hour = hours.opens ~/ 60; hour < hours.closes ~/ 60; hour++)
        _slot(branch, DateTime(day.year, day.month, day.day, hour)),
    ];
  }

  TimeSlot _slot(Branch branch, DateTime start) {
    // Fixed pattern, so a slot does not flip between full and free on reload.
    final takenByOthers = (start.day * 7 + start.hour * 3) % 5 == 0;
    final takenHere = _bookings.any(
      (b) => b.status.isOpen && b.branch.id == branch.id && b.start == start,
    );
    return TimeSlot(
      start: start,
      available: start.isAfter(_now()) && !takenByOthers && !takenHere,
    );
  }

  @override
  Future<List<Offer>> offers() async => _offers;

  @override
  Future<List<Booking>> bookings() async =>
      List.of(_bookings)..sort((a, b) => b.start.compareTo(a.start));

  @override
  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
    Offer? offer,
  }) async {
    _claim(branch, start);
    final number = _nextId++;
    final booking = Booking(
      id: 'b$number',
      number: number,
      vehicle: vehicle,
      branch: branch,
      services: services,
      start: start,
      status: BookingStatus.confirmed,
      expectedTotal: priceOf(services, offer),
      canChange: true,
      offer: offer == null
          ? null
          : BookedOffer(
              title: offer.title,
              discount: offer.discountFor(services),
            ),
    );
    _offers = _offers.where((o) => o.id != offer?.id).toList();
    _bookings = [..._bookings, booking];
    return booking;
  }

  void _claim(Branch branch, DateTime start) {
    if (!_slot(branch, start).available) {
      throw const ApiException(ApiException.slotUnavailable);
    }
  }

  @override
  Future<void> reschedule(Booking booking, DateTime start) async {
    _claim(booking.branch, start);
    _replace(booking.copyWith(start: start));
  }

  @override
  Future<void> cancel(Booking booking) async {
    _replace(booking.copyWith(status: BookingStatus.cancelled));
  }

  @override
  Future<void> decide(
    Booking booking,
    WorkItem item, {
    required bool approve,
  }) async {
    final items = [
      for (final i in booking.items)
        i.id == item.id
            ? i.withApproval(approve ? Approval.approved : Approval.rejected)
            : i,
    ];
    final waiting = items.any((i) => i.approval == Approval.pending);
    _replace(
      booking.copyWith(
        items: items,
        status: waiting ? null : BookingStatus.inProgress,
      ),
    );
  }

  @override
  Future<void> confirmInspection(Booking booking, Inspection inspection) async {
    _replace(
      booking.copyWith(
        inspection: Inspection(
          fuel: inspection.fuel,
          damages: inspection.damages,
          belongings: inspection.belongings,
          recordedAt: inspection.recordedAt,
          confirmedAt: _now(),
        ),
      ),
    );
  }

  @override
  Future<void> rate(Booking booking, int stars, String comment) async {
    _replace(booking.copyWith(stars: stars));
    if (stars > 2) return;
    await openTicket(
      subject: 'تقييم $stars من 5',
      body: comment.isEmpty ? '-' : comment,
    );
  }

  @override
  Future<Uint8List> workPhoto(Booking booking, WorkPhoto photo) =>
      throw const ApiException('not_found');

  @override
  Future<List<InvoiceSummary>> invoices() async => [
    for (final booking in await bookings())
      if (booking.invoiceId != null) await invoice(booking.id),
  ];

  @override
  Future<Invoice> invoice(String id) async {
    final booking = _bookings.firstWhere((b) => b.id == id);
    const rate = 14;
    final cents = (booking.total * 100 * rate / (100 + rate)).round();
    return Invoice(
      id: id,
      number: '${booking.start.year}-${booking.number}',
      issuedAt: booking.start,
      plate: booking.vehicle.plate,
      total: booking.total,
      credited: 0,
      paid: booking.total,
      balance: 0,
      businessName: const LocalizedText('مركز تجريبي', 'Demo center'),
      branch: booking.branch.name,
      car: booking.vehicle.title,
      items: booking.items.where((i) => i.approval.isAgreed).toList(),
      discount: booking.offer?.discount ?? 0,
      vatRate: rate,
      vatAmount: cents / 100,
    );
  }

  @override
  Future<Uint8List> invoicePdf(String id) =>
      throw const ApiException('not_found');

  @override
  Future<List<Ticket>> tickets() async => _tickets;

  @override
  Future<Ticket> openTicket({
    required String subject,
    required String body,
    Booking? booking,
  }) async {
    final number = 301 + _tickets.length;
    final ticket = Ticket(
      id: 't$number',
      number: number,
      subject: subject,
      status: TicketStatus.open,
      updatedAt: _now(),
      messages: [_message(body)],
    );
    _tickets = [ticket, ..._tickets];
    return ticket;
  }

  TicketMessage _message(String body, {int photos = 0}) => TicketMessage(
    id: 'm${_nextId++}',
    fromCenter: false,
    body: body,
    sentAt: _now(),
    photos: photos,
  );

  Ticket _write(Ticket ticket, TicketMessage message) {
    final written = Ticket(
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      status: ticket.status,
      updatedAt: _now(),
      messages: [...ticket.messages, message],
    );
    _tickets = [for (final t in _tickets) t.id == ticket.id ? written : t];
    return written;
  }

  @override
  Future<Ticket> writeToTicket(Ticket ticket, String body) async =>
      _write(ticket, _message(body));

  @override
  Future<Ticket> addTicketPhoto(Ticket ticket, Uint8List photo) =>
      throw const ApiException('not_found');

  @override
  Future<Uint8List> ticketPhoto(
    Ticket ticket,
    TicketMessage message,
    int index,
  ) => throw const ApiException('not_found');

  @override
  Future<List<Notice>> notices() async => _notices;

  @override
  Future<void> markNoticesRead() async {
    _notices = [
      for (final n in _notices)
        Notice(
          kind: n.kind,
          at: n.at,
          read: true,
          number: n.number,
          targetId: n.targetId,
        ),
    ];
  }

  /// Plays the center's part: moves the nearest open booking one step on.
  /// Returns null when nothing can move, including while the customer still has
  /// to answer about extra work.
  Booking? advanceNextBooking() {
    final open = _bookings.where((b) => b.status.isOpen).toList()
      ..sort((a, b) => a.start.compareTo(b.start));
    if (open.isEmpty) return null;
    final booking = open.first;
    return switch (booking.status) {
      BookingStatus.confirmed => _replace(
        booking.copyWith(
          status: BookingStatus.received,
          inspection: Inspection(
            fuel: 4,
            damages: const [
              (place: DamagePlace.back, note: 'خدش صغير في الإكصدام'),
            ],
            belongings: 'شاحن موبايل',
            recordedAt: _now(),
          ),
          items: [for (final s in booking.services) _itemFor(s, s.price)],
        ),
      ),
      BookingStatus.received => _replace(
        booking.copyWith(status: BookingStatus.inProgress),
      ),
      BookingStatus.inProgress
          when booking.items.length == booking.services.length =>
        _replace(
          booking.copyWith(
            status: BookingStatus.awaitingApproval,
            items: [...booking.items, _demoExtraPart],
          ),
          NoticeKind.approvalNeeded,
        ),
      BookingStatus.inProgress => _replace(
        booking.copyWith(status: BookingStatus.ready),
        NoticeKind.carReady,
      ),
      BookingStatus.ready => _replace(
        booking.copyWith(
          status: BookingStatus.delivered,
          invoiceId: booking.id,
        ),
        NoticeKind.carDelivered,
      ),
      _ => null,
    };
  }

  Booking _replace(Booking booking, [NoticeKind? notice]) {
    _bookings = [for (final b in _bookings) b.id == booking.id ? booking : b];
    if (notice != null) {
      _notices = [
        Notice(
          kind: notice,
          at: _now(),
          read: false,
          number: '${booking.number}',
          targetId: booking.id,
        ),
        ..._notices,
      ];
    }
    return booking;
  }
}

const _demoExtraPart = WorkItem(
  id: 'extra',
  kind: ItemKind.part,
  name: LocalizedText('تيل فرامل أمامي', 'Front brake pads'),
  reason: 'سمك التيل الحالي 2 مم، والحد الآمن 3 مم.',
  total: 1450,
  approval: Approval.pending,
);

const _models = [
  CarModel(id: 'm1', name: 'Demo Hatchback'),
  CarModel(id: 'm2', name: 'Demo Sedan'),
  CarModel(id: 'm3', name: 'Demo SUV'),
];

const _services = [
  CarService(
    id: 's1',
    kind: ServiceKind.periodic,
    name: LocalizedText('صيانة دورية', 'Periodic service'),
    description: LocalizedText(
      'زيت وفلاتر وفحص 25 نقطة',
      'Oil, filters and a 25-point check',
    ),
    duration: Duration(minutes: 120),
    price: 2500,
  ),
  CarService(
    id: 's2',
    kind: ServiceKind.oil,
    name: LocalizedText('تغيير زيت', 'Oil change'),
    description: LocalizedText('زيت وفلتر زيت', 'Oil and oil filter'),
    duration: Duration(minutes: 45),
    price: 1200,
  ),
  CarService(
    id: 's3',
    kind: ServiceKind.brakes,
    name: LocalizedText('فحص الفرامل', 'Brake check'),
    description: LocalizedText(
      'التيل والطنابير وزيت الفرامل',
      'Pads, discs and brake fluid',
    ),
    duration: Duration(minutes: 60),
    price: 350,
  ),
  CarService(
    id: 's4',
    kind: ServiceKind.airConditioning,
    name: LocalizedText('صيانة التكييف', 'A/C service'),
    description: LocalizedText(
      'شحن فريون وتنظيف',
      'Refrigerant refill and cleaning',
    ),
    duration: Duration(minutes: 90),
    price: 900,
  ),
  CarService(
    id: 's5',
    kind: ServiceKind.battery,
    name: LocalizedText('فحص البطارية', 'Battery check'),
    description: LocalizedText(
      'قياس الشحن والدينامو',
      'Charge and alternator test',
    ),
    duration: Duration(minutes: 30),
    price: 150,
  ),
  CarService(
    id: 's6',
    kind: ServiceKind.tires,
    name: LocalizedText('ترصيص وزوايا', 'Balancing and alignment'),
    description: LocalizedText(
      'ترصيص 4 عجلات وضبط زوايا',
      'Four wheels, full alignment',
    ),
    duration: Duration(minutes: 60),
    price: 450,
  ),
];

const _branches = [
  Branch(
    id: 'b1',
    name: LocalizedText('فرع مدينة نصر', 'Nasr City'),
    address: LocalizedText(
      'المنطقة الصناعية، مدينة نصر، القاهرة',
      'Industrial Zone, Nasr City, Cairo',
    ),
    phone: '0000 000 000',
    hours: _hours9to17,
  ),
  Branch(
    id: 'b2',
    name: LocalizedText('فرع 6 أكتوبر', '6th of October'),
    address: LocalizedText(
      'المحور المركزي، 6 أكتوبر، الجيزة',
      'Central Axis, 6th of October, Giza',
    ),
    phone: '0000 000 000',
    hours: _hours9to18,
  ),
  Branch(
    id: 'b3',
    name: LocalizedText('فرع الإسكندرية', 'Alexandria'),
    address: LocalizedText('سموحة، الإسكندرية', 'Smouha, Alexandria'),
    phone: '0000 000 000',
    hours: _hours10to17,
  ),
];

/// Closed on Friday.
const List<OpenHours> _hours9to17 = [
  (weekday: DateTime.saturday, opens: 9 * 60, closes: 17 * 60),
  (weekday: DateTime.sunday, opens: 9 * 60, closes: 17 * 60),
  (weekday: DateTime.monday, opens: 9 * 60, closes: 17 * 60),
  (weekday: DateTime.tuesday, opens: 9 * 60, closes: 17 * 60),
  (weekday: DateTime.wednesday, opens: 9 * 60, closes: 17 * 60),
  (weekday: DateTime.thursday, opens: 9 * 60, closes: 17 * 60),
];
const List<OpenHours> _hours9to18 = [
  (weekday: DateTime.saturday, opens: 9 * 60, closes: 18 * 60),
  (weekday: DateTime.sunday, opens: 9 * 60, closes: 18 * 60),
  (weekday: DateTime.monday, opens: 9 * 60, closes: 18 * 60),
  (weekday: DateTime.tuesday, opens: 9 * 60, closes: 18 * 60),
  (weekday: DateTime.wednesday, opens: 9 * 60, closes: 18 * 60),
  (weekday: DateTime.thursday, opens: 9 * 60, closes: 18 * 60),
];
const List<OpenHours> _hours10to17 = [
  (weekday: DateTime.saturday, opens: 10 * 60, closes: 17 * 60),
  (weekday: DateTime.sunday, opens: 10 * 60, closes: 17 * 60),
  (weekday: DateTime.monday, opens: 10 * 60, closes: 17 * 60),
  (weekday: DateTime.tuesday, opens: 10 * 60, closes: 17 * 60),
  (weekday: DateTime.wednesday, opens: 10 * 60, closes: 17 * 60),
  (weekday: DateTime.thursday, opens: 10 * 60, closes: 17 * 60),
];
