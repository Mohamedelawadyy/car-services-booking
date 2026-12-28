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
}
