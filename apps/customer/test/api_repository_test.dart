import 'dart:convert';

import 'package:car_service/data/api_client.dart';
import 'package:car_service/data/api_repository.dart';
import 'package:car_service/data/models.dart';
import 'package:car_service/data/repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class MemoryStore implements TokenStore {
  MemoryStore([this.token]);

  String? token;

  @override
  Future<String?> read() async => token;

  @override
  Future<void> write(String? token) async => this.token = token;
}

http.Response json(Object body, [int status = 200]) =>
    http.Response.bytes(utf8.encode(jsonEncode(body)), status);

void main() {
  /// A server that accepts only the newest access token.
  (ApiClient, MemoryStore, List<String>) connect({
    String? refreshToken,
    bool alive = true,
  }) {
    var issued = 0;
    final calls = <String>[];
    final store = MemoryStore(refreshToken);
    final server = MockClient((request) async {
      calls.add(request.url.path);
      if (request.url.path == '/v1/auth/refresh') {
        if (!alive) return json({'code': 'session_ended'}, 401);
        issued++;
        return json({'accessToken': 'a$issued', 'refreshToken': 'r$issued'});
      }
      return request.headers['authorization'] == 'Bearer a$issued'
          ? json(<Object>[])
          : json({'code': 'token_expired'}, 401);
    });
    final client = ApiClient(
      baseUrl: Uri.parse('https://x.test/v1/'),
      store: store,
      client: server,
    );
    return (client, store, calls);
  }

  test('calls that find the session ended share one refresh', () async {
    final (client, store, calls) = connect(refreshToken: 'r0');
    await client.startSession({'accessToken': 'old', 'refreshToken': 'r0'});
    await [client.get('me/vehicles'), client.get('me/bookings')].wait;
    expect(calls.where((c) => c.endsWith('refresh')), hasLength(1));
    expect(store.token, 'r1');
  });

  test('a session that the server ended signs the customer out', () async {
    final (client, store, _) = connect(refreshToken: 'r0', alive: false);
    var signedOut = 0;
    client.onSignedOut = () => signedOut++;
    await expectLater(client.get('me'), throwsA(isA<ApiException>()));
    expect((signedOut, store.token), (1, null));
  });

  test('being offline keeps the session', () async {
    final store = MemoryStore('r0');
    final client = ApiClient(
      baseUrl: Uri.parse('https://x.test/v1/'),
      store: store,
      client: MockClient((_) => throw http.ClientException('no network')),
    );
    await expectLater(
      client.get('me'),
      throwsA(isA<ApiException>().having((e) => e.code, 'code', 'offline')),
    );
    expect(store.token, 'r0');
  });

  test('SMS is skipped until the app has Firebase', () async {
    final client = ApiClient(
      baseUrl: Uri.parse('https://x.test/v1/'),
      store: MemoryStore(),
      client: MockClient(
        (_) async => json({
          'signIn': {
            'primary': 'FIREBASE_SMS',
            'fallback': 'EMAIL',
            'codeLength': 6,
          },
        }),
      ),
    );
    final settings = await ApiRepository(client).otpSettings();
    expect(settings.primary, OtpMethod.email);
    expect(settings.fallback, isNull);
    expect(settings.codeLength, 6);
  });

  /// Answers each path with its body, and keeps what was sent.
  (ApiRepository, List<(String, Object?)>) answering(Map<String, Object> on) {
    final sent = <(String, Object?)>[];
    final client = ApiClient(
      baseUrl: Uri.parse('https://x.test/v1/'),
      store: MemoryStore(),
      client: MockClient((request) async {
        final path = request.url.path.replaceFirst('/v1/', '');
        if (request.body.isNotEmpty) {
          sent.add(('${request.method} $path', jsonDecode(request.body)));
        }
        return json(on[path] ?? {});
      }),
    );
    return (ApiRepository(client), sent);
  }

  final vehicle = {
    'id': 'v1',
    'model': {'id': 'm1', 'make': 'Demo', 'name': 'SUV'},
    'year': 2024,
    'plate': 'س ط ر 1',
    'odometer': 100,
    'chassisNumber': 'X',
    'engineNumber': null,
    'verified': true,
    'licenceEndsOn': '2027-01-18',
    'insuranceEndsOn': null,
    'recalls': [
      {
        'id': 'r1',
        'titleAr': 'ا',
        'titleEn': 'Airbag',
        'bodyAr': 'ا',
        'bodyEn': 'Free',
        'serviceId': null,
      },
    ],
  };

  test('reads recalls and dates of a car, and saves the dates', () async {
    final (repository, sent) = answering({
      'me/vehicles': [vehicle],
      'config': {
        'features': ['check_in', 'documents'],
      },
    });
    final car = (await repository.vehicles()).single;
    expect(car.recalls.single.title.en, 'Airbag');
    expect(car.licenceEndsOn, DateTime(2027, 1, 18));
    expect(await repository.features(), {Feature.documents});
    await repository.setDocuments(
      car,
      licenceEndsOn: null,
      insuranceEndsOn: DateTime(2027, 2, 3),
    );
    expect(sent.single.$2, {
      'licenceEndsOn': null,
      'insuranceEndsOn': '2027-02-03',
    });
  });

  test('a visit under an offer, with the car as it came in', () async {
    final (repository, sent) = answering({
      'me/bookings': [
        {
          'id': 'b1',
          'number': 1001,
          'status': 'IN_SERVICE',
          'startsAt': '2026-12-29T10:00:00.000Z',
          'expectedTotal': 1080,
          'canChange': false,
          'offer': {
            'titleAr': 'ا',
            'titleEn': 'Winter',
            'percent': 10,
            'discount': 120,
          },
          'branch': {'id': 'br', 'nameAr': 'ا', 'nameEn': 'A'},
          'vehicle': vehicle,
          'services': <Object>[],
          'visit': {
            'items': [
              {
                'id': 'i1',
                'kind': 'SERVICE',
                'nameAr': 'ا',
                'nameEn': 'Oil',
                'total': 1200,
                'approval': 'INCLUDED',
                'quantity': 1,
                'photos': [
                  {'id': 'p1', 'caption': 'Worn'},
                ],
              },
            ],
            'photos': <Object>[],
            'invoiceId': null,
            'stars': null,
            'inspection': {
              'fuel': 5,
              'damages': [
                {'place': 'BACK', 'note': 'Scratch'},
              ],
              'belongings': '',
              'recordedAt': '2026-12-29T10:05:00.123Z',
              'confirmedAt': null,
              'confirmedHere': false,
              'photos': <Object>[],
            },
          },
        },
      ],
    });
    final booking = (await repository.bookings()).single;
    expect(booking.total, 1080);
    expect(booking.items.single.photos.single.caption, 'Worn');
    final inspection = booking.inspection!;
    expect(inspection.damages.single.place, DamagePlace.back);
    await repository.confirmInspection(booking, inspection);
    final (path, body) = sent.single;
    expect(path, 'POST me/bookings/b1/inspection/confirm');
    expect(body, {'recordedAt': '2026-12-29T10:05:00.123Z'});
  });

  test('reads what a campaign, a recall and a reminder say', () async {
    Map<String, Object> notice(String kind, Map<String, Object?> data) => {
      'kind': kind,
      'createdAt': '2026-12-29T10:00:00.000Z',
      'read': false,
      'data': data,
    };
    final (repository, _) = answering({
      'me/notifications': [
        notice('CAMPAIGN', {
          'titleAr': 'ا',
          'titleEn': 'Winter',
          'bodyAr': 'ا',
          'bodyEn': '10% off',
          'serviceId': 's1',
          'offerPercent': 10,
          'offerEndsAt': null,
        }),
        notice('DECLINED_WORK', {
          'bookingId': 'b1',
          'plate': 'P',
          'itemsAr': 'ا',
          'itemsEn': 'Brake pads',
        }),
        notice('DOCUMENT_ENDS', {
          'vehicleId': 'v1',
          'plate': 'P',
          'document': 'INSURANCE',
          'endsOn': '2027-01-18',
        }),
        notice('FROM_A_NEWER_SERVER', {}),
      ],
    });
    final [campaign, declined, ends] = await repository.notices();
    expect((campaign.body!.en, campaign.serviceId), ('10% off', 's1'));
    expect((declined.number, declined.title!.en), ('P', 'Brake pads'));
    expect(ends.kind, NoticeKind.insuranceEnds);
    expect((ends.targetId, ends.start), ('v1', DateTime(2027, 1, 18)));
  });
}
