import 'models.dart';
import 'repository.dart';

/// In-memory data for the prototype. Nothing is sent or stored.
class DemoRepository implements CarServiceRepository {
  DemoRepository({
    DateTime Function()? now,
    this.settings = const OtpSettings(
      primary: OtpMethod.whatsapp,
      fallback: OtpMethod.sms,
    ),
  }) : _now = now ?? DateTime.now {
    _reset();
  }

  final DateTime Function() _now;

  /// Changed by the preview's dashboard panel.
  OtpSettings settings;

  late List<Vehicle> _vehicles;
  late List<Booking> _bookings;
  var _nextId = 1043;

  void _reset() {
    _vehicles = const [
      Vehicle(
        id: 'v1',
        model: 'Hatchback',
        year: 2022,
        plate: 'س ط ر 4821',
        odometerKm: 38600,
        nextServiceKm: 40000,
      ),
    ];
    final visit = _now().subtract(const Duration(days: 164));
    _bookings = [
      Booking(
        id: '1042',
        vehicle: _vehicles.first,
        branch: _branches.first,
        services: [_services[0]],
        start: DateTime(visit.year, visit.month, visit.day, 10),
        status: BookingStatus.delivered,
        basePrice: 2300,
      ),
    ];
  }

  @override
  String? get demoCode => '1234';

  @override
  Future<OtpSettings> otpSettings() async => settings;

  @override
  Future<void> sendCode(OtpMethod method, String identifier) async {}

  @override
  Future<bool> verifyCode(String code) async => code == demoCode;

  @override
  Future<List<Vehicle>> vehicles() async => List.of(_vehicles);

  @override
  Future<Vehicle> addVehicle({
    required String model,
    required int year,
    required String plate,
    required int odometerKm,
  }) async {
    const serviceIntervalKm = 10000;
    final vehicle = Vehicle(
      id: 'v${_vehicles.length + 1}',
      model: model,
      year: year,
      plate: plate,
      odometerKm: odometerKm,
      nextServiceKm: (odometerKm ~/ serviceIntervalKm + 1) * serviceIntervalKm,
    );
    _vehicles = [..._vehicles, vehicle];
    return vehicle;
  }

  @override
  Future<List<CarService>> services() async => _services;

  @override
  Future<List<Branch>> branches() async => _branches;

  @override
  Future<List<TimeSlot>> slots(Branch branch, DateTime day) async {
    if (day.weekday == DateTime.friday) return const [];
    return [
      for (var hour = branch.openHour; hour < branch.closeHour; hour++)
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
  Future<List<Booking>> bookings() async =>
      List.of(_bookings)..sort((a, b) => b.start.compareTo(a.start));

  @override
  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
  }) async {
    if (!_slot(branch, start).available) throw const SlotUnavailableException();
    final booking = Booking(
      id: '${_nextId++}',
      vehicle: vehicle,
      branch: branch,
      services: services,
      start: start,
      status: BookingStatus.confirmed,
      basePrice: services.fold(0, (sum, s) => sum + s.price),
    );
    _bookings = [..._bookings, booking];
    return booking;
  }

  @override
  Future<Booking> reschedule(Booking booking, DateTime start) async {
    if (!_slot(booking.branch, start).available) {
      throw const SlotUnavailableException();
    }
    return _replace(booking.copyWith(start: start));
  }

  @override
  Future<Booking> cancel(Booking booking) async =>
      _replace(booking.copyWith(status: BookingStatus.cancelled));

  @override
  Future<Booking> decideExtraWork(
    Booking booking, {
    required bool approve,
  }) async => _replace(
    booking.copyWith(
      status: BookingStatus.inProgress,
      extraWork: booking.extraWork!.withState(
        approve ? ApprovalState.approved : ApprovalState.rejected,
      ),
    ),
  );

  @override
  Future<void> deleteAccount() async => _reset();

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
        booking.copyWith(status: BookingStatus.received),
      ),
      BookingStatus.received => _replace(
        booking.copyWith(status: BookingStatus.inProgress),
      ),
      BookingStatus.inProgress when booking.extraWork == null => _replace(
        booking.copyWith(
          status: BookingStatus.awaitingApproval,
          extraWork: _demoExtraWork,
        ),
      ),
      BookingStatus.inProgress => _replace(
        booking.copyWith(status: BookingStatus.ready),
      ),
      BookingStatus.ready => _replace(
        booking.copyWith(status: BookingStatus.delivered),
      ),
      _ => null,
    };
  }

  Booking _replace(Booking booking) {
    _bookings = [for (final b in _bookings) b.id == booking.id ? booking : b];
    return booking;
  }
}

const _demoExtraWork = ExtraWork(
  name: LocalizedText('تغيير تيل الفرامل الأمامي', 'Front brake pads'),
  reason: LocalizedText(
    'سمك التيل الحالي 2 مم، والحد الآمن 3 مم.',
    'The pads are at 2 mm. The safe limit is 3 mm.',
  ),
  price: 1450,
);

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
    openHour: 9,
    closeHour: 17,
  ),
  Branch(
    id: 'b2',
    name: LocalizedText('فرع 6 أكتوبر', '6th of October'),
    address: LocalizedText(
      'المحور المركزي، 6 أكتوبر، الجيزة',
      'Central Axis, 6th of October, Giza',
    ),
    phone: '0000 000 000',
    openHour: 9,
    closeHour: 18,
  ),
  Branch(
    id: 'b3',
    name: LocalizedText('فرع الإسكندرية', 'Alexandria'),
    address: LocalizedText('سموحة، الإسكندرية', 'Smouha, Alexandria'),
    phone: '0000 000 000',
    openHour: 10,
    closeHour: 17,
  ),
];
