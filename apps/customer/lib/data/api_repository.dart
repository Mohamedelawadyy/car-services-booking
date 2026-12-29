import 'dart:typed_data';

import 'api_client.dart';
import 'models.dart';
import 'repository.dart';

/// Talks to the center's server. The routes are listed in `apps/api/README.md`.
class ApiRepository implements CarServiceRepository {
  ApiRepository(this._api);

  final ApiClient _api;

  String? _requestId;
  String? _proofToken;

  /// The contact that got the last code, and whether it is a phone.
  ({String value, bool isPhone})? _contact;

  @override
  String? get demoCode => null;

  @override
  set onSignedOut(void Function() callback) => _api.onSignedOut = callback;

  @override
  Future<bool> restoreSession() async => await _api.store.read() != null;

  @override
  Future<OtpSettings> otpSettings() async {
    final signIn = (await _api.get('config'))['signIn'] as Json;
    final methods = _methods([signIn['primary'], signIn['fallback']]);
    if (methods.isEmpty) throw const ApiException('method_unavailable');
    _proofToken = null;
    return OtpSettings(
      primary: methods.first,
      fallback: methods.length > 1 ? methods[1] : null,
      codeLength: signIn['codeLength'] as int,
    );
  }

  @override
  Future<Set<Feature>> features() async {
    final names = (await _api.get('config'))['features'] as List;
    return {
      for (final MapEntry(:key, :value) in _featureNames.entries)
        if (names.contains(key)) value,
    };
  }

  @override
  Future<void> sendCode(OtpMethod method, String identifier) async {
    final sent = await _api.post('auth/code', {
      'target': identifier,
      'method': _methodNames[method]!,
      'proofToken': ?_proofToken,
    });
    _requestId = sent['requestId'] as String;
    _contact = (value: identifier, isPhone: method.usesPhone);
  }

  @override
  Future<SignInResult> verifyCode(String code) async {
    final result = await _api.post('auth/code/verify', {
      'requestId': _requestId!,
      'code': code,
      'proofToken': ?_proofToken,
    });
    _proofToken = result['proofToken'] as String?;
    switch (result['status']) {
      case 'signed_in':
        await _api.startSession(result['tokens'] as Json);
        return const SignedIn();
      case 'confirm_other_contact':
        return OtherContactNeeded(_methods(result['methods'] as List));
      default:
        return const RegistrationNeeded();
    }
  }

  @override
  Future<void> register({
    required String name,
    required String otherContact,
    required String languageCode,
  }) async {
    final (:value, :isPhone) = _contact!;
    final result = await _api.post('auth/register', {
      'proofToken': _proofToken!,
      'name': name,
      'phone': isPhone ? value : otherContact,
      'email': isPhone ? otherContact : value,
      'language': languageCode.toUpperCase(),
    });
    _proofToken = null;
    await _api.startSession(result['tokens'] as Json);
  }

  @override
  Future<void> signOut() async {
    try {
      await _api.post('auth/logout');
    } on ApiException {
      // The phone forgets the session even when the server cannot be told.
    }
    await _api.endSession();
  }

  @override
  Future<Customer> customer() async {
    final json = await _api.get('me') as Json;
    return Customer(
      name: json['name'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      wantsOffers: json['marketing'] as bool,
    );
  }

  @override
  Future<void> setLanguage(String languageCode) =>
      _api.patch('me', {'language': languageCode.toUpperCase()});

  @override
  Future<void> setWantsOffers(bool wants) =>
      _api.patch('me', {'marketing': wants});

  @override
  Future<void> deleteAccount() async {
    await _api.delete('me');
    await _api.endSession();
  }

  @override
  Future<List<CarModel>> carModels() async =>
      _list(await _api.get('catalog/car-models'), _carModel);

  @override
  Future<List<Vehicle>> vehicles() async =>
      _list(await _api.get('me/vehicles'), _vehicle);

  @override
  Future<Vehicle> addVehicle(NewVehicle vehicle) async => _vehicle(
    await _api.post('me/vehicles', {
      'modelId': vehicle.model.id,
      'year': vehicle.year,
      'plate': vehicle.plate,
      'chassisNumber': vehicle.chassisNumber,
      'engineNumber': vehicle.engineNumber,
      'odometer': vehicle.odometerKm,
    }),
  );

  @override
  Future<void> removeVehicle(Vehicle vehicle) =>
      _api.delete('me/vehicles/${vehicle.id}');

  @override
  Future<void> setDocuments(
    Vehicle vehicle, {
    required DateTime? licenceEndsOn,
    required DateTime? insuranceEndsOn,
  }) => _api.put('me/vehicles/${vehicle.id}/documents', {
    'licenceEndsOn': licenceEndsOn == null ? null : _day(licenceEndsOn),
    'insuranceEndsOn': insuranceEndsOn == null ? null : _day(insuranceEndsOn),
  });

  @override
  Future<CarHistory> history(Vehicle vehicle) async {
    final json = await _api.get('me/vehicles/${vehicle.id}/history') as Json;
    return CarHistory(
      visits: _list(json['visits'], (visit) {
        final invoice = visit['invoice'] as Json?;
        return PastVisit(
          day: _time(visit['deliveredAt']),
          odometerKm: visit['odometer'] as int? ?? 0,
          engineNumber: visit['engineNumber'] as String?,
          branch: _name(visit['branch'] as Json),
          work: _list(visit['items'], _name),
          invoiceId: invoice?['id'] as String?,
          total: invoice?['total'] as num?,
        );
      }),
      warranties: _list(
        json['warranties'],
        (w) => Warranty(
          name: _name(w),
          endsOn: DateTime.parse(w['endsOn'] as String),
          valid: w['valid'] as bool,
        ),
      ),
    );
  }

  @override
  Future<List<CarService>> services({Vehicle? vehicle, Branch? branch}) async =>
      _list(
        await _api.get('catalog/services', {
          'modelId': ?vehicle?.model.id,
          'branchId': ?branch?.id,
        }),
        _service,
      );

  @override
  Future<List<Branch>> branches() async =>
      _list(await _api.get('catalog/branches'), _branch);

  @override
  Future<List<TimeSlot>> slots(
    Branch branch,
    List<CarService> services,
    DateTime day,
  ) async => _list(
    await _api.get('me/bookings/slots', {
      'branchId': branch.id,
      'serviceIds': services.map((s) => s.id).join(','),
      'day': _day(day),
    }),
    (slot) => TimeSlot(
      start: _time(slot['startsAt']),
      available: slot['available'] as bool,
    ),
  );

  @override
  Future<List<Offer>> offers() async => _list(
    await _api.get('me/offers'),
    (offer) => Offer(
      id: offer['id'] as String,
      title: _name(offer, 'title'),
      body: _name(offer, 'body'),
      percent: offer['percent'] as int,
      serviceId: offer['serviceId'] as String?,
      endsAt: _time(offer['endsAt']),
    ),
  );

  @override
  Future<List<Booking>> bookings() async =>
      _list(await _api.get('me/bookings'), _booking);

  @override
  Future<Booking> book({
    required Vehicle vehicle,
    required List<CarService> services,
    required Branch branch,
    required DateTime start,
    Offer? offer,
  }) async => _booking(
    await _api.post('me/bookings', {
      'vehicleId': vehicle.id,
      'branchId': branch.id,
      'serviceIds': [for (final service in services) service.id],
      'startsAt': start.toUtc().toIso8601String(),
      'expectedTotal': priceOf(services, offer),
      'offerId': ?offer?.id,
    }),
  );

  @override
  Future<void> reschedule(Booking booking, DateTime start) => _api.post(
    'me/bookings/${booking.id}/reschedule',
    {'startsAt': start.toUtc().toIso8601String()},
  );

  @override
  Future<void> cancel(Booking booking) =>
      _api.post('me/bookings/${booking.id}/cancel');

  @override
  Future<void> decide(
    Booking booking,
    WorkItem item, {
    required bool approve,
  }) => _api.post('me/bookings/${booking.id}/decisions', {
    'decisions': [
      {'itemId': item.id, 'approve': approve},
    ],
  });

  @override
  Future<void> confirmInspection(Booking booking, Inspection inspection) =>
      _api.post('me/bookings/${booking.id}/inspection/confirm', {
        'recordedAt': inspection.recordedAt.toUtc().toIso8601String(),
      });

  @override
  Future<void> rate(Booking booking, int stars, String comment) => _api.post(
    'me/bookings/${booking.id}/rating',
    {'stars': stars, 'comment': comment},
  );

  @override
  Future<Uint8List> workPhoto(Booking booking, WorkPhoto photo) =>
      _api.bytes('me/bookings/${booking.id}/photos/${photo.id}');

  @override
  Future<List<InvoiceSummary>> invoices() async =>
      _list(await _api.get('me/invoices'), _invoiceSummary);

  @override
  Future<Invoice> invoice(String id) async {
    final json = await _api.get('me/invoices/$id') as Json;
    final summary = _invoiceSummary(json);
    final business = json['business'] as Json;
    final car = json['vehicle'] as Json;
    final vat = json['vat'] as Json?;
    return Invoice(
      id: summary.id,
      number: summary.number,
      issuedAt: summary.issuedAt,
      plate: summary.plate,
      total: summary.total,
      credited: summary.credited,
      paid: summary.paid,
      balance: summary.balance,
      businessName: _name(business),
      taxNumber: business['taxNumber'] as String?,
      branch: _name(json['branch'] as Json),
      car: '${car['make']} ${car['model']} ${car['year']}',
      items: _list(json['items'], _workItem),
      discount: json['discount'] as num,
      vatRate: vat?['rate'] as num?,
      vatAmount: vat?['amount'] as num? ?? 0,
    );
  }

  @override
  Future<Uint8List> invoicePdf(String id) => _api.bytes('me/invoices/$id/pdf');

  @override
  Future<List<Ticket>> tickets() async =>
      _list(await _api.get('me/tickets'), _ticket);

  @override
  Future<Ticket> openTicket({
    required String subject,
    required String body,
    Booking? booking,
  }) async => _ticket(
    await _api.post('me/tickets', {
      'subject': subject,
      'body': body,
      'bookingId': ?booking?.id,
    }),
  );

  @override
  Future<Ticket> writeToTicket(Ticket ticket, String body) async => _ticket(
    await _api.post('me/tickets/${ticket.id}/messages', {'body': body}),
  );

  @override
  Future<Ticket> addTicketPhoto(Ticket ticket, Uint8List photo) async =>
      _ticket(await _api.upload('me/tickets/${ticket.id}/photos', photo));

  @override
  Future<Uint8List> ticketPhoto(
    Ticket ticket,
    TicketMessage message,
    int index,
  ) => _api.bytes(
    'me/tickets/${ticket.id}/messages/${message.id}/photos/$index',
  );

  @override
  Future<List<Notice>> notices() async {
    final rows = await _api.get('me/notifications') as List;
    return [
      for (final row in rows.cast<Json>())
        // A newer server may send kinds that this version cannot show.
        if (_noticeKinds[row['kind']] case final kind?) _notice(kind, row),
    ];
  }

  @override
  Future<void> markNoticesRead() => _api.post('me/notifications/read');
}

const _methodNames = {
  OtpMethod.whatsapp: 'WHATSAPP',
  OtpMethod.sms: 'FIREBASE_SMS',
  OtpMethod.email: 'EMAIL',
};

/// The methods this app can use. SMS goes through Firebase, which needs a
/// project for each buyer and is not part of the app yet.
List<OtpMethod> _methods(List<dynamic> names) => [
  for (final name in names)
    for (final MapEntry(:key, :value) in _methodNames.entries)
      if (value == name && key != OtpMethod.sms) key,
];

const _featureNames = {
  'campaigns': Feature.campaigns,
  'documents': Feature.documents,
};

const _serviceKinds = {
  'PERIODIC': ServiceKind.periodic,
  'OIL': ServiceKind.oil,
  'BRAKES': ServiceKind.brakes,
  'AIR_CONDITIONING': ServiceKind.airConditioning,
  'BATTERY': ServiceKind.battery,
  'TIRES': ServiceKind.tires,
};

const _statuses = {
  'CONFIRMED': BookingStatus.confirmed,
  'ARRIVED': BookingStatus.received,
  'IN_SERVICE': BookingStatus.inProgress,
  'AWAITING_APPROVAL': BookingStatus.awaitingApproval,
  'READY': BookingStatus.ready,
  'DELIVERED': BookingStatus.delivered,
  'CANCELLED': BookingStatus.cancelled,
  'NO_SHOW': BookingStatus.noShow,
};

const _ticketStatuses = {
  'NEW': TicketStatus.open,
  'IN_PROGRESS': TicketStatus.inProgress,
  'WAITING_CUSTOMER': TicketStatus.waitingCustomer,
  'RESOLVED': TicketStatus.resolved,
};

const _noticeKinds = {
  'APPROVAL_NEEDED': NoticeKind.approvalNeeded,
  'CAR_READY': NoticeKind.carReady,
  'CAR_DELIVERED': NoticeKind.carDelivered,
  'BOOKING_MOVED': NoticeKind.bookingMoved,
  'BOOKING_CANCELLED': NoticeKind.bookingCancelled,
  'BOOKING_TOMORROW': NoticeKind.bookingTomorrow,
  'INVOICE_ISSUED': NoticeKind.invoiceIssued,
  'TICKET_REPLY': NoticeKind.ticketReply,
  'SERVICE_DUE': NoticeKind.serviceDue,
  'CHECK_IN': NoticeKind.checkIn,
  'DECLINED_WORK': NoticeKind.declinedWork,
  'CAMPAIGN': NoticeKind.campaign,
  'RECALL': NoticeKind.recall,
  'DOCUMENT_ENDS': NoticeKind.licenceEnds,
};

List<T> _list<T>(dynamic rows, T Function(Json) read) => [
  for (final row in rows as List) read(row as Json),
];

LocalizedText _name(Json json, [String field = 'name']) => LocalizedText(
  json['${field}Ar'] as String? ?? '',
  json['${field}En'] as String? ?? '',
);

DateTime _time(dynamic value) => DateTime.parse(value as String).toLocal();

DateTime? _dayOrNull(dynamic value) =>
    value == null ? null : DateTime.parse(value as String);

String _day(DateTime day) => day.toIso8601String().substring(0, 10);

CarModel _carModel(Json json) =>
    CarModel(id: json['id'] as String, name: '${json['make']} ${json['name']}');

Vehicle _vehicle(dynamic json) => Vehicle(
  id: json['id'] as String,
  model: _carModel(json['model'] as Json),
  year: json['year'] as int,
  plate: json['plate'] as String,
  odometerKm: json['odometer'] as int,
  chassisNumber: json['chassisNumber'] as String,
  engineNumber: json['engineNumber'] as String?,
  verified: json['verified'] as bool,
  // A service that was never done and has no distance has no known date yet.
  due: _list(
    json['due'] ?? const <Json>[],
    _due,
  ).where((due) => due.atKm != null || due.onDay != null).toList(),
  recalls: _list(
    json['recalls'] ?? const <Json>[],
    (recall) => Recall(
      id: recall['id'] as String,
      title: _name(recall, 'title'),
      body: _name(recall, 'body'),
      serviceId: recall['serviceId'] as String?,
    ),
  ),
  licenceEndsOn: _dayOrNull(json['licenceEndsOn']),
  insuranceEndsOn: _dayOrNull(json['insuranceEndsOn']),
);

ServiceDue _due(Json json) => ServiceDue(
  service: _name(json),
  soon: json['soon'] as bool,
  atKm: json['atOdometer'] as int?,
  onDay: _dayOrNull(json['onDay']),
);

CarService _service(Json json) => CarService(
  id: json['id'] as String,
  kind: _serviceKinds[json['kind']] ?? ServiceKind.other,
  name: _name(json),
  description: _name(json, 'description'),
  duration: Duration(minutes: json['durationMinutes'] as int),
  price: json['price'] as num,
);

Branch _branch(Json json) => Branch(
  id: json['id'] as String,
  name: _name(json),
  address: _name(json, 'address'),
  phone: json['phone'] as String?,
  hours: _list(
    json['hours'] ?? const <Json>[],
    (h) => (
      // The server counts from Sunday, which is 0. Dart's Sunday is 7.
      weekday: h['weekday'] == 0 ? DateTime.sunday : h['weekday'] as int,
      opens: h['opensMinute'] as int,
      closes: h['closesMinute'] as int,
    ),
  ),
);

Booking _booking(dynamic json) {
  final visit = json['visit'] as Json?;
  final offer = json['offer'] as Json?;
  final inspection = visit?['inspection'] as Json?;
  return Booking(
    id: json['id'] as String,
    number: json['number'] as int,
    vehicle: _vehicle(json['vehicle']),
    branch: _branch(json['branch'] as Json),
    services: _list(json['services'], _service),
    start: _time(json['startsAt']),
    status: _statuses[json['status']]!,
    expectedTotal: json['expectedTotal'] as num,
    canChange: json['canChange'] as bool,
    offer: offer == null
        ? null
        : BookedOffer(
            title: _name(offer, 'title'),
            discount: offer['discount'] as num,
          ),
    inspection: inspection == null ? null : _inspection(inspection),
    items: visit == null ? const [] : _list(visit['items'], _workItem),
    photos: _photos(visit?['photos']),
    invoiceId: visit?['invoiceId'] as String?,
    stars: visit?['stars'] as int?,
  );
}

/// Invoices list their lines without photos.
List<WorkPhoto> _photos(dynamic rows) => _list(
  rows ?? const <Json>[],
  (p) => WorkPhoto(id: p['id'] as String, caption: p['caption'] as String),
);

Inspection _inspection(Json json) {
  final confirmedAt = json['confirmedAt'];
  return Inspection(
    fuel: json['fuel'] as int,
    damages: _list(
      json['damages'],
      (d) => (
        place: DamagePlace.values.byName((d['place'] as String).toLowerCase()),
        note: d['note'] as String,
      ),
    ),
    belongings: json['belongings'] as String,
    photos: _photos(json['photos']),
    recordedAt: _time(json['recordedAt']),
    confirmedAt: confirmedAt == null ? null : _time(confirmedAt),
  );
}

WorkItem _workItem(Json json) => WorkItem(
  id: json['id'] as String? ?? '',
  kind: ItemKind.values.byName((json['kind'] as String).toLowerCase()),
  name: _name(json),
  total: json['total'] as num,
  // Lines of an invoice have no approval: all of them were agreed on.
  approval: Approval.values.byName(
    (json['approval'] as String? ?? 'INCLUDED').toLowerCase(),
  ),
  quantity: json['quantity'] as int,
  reason: json['reason'] as String? ?? '',
  warrantyEndsOn: _dayOrNull(json['warrantyEndsOn']),
  photos: _photos(json['photos']),
);

InvoiceSummary _invoiceSummary(Json json) => InvoiceSummary(
  id: json['id'] as String,
  number: json['number'] as String,
  issuedAt: _time(json['issuedAt']),
  plate: json['plate'] as String,
  total: json['total'] as num,
  credited: json['credited'] as num,
  paid: json['paid'] as num,
  balance: json['balance'] as num,
);

Ticket _ticket(dynamic json) => Ticket(
  id: json['id'] as String,
  number: json['number'] as int,
  subject: json['subject'] as String,
  status: _ticketStatuses[json['status']]!,
  updatedAt: _time(json['updatedAt']),
  messages: _list(
    json['messages'],
    (m) => TicketMessage(
      id: m['id'] as String,
      fromCenter: m['fromCenter'] as bool,
      body: m['body'] as String,
      sentAt: _time(m['createdAt']),
      photos: m['photos'] as int,
    ),
  ),
);

Notice _notice(NoticeKind kind, Json json) {
  final data = json['data'] as Json;
  final start = (data['startsAt'] ?? data['endsOn']) as String?;
  return Notice(
    // One kind on the server, with two texts here.
    kind: data['document'] == 'INSURANCE' ? NoticeKind.insuranceEnds : kind,
    at: _time(json['createdAt']),
    read: json['read'] as bool,
    number: '${data['number'] ?? data['plate'] ?? ''}',
    start: start == null ? null : _time(start),
    service: data['serviceAr'] == null ? null : _name(data, 'service'),
    serviceId: data['serviceId'] as String?,
    title: data['titleAr'] != null
        ? _name(data, 'title')
        : data['itemsAr'] != null
        ? _name(data, 'items')
        : null,
    body: data['bodyAr'] == null ? null : _name(data, 'body'),
    targetId:
        (data['bookingId'] ??
                data['invoiceId'] ??
                data['ticketId'] ??
                data['vehicleId'])
            as String?,
  );
}
